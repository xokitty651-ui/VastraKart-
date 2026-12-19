import React, { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  CheckCircle2,
  Ruler,
  MapPin,
  Bell,
  Plus,
  Trash2,
  MessageSquareWarning,
  Star,
  User as UserIcon,
  XCircle,
  Lock,
  Settings,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { OrderChatBox } from '../components/OrderChatBox';
import { OrderTrackingTimeline } from '../components/OrderTrackingTimeline';
import { DashboardTableSkeleton, OrderListSkeleton } from '../components/TailoringSkeletons';
import { DynamicTranslateText } from '../components/DynamicTranslateText';
import { IndiaCityCombobox } from '../components/IndiaCityCombobox';
import { PasswordCriteriaChecklist } from '../components/PasswordCriteriaChecklist';
import { evaluatePassword, getPasswordValidationError } from '../utils/passwordPolicy';
import { translateCategory, translateOrderStatus } from '../i18n';
import {
  CANCELLABLE_ORDER_STATUSES,
  GARMENT_CATEGORIES,
  type Order,
  type Measurement,
  type Address,
  type Complaint,
} from '../types';

type DashboardTab = 'orders' | 'measurements' | 'addresses' | 'support' | 'profile';

interface CustomerDashboardPageProps {
  initialTab?: DashboardTab;
}

export function CustomerDashboardPage({ initialTab = 'orders' }: CustomerDashboardPageProps) {
  const { t } = useTranslation();
  const {
    user,
    loading: authLoading,
    notifications,
    unreadNotificationCount,
    markNotificationRead,
    markAllNotificationsRead,
    deleteNotification,
    clearReadNotifications,
    refreshNotifications,
    apiFetch,
    refreshUser,
    subscribeOrderUpdates,
    pushToast,
  } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const resolveInitialTab = (): DashboardTab => {
    const q = searchParams.get('tab');
    if (q === 'notifications' || q === 'support') return 'support';
    if (q === 'measurements' || q === 'addresses' || q === 'profile' || q === 'orders') return q;
    return initialTab;
  };

  const [tab, setTab] = useState<DashboardTab>(resolveInitialTab);
  const [orders, setOrders] = useState<Order[]>([]);
  const [measurements, setMeasurements] = useState<Measurement[]>([]);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(null);

  useEffect(() => {
    const q = searchParams.get('tab');
    if (q === 'notifications' || q === 'support') {
      setTab('support');
    } else if (q === 'measurements' || q === 'addresses' || q === 'profile' || q === 'orders') {
      setTab(q);
    } else {
      setTab(initialTab);
    }
  }, [initialTab, searchParams]);

  // Cancel modal state
  const [cancellingOrderId, setCancellingOrderId] = useState<number | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  // Profile & password forms
  const [profileForm, setProfileForm] = useState({
    name: user?.name || '',
    phone: user?.phone || '',
    city: user?.city || 'Mumbai',
  });
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });

  // Forms
  const [newMeas, setNewMeas] = useState({
    label: '',
    garment_type: 'Blouse',
    chest: '',
    waist: '',
    hips: '',
    shoulder: '',
    sleeve_length: '',
    garment_length: '',
  });
  const [newAddr, setNewAddr] = useState({
    label: 'Home',
    full_name: '',
    phone: '',
    line1: '',
    city: 'Mumbai',
    state: 'Maharashtra',
    pincode: '',
  });
  const [supportForm, setSupportForm] = useState({ order_id: '', subject: '', description: '' });
  const [reviewOrder, setReviewOrder] = useState<Order | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [feedbackMsg, setFeedbackMsg] = useState('');

  useEffect(() => {
    if (user) {
      setProfileForm({ name: user.name, phone: user.phone, city: user.city });
    }
  }, [user]);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoadError('');
    try {
      const [oRes, mRes, aRes, cRes] = await Promise.all([
        apiFetch<{ orders: Order[] }>('/api/orders'),
        apiFetch<{ measurements: Measurement[] }>('/api/measurements'),
        apiFetch<{ addresses: Address[] }>('/api/addresses'),
        apiFetch<{ complaints: Complaint[] }>('/api/complaints'),
      ]);
      setOrders(oRes.orders || []);
      if (oRes.orders?.length > 0 && !selectedOrderId) {
        setSelectedOrderId(oRes.orders[0].id);
      }
      setMeasurements(mRes.measurements || []);
      setAddresses(aRes.addresses || []);
      setComplaints(cRes.complaints || []);
      void refreshNotifications();
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : t('errors.generic'));
    } finally {
      setLoading(false);
    }
  }, [user, apiFetch, selectedOrderId, refreshNotifications, t]);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate('/auth?redirect=/dashboard');
      return;
    }
    if (user) {
      loadData();
    }
  }, [user, authLoading, navigate, loadData]);

  // Real-time Socket.IO subscription
  useEffect(() => {
    if (!user) return;
    return subscribeOrderUpdates(() => {
      loadData();
    });
  }, [user, subscribeOrderUpdates, loadData]);

  const activeOrder = orders.find((o) => o.id === selectedOrderId) || orders[0];

  const handleCancelOrder = async () => {
    if (!cancellingOrderId) return;
    try {
      await apiFetch(`/api/orders/${cancellingOrderId}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: cancelReason }),
      });
      setCancellingOrderId(null);
      setCancelReason('');
      setFeedbackMsg(t('customer.cancelOrder'));
      pushToast(t('customer.cancelOrder'), t('status.Cancelled'), 'info');
      loadData();
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : t('errors.generic'));
    }
  };

  const handleConfirmCompleted = async (orderId: number) => {
    try {
      await apiFetch(`/api/orders/${orderId}/confirm-completed`, { method: 'POST' });
      pushToast(t('status.Completed'), t('customer.rateReview'), 'success');
      loadData();
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : t('errors.generic'));
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify(profileForm),
      });
      await refreshUser();
      setFeedbackMsg(t('customer.profileUpdated'));
      pushToast(t('common.saved'), t('customer.profileUpdated'), 'success');
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : t('errors.generic'));
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const pwdErr = getPasswordValidationError(passwordForm.newPassword);
    if (pwdErr || !evaluatePassword(passwordForm.newPassword).isValid) {
      setFeedbackMsg(pwdErr || t('auth.pwdRulesTitle'));
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setFeedbackMsg(t('auth.pwdMismatch', 'Passwords do not match.'));
      return;
    }
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: passwordForm.currentPassword,
          newPassword: passwordForm.newPassword,
        }),
      });
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      const msg = t('auth.passwordUpdated', 'Password updated successfully.');
      setFeedbackMsg(msg);
      pushToast(t('common.saved'), msg, 'success');
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : t('errors.generic'));
    }
  };

  const handleAddMeasurement = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/measurements', {
      method: 'POST',
      body: JSON.stringify({
        ...newMeas,
        chest: Number(newMeas.chest) || null,
        waist: Number(newMeas.waist) || null,
        hips: Number(newMeas.hips) || null,
        shoulder: Number(newMeas.shoulder) || null,
        sleeve_length: Number(newMeas.sleeve_length) || null,
        garment_length: Number(newMeas.garment_length) || null,
      }),
    });
    setNewMeas({
      label: '',
      garment_type: 'Blouse',
      chest: '',
      waist: '',
      hips: '',
      shoulder: '',
      sleeve_length: '',
      garment_length: '',
    });
    loadData();
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/addresses', { method: 'POST', body: JSON.stringify(newAddr) });
    setNewAddr({ label: 'Home', full_name: '', phone: '', line1: '', city: 'Mumbai', state: 'Maharashtra', pincode: '' });
    loadData();
  };

  const handleSubmitComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/complaints', {
      method: 'POST',
      body: JSON.stringify(supportForm),
    });
    setSupportForm({ order_id: '', subject: '', description: '' });
    setFeedbackMsg(t('support.ticketSuccess'));
    loadData();
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewOrder) return;
    await apiFetch('/api/reviews', {
      method: 'POST',
      body: JSON.stringify({
        shop_id: reviewOrder.shop_id,
        order_id: reviewOrder.id,
        rating: reviewRating,
        comment: reviewComment,
      }),
    });
    setReviewOrder(null);
    setReviewComment('');
    setFeedbackMsg(t('common.saved'));
  };

  if (authLoading || loading) {
    return (
      <div className="bg-[var(--vk-bg)] min-h-screen py-12 md:py-16">
        <div className="max-w-7xl mx-auto px-6 lg:px-10 space-y-8">
          <OrderListSkeleton rows={3} label={t('customer.loadingMsg')} />
          <DashboardTableSkeleton theme="atelier" kpiCount={0} rows={4} columns={4} label={t('common.loading')} />
        </div>
      </div>
    );
  }

  const isTerminalCancelled = activeOrder?.status === 'Cancelled' || activeOrder?.status === 'Rejected';

  return (
    <div className="bg-[var(--vk-bg)] min-h-screen py-12 md:py-16 text-[var(--vk-ink)]">
      <div className="max-w-7xl mx-auto px-6 lg:px-10 space-y-10">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[var(--vk-border)]">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.2em] uppercase text-[var(--vk-gold)] mb-2">
              {t('customer.eyebrow')}
            </p>
            <h1 className="font-serif text-4xl font-medium text-[var(--vk-ink)]">
              {t('customer.welcome', { name: user?.name || '' })}
            </h1>
            <p className="text-xs text-[var(--vk-muted)] mt-1">
              {user?.email} · {user?.phone} · {user?.city}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              to="/settings"
              className="inline-flex items-center gap-2 px-4 py-3 border border-[var(--vk-border)] bg-[var(--vk-surface)] text-[var(--vk-ink)] text-xs font-medium rounded-lg hover:border-[var(--vk-primary)] transition-colors whitespace-nowrap"
            >
              <Settings className="w-3.5 h-3.5 text-[var(--vk-gold)]" />
              {t('nav.settings')}
            </Link>
            <Link
              to="/order"
              className="inline-flex items-center gap-2 px-6 py-3 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-lg hover:bg-[var(--vk-primary-hover)] transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              {t('customer.newOrderBtn')}
            </Link>
          </div>
        </div>

        {/* Workspace Tabs */}
        <div className="flex flex-wrap gap-2">
          {[
            { key: 'orders', label: `${t('customer.tabs.orders')} (${orders.length})` },
            { key: 'measurements', label: `${t('customer.tabs.measurements')} (${measurements.length})` },
            { key: 'addresses', label: `${t('customer.tabs.addresses')} (${addresses.length})` },
            {
              key: 'support',
              label: `${t('customer.tabs.notifications')} & ${t('customer.tabs.support')} (${
                unreadNotificationCount > 0 ? unreadNotificationCount : notifications.length
              })`,
            },
            { key: 'profile', label: t('customer.tabs.profile') },
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key as DashboardTab)}
              className={`px-4 py-2.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap border ${
                tab === item.key
                  ? 'bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] border-[var(--vk-primary)]'
                  : 'bg-[var(--vk-surface)] border-[var(--vk-border)] text-[var(--vk-muted)] hover:text-[var(--vk-ink)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {loadError && (
          <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-800/60 text-xs text-red-800 dark:text-red-200 flex items-center justify-between">
            <span>{loadError}</span>
            <button type="button" onClick={loadData} className="underline font-medium cursor-pointer">
              {t('common.retry')}
            </button>
          </div>
        )}

        {feedbackMsg && (
          <div className="p-4 rounded-xl bg-[var(--vk-beige)] border border-[var(--vk-gold)]/40 text-xs text-[var(--vk-ink)]">
            {feedbackMsg}
          </div>
        )}

        {/* TAB 1: ORDERS & LIVE TIMELINE + CHAT */}
        {tab === 'orders' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-4 space-y-3">
              {orders.length === 0 ? (
                <div className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-2xl p-8 text-center space-y-4">
                  <p className="font-serif text-2xl text-[var(--vk-ink)]">{t('customer.noOrdersTitle')}</p>
                  <p className="text-xs text-[var(--vk-muted)]">{t('customer.noOrdersDesc')}</p>
                  <Link
                    to="/order"
                    className="inline-block px-5 py-2.5 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-lg"
                  >
                    {t('customer.newOrderBtn')}
                  </Link>
                </div>
              ) : (
                orders.map((ord) => (
                  <button
                    key={ord.id}
                    type="button"
                    onClick={() => setSelectedOrderId(ord.id)}
                    className={`w-full text-left p-5 rounded-xl border transition-colors cursor-pointer space-y-2 ${
                      activeOrder?.id === ord.id
                        ? 'bg-[var(--vk-beige)] border-[var(--vk-primary)]'
                        : 'bg-[var(--vk-surface)] border-[var(--vk-border)] hover:border-[var(--vk-primary)]/45'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-mono font-medium text-[var(--vk-ink)]">{ord.order_code}</span>
                      <span
                        className={`font-medium truncate ${
                          ord.status === 'Cancelled' || ord.status === 'Rejected'
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-[var(--vk-gold)]'
                        }`}
                      >
                        {translateOrderStatus(ord.status, t)}
                      </span>
                    </div>
                    <p className="font-serif text-xl text-[var(--vk-ink)]">
                      {translateCategory(ord.garment_category, t)}
                    </p>
                    <div className="flex items-center justify-between text-xs text-[var(--vk-muted)]">
                      <span>{ord.shop_name}</span>
                      <span className="tabular-nums font-medium text-[var(--vk-ink)]">₹{ord.total_amount}</span>
                    </div>
                  </button>
                ))
              )}
            </div>

            {activeOrder && (
              <div className="lg:col-span-8 bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-2xl p-7 md:p-9 space-y-8 shadow-[var(--vk-shadow)]">
                <div className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b border-[var(--vk-border)]">
                  <div>
                    <p className="font-mono text-xs text-[var(--vk-gold)]">{activeOrder.order_code}</p>
                    <h2 className="font-serif text-3xl font-medium text-[var(--vk-ink)] mt-1">
                      {translateCategory(activeOrder.garment_category, t)} — {activeOrder.shop_name}
                    </h2>
                    <p className="text-xs text-[var(--vk-muted)] mt-1">
                      {t('customer.preferredDelivery')}: <span className="tabular-nums">{activeOrder.preferred_date}</span>
                      {activeOrder.estimated_completion_date
                        ? ` · ${activeOrder.estimated_completion_date}`
                        : ''}
                      {' · '}{activeOrder.payment_method} ({activeOrder.payment_status})
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-[var(--vk-muted)]">{t('order.totalPayable')}</p>
                    <p className="font-serif text-2xl font-semibold text-[var(--vk-ink)] tabular-nums">
                      ₹{activeOrder.total_amount}
                    </p>
                  </div>
                </div>

                {activeOrder.design_notes && (
                  <div className="p-4 rounded-xl bg-[var(--vk-bg)] border border-[var(--vk-border)] text-xs space-y-1">
                    <p className="font-semibold text-[var(--vk-gold)]">{t('customer.designNotesLabel')}</p>
                    <DynamicTranslateText text={activeOrder.design_notes} compact />
                  </div>
                )}

                {isTerminalCancelled && (
                  <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-800/60 text-xs text-red-800 dark:text-red-200 space-y-1">
                    <p className="font-semibold">{translateOrderStatus(activeOrder.status, t)}</p>
                    <p>
                      {activeOrder.cancellation_reason ||
                        activeOrder.status_history?.[activeOrder.status_history.length - 1]?.note ||
                        t('status.cancelledNotice', { status: translateOrderStatus(activeOrder.status, t) })}
                    </p>
                  </div>
                )}

                {/* Live Patron <-> Tailor Order Chat */}
                <OrderChatBox orderId={activeOrder.id} orderCode={activeOrder.order_code} />

                {/* Animated Scooty Delivery & Live 9-Stage Progress Timeline */}
                <OrderTrackingTimeline status={activeOrder.status} history={activeOrder.status_history} />

                {activeOrder.reference_images?.length > 0 && (
                  <div className="pt-5 border-t border-[var(--vk-border)]">
                    <p className="text-xs font-medium text-[var(--vk-ink)] mb-3">{t('order.uploadRefLabel')}</p>
                    <div className="flex flex-wrap gap-3">
                      {activeOrder.reference_images.map((url) => (
                        <img
                          key={url}
                          src={url}
                          alt="Reference"
                          referrerPolicy="no-referrer"
                          className="w-20 h-20 object-cover rounded-lg border border-[var(--vk-border)] bg-[var(--vk-beige)]"
                        />
                      ))}
                    </div>
                  </div>
                )}

                {activeOrder.progress_photos && activeOrder.progress_photos.length > 0 && (
                  <div className="pt-5 border-t border-[var(--vk-border)]">
                    <p className="text-xs font-medium text-[var(--vk-ink)] mb-3">{t('customer.progressPhotos')}</p>
                    <div className="flex flex-wrap gap-3">
                      {activeOrder.progress_photos.map((url) => (
                        <img
                          key={url}
                          src={url}
                          alt="Tailor stitching progress"
                          referrerPolicy="no-referrer"
                          className="w-24 h-24 object-cover rounded-lg border border-[var(--vk-border)] bg-[var(--vk-beige)]"
                        />
                      ))}
                    </div>
                  </div>
                )}

                <div className="pt-5 border-t border-[var(--vk-border)] flex flex-wrap gap-3">
                  {activeOrder.status === 'Delivered' && (
                    <button
                      type="button"
                      onClick={() => handleConfirmCompleted(activeOrder.id)}
                      className="px-4 py-2.5 bg-[var(--vk-emerald)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-lg hover:opacity-90 cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> {t('status.Completed')}
                    </button>
                  )}

                  {(activeOrder.status === 'Delivered' || activeOrder.status === 'Completed') && (
                    <button
                      type="button"
                      onClick={() => setReviewOrder(activeOrder)}
                      className="px-4 py-2.5 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-lg hover:bg-[var(--vk-primary-hover)] cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Star className="w-3.5 h-3.5" /> {t('customer.rateReview')}
                    </button>
                  )}

                  {(CANCELLABLE_ORDER_STATUSES as readonly string[]).includes(activeOrder.status) && (
                    <button
                      type="button"
                      onClick={() => setCancellingOrderId(activeOrder.id)}
                      className="px-4 py-2.5 border border-red-300 dark:border-red-800/70 text-red-700 dark:text-red-300 text-xs font-medium rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <XCircle className="w-3.5 h-3.5" /> {t('customer.cancelOrder')}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setSupportForm((p) => ({ ...p, order_id: String(activeOrder.id) }));
                      setTab('support');
                    }}
                    className="px-4 py-2.5 border border-[var(--vk-border)] text-xs font-medium text-[var(--vk-ink)] rounded-lg hover:border-[var(--vk-primary)] cursor-pointer whitespace-nowrap"
                  >
                    {t('customer.raiseSupport')}
                  </button>
                </div>

                {cancellingOrderId === activeOrder.id && (
                  <div className="p-5 bg-red-50/70 dark:bg-red-950/30 border border-red-200 dark:border-red-800/60 rounded-xl space-y-3">
                    <p className="text-xs font-semibold text-red-900 dark:text-red-200">
                      {t('customer.cancelOrder')} — {activeOrder.order_code}
                    </p>
                    <input
                      type="text"
                      placeholder={t('customer.cancelReasonPlaceholder')}
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-[var(--vk-surface)] border border-red-200 dark:border-red-800/60 rounded-lg text-xs text-[var(--vk-ink)]"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={handleCancelOrder}
                        className="px-4 py-2 bg-red-700 text-white text-xs font-medium rounded-lg cursor-pointer"
                      >
                        {t('common.confirm')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setCancellingOrderId(null)}
                        className="px-4 py-2 border border-[var(--vk-border)] text-xs text-[var(--vk-ink)] rounded-lg cursor-pointer"
                      >
                        {t('common.cancel')}
                      </button>
                    </div>
                  </div>
                )}

                {reviewOrder && reviewOrder.id === activeOrder.id && (
                  <form onSubmit={handleSubmitReview} className="p-5 bg-[var(--vk-bg)] rounded-xl border border-[var(--vk-border)] space-y-3">
                    <p className="text-xs font-semibold text-[var(--vk-ink)]">{t('customer.rateReview')} — {activeOrder.shop_name}</p>
                    <div className="flex gap-2">
                      {[1, 2, 3, 4, 5].map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setReviewRating(r)}
                          className={`px-3 py-1.5 rounded-lg text-xs cursor-pointer transition-colors ${
                            reviewRating >= r
                              ? 'bg-[var(--vk-gold)] text-[#0E1015] font-semibold'
                              : 'bg-[var(--vk-surface)] border border-[var(--vk-border)] text-[var(--vk-muted)]'
                          }`}
                        >
                          {r} ★
                        </button>
                      ))}
                    </div>
                    <textarea
                      required
                      rows={3}
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      placeholder={t('customer.reviewCommentPlaceholder')}
                      className="w-full p-3.5 bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-lg text-xs text-[var(--vk-ink)]"
                    />
                    <button
                      type="submit"
                      className="px-5 py-2.5 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-lg hover:bg-[var(--vk-primary-hover)] cursor-pointer"
                    >
                      {t('customer.submitReviewBtn')}
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: MEASUREMENT PROFILES */}
        {tab === 'measurements' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-7 space-y-4">
              {measurements.length === 0 ? (
                <div className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-2xl p-10 text-center space-y-2">
                  <p className="font-serif text-2xl text-[var(--vk-ink)]">{t('customer.noMeasProfiles')}</p>
                  <p className="text-xs text-[var(--vk-muted)]">{t('customer.measTitle')}</p>
                </div>
              ) : (
                measurements.map((m) => (
                  <div key={m.id} className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-2xl p-6 space-y-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="text-xs text-[var(--vk-gold)] font-semibold uppercase tracking-wider">
                          {translateCategory(m.garment_type, t)}
                        </p>
                        <h3 className="font-serif text-2xl text-[var(--vk-ink)] mt-0.5">{m.label}</h3>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/measurements/${m.id}`, { method: 'DELETE' });
                          loadData();
                        }}
                        aria-label={t('common.delete')}
                        className="text-[var(--vk-muted)] hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-3 text-xs pt-3 border-t border-[var(--vk-border)]">
                      {[
                        [t('order.fields.chest'), m.chest],
                        [t('order.fields.waist'), m.waist],
                        [t('order.fields.hips'), m.hips],
                        [t('order.fields.shoulder'), m.shoulder],
                        [t('order.fields.sleeve_length'), m.sleeve_length],
                        [t('order.fields.garment_length'), m.garment_length],
                      ].map(([k, v]) => (
                        <div key={String(k)}>
                          <p className="text-[var(--vk-muted)] truncate">{k}</p>
                          <p className="font-mono text-[var(--vk-ink)] font-semibold tabular-nums mt-0.5">{v ? `${v}"` : '—'}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleAddMeasurement} className="lg:col-span-5 bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-2xl p-7 space-y-4 h-fit">
              <div className="flex items-center gap-2 text-sm font-medium text-[var(--vk-ink)]">
                <Ruler className="w-4 h-4 text-[var(--vk-gold)]" />
                <span>{t('customer.measTitle')}</span>
              </div>
              <input
                type="text"
                required
                placeholder={t('order.profileLabelPlaceholder')}
                value={newMeas.label}
                onChange={(e) => setNewMeas((p) => ({ ...p, label: e.target.value }))}
                className="w-full px-3.5 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-sm text-[var(--vk-ink)]"
              />
              <select
                value={newMeas.garment_type}
                onChange={(e) => setNewMeas((p) => ({ ...p, garment_type: e.target.value }))}
                className="w-full px-3.5 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-sm text-[var(--vk-ink)]"
              >
                {GARMENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{translateCategory(c, t)}</option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-3">
                {(['chest', 'waist', 'hips', 'shoulder', 'sleeve_length', 'garment_length'] as const).map((k) => (
                  <input
                    key={k}
                    type="number"
                    step="0.25"
                    placeholder={t(`order.fields.${k}`)}
                    value={newMeas[k]}
                    onChange={(e) => setNewMeas((p) => ({ ...p, [k]: e.target.value }))}
                    className="px-3 py-2 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-xs font-mono text-[var(--vk-ink)]"
                  />
                ))}
              </div>
              <button
                type="submit"
                className="w-full py-3 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-lg hover:bg-[var(--vk-primary-hover)] cursor-pointer"
              >
                {t('customer.saveMeasBtn')}
              </button>
            </form>
          </div>
        )}

        {/* TAB 3: SAVED ADDRESSES */}
        {tab === 'addresses' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-7 space-y-4">
              {addresses.length === 0 ? (
                <div className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-2xl p-10 text-center space-y-2">
                  <p className="font-serif text-2xl text-[var(--vk-ink)]">{t('customer.noAddresses')}</p>
                </div>
              ) : (
                addresses.map((a) => (
                  <div key={a.id} className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-2xl p-6 flex items-start justify-between">
                    <div className="space-y-1">
                      <p className="text-xs font-semibold uppercase tracking-wider text-[var(--vk-gold)]">{a.label}</p>
                      <p className="font-medium text-sm text-[var(--vk-ink)]">{a.full_name} · {a.phone}</p>
                      <p className="text-xs text-[var(--vk-muted)]">{a.line1}, {a.city}, {a.state} {a.pincode}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/addresses/${a.id}`, { method: 'DELETE' });
                        loadData();
                      }}
                      aria-label={t('common.delete')}
                      className="text-[var(--vk-muted)] hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleAddAddress} className="lg:col-span-5 bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-2xl p-7 space-y-4 h-fit">
              <div className="flex items-center gap-2 text-sm font-medium text-[var(--vk-ink)]">
                <MapPin className="w-4 h-4 text-[var(--vk-gold)]" />
                <span>{t('customer.addAddrTitle')}</span>
              </div>
              <input
                type="text"
                required
                placeholder="Home / Office"
                value={newAddr.label}
                onChange={(e) => setNewAddr((p) => ({ ...p, label: e.target.value }))}
                className="w-full px-3.5 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-sm text-[var(--vk-ink)]"
              />
              <input
                type="text"
                required
                placeholder={t('order.addrName')}
                value={newAddr.full_name}
                onChange={(e) => setNewAddr((p) => ({ ...p, full_name: e.target.value }))}
                className="w-full px-3.5 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-sm text-[var(--vk-ink)]"
              />
              <input
                type="tel"
                required
                placeholder={t('order.addrPhone')}
                value={newAddr.phone}
                onChange={(e) => setNewAddr((p) => ({ ...p, phone: e.target.value }))}
                className="w-full px-3.5 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-sm text-[var(--vk-ink)]"
              />
              <input
                type="text"
                required
                placeholder={t('order.addrLine1')}
                value={newAddr.line1}
                onChange={(e) => setNewAddr((p) => ({ ...p, line1: e.target.value }))}
                className="w-full px-3.5 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-sm text-[var(--vk-ink)]"
              />
              <div className="grid grid-cols-2 gap-3">
                <IndiaCityCombobox
                  value={newAddr.city}
                  onSelect={(nextCity, cityMeta) =>
                    setNewAddr((p) => ({
                      ...p,
                      city: nextCity,
                      state: cityMeta?.state || p.state,
                    }))
                  }
                  ariaLabel={t('order.addrCity')}
                />
                <input
                  type="text"
                  required
                  placeholder={t('order.addrPincode')}
                  value={newAddr.pincode}
                  onChange={(e) => setNewAddr((p) => ({ ...p, pincode: e.target.value }))}
                  className="px-3.5 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-sm font-mono text-[var(--vk-ink)]"
                />
              </div>
              <button
                type="submit"
                className="w-full py-3 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-lg hover:bg-[var(--vk-primary-hover)] cursor-pointer"
              >
                {t('customer.saveAddrBtn')}
              </button>
            </form>
          </div>
        )}

        {/* TAB 4: NOTIFICATIONS & SUPPORT */}
        {tab === 'support' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-6 space-y-6">
              <div className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-2xl p-7 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-medium text-[var(--vk-ink)]">
                    <Bell className="w-4 h-4 text-[var(--vk-gold)]" />
                    <span>{t('notifications.title')}</span>
                  </div>
                  <div className="flex items-center gap-3 text-[11px]">
                    {unreadNotificationCount > 0 && (
                      <button
                        type="button"
                        onClick={() => void markAllNotificationsRead()}
                        className="text-[var(--vk-gold)] hover:underline cursor-pointer"
                      >
                        {t('notifications.markAllRead')}
                      </button>
                    )}
                    {notifications.some((n) => n.is_read) && (
                      <button
                        type="button"
                        onClick={() => void clearReadNotifications()}
                        className="text-[var(--vk-muted)] hover:text-red-600 cursor-pointer"
                      >
                        {t('notifications.clearRead')}
                      </button>
                    )}
                  </div>
                </div>
                {notifications.length === 0 ? (
                  <p className="text-xs text-[var(--vk-muted)]">{t('customer.noNotifications')}</p>
                ) : (
                  <div className="space-y-3">
                    {notifications.map((n) => (
                      <div
                        key={n.id}
                        className={`p-4 rounded-xl border flex items-start justify-between gap-3 ${
                          n.is_read ? 'bg-[var(--vk-bg)] border-[var(--vk-border)]' : 'bg-[var(--vk-beige)] border-[var(--vk-gold)]/50'
                        }`}
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="text-xs font-semibold text-[var(--vk-ink)]">{n.title}</p>
                          <div className="text-xs text-[var(--vk-muted)]">
                            <DynamicTranslateText text={n.message} compact />
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {!n.is_read && (
                            <button
                              type="button"
                              onClick={() => void markNotificationRead(n.id)}
                              className="text-[11px] font-medium text-[var(--vk-gold)] hover:underline cursor-pointer"
                            >
                              {t('notifications.markRead')}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void deleteNotification(n.id)}
                            aria-label={t('notifications.deleteOne')}
                            className="text-[var(--vk-muted)] hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-2xl p-7 space-y-4">
                <h3 className="font-serif text-2xl text-[var(--vk-ink)]">{t('support.title')}</h3>
                {complaints.length === 0 ? (
                  <p className="text-xs text-[var(--vk-muted)]">{t('common.noData')}</p>
                ) : (
                  <div className="space-y-3">
                    {complaints.map((c) => (
                      <div key={c.id} className="p-4 rounded-xl bg-[var(--vk-bg)] border border-[var(--vk-border)] space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-mono text-[var(--vk-gold)]">{c.order_code}</span>
                          <span className="uppercase font-medium text-[var(--vk-ink)]">{c.status}</span>
                        </div>
                        <p className="text-xs font-semibold text-[var(--vk-ink)]">{c.subject}</p>
                        <div className="text-xs text-[var(--vk-muted)]">
                          <DynamicTranslateText text={c.description} compact />
                        </div>
                        {c.admin_note && (
                          <div className="text-xs text-[var(--vk-emerald)] pt-1">
                            <DynamicTranslateText text={c.admin_note} compact />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <form onSubmit={handleSubmitComplaint} className="lg:col-span-6 bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-2xl p-7 space-y-4 h-fit">
              <div className="flex items-center gap-2 text-sm font-medium text-[var(--vk-ink)]">
                <MessageSquareWarning className="w-4 h-4 text-[var(--vk-gold)]" />
                <span>{t('support.title')}</span>
              </div>
              <p className="text-xs text-[var(--vk-muted)]">{t('support.subtitle')}</p>
              <select
                required
                value={supportForm.order_id}
                onChange={(e) => setSupportForm((p) => ({ ...p, order_id: e.target.value }))}
                className="w-full px-3.5 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-sm text-[var(--vk-ink)]"
              >
                <option value="">{t('customer.orderSelectOptional')}</option>
                {orders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.order_code} — {translateCategory(o.garment_category, t)} ({o.shop_name})
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                placeholder={t('support.subject')}
                value={supportForm.subject}
                onChange={(e) => setSupportForm((p) => ({ ...p, subject: e.target.value }))}
                className="w-full px-3.5 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-sm text-[var(--vk-ink)]"
              />
              <textarea
                rows={4}
                required
                placeholder={t('support.description')}
                value={supportForm.description}
                onChange={(e) => setSupportForm((p) => ({ ...p, description: e.target.value }))}
                className="w-full px-3.5 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-sm text-[var(--vk-ink)]"
              />
              <button
                type="submit"
                className="w-full py-3 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-lg hover:bg-[var(--vk-primary-hover)] cursor-pointer"
              >
                {t('support.submitTicket')}
              </button>
            </form>
          </div>
        )}

        {/* TAB 5: PROFILE SETTINGS */}
        {tab === 'profile' && (
          <div className="space-y-8">
            <div className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--vk-gold)]">
                  {t('settings.title')}
                </p>
                <p className="text-sm text-[var(--vk-muted)] mt-1">
                  {t('lang.subtitle')}
                </p>
              </div>
              <Link
                to="/settings"
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-lg hover:bg-[var(--vk-primary-hover)] whitespace-nowrap"
              >
                <Settings className="w-3.5 h-3.5" />
                {t('lang.morePreferences')}
              </Link>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <form onSubmit={handleUpdateProfile} className="lg:col-span-6 bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-2xl p-7 md:p-8 space-y-5">
                <div className="flex items-center gap-2 text-sm font-medium text-[var(--vk-ink)]">
                  <UserIcon className="w-4 h-4 text-[var(--vk-gold)]" />
                  <span>{t('customer.tabs.profile')}</span>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--vk-ink)] mb-1.5">{t('customer.profileName')}</label>
                  <input
                    type="text"
                    required
                    value={profileForm.name}
                    onChange={(e) => setProfileForm((p) => ({ ...p, name: e.target.value }))}
                    className="w-full px-4 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-sm text-[var(--vk-ink)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--vk-ink)] mb-1.5">{t('customer.profilePhone')}</label>
                  <input
                    type="tel"
                    required
                    value={profileForm.phone}
                    onChange={(e) => setProfileForm((p) => ({ ...p, phone: e.target.value }))}
                    className="w-full px-4 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-sm text-[var(--vk-ink)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--vk-ink)] mb-1.5">{t('customer.profileCity')}</label>
                  <IndiaCityCombobox
                    value={profileForm.city}
                    onSelect={(nextCity) => setProfileForm((p) => ({ ...p, city: nextCity }))}
                    ariaLabel={t('customer.profileCity')}
                  />
                </div>
                <button
                  type="submit"
                  className="px-6 py-3 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-lg hover:bg-[var(--vk-primary-hover)] cursor-pointer"
                >
                  {t('customer.saveProfile')}
                </button>
              </form>

              <form onSubmit={handleChangePassword} className="lg:col-span-6 bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-2xl p-7 md:p-8 space-y-5">
                <div className="flex items-center gap-2 text-sm font-medium text-[var(--vk-ink)]">
                  <Lock className="w-4 h-4 text-[var(--vk-gold)]" />
                  <span>{t('auth.changePasswordTitle', 'Change Password')}</span>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--vk-ink)] mb-1.5">
                    {t('auth.currentPassword', 'Current Password')}
                  </label>
                  <input
                    type="password"
                    required
                    value={passwordForm.currentPassword}
                    onChange={(e) => setPasswordForm((p) => ({ ...p, currentPassword: e.target.value }))}
                    className="w-full px-4 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-sm text-[var(--vk-ink)]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[var(--vk-ink)] mb-1.5">
                      {t('auth.newPassword', 'New Password')}
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={passwordForm.newPassword}
                      onChange={(e) => setPasswordForm((p) => ({ ...p, newPassword: e.target.value }))}
                      className="w-full px-4 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-sm text-[var(--vk-ink)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--vk-ink)] mb-1.5">
                      {t('auth.confirmPassword', 'Confirm Password')}
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={passwordForm.confirmPassword}
                      onChange={(e) => setPasswordForm((p) => ({ ...p, confirmPassword: e.target.value }))}
                      className="w-full px-4 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-lg text-sm text-[var(--vk-ink)]"
                    />
                  </div>
                </div>
                <PasswordCriteriaChecklist password={passwordForm.newPassword} compact />
                <button
                  type="submit"
                  className="px-6 py-3 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-lg hover:bg-[var(--vk-primary-hover)] cursor-pointer"
                >
                  {t('common.save')}
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
