import * as T from 'three';

const families = {
  aLime: 'plaster',
  aStone: 'stone',
  aEave: 'wood',
  aTimber: 'wood',
  concrete: 'concrete',
  asphalt: 'asphalt',
  aFrame: 'metal',
} as const;
type Family = typeof families[keyof typeof families];
type Channel = 'albedo-low' | 'albedo' | 'normal' | 'roughness' | 'ao';
const fullChannels: readonly Channel[] = ['albedo', 'normal', 'roughness', 'ao'];

type Entry = {
  state: 'pending' | 'ready' | 'failed';
  texture: T.Texture | null;
  done: Promise<void>;
  resolve: () => void;
};
type Maps = {
  map: T.Texture | null;
  normalMap: T.Texture | null;
  roughnessMap: T.Texture | null;
  aoMap: T.Texture | null;
  aoMapIntensity: number;
};
type Binding = { material: T.MeshStandardMaterial; family: Family; baseline: Maps };

/**
 * Estate-only PBR controller. Geometry already supplies tile-normalized UV0
 * in physical units, so a single texture per family/channel is shared across
 * aliases without per-piece clones. Low needs one diffuse lookup; full quality
 * loads the other maps only on demand. The authored material colors, scalar
 * roughness and wetness controls are not changed here.
 */
export function createEstatePbr(loader: T.TextureLoader | null, anisotropy: number) {
  const entries = new Map<string, Entry>();
  const bindings = new Map<T.MeshStandardMaterial, Binding>();
  const owned = new Set<T.Texture>();
  const released = new WeakSet<T.Texture>();
  let low = true;
  let disposed = false;

  const entryKey = (family: Family, channel: Channel) => family + '-' + channel;

  function release(texture: T.Texture): void {
    if (released.has(texture)) return;
    released.add(texture);
    texture.dispose();
  }

  function remember(texture: T.Texture, family: Family, channel: Channel): void {
    if (disposed) {
      release(texture);
      return;
    }
    if (owned.has(texture)) return;
    owned.add(texture);
    texture.name = 'Dharmawangsa/estate-realism/' + entryKey(family, channel);
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.colorSpace = channel === 'albedo' || channel === 'albedo-low'
      ? T.SRGBColorSpace : T.NoColorSpace;
    texture.channel = 0; // AO, too: estate geometry explicitly supplies UV0.
    texture.anisotropy = channel === 'roughness' || channel === 'ao'
      ? 1 : channel === 'albedo-low' ? Math.min(2, anisotropy) : anisotropy;
  }

  function readyTexture(family: Family, channel: Channel): T.Texture | null {
    const entry = entries.get(entryKey(family, channel));
    return entry?.state === 'ready' ? entry.texture : null;
  }

  function install(material: T.MeshStandardMaterial, maps: Maps): void {
    if (material.map !== maps.map || material.normalMap !== maps.normalMap ||
      material.roughnessMap !== maps.roughnessMap || material.aoMap !== maps.aoMap) {
      material.map = maps.map;
      material.normalMap = maps.normalMap;
      material.roughnessMap = maps.roughnessMap;
      material.aoMap = maps.aoMap;
      material.needsUpdate = true;
    }
    material.aoMapIntensity = maps.aoMapIntensity;
  }

  function refresh(binding: Binding): void {
    if (disposed) return;
    const { material, family, baseline } = binding;
    const lowAlbedo = readyTexture(family, 'albedo-low');
    const ao = low ? null : readyTexture(family, 'ao');
    install(material, {
      map: (low ? lowAlbedo : readyTexture(family, 'albedo') ?? lowAlbedo) ?? baseline.map,
      normalMap: low ? null : readyTexture(family, 'normal'),
      roughnessMap: low ? null : readyTexture(family, 'roughness'),
      aoMap: ao,
      aoMapIntensity: ao ? 0.55 : baseline.aoMapIntensity,
    });
  }

  function request(family: Family, channel: Channel): void {
    const key = entryKey(family, channel);
    if (disposed || !loader || entries.has(key)) return;
    let resolve!: () => void;
    const done = new Promise<void>(complete => { resolve = complete; });
    const entry: Entry = { state: 'pending', texture: null, done, resolve };
    entries.set(key, entry);

    function finish(state: 'ready' | 'failed', texture?: T.Texture): void {
      if (texture) remember(texture, family, channel);
      // A late browser decode must never reconnect a disposed or superseded map.
      if (disposed || entry.state !== 'pending') return;
      entry.state = state;
      entry.texture = state === 'ready' && texture ? texture : null;
      entry.resolve();
      if (state === 'failed') console.warn('Peta bahan tidak terbaca: estate-realism/' + key);
      for (const binding of bindings.values()) {
        if (binding.family === family) refresh(binding);
      }
    }

    try {
      const texture = loader.load('./assets/materials/estate-realism/' + key + '.png',
        texture => finish('ready', texture), undefined, () => finish('failed'));
      // TextureLoader returns before image decode. Configure and own this texture
      // immediately even when the callback arrives after disposal.
      remember(texture, family, channel);
    } catch {
      finish('failed');
    }
  }

  return {
    bind(material: T.MeshStandardMaterial, key: string): boolean {
      if (disposed || !loader || !Object.prototype.hasOwnProperty.call(families, key)) return false;
      const family = families[key as keyof typeof families];
      if (!bindings.has(material)) {
        bindings.set(material, {
          material, family,
          baseline: {
            map: material.map, normalMap: material.normalMap, roughnessMap: material.roughnessMap,
            aoMap: material.aoMap, aoMapIntensity: material.aoMapIntensity,
          },
        });
      }
      const binding = bindings.get(material)!;
      if (binding.family !== family) return false;
      request(family, 'albedo-low');
      if (!low) for (const channel of fullChannels) request(family, channel);
      refresh(binding);
      return true;
    },
    setLow(value: boolean): void {
      if (disposed || low === value) return;
      low = value;
      for (const binding of bindings.values()) {
        if (!low) for (const channel of fullChannels) request(binding.family, channel);
        refresh(binding);
      }
    },
    ready(): Promise<void> {
      // Startup awaits only diffuse fallbacks, not optional full-quality maps.
      return Promise.all([...entries.entries()]
        .filter(([key]) => key.endsWith('-albedo-low'))
        .map(([, entry]) => entry.done)).then(() => {});
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      for (const binding of bindings.values()) install(binding.material, binding.baseline);
      bindings.clear();
      for (const entry of entries.values()) entry.resolve();
      entries.clear();
      for (const texture of owned) release(texture);
      owned.clear();
    },
  };
}
