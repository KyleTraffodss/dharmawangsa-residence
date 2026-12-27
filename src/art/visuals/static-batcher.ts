import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export interface StaticBatchOptions {
  /** Explicitly approve immutable, non-pickable visual mesh leaves. No broad inference. */
  canBatch?: (mesh: T.Mesh) => boolean;
  /** Sector size in immediate parent-local units. */
  sectorSize?: number;
  minMeshes?: number;
  maxVertices?: number;
}

export interface StaticBatchStats {
  eligibleMeshes: number;
  mergedMeshes: number;
  batchCount: number;
  drawCallsSaved: number;
}

export interface StaticBatchResult {
  readonly stats: Readonly<StaticBatchStats>;
  /** Undo batching BEFORE general scene disposal. Only newly generated geometry is disposed here. */
  dispose(): void;
}

type Candidate = {
  mesh: T.Mesh;
  parent: T.Object3D;
  position: number;
  matrix: T.Matrix4;
  vertices: number;
};

type Applied = {
  parent: T.Object3D;
  sources: Candidate[];
  merged: T.Mesh;
};

// Merging changes object identity and raycast behavior. Only caller-approved decorative
// leaves may enter; never pass physics, gameplay, animation or picking mesh references.
function approvedMaterial(material: T.Material): boolean {
  const supported = material instanceof T.MeshBasicMaterial ||
    material instanceof T.MeshLambertMaterial ||
    material instanceof T.MeshPhongMaterial ||
    material instanceof T.MeshStandardMaterial;
  return supported && !(material instanceof T.MeshPhysicalMaterial && material.transmission > 0) && !material.transparent && material.opacity === 1 &&
    material.alphaTest === 0 && !material.alphaHash &&
    material.blending === T.NormalBlending && material.depthWrite &&
    material.depthTest && !('wireframe' in material && material.wireframe) &&
    material.onBeforeCompile === T.Material.prototype.onBeforeCompile;
}

function attributeSignature(geometry: T.BufferGeometry): string | null {
  if (!geometry.getAttribute('position') || Object.values(geometry.morphAttributes).some(attributes => attributes.length > 0) ||
      geometry.drawRange.start !== 0 || geometry.drawRange.count !== Infinity) return null;
  const names = Object.keys(geometry.attributes).sort();
  const details = [];
  for (const name of names) {
    const attribute = geometry.getAttribute(name);
    if (!(attribute instanceof T.BufferAttribute) ||
        attribute instanceof T.InstancedBufferAttribute ||
        attribute instanceof T.Float16BufferAttribute ||
        !['position', 'normal', 'uv', 'uv1', 'uv2', 'uv3', 'color', 'tangent'].includes(name) ||
        attribute.count !== geometry.getAttribute('position').count) return null;
    // applyMatrix4 writes transformed values: do not quantize transformed directions/positions.
    if (['position', 'normal', 'tangent'].includes(name) &&
        !(attribute.array instanceof Float32Array)) return null;
    details.push([name, attribute.array.constructor.name, attribute.itemSize,
      attribute.normalized, attribute.gpuType]);
  }
  return JSON.stringify([Boolean(geometry.index), details]);
}

function defaultApproval(mesh: T.Mesh): boolean {
  return mesh.userData.staticBatch === true;
}

/**
 * Conservative, reversible batching of explicitly approved immutable decorations.
 * Batches stay under the same immediate parent (thus preserving hierarchy transforms,
 * inherited visibility and independent moving parent groups) and in bounded local sectors.
 * Original meshes are retained off-tree; their materials/geometries remain caller-owned.
 * Run once after the approved visual subtree is assembled, before interaction/rendering.
 */
export function mergeStaticVisuals(root: T.Object3D, options: StaticBatchOptions = {}): StaticBatchResult {
  const approve = options.canBatch ?? defaultApproval;
  const sectorSize = Number.isFinite(options.sectorSize) && options.sectorSize! > 0
    ? options.sectorSize! : 12;
  const minMeshes = Math.max(2, Math.floor(Number.isFinite(options.minMeshes) ? options.minMeshes! : 3));
  const maxVertices = Math.max(4, Math.floor(Number.isFinite(options.maxVertices) ? options.maxVertices! : 60_000));
  const grouped = new Map<T.Object3D, Map<string, Candidate[]>>();
  const stats: StaticBatchStats = { eligibleMeshes: 0, mergedMeshes: 0, batchCount: 0, drawCallsSaved: 0 };
  const applied: Applied[] = [];

  root.traverse(object => {
    if (!(object instanceof T.Mesh) || object === root ||
        object instanceof T.InstancedMesh || object instanceof T.SkinnedMesh ||
        object instanceof T.BatchedMesh || object.children.length !== 0 ||
        object.animations.length !== 0 || !object.parent || object.parent instanceof T.LOD || !object.visible ||
        object.userData.staticBatch === false || !approve(object) ||
        Array.isArray(object.material) || !approvedMaterial(object.material) ||
        object.customDepthMaterial || object.customDistanceMaterial || object.raycast !== T.Mesh.prototype.raycast ||
        object.onBeforeRender !== T.Object3D.prototype.onBeforeRender ||
        object.onAfterRender !== T.Object3D.prototype.onAfterRender ||
        object.onBeforeShadow !== T.Object3D.prototype.onBeforeShadow ||
        object.onAfterShadow !== T.Object3D.prototype.onAfterShadow) return;
    const geometry = object.geometry;
    const signature = attributeSignature(geometry);
    if (signature === null) return;
    if (object.matrixAutoUpdate) object.updateMatrix();
    const matrix = object.matrix.clone();
    // Reflection reverses triangle winding. Do not silently merge a mirrored object.
    if (!matrix.elements.every(Number.isFinite) || matrix.determinant() <= 1e-10) return;
    const position = geometry.getAttribute('position');
    if (!(position instanceof T.BufferAttribute)) return;
    const vertices = position.count;
    if (vertices === 0 || vertices > maxVertices) return;
    // Use geometry center, not object pivot, to avoid grouping spatially distant meshes.
    // Compute on a standalone Box3 so caller-owned geometry is not mutated.
    const bounds = new T.Box3().setFromBufferAttribute(position);
    if (bounds.isEmpty()) return;
    bounds.applyMatrix4(matrix);
    const extent = bounds.getSize(new T.Vector3());
    if (![extent.x, extent.y, extent.z].every(Number.isFinite) || Math.max(extent.x, extent.y, extent.z) > sectorSize * 2) return;
    const center = bounds.getCenter(new T.Vector3());
    if (![center.x, center.y, center.z].every(Number.isFinite)) return;
    const sector = [center.x, center.y, center.z].map(value => Math.floor(value / sectorSize)).join(',');
    const key = JSON.stringify([sector, object.material.uuid, signature, object.castShadow,
      object.receiveShadow, object.layers.mask, object.renderOrder, object.frustumCulled]);
    let parentGroups = grouped.get(object.parent);
    if (!parentGroups) grouped.set(object.parent, parentGroups = new Map());
    let candidates = parentGroups.get(key);
    if (!candidates) parentGroups.set(key, candidates = []);
    candidates.push({ mesh: object, parent: object.parent, position: object.parent.children.indexOf(object),
      matrix, vertices });
    stats.eligibleMeshes++;
  });

  function applyBatch(sources: Candidate[]): void {
    if (sources.length < minMeshes) return;
    const baked: T.BufferGeometry[] = [];
    let mergedGeometry: T.BufferGeometry | null = null;
    try {
      for (const source of sources) {
        const cloned = source.mesh.geometry.clone();
        baked.push(cloned);
        cloned.applyMatrix4(source.matrix);
      }
      // useGroups=false is intentional: every source shares one single material.
      mergedGeometry = mergeGeometries(baked, false);
      if (!mergedGeometry) return;
      mergedGeometry.computeBoundingBox();
      mergedGeometry.computeBoundingSphere();
    } catch {
      // Unsupported or malformed source geometry remains exactly as originally rendered.
      mergedGeometry?.dispose();
      return;
    } finally {
      for (const geometry of baked) geometry.dispose();
    }

    const first = sources[0].mesh;
    const parent = sources[0].parent;
    const merged = new T.Mesh(mergedGeometry!, first.material);
    merged.name = 'static-visual-batch';
    merged.userData.staticBatch = false; // never re-batch generated geometry
    merged.castShadow = first.castShadow;
    merged.receiveShadow = first.receiveShadow;
    merged.layers.mask = first.layers.mask;
    merged.renderOrder = first.renderOrder;
    merged.frustumCulled = first.frustumCulled;
    // Explicitly non-interactive decoration, do not introduce a replacement pick target.
    merged.raycast = () => {};
    parent.add(merged);
    for (const source of sources) source.mesh.removeFromParent();
    applied.push({ parent, sources, merged });
    stats.mergedMeshes += sources.length;
    stats.batchCount++;
    stats.drawCallsSaved += sources.length - 1;
  }

  for (const parentGroups of grouped.values()) {
    for (const candidates of parentGroups.values()) {
      let chunk: Candidate[] = [];
      let vertices = 0;
      for (const candidate of candidates) {
        if (vertices + candidate.vertices > maxVertices) {
          applyBatch(chunk);
          chunk = [];
          vertices = 0;
        }
        chunk.push(candidate);
        vertices += candidate.vertices;
      }
      applyBatch(chunk);
    }
  }

  let disposed = false;
  return {
    stats: Object.freeze({ ...stats }),
    dispose(): void {
      if (disposed) return;
      disposed = true;
      const restore = new Map<T.Object3D, Candidate[]>();
      for (const { parent, sources, merged } of applied) {
        merged.removeFromParent();
        merged.geometry.dispose();
        let items = restore.get(parent);
        if (!items) restore.set(parent, items = []);
        items.push(...sources);
      }
      for (const [parent, sources] of restore) {
        for (const source of sources.sort((a, b) => a.position - b.position)) {
          parent.add(source.mesh);
          const index = parent.children.indexOf(source.mesh);
          parent.children.splice(index, 1);
          parent.children.splice(Math.min(source.position, parent.children.length), 0, source.mesh);
        }
      }
      applied.length = 0;
      grouped.clear();
    },
  };
}

export const batchStaticMeshes = mergeStaticVisuals;
