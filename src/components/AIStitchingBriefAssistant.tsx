import React, { useState } from 'react';
import { Sparkles, Check, Loader2, AlertTriangle, Scissors } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { usePreferences } from '../context/PreferencesContext';

interface AIStitchingBriefAssistantProps {
  category: string;
  fabricWeave?: string;
  shadeName?: string;
  notes: string;
  onApplyNotes: (refinedNotes: string) => void;
}

export function AIStitchingBriefAssistant({
  category,
  fabricWeave = 'banarasi',
  shadeName = '',
  notes,
  onApplyNotes,
}: AIStitchingBriefAssistantProps) {
  const { t } = useTranslation();
  const { language } = usePreferences();

  const [promptInput, setPromptInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    refinedNotes: string;
    checklist: string[];
    estimatedFabricMeters: string;
  } | null>(null);

  const handleDraft = async () => {
    setLoading(true);
    setError(null);
    try {
      const combinedNotes = [promptInput.trim(), notes.trim()].filter(Boolean).join(' · ');
      const res = await fetch('/api/ai/stitching-notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          fabricWeave,
          shadeName,
          notes: combinedNotes || `Custom bespoke ${category}`,
          language,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        refinedNotes?: string;
        checklist?: string[];
        estimatedFabricMeters?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || t('ai.unavailableMsg'));
      }
      setResult({
        refinedNotes: data.refinedNotes || '',
        checklist: Array.isArray(data.checklist) ? data.checklist : [],
        estimatedFabricMeters: data.estimatedFabricMeters || '',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : t('ai.unavailableMsg'));
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-4 rounded-xl bg-[var(--vk-beige)]/65 border border-[var(--vk-border)] space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-0.5">
          <p className="text-xs font-semibold text-[var(--vk-ink)] inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[var(--vk-gold)]" />
            <span>{t('ai.stitchingTitle')}</span>
          </p>
          <p className="text-[11px] text-[var(--vk-muted)] leading-relaxed">
            {t('ai.stitchingSubtitle')}
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          value={promptInput}
          onChange={(e) => setPromptInput(e.target.value)}
          placeholder={t('ai.stitchingPromptPlaceholder')}
          className="flex-1 px-3 py-2 bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-lg text-xs text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-gold)]"
        />
        <button
          type="button"
          disabled={loading}
          onClick={handleDraft}
          className="px-4 py-2 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-lg hover:bg-[var(--vk-primary-hover)] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
        >
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Scissors className="w-3.5 h-3.5 text-[var(--vk-gold)]" />}
          <span>{loading ? t('ai.stitchingGeneratingBtn') : t('ai.stitchingGenerateBtn')}</span>
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/35 border border-amber-300/70 dark:border-amber-700/60 text-[11px] text-amber-900 dark:text-amber-100 flex items-start gap-2">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <div className="p-3.5 rounded-lg bg-[var(--vk-surface)] border border-[var(--vk-border)] space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--vk-border)]">
            <span className="text-[11px] text-[var(--vk-muted)]">
              {t('ai.estimatedFabricLabel')}:{' '}
              <strong className="text-[var(--vk-ink)] font-mono">{result.estimatedFabricMeters}</strong>
            </span>
            <button
              type="button"
              onClick={() => {
                const fullBrief = [
                  result.refinedNotes,
                  result.checklist.length > 0 ? `\n• ${result.checklist.join('\n• ')}` : '',
                  result.estimatedFabricMeters
                    ? `\n[${t('ai.estimatedFabricLabel')}: ${result.estimatedFabricMeters}]`
                    : '',
                ]
                  .filter(Boolean)
                  .join('\n');
                onApplyNotes(fullBrief);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[var(--vk-emerald)] text-[var(--vk-btn-fg)] text-[11px] font-medium cursor-pointer hover:opacity-90 whitespace-nowrap"
            >
              <Check className="w-3 h-3" />
              <span>{t('ai.applyBriefBtn')}</span>
            </button>
          </div>
          <p className="text-xs text-[var(--vk-ink)] leading-relaxed">{result.refinedNotes}</p>
          {result.checklist.length > 0 && (
            <div className="space-y-1">
              <p className="text-[11px] font-semibold text-[var(--vk-gold)]">
                {t('ai.workshopChecklistLabel')}
              </p>
              <ul className="space-y-1 text-[11px] text-[var(--vk-muted)] list-disc pl-4">
                {result.checklist.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
