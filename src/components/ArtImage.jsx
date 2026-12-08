import React, { useEffect, useState, forwardRef } from 'react';
import { variantUrl } from '../utils/imageVariants.js';

// <ArtImage src={artwork.image_url} variant="thumb" | "large" [progressive] />
//
// Shows the small resized copy when it exists. If it has not been generated
// yet (e.g. a brand-new upload), it quietly falls back to the original file,
// so the site never shows a broken image.
// Give it a key (e.g. the artwork id) when the same spot shows different images.
//
// progressive (for variant="large"): first shows the thumbnail, which is
// usually already in the browser from the thumbnail page, and swaps in the
// sharp large version the moment it has finished downloading.
const ArtImage = forwardRef(function ArtImage({ src, variant, progressive, ...imgProps }, ref) {
  const candidates = variant ? [variantUrl(src, variant), src] : [src];
  const thumb = progressive ? variantUrl(src, 'thumb') : null;

  const [step, setStep] = useState(0);
  // Already in the browser cache (e.g. preloaded)? Then skip the preview.
  const [sharpReady, setSharpReady] = useState(() => {
    if (!progressive) return true;
    const probe = new Image();
    probe.src = candidates[0];
    return probe.complete && probe.naturalWidth > 0;
  });

  const target = candidates[Math.min(step, candidates.length - 1)];

  // Download the sharp version in the background, then swap it in.
  useEffect(() => {
    if (sharpReady) return;
    let cancelled = false;
    const img = new Image();
    img.onload = () => !cancelled && setSharpReady(true);
    img.onerror = () => {
      if (cancelled) return;
      if (step < candidates.length - 1) setStep(step + 1);
      else setSharpReady(true);
    };
    img.src = target;
    return () => {
      cancelled = true;
    };
    // candidates is derived from src/variant, which target already reflects
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, sharpReady]);

  const current = sharpReady ? target : thumb;

  return (
    <img
      ref={ref}
      src={current}
      decoding="async"
      {...imgProps}
      className={`${imgProps.className || ''}${current === thumb ? ' is-preview' : ''}`}
      onError={(e) => {
        if (!sharpReady) {
          // thumbnail missing: just wait for the sharp version
          setSharpReady(true);
        } else if (step < candidates.length - 1 && candidates[step + 1] !== current) {
          setStep(step + 1);
        } else if (imgProps.onError) {
          imgProps.onError(e);
        }
      }}
    />
  );
});

export default ArtImage;
