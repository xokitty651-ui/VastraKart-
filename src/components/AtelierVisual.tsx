import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Scissors } from 'lucide-react';
import type { AtelierVariant } from '../types';
import { CATEGORY_EDITORIAL_IMAGES } from '../data/categoryMedia';

export const VARIANT_PHOTOS: Record<AtelierVariant, string> = {
  hero: '/images/hero-atelier.jpg',
  bridal: CATEGORY_EDITORIAL_IMAGES['Wedding Wear'],
  blouse: CATEGORY_EDITORIAL_IMAGES.Blouse,
  menswear: CATEGORY_EDITORIAL_IMAGES["Men's Wear"],
  kurti: CATEGORY_EDITORIAL_IMAGES['Ethnic Wear'],
  craft: CATEGORY_EDITORIAL_IMAGES['Custom Designs'],
  measurement: '/images/sewing-studio.jpg',
  own_fabric: CATEGORY_EDITORIAL_IMAGES['Own Fabric'],
};

interface MediaFrameProps {
  src?: string;
  alt: string;
  variant?: AtelierVariant;
  className?: string;
  priority?: boolean;
}

export function MediaFrame({
  src,
  alt,
  variant = 'craft',
  className = '',
  priority = false,
}: MediaFrameProps) {
  const { t } = useTranslation();
  const [errored, setErrored] = useState(false);
  const [loaded, setLoaded] = useState(false);

  // If src is explicitly passed as '' (e.g., shop without uploaded cover photo), render clean Atelier monogram card
  const hasExplicitEmptySrc = src === '';
  const resolvedSrc = src !== undefined ? src : VARIANT_PHOTOS[variant] || VARIANT_PHOTOS.craft;

  if (hasExplicitEmptySrc || !resolvedSrc || errored) {
    return (
      <div
        className={`relative overflow-hidden flex flex-col items-center justify-center bg-[var(--vk-beige)] text-[var(--vk-ink)] p-6 text-center ${className}`}
        aria-label={alt}
      >
        <div className="w-11 h-11 rounded-full bg-[var(--vk-surface)] border border-[var(--vk-gold)]/45 flex items-center justify-center mb-2.5">
          <Scissors className="w-5 h-5 text-[var(--vk-gold)]" />
        </div>
        <p className="font-serif text-base font-medium text-[var(--vk-ink)] line-clamp-1">{alt}</p>
        <p className="text-[11px] text-[var(--vk-muted)] mt-0.5">{t('shop.verifiedBoutique')}</p>
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-[var(--vk-beige)] ${className}`}>
      {!loaded && (
        <div className="absolute inset-0 vk-skeleton-bar" aria-hidden="true" />
      )}
      <img
        src={resolvedSrc}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        referrerPolicy="no-referrer"
        onLoad={() => setLoaded(true)}
        onError={() => setErrored(true)}
        className={`w-full h-full object-cover transition-opacity duration-300 ${
          loaded ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  );
}

interface AtelierVisualProps {
  variant?: AtelierVariant;
  src?: string;
  className?: string;
  label?: string;
  priority?: boolean;
}

export function AtelierVisual({
  variant = 'hero',
  src,
  className = '',
  label = 'VastraKart Fashion Atelier',
  priority = false,
}: AtelierVisualProps) {
  return (
    <MediaFrame
      src={src !== undefined ? src : VARIANT_PHOTOS[variant]}
      alt={label}
      variant={variant}
      className={className}
      priority={priority}
    />
  );
}
