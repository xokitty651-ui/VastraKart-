import React, { useEffect, useState } from 'react';
import { Languages } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { usePreferences } from '../context/PreferencesContext';
import { SUPPORTED_LANGUAGES } from '../types';

interface DynamicTranslateTextProps {
  text?: string | null;
  className?: string;
  compact?: boolean;
}

/**
 * Displays dynamic user-generated content (service descriptions, stitching notes,
 * notifications, reviews, or support messages) in its original text by default,
 * while giving users a single-click option to translate into their active language
 * and toggle back to the original text anytime.
 */
export function DynamicTranslateText({ text, className = '', compact = false }: DynamicTranslateTextProps) {
  const { t } = useTranslation();
  const { language } = usePreferences();
  const [translated, setTranslated] = useState<string | null>(null);
  const [showingTranslated, setShowingTranslated] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorNote, setErrorNote] = useState<string | null>(null);

  useEffect(() => {
    setTranslated(null);
    setShowingTranslated(false);
    setErrorNote(null);
  }, [text, language]);

  if (!text || !text.trim()) return null;

  const activeLangMeta = SUPPORTED_LANGUAGES.find((l) => l.code === language);
  const langLabel = activeLangMeta?.nativeName || language.toUpperCase();

  const handleToggle = async () => {
    if (showingTranslated) {
      setShowingTranslated(false);
      return;
    }
    if (translated) {
      setShowingTranslated(true);
      return;
    }
    setLoading(true);
    setErrorNote(null);
    try {
      const res = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, targetLanguage: language }),
      });
      const data = (await res.json().catch(() => ({}))) as { translatedText?: string; error?: string };
      if (!res.ok || !data.translatedText) {
        setErrorNote(res.status === 503 ? t('common.translationUnavailable') : data.error || t('common.translationUnavailable'));
        return;
      }
      setTranslated(data.translatedText);
      setShowingTranslated(true);
    } catch {
      setErrorNote(t('common.translationUnavailable'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-1">
      <p className={className}>{showingTranslated && translated ? translated : text}</p>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleToggle}
          disabled={loading}
          className={`inline-flex items-center gap-1 font-medium text-[var(--vk-gold)] hover:underline cursor-pointer disabled:opacity-50 ${
            compact ? 'text-[10px]' : 'text-[11px]'
          }`}
        >
          <Languages className="w-3 h-3 shrink-0" />
          <span>
            {loading
              ? t('common.translating')
              : showingTranslated
              ? t('common.showOriginal')
              : t('common.translateTo', { lang: langLabel })}
          </span>
        </button>
        {showingTranslated && (
          <span className="text-[10px] text-[var(--vk-muted)]">
            · {t('common.translatedBadge')}
          </span>
        )}
      </div>
      {errorNote && (
        <p className="text-[10px] text-[var(--vk-couture)] leading-snug">{errorNote}</p>
      )}
    </div>
  );
}
