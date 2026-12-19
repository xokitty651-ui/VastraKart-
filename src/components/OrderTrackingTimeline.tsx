import React from 'react';
import { CheckCircle2, XCircle, MapPin } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ORDER_STATUS_STEPS, type OrderHistoryEntry } from '../types';
import { translateOrderStatus } from '../i18n';

interface OrderTrackingTimelineProps {
  status: string;
  history?: OrderHistoryEntry[];
  compact?: boolean;
}

export function OrderTrackingTimeline({ status, history = [], compact = false }: OrderTrackingTimelineProps) {
  const { t } = useTranslation();

  const isTerminalCancelled = status === 'Cancelled' || status === 'Rejected';
  const stepIndex = ORDER_STATUS_STEPS.indexOf(status as (typeof ORDER_STATUS_STEPS)[number]);
  const safeIndex = stepIndex >= 0 ? stepIndex : 0;
  const totalSteps = ORDER_STATUS_STEPS.length;
  const progressPercent = isTerminalCancelled
    ? 0
    : Math.round((safeIndex / Math.max(1, totalSteps - 1)) * 100);
  const isMoving = !isTerminalCancelled && safeIndex < totalSteps - 1;

  const progressStyle = {
    '--vk-order-progress': `${progressPercent}%`,
  } as React.CSSProperties;

  return (
    <div className="space-y-4">
      {isTerminalCancelled ? (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-800/60 flex items-center gap-3 text-xs text-red-900 dark:text-red-200">
          <XCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
          <p>{t('status.cancelledNotice', { status: translateOrderStatus(status, t) })}</p>
        </div>
      ) : (
        <div className="rounded-xl bg-[var(--vk-bg)] border border-[var(--vk-border)] p-4 sm:p-5 space-y-4">
          {/* Header Row */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--vk-gold)]">
                {t('status.scootyProgressLabel')}
              </p>
              <p className="font-serif text-xl font-medium text-[var(--vk-ink)] mt-0.5">
                {translateOrderStatus(status, t)}
              </p>
            </div>
            <span className="text-xs font-mono font-semibold text-[var(--vk-primary)] tabular-nums">
              {t('status.stageOf', { current: safeIndex + 1, total: totalSteps })} · {progressPercent}%
            </span>
          </div>

          {/* CSS Animated Delivery Scooty Highway */}
          <div className="relative pt-12 pb-2 px-3" style={progressStyle}>
            <div
              className="vk-scooty-rider"
              data-moving={isMoving ? 'true' : 'false'}
              style={{
                left: `clamp(22px, ${progressPercent}%, calc(100% - 22px))`,
              }}
              aria-hidden="true"
            >
              <svg
                width="54"
                height="34"
                viewBox="0 0 64 40"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="drop-shadow-sm overflow-visible"
              >
                <circle className="vk-scooty-puff" cx="4" cy="27" r="2.2" fill="#A97E32" fillOpacity="0.45" />
                <circle className="vk-scooty-puff-delay" cx="1" cy="24" r="1.6" fill="#141B29" fillOpacity="0.35" />

                {/* Rear VastraKart courier trunk box */}
                <rect
                  x="7"
                  y="11"
                  width="15"
                  height="11"
                  rx="2"
                  fill="#7A2334"
                  stroke="#D4A853"
                  strokeWidth="1.2"
                />
                <path d="M11 16.5H18" stroke="#F8F7F2" strokeWidth="1.2" strokeLinecap="round" />

                {/* Rider silhouette & helmet */}
                <circle cx="34" cy="9.5" r="3.6" fill="#141B29" className="dark:fill-[#E7DFD1]" />
                <path
                  d="M30.5 9.5C30.5 7.4 32.1 5.8 34.2 5.8C36.3 5.8 37.8 7.3 37.8 9.5H30.5Z"
                  fill="#D4A853"
                />
                <path
                  d="M31 13.5C33.5 13 36.2 14.2 38.2 17L43 18"
                  stroke="#141B29"
                  className="dark:stroke-[#D4A853]"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                />

                {/* Scooty body & apron */}
                <path
                  d="M12 24C14 20 20 20 26 22H37L42 15H46L49 27H11L12 24Z"
                  fill="#141B29"
                  className="dark:fill-[#D4A853]"
                />
                <path d="M22 25H37.5L40 27.5H20L22 25Z" fill="#A97E32" />

                {/* Handlebar & Headlight */}
                <path d="M43 12L46.5 12" stroke="#141B29" className="dark:stroke-[#F2EFE9]" strokeWidth="2" strokeLinecap="round" />
                <circle cx="49" cy="17.5" r="2.2" fill="#FFF3C4" stroke="#D4A853" strokeWidth="1" />
                {isMoving && (
                  <polygon points="51,16 62,13.5 62,21.5 51,19" fill="#FBBF24" fillOpacity="0.24" />
                )}

                {/* Rear Wheel */}
                <g className="vk-scooty-wheel">
                  <circle cx="17" cy="30" r="5.5" fill="#111318" stroke="#F8F7F2" strokeWidth="1.2" />
                  <circle cx="17" cy="30" r="2.2" fill="#D4A853" />
                  <line x1="17" y1="25" x2="17" y2="35" stroke="#F8F7F2" strokeWidth="0.9" strokeOpacity="0.65" />
                  <line x1="12" y1="30" x2="22" y2="30" stroke="#F8F7F2" strokeWidth="0.9" strokeOpacity="0.65" />
                </g>

                {/* Front Wheel */}
                <g className="vk-scooty-wheel">
                  <circle cx="46" cy="30" r="5.5" fill="#111318" stroke="#F8F7F2" strokeWidth="1.2" />
                  <circle cx="46" cy="30" r="2.2" fill="#D4A853" />
                  <line x1="46" y1="25" x2="46" y2="35" stroke="#F8F7F2" strokeWidth="0.9" strokeOpacity="0.65" />
                  <line x1="41" y1="30" x2="51" y2="30" stroke="#F8F7F2" strokeWidth="0.9" strokeOpacity="0.65" />
                </g>
              </svg>
            </div>

            {/* Stitched Road Track */}
            <div className="vk-scooty-road" data-moving={isMoving ? 'true' : 'false'}>
              <div className="vk-scooty-road-dashes" />
              <div className="vk-scooty-progress-fill" />
            </div>

            {/* Milestone Nodes beneath the Road */}
            <div className="mt-2.5 grid grid-cols-9 gap-1 items-start">
              {ORDER_STATUS_STEPS.map((st, idx) => {
                const done = idx <= safeIndex;
                const current = idx === safeIndex;
                return (
                  <div key={st} className="flex flex-col items-center text-center min-w-0">
                    <span
                      className={`w-2.5 h-2.5 rounded-full transition-colors ${
                        current
                          ? 'bg-[var(--vk-gold)] ring-3 ring-[var(--vk-gold)]/30'
                          : done
                          ? 'bg-[var(--vk-primary)]'
                          : 'bg-[var(--vk-border)]'
                      }`}
                    />
                    <span
                      className={`hidden md:block text-[10px] leading-tight mt-1.5 break-words ${
                        current
                          ? 'font-semibold text-[var(--vk-gold)]'
                          : done
                          ? 'text-[var(--vk-ink)]'
                          : 'text-[var(--vk-muted)]'
                      }`}
                    >
                      {translateOrderStatus(st, t)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Doorstep marker note */}
          <div className="flex items-center justify-between text-[11px] text-[var(--vk-muted)] pt-1 border-t border-[var(--vk-border)]">
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3 h-3 text-[var(--vk-gold)]" />
              {translateOrderStatus(ORDER_STATUS_STEPS[0], t)}
            </span>
            <span>{translateOrderStatus(ORDER_STATUS_STEPS[totalSteps - 1], t)}</span>
          </div>
        </div>
      )}

      {/* Detailed Stage Timeline List */}
      {!compact && (
        <div className="space-y-2.5 pt-1">
          {ORDER_STATUS_STEPS.map((st, idx) => {
            const done = !isTerminalCancelled && idx <= safeIndex;
            const current = !isTerminalCancelled && st === status;
            const entry = history.find((h) => h.status === st);
            return (
              <div key={st} className="flex items-start gap-3">
                <div
                  className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                    current
                      ? 'bg-[var(--vk-gold)] text-[#0E1015]'
                      : done
                      ? 'bg-[var(--vk-primary)] text-[var(--vk-btn-fg)]'
                      : 'bg-[var(--vk-beige)] text-[var(--vk-muted)]'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p
                      className={`text-xs ${
                        done ? 'font-semibold text-[var(--vk-ink)]' : 'text-[var(--vk-muted)]'
                      }`}
                    >
                      {translateOrderStatus(st, t)}
                    </p>
                    {entry && (
                      <span className="text-[10px] text-[var(--vk-muted)] font-mono tabular-nums">
                        {new Date(entry.timestamp).toLocaleString()}
                      </span>
                    )}
                  </div>
                  {entry?.note && (
                    <p className="text-[11px] text-[var(--vk-muted)] mt-0.5">{entry.note}</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
