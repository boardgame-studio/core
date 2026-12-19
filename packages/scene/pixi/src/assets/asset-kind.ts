export type AssetKind = 'image' | 'font';

/** Recognizes a file by its ending, or by its type when the content is in the address. */
export function getAssetKind(url: string): AssetKind | null {
  const type = /^data:(image|font)\//.exec(url)?.[1];
  if (type === 'image' || type === 'font') return type;
  const path = url.replace(/[?#].*$/, '');
  if (/\.(?:avif|gif|jpe?g|png|svg|webp)$/i.test(path)) return 'image';
  if (/\.(?:otf|ttf|woff2?)$/i.test(path)) return 'font';
  return null;
}

export function isSvg(url: string): boolean {
  return /^data:image\/svg\+xml|\.svg(?:[?#]|$)/i.test(url);
}
