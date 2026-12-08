// Creates the "thumb" and "large" versions of every artwork image.
//
// It reads every row of the `artworks` table, downloads the original file from
// Supabase Storage, and uploads two smaller WebP copies next to it under
// "_sized/". Originals are never changed or deleted. Images that already have
// both copies are skipped, so it is safe to run again and again.
//
// Needs two environment variables (set as GitHub secrets for the workflow):
//   SUPABASE_URL               – e.g. https://xxxx.supabase.co
//   SUPABASE_SERVICE_ROLE_KEY  – the secret "service_role" key (can upload files)
//
// Options:
//   --force    regenerate everything, even copies that already exist
//   --dry-run  only print what would happen
//   --local <in> <out>  test mode: resize files in a folder, no Supabase at all

import sharp from 'sharp';
import fs from 'node:fs/promises';
import path from 'node:path';
import { VARIANTS, parseStorageUrl, variantPath } from '../src/utils/imageVariants.js';

const args = process.argv.slice(2);
const FORCE = args.includes('--force');
const DRY_RUN = args.includes('--dry-run');
const ONE_YEAR = '31536000';

// Animated GIFs can be very large; their detail version is capped a bit lower.
const ANIMATED_LONG_EDGE = 1600;

sharp.cache(false);

export async function makeVariants(buffer) {
  const meta = await sharp(buffer, { animated: true }).metadata();
  const animated = (meta.pages || 1) > 1;

  // THUMB: always a still image (first frame), 800px wide, never enlarged.
  const thumb = await sharp(buffer, { animated: false })
    .rotate() // respect the camera's orientation flag
    .resize({ width: VARIANTS.thumb.width, withoutEnlargement: true })
    .webp({ quality: VARIANTS.thumb.quality, effort: 5 })
    .toBuffer();

  // LARGE: longest side 2400px (1600 for animations), high quality.
  const edge = animated ? ANIMATED_LONG_EDGE : VARIANTS.large.longEdge;
  const large = await sharp(buffer, { animated })
    .rotate()
    .resize({ width: edge, height: edge, fit: 'inside', withoutEnlargement: true })
    .webp({
      quality: VARIANTS.large.quality,
      effort: animated ? 4 : 5,
      smartSubsample: true,
    })
    .toBuffer();

  // If the original is already a small, efficient file (e.g. a WebP you
  // exported yourself), re-encoding would only make it bigger or softer.
  // In that case the "large" copy is simply the original, byte for byte.
  const longEdge = Math.max(meta.width, meta.pageHeight || meta.height);
  const keepOriginal =
    ['webp', 'jpeg', 'avif', 'heif'].includes(meta.format) &&
    longEdge <= edge &&
    buffer.length <= large.length;
  const largeType = keepOriginal ? `image/${meta.format === 'heif' ? 'avif' : meta.format}` : 'image/webp';

  return {
    thumb,
    large: keepOriginal ? buffer : large,
    largeType,
    meta: { width: meta.width, height: meta.pageHeight || meta.height, animated, keptOriginal: keepOriginal },
  };
}

const mb = (n) => (n / 1e6).toFixed(2) + 'MB';

async function runLocal(inDir, outDir) {
  await fs.mkdir(outDir, { recursive: true });
  for (const name of await fs.readdir(inDir)) {
    if (!/\.(png|jpe?g|webp|avif|gif|tiff?)$/i.test(name)) continue;
    const buf = await fs.readFile(path.join(inDir, name));
    const { thumb, large, meta } = await makeVariants(buf);
    const base = name.replace(/\.[^.]+$/, '');
    await fs.writeFile(path.join(outDir, `${base}.thumb.webp`), thumb);
    await fs.writeFile(path.join(outDir, `${base}.large.webp`), large);
    console.log(`${name} (${meta.width}x${meta.height}${meta.animated ? ', animated' : ''}): original ${mb(buf.length)} → large ${mb(large.length)}, thumb ${mb(thumb.length)}`);
  }
}

async function runSupabase() {
  const { createClient } = await import('@supabase/supabase-js');
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.');
    process.exit(1);
  }
  const supabase = createClient(url, key, { auth: { persistSession: false } });

  const { data: artworks, error } = await supabase.from('artworks').select('id, image_url');
  if (error) throw error;

  const seen = new Set();
  let done = 0, skipped = 0, failed = 0, before = 0, after = 0;

  for (const art of artworks) {
    const parsed = parseStorageUrl(art.image_url);
    if (!parsed) {
      console.log(`- skip (not in Supabase Storage): ${art.image_url}`);
      continue;
    }
    const id = `${parsed.bucket}/${parsed.path}`;
    if (seen.has(id)) continue;
    seen.add(id);

    const thumbPath = variantPath(parsed.path, 'thumb');
    const largePath = variantPath(parsed.path, 'large');
    const bucket = supabase.storage.from(parsed.bucket);

    try {
      if (!FORCE) {
        const exists = async (p) => {
          const dir = p.slice(0, p.lastIndexOf('/'));
          const file = p.slice(p.lastIndexOf('/') + 1);
          const { data } = await bucket.list(dir, { search: file, limit: 100 });
          return (data || []).some((f) => f.name === file);
        };
        if ((await exists(thumbPath)) && (await exists(largePath))) {
          skipped++;
          continue;
        }
      }

      const { data: blob, error: dlErr } = await bucket.download(parsed.path);
      if (dlErr) throw dlErr;
      const buf = Buffer.from(await blob.arrayBuffer());
      const { thumb, large, largeType, meta } = await makeVariants(buf);

      console.log(`✓ ${id} (${meta.width}x${meta.height}${meta.animated ? ', animated' : ''}${meta.keptOriginal ? ', already optimised' : ''}): ${mb(buf.length)} → large ${mb(large.length)}, thumb ${mb(thumb.length)}`);
      before += buf.length;
      after += large.length;

      if (!DRY_RUN) {
        for (const [p, body, type] of [[thumbPath, thumb, 'image/webp'], [largePath, large, largeType]]) {
          const { error: upErr } = await bucket.upload(p, body, {
            contentType: type,
            cacheControl: ONE_YEAR,
            upsert: true,
          });
          if (upErr) throw upErr;
        }
      }
      done++;
    } catch (e) {
      failed++;
      console.error(`✗ ${id}: ${e.message || e}`);
    }
  }

  console.log(`\nDone. Converted ${done}, already done ${skipped}, failed ${failed}.`);
  if (done) console.log(`Detail images: ${mb(before)} originals → ${mb(after)} resized.`);
  if (DRY_RUN) console.log('(dry run: nothing was uploaded)');
  if (failed) process.exit(1);
}

const localIdx = args.indexOf('--local');
if (localIdx !== -1) {
  await runLocal(args[localIdx + 1], args[localIdx + 2]);
} else {
  await runSupabase();
}
