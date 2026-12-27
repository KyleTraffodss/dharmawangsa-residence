import type { Camera, MeshStandardMaterial } from 'three';
import type { GraphicsOverrides, Quality } from '../../contract.ts';

export type GreenLodOverride = GraphicsOverrides['lodDistance'];
export interface EstateGreenLayer {
  update(camera: Camera, quality: Quality, time: number, wind: number, lodDistance?: GreenLodOverride): void;
  dispose(): void;
}

/** Radius in metres before adding a sector's bound. High/Ultra are full detail
 * unless Custom explicitly selects a finite LOD distance; off is always full. */
export function resolveGreenLod(quality: Quality, lodDistance?: GreenLodOverride): number {
  if (lodDistance === 'off' || (lodDistance === undefined && (quality === 'high' || quality === 'ultra'))) return Infinity;
  const base = quality === 'medium' ? 36 : quality === 'high' ? 52 : quality === 'ultra' ? 65 : 22;
  return base * (lodDistance === 'near' ? .7 : lodDistance === 'far' ? 1.5 : 1);
}

/** Leaf-only local geometry sway. Phase comes from per-instance translation.
 * Static bounds should include amplitude times maximum instance scale. */
export function createGreenWind(material: MeshStandardMaterial, amplitude: number, frequency = 1) {
  const timeUniform = { value: 0 };
  const windUniform = { value: .35 };
  const amplitudeUniform = { value: Math.max(0, amplitude) };
  const frequencyUniform = { value: Math.max(0, frequency) };
  material.onBeforeCompile = shader => {
    shader.uniforms.uEstateGreenTime = timeUniform;
    shader.uniforms.uEstateGreenWind = windUniform;
    shader.uniforms.uEstateGreenAmplitude = amplitudeUniform;
    shader.uniforms.uEstateGreenFrequency = frequencyUniform;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `
#include <common>
uniform float uEstateGreenTime;
uniform float uEstateGreenWind;
uniform float uEstateGreenAmplitude;
uniform float uEstateGreenFrequency;
`).replace('#include <begin_vertex>', `
#include <begin_vertex>
vec2 estateGreenAnchor = modelMatrix[3].xz;
#ifdef USE_INSTANCING
  estateGreenAnchor += instanceMatrix[3].xz;
#endif
float estateGreenPhase = dot(estateGreenAnchor, vec2(0.371, 0.619));
float estateGreenT = uEstateGreenTime * uEstateGreenFrequency;
float estateGreenWeight = 0.15 + 0.85 * smoothstep(-0.3, 1.0, position.y);
float estateGreenScale = uEstateGreenWind * uEstateGreenAmplitude * estateGreenWeight;
transformed.x += estateGreenScale * (0.56 * sin(estateGreenT + estateGreenPhase) + 0.20 * sin(estateGreenT * 1.73 + estateGreenPhase * 1.31));
transformed.z += estateGreenScale * 0.42 * sin(estateGreenT * 0.81 + estateGreenPhase + 1.7);
`);
  };
  material.customProgramCacheKey = () => 'estate-green-wind-v1';
  return {
    update(time: number, wind: number): void {
      timeUniform.value = Number.isFinite(time) ? time : 0;
      windUniform.value = Number.isFinite(wind) ? Math.max(0, Math.min(1, wind)) : .35;
    },
  };
}
