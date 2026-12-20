import { ImageSource, Texture } from 'pixi.js';
import { getAssetKind, isSvg } from './asset-kind.js';

export interface AssetOptions {
  /** Called when an asset cannot be loaded, or when the renderer asks for one that is missing. */
  readonly onError: (error: Error) => void;
  readonly onProgress?: (loaded: number, total: number) => void;
}

/** The images and fonts of a renderer by their asset ID. */
export interface Assets {
  /** The image, or `null` when it is missing. A missing asset is reported once. */
  readonly getTexture: (id: string) => Texture | null;
  /** The family of a font for Pixi's texts, or `null` when it is missing. */
  readonly getFontFamily: (id: string) => string | null;
  /** Releases the images and fonts. */
  readonly destroy: () => void;
}

/**
 * Loads the images and fonts of a game, as the host gives their addresses by asset ID. It does not
 * fail, because a broken asset must not stop the game: `onError` hears about it instead.
 */
export async function loadAssets(
  urls: Readonly<Record<string, string>>,
  options: AssetOptions,
): Promise<Assets> {
  const store = new AssetStore(urls, options);
  await store.load();
  return {
    getTexture: (id) => store.getTexture(id),
    getFontFamily: (id) => store.getFontFamily(id),
    destroy: () => {
      store.destroy();
    },
  };
}

/** SVG files are drawn at least this large, so that they stay sharp when the player zooms in. */
const MIN_SVG_SIZE = 512;

let stores = 0;

/** The images and fonts of one renderer. Nothing is shared, so all of it can be released. */
class AssetStore {
  readonly #urls: Readonly<Record<string, string>>;
  readonly #options: AssetOptions;
  readonly #textures = new Map<string, Texture>();
  readonly #fonts = new Map<string, FontFace>();
  readonly #missing = new Set<string>();
  readonly #key = `game-${++stores}`;
  readonly #stopped = Promise.withResolvers<undefined>();
  #isDestroyed = false;

  constructor(urls: Readonly<Record<string, string>>, options: AssetOptions) {
    this.#urls = urls;
    this.#options = options;
  }

  /** Loads everything. It does not fail, because a broken asset must not stop the game. */
  async load(): Promise<void> {
    const { onProgress, onError } = this.#options;
    const assets = Object.entries(this.#urls).flatMap(([id, url]) => {
      const kind = getAssetKind(url);
      return kind ? [{ id, url, kind }] : [];
    });
    let loaded = 0;
    onProgress?.(loaded, assets.length);
    const all = assets.map(async ({ id, url, kind }) => {
      try {
        await (kind === 'image' ? this.#loadImage(id, url) : this.#loadFont(id, url));
      } catch (cause) {
        if (this.#isDestroyed) return;
        this.#missing.add(id);
        onError(new Error(`The asset "${id}" cannot be loaded.`, { cause }));
      }
      if (!this.#isDestroyed) onProgress?.(++loaded, assets.length);
    });
    await Promise.race([Promise.all(all), this.#stopped.promise]);
  }

  getTexture(id: string): Texture | null {
    const texture = this.#textures.get(id);
    if (!texture) this.#reportMissing(id, 'image');
    return texture ?? null;
  }

  /** Returns `null` when the font is missing. */
  getFontFamily(id: string): string | null {
    const font = this.#fonts.get(id);
    if (!font) this.#reportMissing(id, 'font');
    return font ? this.#getFamily(id) : null;
  }

  destroy(): void {
    this.#isDestroyed = true;
    this.#stopped.resolve(undefined);
    for (const texture of this.#textures.values()) texture.destroy(true);
    for (const font of this.#fonts.values()) document.fonts.delete(font);
    this.#textures.clear();
    this.#fonts.clear();
  }

  async #loadImage(id: string, url: string): Promise<void> {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.src = url;
    await image.decode();
    if (this.#isDestroyed) return;
    const resource = isSvg(url) ? enlarge(image) : image;
    const source = new ImageSource({ resource, autoGenerateMipmaps: true });
    this.#textures.set(id, new Texture({ source }));
  }

  async #loadFont(id: string, url: string): Promise<void> {
    const font = new FontFace(this.#getFamily(id), `url(${JSON.stringify(url)})`);
    await font.load();
    if (this.#isDestroyed) return;
    document.fonts.add(font);
    this.#fonts.set(id, font);
  }

  /** Two games can have different fonts with the same ID. */
  #getFamily(id: string): string {
    return `${this.#key}-${id.replace(/[^\w-]/g, '-')}`;
  }

  #reportMissing(id: string, kind: string): void {
    if (this.#missing.has(id) || this.#isDestroyed) return;
    this.#missing.add(id);
    this.#options.onError(new Error(`The game has no ${kind} with the asset ID "${id}".`));
  }
}

function enlarge(image: HTMLImageElement): HTMLCanvasElement {
  // Some browsers report no size when the file does not contain one.
  const width = image.naturalWidth || MIN_SVG_SIZE;
  const height = image.naturalHeight || MIN_SVG_SIZE;
  const scale = Math.max(1, MIN_SVG_SIZE / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}
