import React, { useEffect, useState, forwardRef } from 'react';
import { variantUrl } from '../utils/imageVariants.js';

// <ArtImage src={artwork.image_url} variant="thumb" | "large" />
//
// Shows the small resized copy when it exists. If it has not been generated
// yet (e.g. a brand-new upload), it quietly falls back to the original file,
// so the site never shows a broken image.
const ArtImage = forwardRef(function ArtImage({ src, variant, ...imgProps }, ref) {
  const candidates = variant ? [variantUrl(src, variant), src] : [src];
  const [step, setStep] = useState(0);

  useEffect(() => setStep(0), [src, variant]);

  const current = candidates[Math.min(step, candidates.length - 1)];

  return (
    <img
      ref={ref}
      src={current}
      decoding="async"
      {...imgProps}
      onError={(e) => {
        if (step < candidates.length - 1 && candidates[step + 1] !== current) {
          setStep(step + 1);
        } else if (imgProps.onError) {
          imgProps.onError(e);
        }
      }}
    />
  );
});

export default ArtImage;
