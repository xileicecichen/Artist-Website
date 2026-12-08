// Every artwork image has three versions in Supabase Storage:
//
//   original  – the file you uploaded, never changed (kept as the archive copy)
//   large     – for the detail page: longest side 2400px, WebP, quality 90
//   thumb     – for thumbnail grids: 800px wide, WebP, quality 80
//
// The resized copies live in the SAME bucket as the original, under "_sized/":
//   portfolio-images/tea for absent/foo.png
//   portfolio-images/_sized/large/tea for absent/foo.webp
//   portfolio-images/_sized/thumb/tea for absent/foo.webp
//
// Because the names are predictable, the database only needs the original
// image_url. scripts/resize-images.mjs (and later the admin dashboard) creates
// the resized copies with exactly these names.

export const VARIANTS = {
  thumb: { width: 800, quality: 80 },
  large: { longEdge: 2400, quality: 90 },
};

export const SIZED_PREFIX = '_sized';

const PUBLIC_MARKER = '/storage/v1/object/public/';

// Split a Supabase public URL into { base, bucket, path } (path is decoded).
export function parseStorageUrl(url) {
  if (!url) return null;
  const i = url.indexOf(PUBLIC_MARKER);
  if (i === -1) return null;
  const base = url.slice(0, i);
  const rest = url.slice(i + PUBLIC_MARKER.length).split('?')[0];
  const slash = rest.indexOf('/');
  if (slash === -1) return null;
  return {
    base,
    bucket: rest.slice(0, slash),
    path: decodeURIComponent(rest.slice(slash + 1)),
  };
}

// Storage path of a resized version, e.g. "_sized/thumb/tea for absent/foo.webp"
export function variantPath(originalPath, variant) {
  const withoutExt = originalPath.replace(/\.[^./]+$/, '');
  return `${SIZED_PREFIX}/${variant}/${withoutExt}.webp`;
}

const encodePath = (p) => p.split('/').map(encodeURIComponent).join('/');

// Public URL of a resized version. Falls back to the original URL for images
// that are not in Supabase Storage.
export function variantUrl(originalUrl, variant) {
  const parsed = parseStorageUrl(originalUrl);
  if (!parsed) return originalUrl;
  return `${parsed.base}${PUBLIC_MARKER}${parsed.bucket}/${encodePath(
    variantPath(parsed.path, variant)
  )}`;
}
