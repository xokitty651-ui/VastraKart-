import React, { useId } from 'react';

export interface VastraKartLogoProps {
  /** 'header' = single-row compact top-bar lockup; 'full' = editorial footer/auth lockup; 'mark' = icon emblem only */
  variant?: 'header' | 'full' | 'mark';
  /** 'auto' adapts to theme light/dark; 'dark' locks light-beige inks onto permanently dark surfaces */
  surface?: 'auto' | 'dark';
  size?: 'sm' | 'md' | 'lg';
  label?: string;
  subtitle?: string;
  className?: string;
}

/**
 * VastraKart Bespoke V-Monogram Logo
 * Minimal mocha & warm beige palette featuring a defined sculptural 'V'
 * where the left serif arm meets a precision tailoring needle & flowing silk thread.
 */
export function VastraKartLogo({
  variant = 'header',
  surface = 'auto',
  size = 'md',
  label = 'VastraKart',
  subtitle,
  className = '',
}: VastraKartLogoProps) {
  const uid = useId().replace(/:/g, '');
  const medalGradId = `vk-medal-${uid}`;
  const threadGradId = `vk-thread-${uid}`;

  const iconDimension =
    variant === 'full'
      ? size === 'sm'
        ? 38
        : size === 'lg'
        ? 48
        : 44
      : variant === 'mark'
      ? size === 'sm'
        ? 28
        : size === 'lg'
        ? 44
        : 36
      : size === 'sm'
      ? 30
      : 36;

  const isForcedDark = surface === 'dark';

  return (
    <span
      className={`inline-flex items-center ${
        variant === 'full' ? 'gap-3.5' : 'gap-1.5 sm:gap-2.5'
      } select-none whitespace-nowrap shrink-0 ${className}`}
    >
      {/* Defined 'V' Monogram Emblem (Mocha, Beige & Needle-Thread Couture) */}
      <svg
        width={iconDimension}
        height={iconDimension}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className={`shrink-0 transition-transform duration-300 ${
          variant === 'header' && size === 'md' ? 'w-[26px] h-[26px] sm:w-[32px] sm:h-[32px] xl:w-[36px] xl:h-[36px]' : ''
        }`}
      >
        <defs>
          <linearGradient id={medalGradId} x1="6" y1="6" x2="42" y2="42" gradientUnits="userSpaceOnUse">
            <stop
              offset="0%"
              className={
                isForcedDark
                  ? '[stop-color:#2D211A]'
                  : '[stop-color:#FAF5EE] dark:[stop-color:#2A2019]'
              }
            />
            <stop
              offset="100%"
              className={
                isForcedDark
                  ? '[stop-color:#1E1612]'
                  : '[stop-color:#EBDEC9] dark:[stop-color:#1B1410]'
              }
            />
          </linearGradient>
          <linearGradient id={threadGradId} x1="12" y1="14" x2="38" y2="35" gradientUnits="userSpaceOnUse">
            <stop
              offset="0%"
              className={
                isForcedDark
                  ? '[stop-color:#E5C69A]'
                  : '[stop-color:#B08456] dark:[stop-color:#E3C293]'
              }
            />
            <stop
              offset="100%"
              className={
                isForcedDark
                  ? '[stop-color:#C69A63]'
                  : '[stop-color:#7A5238] dark:[stop-color:#C69A63]'
              }
            />
          </linearGradient>
        </defs>

        {/* Warm Beige / Smoked Mocha Couture Seal */}
        <circle
          cx="24"
          cy="24"
          r="21.75"
          fill={`url(#${medalGradId})`}
          className={
            isForcedDark
              ? 'stroke-[#D8BA92]/40'
              : 'stroke-[#6B4A35]/32 dark:stroke-[#D8BA92]/35'
          }
          strokeWidth="1.25"
        />

        {/* Delicate Inner Basting Stitch Ring */}
        <circle
          cx="24"
          cy="24"
          r="18.5"
          className={
            isForcedDark
              ? 'stroke-[#D8BA92]/28'
              : 'stroke-[#9E7856]/32 dark:stroke-[#D8BA92]/26'
          }
          strokeWidth="0.75"
          strokeDasharray="1.6 2.2"
        />

        {/* Left Sculpted Serif Arm of the 'V' */}
        <path
          d="M12.8 14.2 H18.2 M15.4 14.2 L24 35.4"
          className={
            isForcedDark
              ? 'stroke-[#F4EAE0]'
              : 'stroke-[#3F2A1D] dark:stroke-[#F3E9DD]'
          }
          strokeWidth="2.65"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Flowing Champagne-Mocha Silk Thread Through Needle Eye */}
        <path
          d="M33.6 15.2 C38.8 11.4, 39.2 19.6, 33.4 23.6 C27.2 27.8, 17.6 25.8, 13.8 29.8 C11.4 32.3, 14.8 35.8, 20.6 34.8"
          stroke={`url(#${threadGradId})`}
          strokeWidth="1.55"
          strokeLinecap="round"
          fill="none"
        />

        {/* Right Arm of the 'V' Crafted as Precision Tailoring Needle */}
        <path
          d="M24 35.4 L34.6 13.2"
          className={
            isForcedDark
              ? 'stroke-[#F4EAE0]'
              : 'stroke-[#3F2A1D] dark:stroke-[#F3E9DD]'
          }
          strokeWidth="2.15"
          strokeLinecap="round"
        />

        {/* Hollowed Needle Eye Near Top Right Tip of V */}
        <ellipse
          cx="32.7"
          cy="17.1"
          rx="1.15"
          ry="2.55"
          transform="rotate(25.5 32.7 17.1)"
          className={
            isForcedDark
              ? 'fill-[#241B16] stroke-[#F4EAE0]'
              : 'fill-[#F5EFE6] stroke-[#3F2A1D] dark:fill-[#221A15] dark:stroke-[#F3E9DD]'
          }
          strokeWidth="1.25"
        />

        {/* Subtle V-Apex Couture Pin */}
        <circle
          cx="24"
          cy="35.6"
          r="1.4"
          className={
            isForcedDark
              ? 'fill-[#D8BA92]'
              : 'fill-[#A67C52] dark:fill-[#D8BA92]'
          }
        />
      </svg>

      {/* Editorial Playfair Display Serif Wordmark */}
      {variant !== 'mark' && (
        <span className="inline-flex flex-col leading-none">
          <span
            style={{
              fontFamily:
                '"Playfair Display", "Cormorant Garamond", "Noto Serif Kannada", Georgia, serif',
            }}
            className={`font-semibold tracking-[-0.02em] ${
              variant === 'full'
                ? size === 'sm'
                  ? 'text-[22px]'
                  : 'text-[28px] sm:text-[31px]'
                : size === 'sm'
                ? 'text-[19px]'
                : 'text-[15px] sm:text-[19px] xl:text-[23px]'
            } ${
              isForcedDark
                ? 'text-[#F4EAE0]'
                : 'text-[#3F2A1D] dark:text-[#F3E9DD]'
            }`}
          >
            {label}
          </span>
          {variant === 'full' && subtitle && (
            <span
              className={`mt-1 text-[9.5px] font-sans font-semibold uppercase tracking-[0.24em] ${
                isForcedDark
                  ? 'text-[#D6B287]'
                  : 'text-[#8C6239] dark:text-[#D6B287]'
              }`}
            >
              {subtitle}
            </span>
          )}
        </span>
      )}
    </span>
  );
}
