import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Sparkles, Trash2, ArrowRight, Lock, Palette, Ruler } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AtelierGridSkeleton } from '../components/TailoringSkeletons';
import { DynamicTranslateText } from '../components/DynamicTranslateText';
import { translateCategory, translateFabricTexture, translateWeave, translateZari } from '../i18n';
import type { SavedDesign } from '../types';

export function SavedDesignsPage() {
  const { t } = useTranslation();
  const { user, loading: authLoading, apiFetch, pushToast } = useAuth();
  const [designs, setDesigns] = useState<SavedDesign[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDesigns = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{ designs: SavedDesign[] }>('/api/saved-designs');
      setDesigns(res.designs || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.generic'));
    } finally {
      setLoading(false);
    }
  }, [user, apiFetch, t]);

  useEffect(() => {
    if (!authLoading) {
      loadDesigns();
    }
  }, [authLoading, loadDesigns]);

  const handleDelete = async (id: number) => {
    try {
      await apiFetch(`/api/saved-designs/${id}`, { method: 'DELETE' });
      setDesigns((prev) => prev.filter((d) => d.id !== id));
      pushToast(t('savedDesigns.deleteTitle'), t('common.delete'), 'info');
    } catch (err) {
      pushToast(t('errors.generic'), err instanceof Error ? err.message : t('errors.generic'), 'error');
    }
  };

  if (authLoading || loading) {
    return (
      <div className="bg-[var(--vk-bg)] min-h-screen py-16">
        <div className="max-w-7xl mx-auto px-6 lg:px-10 space-y-8">
          <div className="h-8 w-64 rounded vk-skeleton-bar" />
          <AtelierGridSkeleton cards={3} label={t('common.loading')} />
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="bg-[var(--vk-bg)] min-h-screen py-20 text-[var(--vk-ink)]">
        <div className="max-w-2xl mx-auto px-6">
          <div className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-2xl p-10 text-center space-y-5 shadow-[var(--vk-shadow)]">
            <div className="w-12 h-12 mx-auto rounded-xl bg-[var(--vk-beige)] border border-[var(--vk-border)] flex items-center justify-center text-[var(--vk-gold)]">
              <Lock className="w-5 h-5" />
            </div>
            <p className="text-[11px] font-semibold tracking-[0.2em] uppercase text-[var(--vk-gold)]">
              {t('savedDesigns.eyebrow')}
            </p>
            <h1 className="font-serif text-4xl font-medium text-[var(--vk-ink)]">
              {t('savedDesigns.title')}
            </h1>
            <p className="text-sm text-[var(--vk-muted)]">
              {t('savedDesigns.signInRequired')}
            </p>
            <Link
              to="/auth?redirect=%2Fsaved-designs"
              className="inline-flex items-center gap-2 px-6 py-3 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-lg hover:bg-[var(--vk-primary-hover)] transition-colors"
            >
              {t('nav.signIn')} <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[var(--vk-bg)] min-h-screen py-12 md:py-16 text-[var(--vk-ink)] transition-colors">
      <div className="max-w-7xl mx-auto px-6 lg:px-10 space-y-10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8 border-b border-[var(--vk-border)]">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.2em] uppercase text-[var(--vk-gold)] mb-2">
              {t('savedDesigns.eyebrow')}
            </p>
            <h1 className="font-serif text-4xl font-medium text-[var(--vk-ink)]">{t('savedDesigns.title')}</h1>
            <p className="text-xs text-[var(--vk-muted)] mt-1">
              {t('savedDesigns.subtitle')} ({designs.length})
            </p>
          </div>
          <Link
            to="/studio-3d"
            className="inline-flex items-center gap-2 px-5 py-3 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-lg hover:bg-[var(--vk-primary-hover)] transition-colors whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5 text-[var(--vk-gold)]" />
            {t('savedDesigns.newDesignBtn')}
          </Link>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-800/60 text-xs text-red-800 dark:text-red-200 flex items-center justify-between">
            <span>{error}</span>
            <button type="button" onClick={loadDesigns} className="underline font-medium cursor-pointer">
              {t('common.retry')}
            </button>
          </div>
        )}

        {designs.length === 0 ? (
          <div className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-2xl p-14 text-center space-y-4">
            <Palette className="w-8 h-8 text-[var(--vk-gold)] mx-auto" />
            <h2 className="font-serif text-3xl font-medium text-[var(--vk-ink)]">{t('savedDesigns.emptyTitle')}</h2>
            <p className="text-sm text-[var(--vk-muted)] max-w-md mx-auto">
              {t('savedDesigns.emptyDesc')}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link
                to="/studio-3d"
                className="inline-flex items-center gap-2 px-6 py-3 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-lg hover:bg-[var(--vk-primary-hover)]"
              >
                {t('savedDesigns.customizeIn3d')} <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <Link
                to="/explore"
                className="px-6 py-3 border border-[var(--vk-border)] text-[var(--vk-ink)] text-xs font-medium rounded-lg hover:border-[var(--vk-primary)]"
              >
                {t('cart.exploreBtn')}
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
            {designs.map((d) => {
              const cfg = d.config_json || {};
              const colorHex = typeof cfg.primaryColor === 'string' ? cfg.primaryColor : '#141B29';
              const colorName = typeof cfg.colorName === 'string' ? cfg.colorName : '';
              const weave = typeof cfg.fabricWeave === 'string' ? cfg.fabricWeave : 'banarasi';
              const texture = typeof cfg.fabricTexture === 'string' ? cfg.fabricTexture : 'silk';
              const zari = typeof cfg.zariTrim === 'string' ? cfg.zariTrim : 'gold';

              return (
                <div
                  key={d.id}
                  className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-2xl overflow-hidden flex flex-col justify-between transition-all hover:border-[var(--vk-primary)]/45 hover:shadow-[var(--vk-shadow)]"
                >
                  <div>
                    <div className="aspect-[4/3] bg-[var(--vk-beige)] border-b border-[var(--vk-border)] relative overflow-hidden flex items-center justify-center">
                      {d.snapshot_url ? (
                        <img src={d.snapshot_url} alt={d.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                      ) : (
                        <div className="flex flex-col items-center gap-2 p-6 text-center">
                          <span
                            className="w-12 h-12 rounded-full border-2 border-[var(--vk-surface)] shadow-sm"
                            style={{ backgroundColor: colorHex }}
                          />
                          <p className="text-xs font-medium text-[var(--vk-ink)]">{colorName}</p>
                          <p className="text-[11px] text-[var(--vk-muted)]">
                            {translateFabricTexture(texture, t)} · {translateWeave(weave, t)} · {translateZari(zari, t)}
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="p-6 space-y-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[var(--vk-gold)] uppercase tracking-wider">
                          {translateCategory(d.category, t)}
                        </span>
                        <span className="text-[11px] text-[var(--vk-muted)] tabular-nums">
                          {new Date(d.created_at).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </span>
                      </div>
                      <h3 className="font-serif text-2xl font-medium text-[var(--vk-ink)]">{d.title}</h3>
                      {d.notes ? (
                        <div className="text-xs text-[var(--vk-muted)] leading-relaxed">
                          <DynamicTranslateText text={d.notes} compact />
                        </div>
                      ) : (
                        <p className="text-xs text-[var(--vk-muted)] leading-relaxed line-clamp-2">
                          {colorName} · {translateWeave(weave, t)} · {translateZari(zari, t)}
                        </p>
                      )}
                      {(cfg.chestInches || cfg.waistInches) && (
                        <p className="text-[11px] text-[var(--vk-emerald)] font-mono tabular-nums inline-flex items-center gap-1.5 pt-1">
                          <Ruler className="w-3 h-3 text-[var(--vk-gold)]" />
                          {t('studio.chestLabel')} {String(cfg.chestInches || '—')}" · {t('studio.waistLabel')} {String(cfg.waistInches || '—')}"
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="px-6 py-4 border-t border-[var(--vk-border)] bg-[var(--vk-bg)]/70 flex items-center justify-between gap-3">
                    <Link
                      to={`/order?savedDesignId=${d.id}`}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-lg hover:bg-[var(--vk-primary-hover)] transition-colors"
                    >
                      {t('savedDesigns.commissionBtn')} <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleDelete(d.id)}
                      aria-label={t('savedDesigns.deleteTitle')}
                      className="p-2.5 text-[var(--vk-muted)] hover:text-red-600 dark:hover:text-red-400 border border-[var(--vk-border)] rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
