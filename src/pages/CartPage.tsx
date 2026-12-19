import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ShoppingBag, ArrowRight, Trash2, Sparkles, Scissors } from 'lucide-react';
import { OrderListSkeleton } from '../components/TailoringSkeletons';
import { DynamicTranslateText } from '../components/DynamicTranslateText';
import { useAuth } from '../context/AuthContext';
import { translateCategory } from '../i18n';
import type { Shop } from '../types';

const DRAFT_KEY = 'vastrakart_order_draft_v2';

interface DraftData {
  step?: number;
  garmentCategory?: string;
  selectedShopId?: number | null;
  selectedServiceId?: number | null;
  conciergePlaceId?: string;
  conciergeAtelierName?: string;
  designNotes?: string;
  measurementMode?: 'manual' | 'home_visit';
  pickupMode?: 'pickup' | 'dropoff';
  pickupSlot?: string;
  preferredDate?: string;
  express?: boolean;
  referenceImages?: string[];
}

export function CartPage() {
  const { t } = useTranslation();
  const { publicConfig, refreshCartCount, pushToast } = useAuth();
  const navigate = useNavigate();

  const [draft, setDraft] = useState<DraftData | null>(() => {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as DraftData;
      return parsed && parsed.garmentCategory ? parsed : null;
    } catch {
      return null;
    }
  });
  const [shop, setShop] = useState<Shop | null>(null);
  const [loadingShop, setLoadingShop] = useState(Boolean(draft?.selectedShopId));

  useEffect(() => {
    if (draft?.selectedShopId) {
      setLoadingShop(true);
      fetch(`/api/shops/${draft.selectedShopId}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.shop) setShop(data.shop);
        })
        .catch(() => {})
        .finally(() => setLoadingShop(false));
    } else {
      setLoadingShop(false);
    }
  }, [draft?.selectedShopId]);

  const handleClear = () => {
    localStorage.removeItem(DRAFT_KEY);
    setDraft(null);
    setShop(null);
    refreshCartCount();
    pushToast(t('cart.removeItem'), t('cart.emptyTitle'), 'info');
  };

  const activeService =
    shop?.services?.find((sv) => sv.id === draft?.selectedServiceId) ||
    shop?.services?.find((sv) => sv.garment_category === draft?.garmentCategory) ||
    shop?.services?.[0];

  const basePrice = activeService?.base_price || shop?.starting_price || 0;
  const pickupFee = draft?.pickupMode === 'pickup' ? publicConfig.pickupFee : 0;
  const expressFee = draft?.express ? publicConfig.expressFee : 0;
  const totalEstimate = basePrice + pickupFee + expressFee;

  return (
    <div className="bg-[var(--vk-bg)] min-h-screen py-12 md:py-16 text-[var(--vk-ink)] transition-colors">
      <div className="max-w-5xl mx-auto px-6 lg:px-10 space-y-10">
        <div className="pb-8 border-b border-[var(--vk-border)] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.2em] uppercase text-[var(--vk-gold)] mb-2">
              {t('cart.eyebrow')}
            </p>
            <h1 className="font-serif text-4xl font-medium text-[var(--vk-ink)]">{t('cart.title')}</h1>
          </div>
          <Link
            to="/saved-designs"
            className="text-xs font-medium text-[var(--vk-ink)] hover:text-[var(--vk-gold)] transition-colors"
          >
            {t('nav.savedDesigns')} →
          </Link>
        </div>

        {!draft ? (
          <div className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-2xl p-14 text-center space-y-5 shadow-[var(--vk-shadow)]">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[var(--vk-beige)] border border-[var(--vk-border)] flex items-center justify-center text-[var(--vk-gold)]">
              <ShoppingBag className="w-6 h-6" />
            </div>
            <h2 className="font-serif text-3xl font-medium text-[var(--vk-ink)]">{t('cart.emptyTitle')}</h2>
            <p className="text-sm text-[var(--vk-muted)] max-w-md mx-auto">
              {t('cart.emptyDesc')}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link
                to="/explore"
                className="inline-flex items-center gap-2 px-6 py-3 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-lg hover:bg-[var(--vk-primary-hover)]"
              >
                <Scissors className="w-3.5 h-3.5" />
                {t('cart.exploreBtn')}
              </Link>
              <Link
                to="/studio-3d"
                className="inline-flex items-center gap-2 px-6 py-3 border border-[var(--vk-border)] text-[var(--vk-ink)] text-xs font-medium rounded-lg hover:border-[var(--vk-primary)]"
              >
                <Sparkles className="w-3.5 h-3.5 text-[var(--vk-gold)]" />
                {t('cart.openStudioBtn')}
              </Link>
            </div>
          </div>
        ) : loadingShop ? (
          <OrderListSkeleton rows={1} label={t('common.loading')} />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-8 bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-2xl p-7 space-y-6">
              <div className="flex items-start justify-between gap-4 pb-5 border-b border-[var(--vk-border)]">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--vk-gold)]">
                    {t('cart.eyebrow')} · {Math.min(5, Math.max(1, Number(draft.step) || 1))} / 5
                  </p>
                  <h2 className="font-serif text-3xl font-medium text-[var(--vk-ink)] mt-1">
                    {translateCategory(draft.garmentCategory || '', t)}
                  </h2>
                  <p className="text-xs text-[var(--vk-muted)] mt-1">
                    {shop
                      ? `${shop.name} (${shop.neighborhood}, ${shop.city})`
                      : draft.conciergeAtelierName || t('order.atelierLabel')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleClear}
                  className="inline-flex items-center gap-1.5 text-xs text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> {t('cart.removeItem')}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="p-4 rounded-xl bg-[var(--vk-bg)] border border-[var(--vk-border)]">
                  <p className="text-[var(--vk-muted)]">{t('order.fitMeasSummary')}</p>
                  <p className="font-medium text-[var(--vk-ink)] mt-1">
                    {draft.measurementMode === 'home_visit' ? t('order.homeVisitMeas') : t('order.manualMeas')}
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-[var(--vk-bg)] border border-[var(--vk-border)]">
                  <p className="text-[var(--vk-muted)]">{t('order.logisticsSummary')}</p>
                  <p className="font-medium text-[var(--vk-ink)] mt-1">
                    {draft.pickupMode === 'pickup'
                      ? `${t('order.doorstepPickup')} (${draft.pickupSlot || '—'})`
                      : `${t('order.boutiqueDropoff')} (${draft.pickupSlot || '—'})`}
                  </p>
                </div>
              </div>

              {draft.designNotes && (
                <div className="p-4 rounded-xl bg-[var(--vk-bg)] border border-[var(--vk-border)] text-xs">
                  <p className="text-[var(--vk-muted)] mb-1">{t('order.stylingNotesLabel')}</p>
                  <DynamicTranslateText text={draft.designNotes} compact />
                </div>
              )}

              {draft.referenceImages && draft.referenceImages.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {draft.referenceImages.map((url) => (
                    <img
                      key={url}
                      src={url}
                      alt="Reference"
                      referrerPolicy="no-referrer"
                      className="w-16 h-16 object-cover rounded-lg border border-[var(--vk-border)]"
                    />
                  ))}
                </div>
              )}
            </div>

            <aside className="lg:col-span-4 bg-[var(--vk-beige)] border border-[var(--vk-border)] rounded-2xl p-7 space-y-5">
              <h3 className="font-serif text-2xl font-medium text-[var(--vk-ink)]">{t('order.liveBreakdown')}</h3>
              <div className="space-y-2.5 text-xs pt-3 border-t border-[var(--vk-border)]">
                <div className="flex justify-between">
                  <span className="text-[var(--vk-muted)]">{t('order.tailoringFee')}</span>
                  <span className="font-medium text-[var(--vk-ink)] tabular-nums">
                    {basePrice > 0 ? `₹${basePrice}` : '—'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--vk-muted)]">{t('order.pickupFeeLabel')}</span>
                  <span className="font-medium text-[var(--vk-ink)] tabular-nums">{pickupFee > 0 ? `₹${pickupFee}` : t('common.free')}</span>
                </div>
                {draft.express && (
                  <div className="flex justify-between">
                    <span className="text-[var(--vk-muted)]">{t('order.expressPriority')}</span>
                    <span className="font-medium text-[var(--vk-ink)] tabular-nums">₹{expressFee}</span>
                  </div>
                )}
                {basePrice > 0 && (
                  <div className="pt-3 border-t border-[var(--vk-border)] flex justify-between text-sm font-semibold text-[var(--vk-ink)]">
                    <span>{t('cart.totalEstimated')}</span>
                    <span className="tabular-nums text-[var(--vk-gold)]">₹{totalEstimate}</span>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => navigate('/order')}
                className="w-full py-3.5 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-lg hover:bg-[var(--vk-primary-hover)] inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {t('cart.continueCommission')} <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
