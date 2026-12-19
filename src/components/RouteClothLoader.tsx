import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AnimatePresence, motion } from 'motion/react';
import { Scissors } from 'lucide-react';

type ClothLogoKind =
  | 'blouse'
  | 'lehenga'
  | 'kurti'
  | 'fabric_bolt'
  | 'bandhgala'
  | 'shears_spool'
  | 'vastrakart_bag';

interface ClothVariant {
  id: ClothLogoKind;
  labelKey: string;
  noteKey: string;
  accentBg: string;
}

const CLOTH_VARIETIES: ClothVariant[] = [
  {
    id: 'blouse',
    labelKey: 'routeLoader.cloth.blouseLabel',
    noteKey: 'routeLoader.cloth.blouseNote',
    accentBg: '#F7ECE1',
  },
  {
    id: 'lehenga',
    labelKey: 'routeLoader.cloth.lehengaLabel',
    noteKey: 'routeLoader.cloth.lehengaNote',
    accentBg: '#F4E8E9',
  },
  {
    id: 'kurti',
    labelKey: 'routeLoader.cloth.kurtiLabel',
    noteKey: 'routeLoader.cloth.kurtiNote',
    accentBg: '#EAF1EC',
  },
  {
    id: 'fabric_bolt',
    labelKey: 'routeLoader.cloth.boltLabel',
    noteKey: 'routeLoader.cloth.boltNote',
    accentBg: '#F8F0DD',
  },
  {
    id: 'bandhgala',
    labelKey: 'routeLoader.cloth.bandhgalaLabel',
    noteKey: 'routeLoader.cloth.bandhgalaNote',
    accentBg: '#E9EEF3',
  },
  {
    id: 'shears_spool',
    labelKey: 'routeLoader.cloth.shearsLabel',
    noteKey: 'routeLoader.cloth.shearsNote',
    accentBg: '#F5EBDD',
  },
  {
    id: 'vastrakart_bag',
    labelKey: 'routeLoader.cloth.parcelLabel',
    noteKey: 'routeLoader.cloth.parcelNote',
    accentBg: '#F7EFE2',
  },
];

function CartoonClothLogo({ kind }: { kind: ClothLogoKind }) {
  switch (kind) {
    case 'blouse':
      return (
        <svg viewBox="0 0 140 140" className="w-28 h-28" fill="none" aria-hidden="true">
          {/* Soft drop shadow */}
          <ellipse cx="70" cy="122" rx="38" ry="6" fill="#6D1B2D" opacity="0.12" />
          {/* Left & right puff sleeves */}
          <path
            d="M36 42 C20 44 16 62 24 72 L40 66 Z"
            fill="#9E1F32"
            stroke="#221D1A"
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          <path
            d="M104 42 C120 44 124 62 116 72 L100 66 Z"
            fill="#9E1F32"
            stroke="#221D1A"
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          {/* Sleeve zari cuffs */}
          <path d="M22 69 L39 64" stroke="#C4882A" strokeWidth="4.5" strokeLinecap="round" />
          <path d="M118 69 L101 64" stroke="#C4882A" strokeWidth="4.5" strokeLinecap="round" />
          {/* Sculpted blouse bodice */}
          <path
            d="M36 42 L50 38 C58 56 82 56 90 38 L104 42 L100 94 C80 99 60 99 40 94 Z"
            fill="#6D1B2D"
            stroke="#221D1A"
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          {/* Sweetheart neckline highlight & gold border */}
          <path d="M50 38 C58 56 82 56 90 38" stroke="#C4882A" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M40 90 C60 95 80 95 100 90" stroke="#C4882A" strokeWidth="4" strokeLinecap="round" />
          {/* Princess darts & cute highlight */}
          <path d="M56 54 Q52 72 52 88" stroke="#FAF5EB" strokeWidth="2" strokeDasharray="3 3" opacity="0.5" />
          <path d="M84 54 Q88 72 88 88" stroke="#FAF5EB" strokeWidth="2" strokeDasharray="3 3" opacity="0.5" />
          <circle cx="70" cy="64" r="3.5" fill="#C4882A" />
        </svg>
      );

    case 'lehenga':
      return (
        <svg viewBox="0 0 140 140" className="w-28 h-28" fill="none" aria-hidden="true">
          <ellipse cx="70" cy="124" rx="46" ry="6" fill="#6D1B2D" opacity="0.12" />
          {/* Little choli top */}
          <path
            d="M50 24 L60 22 C65 30 75 30 80 22 L90 24 L86 46 L54 46 Z"
            fill="#A6264C"
            stroke="#221D1A"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          {/* Waist zari belt */}
          <rect x="51" y="50" width="38" height="8" rx="3" fill="#C4882A" stroke="#221D1A" strokeWidth="2.8" />
          {/* Flared kalidar lehenga skirt */}
          <path
            d="M51 58 L24 114 C48 122 92 122 116 114 L89 58 Z"
            fill="#6D1B2D"
            stroke="#221D1A"
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          {/* Kalidar panel pleats */}
          <path d="M61 58 L46 116" stroke="#C4882A" strokeWidth="2" opacity="0.65" />
          <path d="M70 58 L70 118" stroke="#C4882A" strokeWidth="2" opacity="0.65" />
          <path d="M79 58 L94 116" stroke="#C4882A" strokeWidth="2" opacity="0.65" />
          {/* Lower zardozi border */}
          <path d="M29 105 C52 112 88 112 111 105" stroke="#C4882A" strokeWidth="5.5" strokeLinecap="round" />
          <circle cx="48" cy="109" r="2.2" fill="#FAF5EB" />
          <circle cx="70" cy="111" r="2.2" fill="#FAF5EB" />
          <circle cx="92" cy="109" r="2.2" fill="#FAF5EB" />
        </svg>
      );

    case 'kurti':
      return (
        <svg viewBox="0 0 140 140" className="w-28 h-28" fill="none" aria-hidden="true">
          <ellipse cx="70" cy="124" rx="36" ry="6" fill="#214A3B" opacity="0.12" />
          {/* Sleeves */}
          <path
            d="M44 36 L22 68 L34 76 L48 56"
            fill="#1E4D3B"
            stroke="#221D1A"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <path
            d="M96 36 L118 68 L106 76 L92 56"
            fill="#1E4D3B"
            stroke="#221D1A"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          {/* Kurti body with side slits */}
          <path
            d="M44 36 L58 30 L82 30 L96 36 L102 114 L82 116 L70 112 L58 116 L38 114 Z"
            fill="#214A3B"
            stroke="#221D1A"
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          {/* Mandarin collar & potli placket */}
          <path d="M58 30 Q70 40 82 30" stroke="#C4882A" strokeWidth="4" strokeLinecap="round" />
          <line x1="70" y1="36" x2="70" y2="66" stroke="#C4882A" strokeWidth="2.8" strokeLinecap="round" />
          <circle cx="70" cy="44" r="2.5" fill="#FAF5EB" />
          <circle cx="70" cy="54" r="2.5" fill="#FAF5EB" />
          <circle cx="70" cy="64" r="2.5" fill="#FAF5EB" />
          {/* Flowing cartoon dupatta scarf */}
          <path
            d="M52 32 C42 62 40 86 28 106"
            stroke="#C4882A"
            strokeWidth="8"
            strokeLinecap="round"
            opacity="0.9"
          />
          <path d="M52 32 C42 62 40 86 28 106" stroke="#221D1A" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );

    case 'fabric_bolt':
      return (
        <svg viewBox="0 0 140 140" className="w-28 h-28" fill="none" aria-hidden="true">
          <ellipse cx="70" cy="118" rx="44" ry="6" fill="#6D1B2D" opacity="0.12" />
          {/* Unrolling wavy cloth tail */}
          <path
            d="M40 78 C24 88 22 106 42 110 L108 110 C122 106 118 90 100 84 Z"
            fill="#B85335"
            stroke="#221D1A"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <path d="M36 101 H108" stroke="#C4882A" strokeWidth="3.5" strokeLinecap="round" />
          {/* Rolled silk bolt cylinder */}
          <rect x="34" y="38" width="70" height="44" rx="12" fill="#C4882A" stroke="#221D1A" strokeWidth="3.2" />
          {/* Bolt end spiral */}
          <ellipse cx="96" cy="60" rx="12" ry="22" fill="#FAF5EB" stroke="#221D1A" strokeWidth="3" />
          <path
            d="M96 47 C102 47 104 68 95 68 C89 68 89 53 96 54 C99 54 100 61 95 61"
            stroke="#6D1B2D"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          {/* Subtle shine stripe */}
          <line x1="46" y1="48" x2="76" y2="48" stroke="#FAF5EB" strokeWidth="3" strokeLinecap="round" opacity="0.65" />
          <line x1="46" y1="60" x2="70" y2="60" stroke="#6D1B2D" strokeWidth="2.5" strokeLinecap="round" opacity="0.35" />
        </svg>
      );

    case 'bandhgala':
      return (
        <svg viewBox="0 0 140 140" className="w-28 h-28" fill="none" aria-hidden="true">
          <ellipse cx="70" cy="124" rx="38" ry="6" fill="#1F3552" opacity="0.12" />
          {/* Sleeves */}
          <path
            d="M42 38 L24 84 L38 89 L48 56"
            fill="#1F3552"
            stroke="#221D1A"
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          <path
            d="M98 38 L116 84 L102 89 L92 56"
            fill="#1F3552"
            stroke="#221D1A"
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          {/* Bandhgala Coat */}
          <path
            d="M42 38 L58 30 L82 30 L98 38 L95 112 L72 112 L70 105 L68 112 L45 112 Z"
            fill="#1F3552"
            stroke="#221D1A"
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          {/* Mandarin stand collar */}
          <rect x="57" y="23" width="26" height="10" rx="4" fill="#182940" stroke="#221D1A" strokeWidth="2.8" />
          {/* Gold brass buttons */}
          <circle cx="70" cy="48" r="3" fill="#C4882A" />
          <circle cx="70" cy="63" r="3" fill="#C4882A" />
          <circle cx="70" cy="78" r="3" fill="#C4882A" />
          <circle cx="70" cy="93" r="3" fill="#C4882A" />
          {/* Pocket square */}
          <path d="M80 54 L84 44 L89 51 L94 45 L95 54 Z" fill="#C4882A" stroke="#221D1A" strokeWidth="2" />
          <line x1="79" y1="55" x2="96" y2="55" stroke="#FAF5EB" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );

    case 'shears_spool':
      return (
        <svg viewBox="0 0 140 140" className="w-28 h-28" fill="none" aria-hidden="true">
          <ellipse cx="70" cy="122" rx="40" ry="6" fill="#6D1B2D" opacity="0.12" />
          {/* Curly silk thread */}
          <path
            d="M84 98 C98 116 122 108 118 88 C115 74 100 84 106 62"
            stroke="#C4882A"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          {/* Spool */}
          <rect x="76" y="42" width="30" height="54" rx="4" fill="#6D1B2D" stroke="#221D1A" strokeWidth="3" />
          <rect x="70" y="36" width="42" height="9" rx="3" fill="#D4A446" stroke="#221D1A" strokeWidth="2.8" />
          <rect x="70" y="93" width="42" height="9" rx="3" fill="#D4A446" stroke="#221D1A" strokeWidth="2.8" />
          <path d="M77 54 H105 M77 66 H105 M77 78 H105" stroke="#9E1F32" strokeWidth="2.5" />
          {/* Cheerful Tailor Shears */}
          <path
            d="M34 86 L62 32 L68 42 L44 90 Z"
            fill="#EAE4D7"
            stroke="#221D1A"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <path
            d="M52 90 L30 34 L39 38 L58 84 Z"
            fill="#D4CBB8"
            stroke="#221D1A"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <circle cx="33" cy="96" r="10" fill="#C4882A" stroke="#221D1A" strokeWidth="3" />
          <circle cx="33" cy="96" r="4" fill="#FAF5EB" />
          <circle cx="55" cy="98" r="10" fill="#C4882A" stroke="#221D1A" strokeWidth="3" />
          <circle cx="55" cy="98" r="4" fill="#FAF5EB" />
          <circle cx="46" cy="64" r="3" fill="#6D1B2D" />
        </svg>
      );

    case 'vastrakart_bag':
      return (
        <svg viewBox="0 0 140 140" className="w-28 h-28" fill="none" aria-hidden="true">
          <ellipse cx="70" cy="124" rx="40" ry="6" fill="#6D1B2D" opacity="0.14" />
          {/* Bag handles */}
          <path d="M52 46 C52 24 88 24 88 46" stroke="#C4882A" strokeWidth="5" strokeLinecap="round" />
          {/* Tissue peek */}
          <path
            d="M44 46 L56 32 L70 42 L84 32 L96 46 Z"
            fill="#FFFDF9"
            stroke="#221D1A"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          {/* Bag Body */}
          <rect x="34" y="46" width="72" height="70" rx="8" fill="#FAF5EB" stroke="#221D1A" strokeWidth="3.2" />
          {/* Lower Maroon Band */}
          <path d="M34 98 H106 V108 C106 112 102 116 98 116 H42 C38 116 34 112 34 108 Z" fill="#6D1B2D" />
          <rect x="34" y="46" width="72" height="70" rx="8" stroke="#221D1A" strokeWidth="3.2" />
          {/* Brass Eyelets */}
          <circle cx="52" cy="54" r="3" fill="#C4882A" />
          <circle cx="88" cy="54" r="3" fill="#C4882A" />
          {/* Mini crest & V mark */}
          <path d="M70 64 L78 72 L70 80 L62 72 Z" fill="#C4882A" stroke="#6D1B2D" strokeWidth="2" />
          <text
            x="70"
            y="91"
            textAnchor="middle"
            fill="#6D1B2D"
            fontSize="11"
            fontWeight="700"
            fontFamily="Georgia, serif"
          >
            VastraKart
          </text>
        </svg>
      );
  }
}

const ROUTE_LABEL_KEYS: Record<string, string> = {
  '/': 'routeLoader.routes.home',
  '/studio-3d': 'routeLoader.routes.studio3d',
  '/explore': 'routeLoader.routes.explore',
  '/order': 'routeLoader.routes.order',
  '/dashboard': 'routeLoader.routes.dashboard',
  '/tailor-dashboard': 'routeLoader.routes.tailorDashboard',
  '/auth': 'routeLoader.routes.auth',
  '/admin': 'routeLoader.routes.admin',
};

export function RouteClothLoader() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const prevPathRef = useRef<string | null>(null);

  const [visible, setVisible] = useState(false);
  const [clothIdx, setClothIdx] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(media.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (prevPathRef.current === null) {
      prevPathRef.current = pathname;
      return;
    }
    if (prevPathRef.current === pathname) return;
    prevPathRef.current = pathname;

    setVisible(true);
    setClothIdx((prev) => (prev + 1) % CLOTH_VARIETIES.length);

    if (reducedMotion) {
      const hideTimer = window.setTimeout(() => setVisible(false), 360);
      return () => window.clearTimeout(hideTimer);
    }

    const cycleInterval = window.setInterval(() => {
      setClothIdx((prev) => (prev + 1) % CLOTH_VARIETIES.length);
    }, 220);

    const hideTimer = window.setTimeout(() => {
      setVisible(false);
    }, 1100);

    return () => {
      window.clearInterval(cycleInterval);
      window.clearTimeout(hideTimer);
    };
  }, [pathname, reducedMotion]);

  const currentCloth = CLOTH_VARIETIES[clothIdx];
  const clothLabel = t(currentCloth.labelKey);
  const clothNote = t(currentCloth.noteKey);
  const statusText = pathname.startsWith('/tailors/')
    ? t('routeLoader.routes.tailorProfile')
    : t(ROUTE_LABEL_KEYS[pathname] || 'routeLoader.curating');

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="route-cloth-loader"
          role="status"
          aria-live="polite"
          aria-label={statusText}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          className="fixed inset-0 z-50 bg-[var(--vk-bg)] text-[var(--vk-ink)] flex flex-col items-center justify-center px-6 select-none"
        >
          <div className="w-full max-w-xs flex flex-col items-center text-center">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.2em] text-[var(--vk-gold)] mb-4">
              <Scissors className="w-3.5 h-3.5 text-[var(--vk-gold)]" />
              <span>{t('brand.name')}</span>
            </div>

            {/* Morphing Garment Craft Badge */}
            <div className="relative w-44 h-44 sm:w-48 sm:h-48 rounded-2xl bg-[var(--vk-surface)] border border-[var(--vk-border)] shadow-lg p-3 overflow-hidden flex items-center justify-center">
              <AnimatePresence mode="wait">
                <motion.div
                  key={currentCloth.id}
                  initial={reducedMotion ? { opacity: 0 } : { y: 30, opacity: 0, scale: 0.86, rotate: -4 }}
                  animate={{ y: 0, opacity: 1, scale: 1, rotate: 0 }}
                  exit={reducedMotion ? { opacity: 0 } : { y: -30, opacity: 0, scale: 0.86, rotate: 4 }}
                  transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
                  className="w-full h-full rounded-xl bg-[var(--vk-beige)] border border-[var(--vk-border)] flex flex-col items-center justify-center px-2 py-2"
                >
                  <CartoonClothLogo kind={currentCloth.id} />
                  <span className="mt-1 px-2.5 py-0.5 rounded bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-[10px] font-semibold tracking-wide">
                    {clothLabel}
                  </span>
                </motion.div>
              </AnimatePresence>
            </div>

            <div className="mt-5 min-h-[48px] flex flex-col items-center">
              <AnimatePresence mode="wait">
                <motion.p
                  key={clothNote}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.12 }}
                  className="font-serif text-xl font-medium text-[var(--vk-ink)]"
                >
                  {clothNote}
                </motion.p>
              </AnimatePresence>
              <p className="text-xs text-[var(--vk-muted)] mt-1">{statusText}</p>
            </div>

            <div className="w-48 h-1.5 bg-[var(--vk-beige)] rounded-full overflow-hidden mt-4">
              <motion.div
                key={pathname}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: reducedMotion ? 0.35 : 1.05, ease: 'easeInOut' }}
                className="h-full bg-[var(--vk-gold)] origin-left"
              />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
