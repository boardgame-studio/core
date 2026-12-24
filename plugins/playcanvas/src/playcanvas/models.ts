import * as pc from 'playcanvas';
import type { Stage } from './stage.js';

export interface Model {
  /** The names of its animations. */
  readonly clips: readonly string[];
  /** A copy that stands on its own. All copies share their meshes. */
  readonly create: (options?: {
    readonly material?: pc.Material;
    /** The animation that runs, over and over. */
    readonly clip?: string;
    /** Where it begins, from 0 to 1, so that a herd does not move as one. */
    readonly phase?: number;
  }) => pc.Entity;
}

/** Loads a GLB file, such as an asset of a game by its address in `host.assets`. */
export function loadModel(stage: Stage, url: string): Promise<Model> {
  const { app } = stage;
  return new Promise((resolve, reject) => {
    // An address without an ending, such as a blob, is a GLB too.
    const asset = new pc.Asset(url, 'container', { url, filename: 'model.glb' });
    asset.once('error', (message: unknown) => {
      reject(new Error(`The model ${url} does not load: ${String(message)}`));
    });
    asset.once('load', () => {
      const container = asset.resource as pc.ContainerResource & {
        readonly animations: readonly pc.Asset[];
      };
      const tracks = new Map(
        container.animations.flatMap(({ resource }) => {
          const track = resource as pc.AnimTrack | null;
          return track ? [[track.name, track] as const] : [];
        }),
      );
      resolve({
        clips: [...tracks.keys()],
        create({ material, clip, phase = 0 } = {}) {
          const entity = container.instantiateRenderEntity({ castShadows: true });
          if (material) {
            for (const render of entity.findComponents('render')) {
              for (const instance of render.meshInstances) instance.material = material;
            }
          }
          const track = clip === undefined ? undefined : tracks.get(clip);
          if (track) {
            entity.addComponent('anim', { activate: true, speed: 1 });
            const layer = entity.anim;
            layer?.assignAnimation('Clip', track, undefined, 1, true);
            const base = layer?.baseLayer;
            if (base) base.activeStateCurrentTime = phase * track.duration;
          }
          return entity;
        },
      });
    });
    app.assets.add(asset);
    app.assets.load(asset);
  });
}
