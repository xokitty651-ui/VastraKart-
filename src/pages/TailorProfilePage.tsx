import React, { useCallback, useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Star, MapPin, Clock, Phone, ArrowLeft, ArrowRight, Award, Navigation, Flag } from 'lucide-react';
import { MediaFrame } from '../components/AtelierVisual';
import { AtelierGridSkeleton, OrderListSkeleton } from '../components/TailoringSkeletons';
import { DynamicTranslateText } from '../components/DynamicTranslateText';
import { useAuth } from '../context/AuthContext';
import { translateCategory } from '../i18n';
import type { Shop } from '../types';

export function TailorProfilePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { user, apiFetch, subscribeShopUpdates, pushToast } = useAuth();

  const [shop, setShop] = useState<Shop | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewMessage, setReviewMessage] = useState('');

  const [showReport, setShowReport] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportSubmitting, setReportSubmitting] = useState(false);

  const loadShop = useCallback(() => {
    setLoading(true);
    fetch(`/api/shops/${id}`)
      .then((r) => {
        if (!r.ok) throw new Error(t('shop.atelierNotFound'));
        return r.json();
      })
      .then((data) => setShop(data.shop))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id, t]);

  useEffect(() => {
    loadShop();
    return subscribeShopUpdates((payload) => {
      if (!payload.shopId || String(payload.shopId) === String(id)) {
        loadShop();
      }
    });
  }, [id, loadShop, subscribeShopUpdates]);

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewComment.trim() || !shop) return;
    setReviewSubmitting(true);
    setReviewMessage('');
    try {
      await apiFetch('/api/reviews', {
        method: 'POST',
        body: JSON.stringify({
          shop_id: shop.id,
          rating: reviewRating,
          comment: reviewComment.trim(),
        }),
      });
      setReviewComment('');
      setReviewMessage(t('shop.reviewPublished', { defaultValue: 'Thank you. Your review has been published.' }));
      loadShop();
    } catch (err) {
      setReviewMessage(err instanceof Error ? err.message : t('errors.generic'));
    } finally {
      setReviewSubmitting(false);
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shop || !reportReason.trim()) return;
    setReportSubmitting(true);
    try {
      await apiFetch(`/api/shops/${shop.id}/report`, {
        method: 'POST',
        body: JSON.stringify({ reason: reportReason.trim() }),
      });
      setReportReason('');
      setShowReport(false);
      pushToast(t('shop.reportShop'), t('shop.reportSubmitted'), 'info');
    } catch (err) {
      pushToast(t('errors.generic'), err instanceof Error ? err.message : t('errors.generic'), 'error');
    } finally {
      setReportSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-[var(--vk-bg)] min-h-screen">
        <div className="max-w-7xl mx-auto px-6 lg:px-10 py-14 space-y-8">
          <div className="h-8 w-44 rounded vk-skeleton-bar" />
          <OrderListSkeleton rows={1} label={t('common.loading')} />
          <AtelierGridSkeleton cards={3} label={t('common.loading')} />
        </div>
      </div>
    );
  }

  if (error || !shop) {
    return (
      <div className="bg-[var(--vk-bg)] min-h-screen text-[var(--vk-ink)]">
        <div className="max-w-3xl mx-auto px-6 py-24 text-center space-y-5">
          <h1 className="font-serif text-4xl text-[var(--vk-ink)]">{t('shop.atelierNotFound')}</h1>
          <p className="text-sm text-[var(--vk-muted)]">{error || t('common.noData')}</p>
          <Link
            to="/explore"
            className="inline-flex items-center gap-2 px-6 py-3 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] hover:bg-[var(--vk-primary-hover)] text-xs font-medium rounded-md transition-colors whitespace-nowrap"
          >
            {t('shop.backToExplore')}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[var(--vk-bg)] min-h-screen py-10 md:py-16 text-[var(--vk-ink)]">
      <div className="max-w-7xl mx-auto px-6 lg:px-10 space-y-16">
        <div>
          <Link
            to="/explore"
            className="inline-flex items-center gap-2 text-xs font-medium text-[var(--vk-muted)] hover:text-[var(--vk-gold)] transition-colors mb-8"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {t('shop.backToExplore')}
          </Link>

          {/* Shop Hero Banner */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-7 rounded-xl overflow-hidden border border-[var(--vk-border)] bg-[var(--vk-beige)] min-h-[340px]">
              <MediaFrame
                src={shop.cover_image}
                variant={shop.banner_variant}
                priority
                className="w-full h-full min-h-[340px]"
                alt={shop.name}
              />
            </div>

            <div className="lg:col-span-5 bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-8 md:p-10 flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--vk-muted)]">
                  <span>{shop.neighborhood}, {shop.city}</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-[var(--vk-ink)] font-medium tabular-nums">
                    <Star className="w-3.5 h-3.5 fill-[var(--vk-gold)] text-[var(--vk-gold)]" />
                    {shop.review_count > 0
                      ? `${shop.rating_avg.toFixed(1)} (${t('explore.reviewsCount', { count: shop.review_count })})`
                      : t('explore.newAtelier')}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className={shop.is_available === 0 ? 'text-[var(--vk-couture)] font-medium' : 'text-[var(--vk-emerald)] font-medium'}>
                    {shop.is_available === 0 ? t('shop.unavailableBadge') : t('tailor.toggleAvailability')}
                  </span>
                </div>

                <h1 className="font-serif text-4xl font-medium text-[var(--vk-ink)]">{shop.name}</h1>
                <div className="text-sm text-[var(--vk-muted)] leading-relaxed">
                  <DynamicTranslateText text={shop.bio} />
                </div>

                <div className="pt-4 border-t border-[var(--vk-border)] space-y-3 text-xs text-[var(--vk-ink)]">
                  <p className="flex items-start gap-2.5">
                    <Award className="w-4 h-4 text-[var(--vk-gold)] shrink-0 mt-0.5" />
                    <span>
                      <strong>{shop.owner_name}</strong> · <span className="tabular-nums">{t('shop.experience', { years: shop.experience_years })}</span>
                    </span>
                  </p>
                  <p className="flex items-start gap-2.5">
                    <MapPin className="w-4 h-4 text-[var(--vk-gold)] shrink-0 mt-0.5" />
                    <span>
                      {shop.address}
                      {shop.pincode ? ` · ${shop.pincode}` : ''}
                    </span>
                  </p>
                  <p className="flex items-start gap-2.5">
                    <Clock className="w-4 h-4 text-[var(--vk-gold)] shrink-0 mt-0.5" />
                    <span>{t('shop.workingHours')}: {shop.working_hours}</span>
                  </p>
                  <p className="flex items-start gap-2.5">
                    <Phone className="w-4 h-4 text-[var(--vk-gold)] shrink-0 mt-0.5" />
                    <span className="tabular-nums">{shop.phone}</span>
                  </p>
                </div>
              </div>

              <div className="pt-4 border-t border-[var(--vk-border)] space-y-3">
                <div className="flex flex-col sm:flex-row gap-3">
                  <Link
                    to={`/order?shopId=${shop.id}`}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-md hover:bg-[var(--vk-primary-hover)] transition-colors whitespace-nowrap"
                  >
                    {t('shop.commissionBtn')}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                  <Link
                    to={`/order?shopId=${shop.id}&measurement=home_visit`}
                    className="inline-flex items-center justify-center px-5 py-3.5 border border-[var(--vk-border)] text-[var(--vk-ink)] text-xs font-medium rounded-md hover:border-[var(--vk-gold)] transition-colors whitespace-nowrap"
                  >
                    {t('order.homeVisitMeas')}
                  </Link>
                </div>
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${shop.lat},${shop.lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium text-[var(--vk-ink)] bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-md hover:border-[var(--vk-gold)] transition-colors whitespace-nowrap"
                >
                  <Navigation className="w-3.5 h-3.5 text-[var(--vk-gold)]" />
                  {t('shop.directionsBtn')}
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Portfolio Gallery */}
        <section className="space-y-8">
          <div>
            <p className="text-xs font-semibold tracking-[0.16em] text-[var(--vk-gold)] mb-2">
              {t('shop.verifiedBoutique')}
            </p>
            <h2 className="font-serif text-3xl font-medium text-[var(--vk-ink)]">{t('shop.portfolioTitle')}</h2>
          </div>

          {shop.portfolio_images.length === 0 ? (
            <p className="text-sm text-[var(--vk-muted)]">{t('shop.noPortfolio')}</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {shop.portfolio_images.map((item, idx) => (
                <div
                  key={`${item.title}-${idx}`}
                  className="bg-[var(--vk-surface)] rounded-lg border border-[var(--vk-border)] overflow-hidden"
                >
                  <div className="aspect-[4/3] bg-[var(--vk-beige)]">
                    <MediaFrame
                      src={item.image_url}
                      alt={item.title}
                      variant={item.variant || shop.banner_variant}
                      className="w-full h-full"
                    />
                  </div>
                  <div className="p-6 space-y-1.5">
                    <p className="text-xs text-[var(--vk-emerald)] font-medium">
                      {translateCategory(item.category, t)}
                    </p>
                    <h3 className="font-serif text-xl font-medium text-[var(--vk-ink)]">{item.title}</h3>
                    {item.note && (
                      <div className="text-xs text-[var(--vk-muted)] leading-relaxed">
                        <DynamicTranslateText text={item.note} compact />
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Stitching Services & Pricing */}
        <section className="space-y-8">
          <div>
            <p className="text-xs font-semibold tracking-[0.16em] text-[var(--vk-gold)] mb-2">
              {t('shop.verifiedBoutique')}
            </p>
            <h2 className="font-serif text-3xl font-medium text-[var(--vk-ink)]">
              {t('shop.servicesTitle')}
            </h2>
          </div>

          <div className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl divide-y divide-[var(--vk-border)]">
            {shop.services.length === 0 ? (
              <div className="p-8 text-center text-sm text-[var(--vk-muted)]">
                {t('shop.noServices')}
              </div>
            ) : (
              shop.services.map((service) => (
                <div
                  key={service.id}
                  className="p-6 md:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6"
                >
                  <div className="flex items-start gap-4 max-w-2xl">
                    {service.image_url && (
                      <img
                        src={service.image_url}
                        alt={service.title}
                        referrerPolicy="no-referrer"
                        className="w-20 h-20 object-cover rounded-lg border border-[var(--vk-border)] shrink-0 bg-[var(--vk-beige)]"
                      />
                    )}
                    <div className="space-y-1.5">
                      <p className="text-xs text-[var(--vk-gold)] font-semibold">
                        {translateCategory(service.garment_category, t)}
                      </p>
                      <h3 className="font-serif text-2xl font-medium text-[var(--vk-ink)]">{service.title}</h3>
                      <div className="text-sm text-[var(--vk-muted)]">
                        <DynamicTranslateText text={service.description} compact />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between md:justify-end gap-8 shrink-0">
                    <div className="text-left md:text-right">
                      <p className="text-lg font-semibold text-[var(--vk-ink)] tabular-nums">
                        ₹{service.base_price}
                      </p>
                      <p className="text-xs text-[var(--vk-muted)] tabular-nums">
                        {t('shop.turnaround', { days: service.estimated_days })}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        navigate(
                          `/order?shopId=${shop.id}&serviceId=${service.id}&category=${encodeURIComponent(
                            service.garment_category
                          )}`
                        )
                      }
                      className="px-5 py-2.5 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-md hover:bg-[var(--vk-primary-hover)] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {t('shop.selectService')}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Customer Reviews */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-12 pt-4">
          <div className="lg:col-span-7 space-y-6">
            <div>
              <p className="text-xs font-semibold tracking-[0.16em] text-[var(--vk-gold)] mb-2">
                {t('shop.verifiedBoutique')}
              </p>
              <h2 className="font-serif text-3xl font-medium text-[var(--vk-ink)]">
                {t('shop.reviewsTitle')} (<span className="tabular-nums">{shop.reviews?.length || 0}</span>)
              </h2>
            </div>

            {!shop.reviews || shop.reviews.length === 0 ? (
              <p className="text-sm text-[var(--vk-muted)]">{t('shop.noReviews')}</p>
            ) : (
              <div className="space-y-5">
                {shop.reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-lg p-6 space-y-3"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[var(--vk-ink)]">{rev.customer_name}</span>
                      <span className="inline-flex items-center gap-1 text-[var(--vk-ink)] tabular-nums">
                        <Star className="w-3.5 h-3.5 fill-[var(--vk-gold)] text-[var(--vk-gold)]" />
                        {rev.rating}.0
                      </span>
                    </div>
                    <div className="text-sm text-[var(--vk-ink)]/90 leading-relaxed">
                      <DynamicTranslateText text={rev.comment} compact />
                    </div>
                    <p className="text-xs text-[var(--vk-muted)] tabular-nums">
                      {new Date(rev.created_at).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-5">
            <div className="bg-[var(--vk-beige)] border border-[var(--vk-border)] rounded-xl p-8 space-y-5">
              <h3 className="font-serif text-2xl font-medium text-[var(--vk-ink)]">{t('customer.rateReview')}</h3>
              {user ? (
                <form onSubmit={handleReviewSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-[var(--vk-ink)] mb-2">{t('customer.ratingLabel')}</label>
                    <div className="flex items-center gap-2">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setReviewRating(star)}
                          className={`p-2 rounded-md border transition-colors cursor-pointer ${
                            reviewRating >= star
                              ? 'bg-[var(--vk-surface)] border-[var(--vk-gold)] text-[var(--vk-gold)]'
                              : 'bg-transparent border-[var(--vk-border)] text-[var(--vk-muted)]'
                          }`}
                        >
                          <Star className={`w-4 h-4 ${reviewRating >= star ? 'fill-[var(--vk-gold)]' : ''}`} />
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--vk-ink)] mb-2">{t('customer.rateReview')}</label>
                    <textarea
                      rows={4}
                      required
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      placeholder={t('customer.reviewCommentPlaceholder')}
                      className="w-full px-4 py-3 bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-md text-sm text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-gold)]"
                    />
                  </div>
                  {reviewMessage && <p className="text-xs text-[var(--vk-emerald)] font-medium">{reviewMessage}</p>}
                  <button
                    type="submit"
                    disabled={reviewSubmitting}
                    className="w-full py-3 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-md hover:bg-[var(--vk-primary-hover)] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {reviewSubmitting ? t('common.submitting') : t('customer.submitReviewBtn')}
                  </button>
                </form>
              ) : (
                <div className="space-y-4">
                  <p className="text-sm text-[var(--vk-muted)]">
                    {t('order.authGateDesc')}
                  </p>
                  <Link
                    to="/auth"
                    className="inline-block px-5 py-2.5 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] hover:bg-[var(--vk-primary-hover)] text-xs font-medium rounded-md transition-colors whitespace-nowrap"
                  >
                    {t('nav.signIn')}
                  </Link>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Report Atelier Option */}
        <section className="pt-4 border-t border-[var(--vk-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="text-xs text-[var(--vk-muted)]">
            {t('shop.reportModalTitle')}
          </div>
          {user ? (
            <button
              type="button"
              onClick={() => setShowReport((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--vk-gold)] hover:underline cursor-pointer self-start whitespace-nowrap"
            >
              <Flag className="w-3.5 h-3.5" />
              {showReport ? t('common.close') : t('shop.reportShop')}
            </button>
          ) : (
            <Link to="/auth" className="text-xs font-medium text-[var(--vk-gold)] hover:underline whitespace-nowrap">
              {t('nav.signIn')} · {t('shop.reportShop')}
            </Link>
          )}
        </section>

        {showReport && user && (
          <form
            onSubmit={handleReportSubmit}
            className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-6 space-y-3 max-w-xl"
          >
            <p className="text-xs font-semibold text-[var(--vk-ink)]">{t('shop.reportModalTitle')} — {shop.name}</p>
            <textarea
              required
              rows={3}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder={t('shop.reportReasonPlaceholder')}
              className="w-full px-3.5 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded text-xs text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-gold)]"
            />
            <button
              type="submit"
              disabled={reportSubmitting}
              className="px-5 py-2 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded hover:bg-[var(--vk-primary-hover)] cursor-pointer disabled:opacity-50 transition-colors"
            >
              {reportSubmitting ? t('common.submitting') : t('shop.submitReport')}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
