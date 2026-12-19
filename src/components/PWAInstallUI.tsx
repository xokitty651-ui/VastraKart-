import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'drawer' | 'card';
  onAfterAction?: () => void;
}

export function PWAInstallButton({ variant = 'compact', onAfterAction }: PWAInstallButtonProps) {
  const { t } = useTranslation();
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) {
        onAfterAction?.();
      }
      return;
    }
    setShowGuideModal(true);
  };

  const guideTitle = isIOS
    ? t('pwa.iosGuideTitle', 'Install on iPhone / iPad')
    : isAndroid
    ? t('pwa.androidGuideTitle', 'Install on Android')
    : t('pwa.desktopGuideTitle', 'Install VastraKart App');

  const modalNode =
    showGuideModal && typeof document !== 'undefined'
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={guideTitle}
            className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-[2px] p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowGuideModal(false);
            }}
          >
            <div className="w-full max-w-sm rounded-2xl bg-[var(--vk-surface)] border border-[var(--vk-border)] p-6 shadow-2xl space-y-4 text-[var(--vk-ink)]">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Smartphone className="w-5 h-5 text-[var(--vk-gold)] shrink-0" />
                  <h3 className="font-serif text-xl font-medium text-[var(--vk-ink)]">
                    {guideTitle}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuideModal(false)}
                  aria-label={t('common.dismiss', 'Dismiss')}
                  className="p-1.5 text-[var(--vk-muted)] hover:text-[var(--vk-ink)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {isIOS ? (
                <ol className="space-y-2 text-xs text-[var(--vk-muted)] leading-relaxed list-decimal list-inside">
                  <li>{t('pwa.iosStep1', 'Tap the Share button in the Safari toolbar.')}</li>
                  <li>{t('pwa.iosStep2', 'Scroll down and tap Add to Home Screen.')}</li>
                  <li>{t('pwa.iosStep3', 'Tap Add to launch VastraKart full-screen.')}</li>
                </ol>
              ) : isAndroid ? (
                <ol className="space-y-2 text-xs text-[var(--vk-muted)] leading-relaxed list-decimal list-inside">
                  <li>{t('pwa.androidStep1', 'Open this page in Chrome on Android (outside an embedded preview frame).')}</li>
                  <li>{t('pwa.androidStep2', 'Tap the Chrome ⋮ menu and select Install app or Add to Home screen.')}</li>
                  <li>{t('pwa.androidStep3', 'Tap Install to add VastraKart to your Android app drawer.')}</li>
                </ol>
              ) : (
                <ol className="space-y-2 text-xs text-[var(--vk-muted)] leading-relaxed list-decimal list-inside">
                  <li>{t('pwa.desktopStep1', 'Open the app directly in Chrome or Edge (outside an embedded preview frame).')}</li>
                  <li>{t('pwa.desktopStep2', 'Click the Install icon in the browser address bar or open browser menu → Install VastraKart.')}</li>
                  <li>{t('pwa.desktopStep3', 'On Android Chrome, tap ⋮ → Install app to add VastraKart to your home screen.')}</li>
                </ol>
              )}

              <button
                type="button"
                onClick={() => {
                  setShowGuideModal(false);
                  onAfterAction?.();
                }}
                className="w-full py-2.5 rounded-lg bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium hover:bg-[var(--vk-primary-hover)] transition-colors cursor-pointer"
              >
                {t('common.close', 'Close')}
              </button>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      {variant === 'compact' ? (
        <button
          type="button"
          onClick={() => void handleClick()}
          aria-label={t('pwa.installBtn', 'Install App')}
          className="inline-flex items-center justify-center gap-1.5 w-8 h-8 sm:w-auto sm:h-auto sm:px-2.5 sm:py-1.5 rounded-lg bg-[var(--vk-gold)] text-[#0E1015] border border-[var(--vk-gold)] text-[11px] font-semibold hover:brightness-105 transition-all cursor-pointer whitespace-nowrap shrink-0 shadow-xs"
          title={t('pwa.installTooltip', 'Install VastraKart mobile app')}
        >
          <Download className="w-4 h-4 shrink-0" />
          <span className="hidden xl:inline">{t('pwa.installBtn', 'Install App')}</span>
        </button>
      ) : variant === 'drawer' ? (
        <button
          type="button"
          onClick={() => void handleClick()}
          className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-lg border border-[var(--vk-gold)]/60 bg-[var(--vk-beige)] text-[var(--vk-ink)] text-sm font-medium hover:border-[var(--vk-gold)] transition-colors cursor-pointer"
        >
          <Smartphone className="w-4 h-4 text-[var(--vk-gold)]" />
          <span>{isIOS ? t('pwa.installIOSBtn', 'Add to iPhone Home Screen') : t('pwa.installAndroidBtn', 'Install Android / Mobile App')}</span>
        </button>
      ) : (
        <div className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-[var(--vk-beige)] border border-[var(--vk-border)] flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5 text-[var(--vk-gold)]" />
            </div>
            <div>
              <h3 className="font-serif text-lg font-medium text-[var(--vk-ink)]">
                {t('pwa.cardTitle', 'Install VastraKart on Android & Mobile')}
              </h3>
              <p className="text-xs text-[var(--vk-muted)] mt-0.5 leading-relaxed">
                {t(
                  'pwa.cardDesc',
                  'Launch full-screen from your home screen with offline catalog browsing and instant order updates.'
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleClick()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium hover:bg-[var(--vk-primary-hover)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>{t('pwa.installBtn', 'Install App')}</span>
          </button>
        </div>
      )}

      {modalNode}
    </>
  );
}

export function OfflineIndicator() {
  const { t } = useTranslation();
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 lg:bottom-5 left-4 z-50 flex items-center gap-2 rounded-lg bg-[var(--vk-couture)] text-white px-3.5 py-2 text-xs font-medium shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>{t('pwa.offlineBanner', 'Offline — Cached pages available')}</span>
    </div>
  );
}
