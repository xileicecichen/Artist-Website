// Uploading an artwork image from the admin dashboard.
//
// 1. The ORIGINAL file is uploaded exactly as it is (never re-compressed).
// 2. The browser makes the two smaller copies, with the same sizes and names
//    as scripts/resize-images.mjs:
//      _sized/thumb/<path>.webp   800px wide, quality 80
//      _sized/large/<path>.webp   longest side 2400px, quality 90
// If anything goes wrong with the copies, the site still works (it falls back
// to the original), and the nightly "Resize Artwork Images" job fills the gap.
// Animated GIFs only get a thumbnail here; the nightly job makes their
// animated detail version.

import { supabase } from '../supabaseClient';
import { VARIANTS, variantPath } from '../utils/imageVariants.js';

const ONE_YEAR = '31536000';

export function bucketForProject(project) {
  if (project?.path === 'event-photos') return 'event-photos';
  if (project?.path === 'graduation-photos') return 'graduation-photos';
  return 'portfolio-images';
}

// "My Work (final).PNG" -> "my-work-final.png" (Storage dislikes some characters)
function safeFileName(name) {
  const dot = name.lastIndexOf('.');
  const base = (dot > 0 ? name.slice(0, dot) : name)
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/[\s_]+/g, '-')
    .toLowerCase()
    .slice(0, 60) || 'image';
  const ext = dot > 0 ? name.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, '') : 'jpg';
  return `${base}.${ext}`;
}

async function loadBitmap(file) {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    // older browsers: go through an <img>
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

// High-quality shrink: halve step by step, then the final exact size.
function drawResized(source, width, height) {
  let cur = source;
  let cw = source.width;
  let ch = source.height;
  while (cw / 2 >= width && ch / 2 >= height) {
    const c = document.createElement('canvas');
    c.width = Math.round(cw / 2);
    c.height = Math.round(ch / 2);
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(cur, 0, 0, c.width, c.height);
    cur = c;
    cw = c.width;
    ch = c.height;
  }
  const out = document.createElement('canvas');
  out.width = width;
  out.height = height;
  const ctx = out.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(cur, 0, 0, width, height);
  return out;
}

function toBlob(canvas, type, quality) {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

// WebP if the browser can make it (Chrome, Edge, Firefox, new Safari),
// otherwise a high-quality JPEG (still displays fine under the .webp name).
async function encode(canvas, quality) {
  const webp = await toBlob(canvas, 'image/webp', quality);
  if (webp && webp.type === 'image/webp') return webp;
  return toBlob(canvas, 'image/jpeg', Math.min(0.95, quality + 0.02));
}

function fit(w, h, maxW, maxH) {
  const scale = Math.min(1, maxW / w, maxH / h);
  return [Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale))];
}

export async function makeVariants(file) {
  const bmp = await loadBitmap(file);
  const w = bmp.width;
  const h = bmp.height;

  const [tw, th] = fit(w, h, VARIANTS.thumb.width, Infinity);
  const thumb = await encode(drawResized(bmp, tw, th), VARIANTS.thumb.quality / 100);

  const isGif = file.type === 'image/gif';
  let large = null;
  if (!isGif) {
    const edge = VARIANTS.large.longEdge;
    const [lw, lh] = fit(w, h, edge, edge);
    const encoded = await encode(drawResized(bmp, lw, lh), VARIANTS.large.quality / 100);
    // An already small, efficient file (e.g. your own WebP/JPEG export) is
    // used as-is rather than re-compressed.
    const efficient = ['image/webp', 'image/jpeg', 'image/avif'].includes(file.type);
    large = efficient && Math.max(w, h) <= edge && file.size <= encoded.size ? file : encoded;
  }
  if (bmp.close) bmp.close();
  return { thumb, large, width: w, height: h };
}

async function put(bucket, path, body, upsert) {
  const { error } = await supabase.storage.from(bucket).upload(path, body, {
    contentType: body.type || 'application/octet-stream',
    cacheControl: ONE_YEAR,
    upsert,
  });
  if (error) throw error;
}

// Uploads the original + both copies. Returns the public URL of the original
// (that is what goes into artworks.image_url). onStep(text) reports progress.
export async function uploadArtworkImage(file, project, onStep = () => {}) {
  if (!file.type.startsWith('image/')) throw new Error('这不是图片文件');
  const bucket = bucketForProject(project);
  const folder = bucket === 'portfolio-images' ? `${project.path}/` : '';
  const stamp = Date.now().toString(36);
  const path = `${folder}${stamp}-${safeFileName(file.name)}`;

  onStep('上传原图…');
  await put(bucket, path, file, false);

  try {
    onStep('生成缩略图和详情图…');
    const { thumb, large } = await makeVariants(file);
    onStep('上传缩略图和详情图…');
    await put(bucket, variantPath(path, 'thumb'), thumb, true);
    if (large) await put(bucket, variantPath(path, 'large'), large, true);
  } catch (e) {
    // the original is safely uploaded; the nightly job will make the copies
    console.warn('Could not make resized copies now:', e);
    onStep('原图已上传（小图稍后由每晚的任务自动补上）');
  }

  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}
