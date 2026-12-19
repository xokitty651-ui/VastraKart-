import React from 'react';
import { Globe, Monitor, Moon, Sun, Check, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { usePreferences } from '../context/PreferencesContext';
import type { AppLanguage, AppTheme } from '../types';

interface HeaderPreferenceControlsProps {
  compact?: boolean;
  onAfterChange?: () => void;
}

export function HeaderPreferenceControls({ compact = false, onAfterChange }: HeaderPreferenceControlsProps) {
  const { t } = useTranslation();
  const { language, setLanguage, theme, setTheme, resolvedTheme, languages } = usePreferences();

  const cycleTheme = () => {
    const next: AppTheme = theme === 'light' ? 'dark' : theme === 'dark' ? 'system' : 'light';
    setTheme(next);
    onAfterChange?.();
  };

  return (
    <div className="flex items-center gap-1.5 shrink-0">
      <div className="relative inline-flex items-center">
        <Globe className="w-3.5 h-3.5 text-[var(--vk-gold)] absolute left-2 pointer-events-none" />
        <select
          aria-label={t('lang.selectLanguage')}
          value={language}
          onChange={(e) => {
            setLanguage(e.target.value as AppLanguage);
            onAfterChange?.();
          }}
          className={`pl-7 pr-2.5 py-1.5 rounded-lg border border-[var(--vk-border)] bg-[var(--vk-surface)] text-xs font-medium text-[var(--vk-ink)] cursor-pointer focus:outline-none focus:border-[var(--vk-primary)] ${
            compact ? 'max-w-[98px]' : 'max-w-[132px]'
          }`}
        >
          {languages.map((lang) => (
            <option key={lang.code} value={lang.code}>
              {lang.nativeName}
            </option>
          ))}
        </select>
      </div>

      <button
        type="button"
        onClick={cycleTheme}
        title={`${t('theme.title')}: ${
          theme === 'light' ? t('theme.light') : theme === 'dark' ? t('theme.dark') : t('theme.system')
        }`}
        aria-label={t('theme.title')}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--vk-border)] bg-[var(--vk-surface)] text-xs font-medium text-[var(--vk-ink)] hover:border-[var(--vk-primary)] transition-colors cursor-pointer shrink-0 whitespace-nowrap"
      >
        {theme === 'system' ? (
          <Monitor className="w-3.5 h-3.5 text-[var(--vk-gold)]" />
        ) : resolvedTheme === 'dark' ? (
          <Moon className="w-3.5 h-3.5 text-[var(--vk-gold)]" />
        ) : (
          <Sun className="w-3.5 h-3.5 text-[var(--vk-gold)]" />
        )}
        {!compact && (
          <span className="hidden xl:inline">
            {theme === 'light' ? t('theme.light') : theme === 'dark' ? t('theme.dark') : t('theme.system')}
          </span>
        )}
      </button>
    </div>
  );
}

export function LanguageThemeSettingsPanel({ showPreview = true }: { showPreview?: boolean }) {
  const { t } = useTranslation();
  const { language, setLanguage, theme, setTheme, resolvedTheme, languages } = usePreferences();

  const themeOptions: Array<{
    id: AppTheme;
    label: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
    swatches: [string, string, string];
  }> = [
    {
      id: 'light',
      label: t('theme.light'),
      desc: t('theme.lightDesc'),
      icon: Sun,
      swatches: ['#F6F5F0', '#ECEAE2', '#141B29'],
    },
    {
      id: 'dark',
      label: t('theme.dark'),
      desc: t('theme.darkDesc'),
      icon: Moon,
      swatches: ['#0E1015', '#161920', '#D4A853'],
    },
    {
      id: 'system',
      label: t('theme.system'),
      desc: t('theme.systemDesc'),
      icon: Monitor,
      swatches: resolvedTheme === 'dark' ? ['#0E1015', '#1D212B', '#D4A853'] : ['#F6F5F0', '#ECEAE2', '#141B29'],
    },
  ];

  return (
    <div className="space-y-8">
      {/* Language Selector Card */}
      <section className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-2xl p-6 sm:p-8 space-y-5 shadow-[var(--vk-shadow)]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-serif text-2xl font-medium text-[var(--vk-ink)] flex items-center gap-2">
              <Globe className="w-5 h-5 text-[var(--vk-gold)]" />
              {t('lang.title')}
            </h2>
            <p className="text-xs text-[var(--vk-muted)] max-w-2xl">
              {t('lang.subtitle')}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--vk-primary)]">
            <Sparkles className="w-3 h-3 text-[var(--vk-gold)]" /> {t('lang.priorityBadge')} · ಕನ್ನಡ
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {languages.map((lang) => {
            const active = language === lang.code;
            return (
              <button
                key={lang.code}
                type="button"
                onClick={() => setLanguage(lang.code)}
                className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-3 ${
                  active
                    ? 'bg-[var(--vk-beige)] border-[var(--vk-primary)]'
                    : 'bg-[var(--vk-bg)] border-[var(--vk-border)] hover:border-[var(--vk-primary)]/50'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-10 h-10 rounded-lg flex items-center justify-center font-serif text-lg font-semibold shrink-0 ${
                      active
                        ? 'bg-[var(--vk-primary)] text-[var(--vk-btn-fg)]'
                        : 'bg-[var(--vk-surface)] text-[var(--vk-ink)] border border-[var(--vk-border)]'
                    }`}
                  >
                    {lang.scriptSample}
                  </span>
                  <div className="min-w-0">
                    <p className="font-medium text-sm text-[var(--vk-ink)] truncate">
                      {lang.nativeName}
                    </p>
                    <p className="text-[11px] text-[var(--vk-muted)] truncate">
                      {lang.englishName}
                      {lang.priority ? ' · ★' : ''}
                    </p>
                  </div>
                </div>
                {active && <Check className="w-4 h-4 text-[var(--vk-primary)] shrink-0" />}
              </button>
            );
          })}
        </div>

        <div className="p-4 rounded-xl bg-[var(--vk-bg)] border border-[var(--vk-border)] text-xs text-[var(--vk-muted)] space-y-1">
          <p>{t('lang.kannadaNote')}</p>
          <p className="text-[11px] opacity-80">{t('lang.savedNote')}</p>
        </div>
      </section>

      {/* Theme Mode Selector Card */}
      <section className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-2xl p-6 sm:p-8 space-y-5 shadow-[var(--vk-shadow)]">
        <div className="space-y-1">
          <h2 className="font-serif text-2xl font-medium text-[var(--vk-ink)]">
            {t('theme.title')}
          </h2>
          <p className="text-xs text-[var(--vk-muted)]">{t('theme.subtitle')}</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {themeOptions.map((opt) => {
            const active = theme === opt.id;
            const Icon = opt.icon;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTheme(opt.id)}
                className={`p-5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-4 ${
                  active
                    ? 'bg-[var(--vk-beige)] border-[var(--vk-primary)]'
                    : 'bg-[var(--vk-bg)] border-[var(--vk-border)] hover:border-[var(--vk-primary)]/50'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center ${
                        active
                          ? 'bg-[var(--vk-primary)] text-[var(--vk-btn-fg)]'
                          : 'bg-[var(--vk-surface)] text-[var(--vk-ink)] border border-[var(--vk-border)]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <span className="font-medium text-sm text-[var(--vk-ink)]">
                      {opt.label}
                    </span>
                  </div>
                  {active && <Check className="w-4 h-4 text-[var(--vk-primary)] shrink-0" />}
                </div>

                <p className="text-xs text-[var(--vk-muted)] leading-relaxed">{opt.desc}</p>

                <div className="flex items-center justify-between pt-2 border-t border-[var(--vk-border)]">
                  <div className="flex items-center gap-1.5">
                    {opt.swatches.map((hex, i) => (
                      <span
                        key={i}
                        style={{ backgroundColor: hex }}
                        className="w-4 h-4 rounded-full border border-[var(--vk-border)]"
                      />
                    ))}
                  </div>
                  {active && (
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--vk-gold)]">
                      {t('theme.activeNow')}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Live Preview Card */}
      {showPreview && (
        <section className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-2xl p-6 sm:p-8 space-y-4 shadow-[var(--vk-shadow)]">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-serif text-xl font-medium text-[var(--vk-ink)]">
              {t('settings.previewTitle')}
            </h3>
            <span className="text-[11px] font-medium text-[var(--vk-gold)] uppercase tracking-wider">
              {resolvedTheme === 'dark' ? t('theme.dark') : t('theme.light')}
            </span>
          </div>

          <div className="p-5 rounded-xl bg-[var(--vk-bg)] border border-[var(--vk-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-mono font-semibold text-[var(--vk-primary)]">
                  {t('settings.previewOrderCode')}
                </span>
                <span aria-hidden="true" className="text-[var(--vk-muted)]">·</span>
                <span className="text-[var(--vk-emerald)] font-medium">
                  {t('settings.previewStatus')}
                </span>
              </div>
              <p className="font-serif text-xl text-[var(--vk-ink)]">
                {t('settings.previewGarment')}
              </p>
              <p className="text-xs text-[var(--vk-muted)]">{t('settings.previewNote')}</p>
            </div>

            <div className="flex flex-col sm:items-end gap-2.5 shrink-0">
              <p className="text-lg font-semibold text-[var(--vk-primary)] tabular-nums">
                {t('settings.previewPrice')}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3.5 py-2 rounded-lg bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium">
                  {t('settings.previewPrimaryBtn')}
                </span>
                <span className="px-3.5 py-2 rounded-lg border border-[var(--vk-border)] text-[var(--vk-ink)] text-xs font-medium">
                  {t('settings.previewSecondaryBtn')}
                </span>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
