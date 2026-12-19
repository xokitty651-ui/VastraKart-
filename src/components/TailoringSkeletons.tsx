import React from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Crisp SVG needle & golden thread motif used across tailoring skeleton loaders.
 */
function NeedleThreadGlyph({ dark = false }: { dark?: boolean }) {
  const steel = dark ? '#475569' : '#6D1B2D';
  const thread = '#C4882A';
  return (
    <svg
      width="32"
      height="18"
      viewBox="0 0 32 18"
      fill="none"
      aria-hidden="true"
      className="vk-skeleton-needle shrink-0"
    >
      {/* Trailing golden thread */}
      <path
        d="M2 13C6 9 10 15 15 11"
        stroke={thread}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeDasharray="2.5 2"
      />
      {/* Sewing needle shaft */}
      <path
        d="M12 12L29 4"
        stroke={steel}
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      {/* Needle eye */}
      <ellipse cx="13.5" cy="11.2" rx="1.6" ry="0.8" transform="rotate(-24 13.5 11.2)" stroke={thread} strokeWidth="1" />
    </svg>
  );
}

function ThreadSpoolGlyph({ dark = false }: { dark?: boolean }) {
  const cap = dark ? '#94A3B8' : '#6D1B2D';
  const thread = '#C4882A';
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true" className="shrink-0 opacity-75">
      <rect x="4" y="3" width="12" height="2.4" rx="1" fill={cap} opacity="0.45" />
      <rect x="4" y="14.6" width="12" height="2.4" rx="1" fill={cap} opacity="0.45" />
      <rect x="5.5" y="5.4" width="9" height="9.2" rx="0.8" fill={thread} opacity="0.35" />
      <path d="M5.5 7.8H14.5M5.5 10.2H14.5M5.5 12.6H14.5" stroke={cap} strokeWidth="0.9" opacity="0.4" />
    </svg>
  );
}

interface DashboardTableSkeletonProps {
  theme?: 'atelier' | 'enterprise';
  kpiCount?: number;
  rows?: number;
  columns?: number;
  label?: string;
}

/**
 * Tailoring-themed skeleton for Admin & Tailor dashboard data tables and KPI strips.
 */
export function DashboardTableSkeleton({
  theme = 'atelier',
  kpiCount = 4,
  rows = 6,
  columns = 5,
  label,
}: DashboardTableSkeletonProps) {
  const { t } = useTranslation();
  const resolvedLabel = label || t('skeleton.loadingRecords');
  const isEnt = theme === 'enterprise';
  const barClass = isEnt ? 'vk-skeleton-bar-slate' : 'vk-skeleton-bar';
  const cardBg = isEnt
    ? 'bg-white dark:bg-[#161920] border-slate-200 dark:border-slate-800'
    : 'bg-[var(--vk-surface)] border-[var(--vk-border)]';
  const headerBg = isEnt
    ? 'bg-slate-50 dark:bg-[#1D212B] border-slate-200 dark:border-slate-800'
    : 'bg-[var(--vk-bg)] border-[var(--vk-border)]';

  return (
    <div role="status" aria-label={resolvedLabel} className="space-y-6 w-full">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className={`h-3 w-32 rounded ${barClass}`} />
          <div className={`h-7 w-60 rounded ${barClass}`} />
        </div>
        <div className="inline-flex items-center gap-2.5 text-xs opacity-80">
          <NeedleThreadGlyph dark={isEnt} />
          <div className={`h-3 w-28 rounded ${barClass}`} />
        </div>
      </div>

      {kpiCount > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: kpiCount }).map((_, idx) => (
            <div key={idx} className={`rounded-xl border p-4 space-y-3 ${cardBg}`}>
              <div className="flex items-center justify-between">
                <div className={`h-2.5 w-20 rounded ${barClass}`} />
                <ThreadSpoolGlyph dark={isEnt} />
              </div>
              <div className={`h-7 w-24 rounded ${barClass}`} />
              <div className="h-[2px] w-full vk-skeleton-stitch-line opacity-60" />
            </div>
          ))}
        </div>
      )}

      <div className={`rounded-xl border overflow-hidden ${cardBg}`}>
        <div className={`px-5 py-3.5 border-b flex items-center justify-between ${headerBg}`}>
          <div className="flex items-center gap-3">
            <NeedleThreadGlyph dark={isEnt} />
            <div className={`h-3.5 w-44 rounded ${barClass}`} />
          </div>
          <div className="flex items-center gap-2">
            <div className={`h-7 w-24 rounded-md ${barClass}`} />
            <div className={`h-7 w-20 rounded-md ${barClass}`} />
          </div>
        </div>

        <div className="h-[2px] w-full vk-skeleton-stitch-line" />

        <div
          className={`grid gap-4 px-5 py-3 border-b ${
            isEnt
              ? 'border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-[#1D212B]/60'
              : 'border-[var(--vk-border)] bg-[var(--vk-bg)]/60'
          }`}
          style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: columns }).map((_, cIdx) => (
            <div key={cIdx} className={`h-2.5 rounded ${cIdx === 0 ? 'w-16' : 'w-20'} ${barClass}`} />
          ))}
        </div>

        <div className={`divide-y ${isEnt ? 'divide-slate-100 dark:divide-slate-800' : 'divide-[var(--vk-border)]'}`}>
          {Array.from({ length: rows }).map((_, rIdx) => (
            <div
              key={rIdx}
              className="grid gap-4 items-center px-5 py-4"
              style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
            >
              {Array.from({ length: columns }).map((__, cIdx) => (
                <div key={cIdx} className="flex items-center gap-2 min-w-0">
                  {cIdx === 0 && (
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        isEnt ? 'bg-amber-500/40' : 'bg-[var(--vk-gold)]/60'
                      }`}
                    />
                  )}
                  <div
                    className={`h-3 rounded ${barClass}`}
                    style={{
                      width: `${[68, 86, 72, 54, 62][(rIdx + cIdx) % 5]}%`,
                    }}
                  />
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
      <span className="sr-only">{resolvedLabel}</span>
    </div>
  );
}

interface OrderListSkeletonProps {
  rows?: number;
  label?: string;
}

export function OrderListSkeleton({ rows = 3, label }: OrderListSkeletonProps) {
  const { t } = useTranslation();
  const resolvedLabel = label || t('skeleton.fetchingOrders');
  return (
    <div role="status" aria-label={resolvedLabel} className="space-y-5 w-full">
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-6 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <div className="w-14 h-14 rounded-lg border border-[var(--vk-border)] vk-skeleton-bar flex items-center justify-center shrink-0">
                <ThreadSpoolGlyph />
              </div>
              <div className="space-y-2.5 flex-1 min-w-0">
                <div className="h-2.5 w-28 rounded vk-skeleton-bar" />
                <div className="h-5 w-52 max-w-full rounded vk-skeleton-bar" />
                <div className="h-3 w-40 rounded vk-skeleton-bar" />
              </div>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <NeedleThreadGlyph />
              <div className="h-8 w-24 rounded-md vk-skeleton-bar" />
            </div>
          </div>

          <div className="pt-2 space-y-2">
            <div className="relative flex items-center justify-between">
              <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-[2px] vk-skeleton-stitch-line" />
              {[0, 1, 2, 3, 4].map((node) => (
                <span
                  key={node}
                  className="relative z-10 w-3 h-3 rounded-full bg-[var(--vk-bg)] border-2 border-[var(--vk-gold)]/55"
                />
              ))}
            </div>
            <div className="flex items-center justify-between pt-1">
              <div className="h-2.5 w-20 rounded vk-skeleton-bar" />
              <div className="h-2.5 w-24 rounded vk-skeleton-bar" />
            </div>
          </div>
        </div>
      ))}
      <span className="sr-only">{resolvedLabel}</span>
    </div>
  );
}

interface AtelierGridSkeletonProps {
  cards?: number;
  columnsClassName?: string;
  label?: string;
}

export function AtelierGridSkeleton({
  cards = 3,
  columnsClassName = 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3',
  label,
}: AtelierGridSkeletonProps) {
  const { t } = useTranslation();
  const resolvedLabel = label || t('skeleton.loadingAteliers');
  return (
    <div role="status" aria-label={resolvedLabel} className={`grid gap-7 ${columnsClassName}`}>
      {Array.from({ length: cards }).map((_, idx) => (
        <div
          key={idx}
          className="bg-[var(--vk-surface)] rounded-xl border border-[var(--vk-border)] overflow-hidden flex flex-col"
        >
          <div className="aspect-[4/3] vk-skeleton-bar relative flex items-center justify-center">
            <div className="flex flex-col items-center gap-2 opacity-75">
              <NeedleThreadGlyph />
              <div className="w-28 h-[2px] vk-skeleton-stitch-line" />
            </div>
          </div>
          <div className="p-6 space-y-3">
            <div className="h-3 w-1/2 rounded vk-skeleton-bar" />
            <div className="h-5 w-3/4 rounded vk-skeleton-bar" />
            <div className="h-3.5 w-full rounded vk-skeleton-bar" />
            <div className="pt-3 border-t border-[var(--vk-border)] flex items-center justify-between">
              <div className="h-3 w-20 rounded vk-skeleton-bar" />
              <div className="h-3 w-24 rounded vk-skeleton-bar" />
            </div>
          </div>
        </div>
      ))}
      <span className="sr-only">{resolvedLabel}</span>
    </div>
  );
}
