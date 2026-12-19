import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  CheckCircle2,
  XCircle,
  Plus,
  Trash2,
  Upload,
  Star,
  Ruler,
  Scissors,
  Pencil,
  Wallet,
  Bell,
  LocateFixed,
  AlertTriangle,
  Camera,
  MapPin,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { TailorLayout, type TailorSectionKey } from '../layouts/TailorLayout';
import { DashboardTableSkeleton, OrderListSkeleton } from '../components/TailoringSkeletons';
import { IndiaCityCombobox } from '../components/IndiaCityCombobox';
import { getResilientPosition } from '../utils/geolocation';
import {
  GARMENT_CATEGORIES,
  ORDER_STATUS_STEPS,
  type BankDetails,
  type Notification,
  type Order,
  type PayoutItem,
  type Review,
  type Service,
  type Shop,
  type VerificationDoc,
} from '../types';
import { MediaFrame } from '../components/AtelierVisual';
import { OrderChatBox } from '../components/OrderChatBox';
import { DynamicTranslateText } from '../components/DynamicTranslateText';
import { translateCategory, translateOrderStatus } from '../i18n';

interface TailorDashboardResponse {
  tailor: {
    id: number;
    experience_years: number;
    specialty: string;
    bio: string;
    is_available: number;
    verification_status: 'pending' | 'approved' | 'rejected';
    rejection_reason?: string;
    bank_details?: BankDetails;
    verification_docs?: VerificationDoc[];
  };
  shop: Shop;
  services: Service[];
  reviews: Review[];
  orders: Order[];
  payouts: PayoutItem[];
  notifications: Notification[];
  chartSeries: Array<{ label: string; orders: number; revenue: number }>;
  metrics: {
    totalOrders: number;
    newRequests: number;
    acceptedOrders: number;
    activeStitchingOrders: number;
    completedOrders: number;
    totalEarnings: number;
    grossRevenue: number;
    pendingPayments: number;
    availablePayoutBalance: number;
    commissionPercent: number;
    ratingAvg: number;
  };
}

const VALID_SECTIONS: TailorSectionKey[] = [
  'overview',
  'orders',
  'services',
  'profile',
  'earnings',
  'reviews',
  'notifications',
];

export function TailorDashboardPage() {
  const { t } = useTranslation();
  const {
    user,
    token,
    loading: authLoading,
    apiFetch,
    subscribeOrderUpdates,
    pushToast,
    refreshNotifications,
  } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [data, setData] = useState<TailorDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [section, setSection] = useState<TailorSectionKey>(() => {
    const param = searchParams.get('section') as TailorSectionKey | null;
    return param && VALID_SECTIONS.includes(param) ? param : 'overview';
  });
  const [orderFilter, setOrderFilter] = useState<string>('All');
  const [statusNote, setStatusNote] = useState<Record<number, string>>({});
  const [estDateMap, setEstDateMap] = useState<Record<number, string>>({});
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Service add/edit form
  const [editingServiceId, setEditingServiceId] = useState<number | null>(null);
  const [serviceForm, setServiceForm] = useState({
    garment_category: 'Blouse',
    title: '',
    description: '',
    base_price: '',
    estimated_days: '6',
    image_url: '',
  });
  const [uploadingServiceImg, setUploadingServiceImg] = useState(false);

  // Shop profile + bank + docs
  const [shopForm, setShopForm] = useState({
    name: '',
    tagline: '',
    city: 'Mumbai',
    neighborhood: '',
    pincode: '',
    address: '',
    lat: '',
    lng: '',
    working_hours: '',
    phone: '',
    turnaround_days: '',
    starting_price: '',
    specialty: '',
    bio: '',
  });
  const [bankForm, setBankForm] = useState<BankDetails>({
    accountName: '',
    accountNumber: '',
    ifsc: '',
    upiId: '',
    bankName: '',
  });
  const [verificationDocs, setVerificationDocs] = useState<VerificationDoc[]>([]);
  const [portfolioTitle, setPortfolioTitle] = useState('');
  const [portfolioCat, setPortfolioCat] = useState('Blouse');

  // Payout form
  const [payoutAmount, setPayoutAmount] = useState('');
  const [payoutNotes, setPayoutNotes] = useState('');
  const [submittingPayout, setSubmittingPayout] = useState(false);

  useEffect(() => {
    const param = searchParams.get('section') as TailorSectionKey | null;
    if (param && VALID_SECTIONS.includes(param)) {
      setSection(param);
    }
  }, [searchParams]);

  const loadDashboard = useCallback(async () => {
    setLoadError('');
    try {
      const res = await apiFetch<TailorDashboardResponse>('/api/tailor/dashboard');
      setData(res);
      setShopForm({
        name: res.shop.name || '',
        tagline: res.shop.tagline || '',
        city: res.shop.city || 'Mumbai',
        neighborhood: res.shop.neighborhood || '',
        pincode: res.shop.pincode || '',
        address: res.shop.address || '',
        lat: res.shop.lat ? String(res.shop.lat) : '',
        lng: res.shop.lng ? String(res.shop.lng) : '',
        working_hours: res.shop.working_hours || '',
        phone: res.shop.phone || '',
        turnaround_days: String(res.shop.turnaround_days || 7),
        starting_price: String(res.shop.starting_price || 1200),
        specialty: res.tailor.specialty || '',
        bio: res.tailor.bio || '',
      });
      setBankForm({
        accountName: res.tailor.bank_details?.accountName || '',
        accountNumber: res.tailor.bank_details?.accountNumber || '',
        ifsc: res.tailor.bank_details?.ifsc || '',
        upiId: res.tailor.bank_details?.upiId || '',
        bankName: res.tailor.bank_details?.bankName || '',
      });
      setVerificationDocs(res.tailor.verification_docs || []);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : t('errors.generic'));
    } finally {
      setLoading(false);
    }
  }, [apiFetch, t]);

  useEffect(() => {
    if (!authLoading) {
      if (!user) {
        navigate('/auth?mode=partner', { replace: true });
        return;
      }
      if (user.role === 'admin') {
        navigate('/admin', { replace: true });
        return;
      }
      if (user.role !== 'tailor') {
        navigate('/', { replace: true });
        return;
      }
      loadDashboard();
    }
  }, [user, authLoading, navigate, loadDashboard]);

  useEffect(() => {
    if (user?.role !== 'tailor') return;
    return subscribeOrderUpdates(() => loadDashboard());
  }, [user, subscribeOrderUpdates, loadDashboard]);

  const toggleAvailability = async () => {
    if (!data) return;
    const nextVal = !Boolean(data.tailor.is_available);
    try {
      await apiFetch('/api/tailor/availability', {
        method: 'PATCH',
        body: JSON.stringify({ is_available: nextVal }),
      });
      pushToast(
        nextVal ? t('tailor.shopOpenedTitle') : t('tailor.shopPausedTitle'),
        nextVal ? t('tailor.shopOpenedMsg') : t('tailor.shopPausedMsg'),
        'info'
      );
      loadDashboard();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('errors.generic'));
    }
  };

  const updateOrderStatus = async (orderId: number, nextStatus: string, fallbackEstDate?: string) => {
    setNotice('');
    setErrorMsg('');
    try {
      await apiFetch(`/api/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: nextStatus,
          note: statusNote[orderId] || `Updated by atelier to ${nextStatus}.`,
          estimated_completion_date: estDateMap[orderId] ?? fallbackEstDate ?? '',
        }),
      });
      setNotice(`${t('notifications.statusToastTitle', { code: `#${orderId}` })} — ${translateOrderStatus(nextStatus, t)}`);
      loadDashboard();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('errors.generic'));
    }
  };

  const handleUploadProgressPhoto = async (orderId: number, files: FileList | null) => {
    if (!files || files.length === 0) return;
    setErrorMsg('');
    try {
      const fd = new FormData();
      fd.append('files', files[0]);
      const upRes = await fetch('/api/uploads', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: fd,
      });
      const upData = await upRes.json();
      const photoUrl = upData.urls?.[0];
      if (!photoUrl) throw new Error(t('errors.generic'));

      await apiFetch(`/api/orders/${orderId}/progress-photo`, {
        method: 'POST',
        body: JSON.stringify({
          photo_url: photoUrl,
          note: statusNote[orderId] || 'Uploaded live stitching progress photo.',
        }),
      });
      pushToast(t('tailor.uploadProgress'), t('common.saved'), 'success');
      loadDashboard();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('errors.generic'));
    }
  };

  const handleServiceImageUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadingServiceImg(true);
    try {
      const fd = new FormData();
      fd.append('files', files[0]);
      const res = await fetch('/api/uploads', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: fd,
      });
      const d = await res.json();
      if (d.urls?.[0]) {
        setServiceForm((p) => ({ ...p, image_url: d.urls[0] }));
      }
    } finally {
      setUploadingServiceImg(false);
    }
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setNotice('');
    try {
      if (editingServiceId) {
        await apiFetch(`/api/tailor/services/${editingServiceId}`, {
          method: 'PUT',
          body: JSON.stringify(serviceForm),
        });
      } else {
        await apiFetch('/api/tailor/services', {
          method: 'POST',
          body: JSON.stringify(serviceForm),
        });
      }
      setNotice(t('common.saved'));
      setEditingServiceId(null);
      setServiceForm({
        garment_category: 'Blouse',
        title: '',
        description: '',
        base_price: '',
        estimated_days: '6',
        image_url: '',
      });
      loadDashboard();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('errors.generic'));
    }
  };

  const handleSaveShop = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setNotice('');
    try {
      await apiFetch('/api/tailor/shop', {
        method: 'PUT',
        body: JSON.stringify({
          ...shopForm,
          bank_details: bankForm,
          verification_docs: verificationDocs,
        }),
      });
      setNotice(t('common.saved'));
      loadDashboard();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('errors.generic'));
    }
  };

  const handleDetectShopGPS = async () => {
    setErrorMsg('');
    const pos = await getResilientPosition();
    if (!pos) {
      setErrorMsg(t('explore.gpsDenied'));
      return;
    }
    setShopForm((p) => ({
      ...p,
      lat: pos.lat.toFixed(5),
      lng: pos.lng.toFixed(5),
    }));
  };

  const handleUploadPortfolio = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !data) return;
    const formData = new FormData();
    formData.append('files', files[0]);
    const res = await fetch('/api/uploads', {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    });
    const uploaded = await res.json();
    const url = uploaded.urls?.[0];
    if (!url) return;

    const updatedPortfolio = [
      ...data.shop.portfolio_images,
      {
        title: portfolioTitle || 'Custom Atelier Piece',
        category: portfolioCat,
        image_url: url,
        note: 'Studio Portfolio',
      },
    ];
    await apiFetch('/api/tailor/shop', {
      method: 'PUT',
      body: JSON.stringify({ portfolio_images: updatedPortfolio }),
    });
    setPortfolioTitle('');
    setNotice(t('common.saved'));
    loadDashboard();
  };

  const handleUploadShopCover = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const fd = new FormData();
    fd.append('files', files[0]);
    const res = await fetch('/api/uploads', {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: fd,
    });
    const d = await res.json();
    if (d.urls?.[0]) {
      await apiFetch('/api/tailor/shop', {
        method: 'PUT',
        body: JSON.stringify({ cover_image: d.urls[0] }),
      });
      setNotice(t('common.saved'));
      loadDashboard();
    }
  };

  const handleUploadDoc = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const fd = new FormData();
    Array.from(files).forEach((f) => fd.append('files', f));
    const res = await fetch('/api/uploads/partner-doc', { method: 'POST', body: fd });
    const d = await res.json();
    if (res.ok && d.docs) {
      const nextDocs = [...verificationDocs, ...d.docs];
      setVerificationDocs(nextDocs);
      await apiFetch('/api/tailor/shop', {
        method: 'PUT',
        body: JSON.stringify({ verification_docs: nextDocs }),
      });
      setNotice(t('common.saved'));
      loadDashboard();
    }
  };

  const handleRequestPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingPayout(true);
    setErrorMsg('');
    setNotice('');
    try {
      await apiFetch('/api/tailor/payouts', {
        method: 'POST',
        body: JSON.stringify({ amount: Number(payoutAmount), notes: payoutNotes }),
      });
      setPayoutAmount('');
      setPayoutNotes('');
      setNotice(t('common.saved'));
      loadDashboard();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('errors.generic'));
    } finally {
      setSubmittingPayout(false);
    }
  };

  const filteredOrders = useMemo(() => {
    const list = data?.orders || [];
    if (orderFilter === 'All') return list;
    if (orderFilter === 'Active Stitching') {
      return list.filter((o) =>
        ['Fabric Pickup', 'Measurements Confirmed', 'Stitching in Progress', 'Quality Check', 'Ready for Delivery'].includes(
          o.status
        )
      );
    }
    if (orderFilter === 'Completed') {
      return list.filter((o) => ['Delivered', 'Completed'].includes(o.status));
    }
    return list.filter((o) => o.status === orderFilter);
  }, [data?.orders, orderFilter]);

  if (authLoading || loading) {
    return (
      <div className="min-h-screen bg-[var(--vk-bg)] p-6 lg:p-10">
        <div className="max-w-7xl mx-auto space-y-8">
          <DashboardTableSkeleton
            theme="atelier"
            kpiCount={4}
            rows={5}
            columns={5}
            label={t('tailor.loadingMsg')}
          />
          <OrderListSkeleton rows={2} label={t('tailor.loadingMsg')} />
        </div>
      </div>
    );
  }

  if (loadError || !data) {
    return (
      <div className="min-h-screen bg-[var(--vk-bg)] flex items-center justify-center p-6">
        <div className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-8 max-w-md w-full text-center space-y-4">
          <p className="font-serif text-2xl text-[var(--vk-ink)]">{t('tailor.loadErrorTitle')}</p>
          <p className="text-xs text-[var(--vk-muted)]">{loadError || t('errors.generic')}</p>
          <button
            type="button"
            onClick={loadDashboard}
            className="px-5 py-2.5 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] hover:bg-[var(--vk-primary-hover)] text-xs font-medium rounded-md cursor-pointer whitespace-nowrap transition-colors"
          >
            {t('common.retry')}
          </button>
        </div>
      </div>
    );
  }

  const maxChartRev = Math.max(1000, ...(data.chartSeries || []).map((c) => c.revenue));
  const unreadNotifications = data.notifications.filter((n) => !n.is_read).length;

  const orderFilterOptions = [
    { key: 'All', label: t('tailor.filterAll') },
    { key: 'New Request', label: t('tailor.filterNew') },
    { key: 'Accepted', label: t('tailor.filterAccepted') },
    { key: 'Active Stitching', label: t('tailor.filterStitching') },
    { key: 'Completed', label: t('tailor.filterCompleted') },
    { key: 'Cancelled', label: t('tailor.filterCancelled') },
  ];

  return (
    <TailorLayout
      shopName={data.shop.name}
      verificationStatus={data.tailor.verification_status}
      isAvailable={Boolean(data.tailor.is_available)}
      onToggleAvailability={toggleAvailability}
      activeSection={section}
      onSelectSection={setSection}
      badges={{
        orders: data.metrics.newRequests + data.metrics.activeStitchingOrders,
        notifications: unreadNotifications,
      }}
    >
      <div className="space-y-6">
        {/* Approval Notice */}
        {data.tailor.verification_status === 'pending' && (
          <div className="p-4 rounded-lg bg-[var(--vk-surface)] border border-[var(--vk-gold)]/50 text-xs text-[var(--vk-ink)] flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-[var(--vk-gold)] shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">{t('tailor.nav.pending')}</p>
              <p className="text-[var(--vk-muted)] mt-0.5">{t('tailor.approvalBannerPending')}</p>
            </div>
          </div>
        )}
        {data.tailor.verification_status === 'rejected' && (
          <div className="p-4 rounded-lg bg-red-50 dark:bg-red-950/35 border border-red-300 dark:border-red-900/50 text-xs text-red-900 dark:text-red-200 space-y-1">
            <p className="font-semibold">{t('tailor.approvalBannerRejected')}</p>
            {data.tailor.rejection_reason && (
              <DynamicTranslateText text={data.tailor.rejection_reason} compact className="mt-0.5" />
            )}
          </div>
        )}

        {notice && (
          <div className="p-4 rounded-lg bg-[var(--vk-beige)] border border-[var(--vk-gold)]/45 text-xs text-[var(--vk-ink)]">
            {notice}
          </div>
        )}
        {errorMsg && (
          <div className="p-4 rounded-lg bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-900/50 text-xs text-red-800 dark:text-red-200">
            {errorMsg}
          </div>
        )}

        {/* OVERVIEW */}
        {section === 'overview' && (
          <div className="space-y-8">
            <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-4">
              {[
                { label: t('tailor.stats.totalOrders'), val: String(data.metrics.totalOrders) },
                { label: t('tailor.stats.newRequests'), val: String(data.metrics.newRequests) },
                { label: t('tailor.stats.acceptedOrders'), val: String(data.metrics.acceptedOrders) },
                { label: t('tailor.stats.activeStitching'), val: String(data.metrics.activeStitchingOrders) },
                { label: t('tailor.stats.completedOrders'), val: String(data.metrics.completedOrders) },
                { label: t('tailor.stats.totalEarnings'), val: `₹${data.metrics.totalEarnings.toLocaleString('en-IN')}` },
                { label: t('tailor.stats.pendingPayments'), val: `₹${data.metrics.pendingPayments.toLocaleString('en-IN')}` },
              ].map((kpi) => (
                <div key={kpi.label} className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-5">
                  <p className="text-[11px] text-[var(--vk-muted)]">{kpi.label}</p>
                  <p className="font-serif text-2xl font-semibold text-[var(--vk-ink)] mt-1.5 tabular-nums">
                    {kpi.val}
                  </p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* 7-day SVG Revenue Chart */}
              <div className="lg:col-span-7 bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-6 space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[var(--vk-gold)]">
                      {t('tailor.velocityLabel')}
                    </p>
                    <h2 className="font-serif text-2xl text-[var(--vk-ink)]">{t('tailor.grossBookingVolume')}</h2>
                  </div>
                  <p className="text-xs text-[var(--vk-muted)] tabular-nums">
                    {t('tailor.commissionRateLabel', { pct: data.metrics.commissionPercent })}
                  </p>
                </div>

                <div className="pt-2">
                  <svg viewBox="0 0 560 190" className="w-full h-48">
                    {data.chartSeries.map((pt, idx) => {
                      const barW = 46;
                      const gap = 28;
                      const x = 22 + idx * (barW + gap);
                      const barH = Math.max(4, (pt.revenue / maxChartRev) * 125);
                      const y = 148 - barH;
                      return (
                        <g key={pt.label}>
                          <rect
                            x={x}
                            y={y}
                            width={barW}
                            height={barH}
                            rx={4}
                            fill={pt.revenue > 0 ? 'var(--vk-primary)' : 'var(--vk-beige)'}
                          />
                          {pt.revenue > 0 && (
                            <text
                              x={x + barW / 2}
                              y={y - 6}
                              textAnchor="middle"
                              fontSize="9.5"
                              fill="var(--vk-ink)"
                            >
                              ₹{pt.revenue}
                            </text>
                          )}
                          <text
                            x={x + barW / 2}
                            y={168}
                            textAnchor="middle"
                            fontSize="10"
                            fill="var(--vk-muted)"
                          >
                            {pt.label}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              </div>

              {/* Action Queue */}
              <div className="lg:col-span-5 bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-6 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-serif text-2xl text-[var(--vk-ink)]">{t('tailor.recentQueue')}</h2>
                  <button
                    type="button"
                    onClick={() => setSection('orders')}
                    className="text-xs font-medium text-[var(--vk-gold)] hover:underline cursor-pointer whitespace-nowrap"
                  >
                    {t('tailor.manageAllOrders')}
                  </button>
                </div>
                {data.orders.length === 0 ? (
                  <p className="text-xs text-[var(--vk-muted)] py-8 text-center">
                    {t('tailor.noOrdersYet')}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {data.orders.slice(0, 4).map((o) => (
                      <div
                        key={o.id}
                        className="p-3.5 rounded-lg bg-[var(--vk-bg)] border border-[var(--vk-border)] flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="font-mono text-[11px] text-[var(--vk-gold)]">{o.order_code}</p>
                          <p className="text-xs font-medium text-[var(--vk-ink)] truncate">
                            {translateCategory(o.garment_category, t)} · {o.customer_name}
                          </p>
                          <p className="text-[11px] text-[var(--vk-couture)] mt-0.5">
                            {translateOrderStatus(o.status, t)}
                          </p>
                        </div>
                        <span className="text-xs font-semibold tabular-nums text-[var(--vk-ink)]">
                          ₹{o.total_amount}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ORDERS MANAGEMENT */}
        {section === 'orders' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h2 className="font-serif text-3xl text-[var(--vk-ink)]">
                {t('tailor.orderManagement')} ({filteredOrders.length})
              </h2>
              <div className="flex flex-wrap gap-2">
                {orderFilterOptions.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setOrderFilter(opt.key)}
                    className={`px-3.5 py-2 text-xs font-medium rounded-md border cursor-pointer whitespace-nowrap transition-colors ${
                      orderFilter === opt.key
                        ? 'bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] border-[var(--vk-primary)]'
                        : 'bg-[var(--vk-surface)] text-[var(--vk-muted)] border-[var(--vk-border)] hover:border-[var(--vk-gold)] hover:text-[var(--vk-ink)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredOrders.length === 0 ? (
              <div className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-12 text-center text-sm text-[var(--vk-muted)]">
                {t('tailor.noMatchingOrders')}
              </div>
            ) : (
              filteredOrders.map((order) => {
                const currentIdx = ORDER_STATUS_STEPS.indexOf(
                  order.status as (typeof ORDER_STATUS_STEPS)[number]
                );
                const nextStatus =
                  currentIdx >= 0 && currentIdx < ORDER_STATUS_STEPS.length - 1
                    ? ORDER_STATUS_STEPS[currentIdx + 1]
                    : null;
                const isNewRequest = order.status === 'New Request';
                const isClosed = ['Completed', 'Rejected', 'Cancelled'].includes(order.status);

                return (
                  <div
                    key={order.id}
                    className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-6 md:p-7 space-y-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[var(--vk-border)]">
                      <div>
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-mono font-medium text-[var(--vk-gold)]">{order.order_code}</span>
                          <span className="text-[var(--vk-muted)]">·</span>
                          <span className="font-semibold text-[var(--vk-couture)] uppercase">
                            {translateOrderStatus(order.status, t)}
                          </span>
                        </div>
                        <h3 className="font-serif text-2xl font-medium text-[var(--vk-ink)] mt-1">
                          {translateCategory(order.garment_category, t)} — {order.customer_name}
                        </h3>
                        <p className="text-xs text-[var(--vk-muted)] mt-1">
                          {t('tailor.phoneLabel')}: {order.customer_phone} · {t('tailor.requestedDateLabel')}:{' '}
                          <span className="tabular-nums">{order.preferred_date}</span> ·{' '}
                          {order.pickup_mode === 'pickup'
                            ? `${t('customer.pickupLabel')} (${order.pickup_slot})`
                            : t('customer.dropoffLabel')}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-serif text-2xl font-semibold text-[var(--vk-ink)] tabular-nums">
                          ₹{order.total_amount}
                        </p>
                        <p className="text-xs text-[var(--vk-muted)]">
                          {order.payment_method} ({order.payment_status})
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                      <div className="bg-[var(--vk-bg)] p-4 rounded-lg border border-[var(--vk-border)] space-y-2">
                        <p className="font-semibold text-[var(--vk-ink)] flex items-center gap-1.5">
                          <Ruler className="w-3.5 h-3.5 text-[var(--vk-gold)]" />
                          {t('customer.tabs.measurements')} (
                          {order.measurement_mode === 'home_visit' ? t('order.homeVisitMeas') : t('order.manualMeas')})
                        </p>
                        <div className="grid grid-cols-2 gap-1.5 pt-1 text-[var(--vk-ink)]">
                          {Object.entries(order.measurement_snapshot || {}).map(([k, v]) =>
                            v ? (
                              <div key={k}>
                                <span className="text-[var(--vk-muted)] capitalize">
                                  {t(`order.fields.${k}`, { defaultValue: k.replace('_', ' ') })}:{' '}
                                </span>
                                <span className="font-mono tabular-nums">{String(v)}</span>
                              </div>
                            ) : null
                          )}
                        </div>
                      </div>

                      <div className="bg-[var(--vk-bg)] p-4 rounded-lg border border-[var(--vk-border)] space-y-2">
                        <p className="font-semibold text-[var(--vk-ink)] flex items-center gap-1.5">
                          <Scissors className="w-3.5 h-3.5 text-[var(--vk-gold)]" />
                          {t('tailor.designBriefTitle')}
                        </p>
                        {order.design_notes ? (
                          <DynamicTranslateText
                            text={order.design_notes}
                            compact
                            className="text-[var(--vk-muted)] whitespace-pre-line"
                          />
                        ) : (
                          <p className="text-[var(--vk-muted)]">{t('common.noData')}</p>
                        )}
                        {order.reference_images?.length > 0 && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            {order.reference_images.map((url) => (
                              <img
                                key={url}
                                src={url}
                                alt={t('tailor.designBriefTitle')}
                                referrerPolicy="no-referrer"
                                className="w-12 h-12 rounded object-cover border border-[var(--vk-border)]"
                              />
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="bg-[var(--vk-bg)] p-4 rounded-lg border border-[var(--vk-border)] space-y-2">
                        <p className="font-semibold text-[var(--vk-ink)] flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-[var(--vk-gold)]" />
                          {t('tailor.deliveryAddressTitle')}
                        </p>
                        <p className="text-[var(--vk-muted)] leading-relaxed">
                          {String(order.address_snapshot?.full_name || order.customer_name || '')}
                          <br />
                          {String(order.address_snapshot?.line1 || '')}
                          {order.address_snapshot?.line2 ? `, ${String(order.address_snapshot.line2)}` : ''}
                          <br />
                          {String(order.address_snapshot?.city || '')}{' '}
                          {String(order.address_snapshot?.pincode || '')}
                        </p>
                      </div>
                    </div>

                    {/* Progress Photos */}
                    {order.progress_photos && order.progress_photos.length > 0 && (
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="text-xs font-medium text-[var(--vk-muted)]">
                          {t('tailor.progressPhotosTitle')}:
                        </span>
                        {order.progress_photos.map((url) => (
                          <img
                            key={url}
                            src={url}
                            alt={t('tailor.progressPhotosTitle')}
                            referrerPolicy="no-referrer"
                            className="w-14 h-14 object-cover rounded border border-[var(--vk-border)]"
                          />
                        ))}
                      </div>
                    )}

                    {/* Live Patron <-> Tailor Order Chat */}
                    <OrderChatBox orderId={order.id} orderCode={order.order_code} />

                    {!isClosed && (
                      <div className="pt-4 border-t border-[var(--vk-border)] space-y-3">
                        <div className="flex flex-wrap items-center gap-3">
                          <input
                            type="text"
                            placeholder={t('tailor.statusNotePlaceholder')}
                            value={statusNote[order.id] || ''}
                            onChange={(e) => setStatusNote((p) => ({ ...p, [order.id]: e.target.value }))}
                            className="flex-1 min-w-[200px] px-3.5 py-2 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-xs focus:outline-none focus:border-[var(--vk-gold)]"
                          />
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] text-[var(--vk-muted)] whitespace-nowrap">
                              {t('tailor.etaLabel')}:
                            </span>
                            <input
                              type="date"
                              value={estDateMap[order.id] ?? order.estimated_completion_date ?? order.preferred_date}
                              onChange={(e) =>
                                setEstDateMap((p) => ({ ...p, [order.id]: e.target.value }))
                              }
                              className="px-2.5 py-1.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-xs font-mono tabular-nums focus:outline-none focus:border-[var(--vk-gold)]"
                            />
                          </div>
                          <label className="inline-flex items-center gap-1.5 px-3 py-2 border border-[var(--vk-border)] text-[var(--vk-ink)] text-xs font-medium rounded cursor-pointer hover:bg-[var(--vk-beige)] whitespace-nowrap transition-colors">
                            <Camera className="w-3.5 h-3.5 text-[var(--vk-gold)]" />
                            <span>{t('tailor.uploadProgress')}</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => handleUploadProgressPhoto(order.id, e.target.files)}
                              className="hidden"
                            />
                          </label>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                          {isNewRequest ? (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  updateOrderStatus(order.id, 'Accepted', order.preferred_date)
                                }
                                className="px-4 py-2 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded hover:bg-[var(--vk-primary-hover)] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" /> {t('tailor.acceptOrder')}
                              </button>
                              <button
                                type="button"
                                onClick={() => updateOrderStatus(order.id, 'Rejected')}
                                className="px-4 py-2 border border-red-300 dark:border-red-900/60 text-red-700 dark:text-red-400 text-xs font-medium rounded hover:bg-red-50 dark:hover:bg-red-950/35 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
                              >
                                <XCircle className="w-3.5 h-3.5" /> {t('tailor.rejectOrder')}
                              </button>
                            </>
                          ) : nextStatus ? (
                            <button
                              type="button"
                              onClick={() => updateOrderStatus(order.id, nextStatus)}
                              className="px-5 py-2 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded hover:bg-[var(--vk-primary-hover)] cursor-pointer whitespace-nowrap transition-colors"
                            >
                              {t('tailor.updateStage', { status: translateOrderStatus(nextStatus, t) })}
                            </button>
                          ) : null}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* SERVICES & PRICING CRUD */}
        {section === 'services' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-7 space-y-4">
              {data.services.length === 0 ? (
                <div className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-10 text-center text-sm text-[var(--vk-muted)]">
                  {t('shop.noServices')}
                </div>
              ) : (
                data.services.map((srv) => (
                  <div
                    key={srv.id}
                    className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-5 flex items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      {srv.image_url && (
                        <img
                          src={srv.image_url}
                          alt={srv.title}
                          referrerPolicy="no-referrer"
                          className="w-16 h-16 object-cover rounded border border-[var(--vk-border)] shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs text-[var(--vk-gold)] font-semibold">
                          {translateCategory(srv.garment_category, t)}
                        </p>
                        <h3 className="font-serif text-xl text-[var(--vk-ink)] truncate">{srv.title}</h3>
                        {srv.description && (
                          <DynamicTranslateText
                            text={srv.description}
                            compact
                            className="text-xs text-[var(--vk-muted)] mt-0.5 line-clamp-2"
                          />
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      <div className="text-right">
                        <p className="font-semibold text-sm text-[var(--vk-ink)] tabular-nums">₹{srv.base_price}</p>
                        <p className="text-xs text-[var(--vk-muted)] tabular-nums">
                          {srv.estimated_days} {t('common.days')}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingServiceId(srv.id);
                          setServiceForm({
                            garment_category: srv.garment_category,
                            title: srv.title,
                            description: srv.description || '',
                            base_price: String(srv.base_price),
                            estimated_days: String(srv.estimated_days),
                            image_url: srv.image_url || '',
                          });
                        }}
                        className="text-[var(--vk-muted)] hover:text-[var(--vk-ink)] cursor-pointer transition-colors"
                        title={t('tailor.editServiceTitle')}
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/tailor/services/${srv.id}`, { method: 'DELETE' });
                          loadDashboard();
                        }}
                        className="text-[var(--vk-muted)] hover:text-red-600 dark:hover:text-red-400 cursor-pointer transition-colors"
                        title={t('common.delete')}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={handleSaveService}
              className="lg:col-span-5 bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-6 space-y-4 h-fit"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-medium text-[var(--vk-ink)]">
                  <Plus className="w-4 h-4 text-[var(--vk-gold)]" />
                  <span>{editingServiceId ? t('tailor.editServiceTitle') : t('tailor.addServiceTitle')}</span>
                </div>
                {editingServiceId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingServiceId(null);
                      setServiceForm({
                        garment_category: 'Blouse',
                        title: '',
                        description: '',
                        base_price: '',
                        estimated_days: '6',
                        image_url: '',
                      });
                    }}
                    className="text-xs text-[var(--vk-gold)] underline cursor-pointer whitespace-nowrap"
                  >
                    {t('tailor.cancelEdit')}
                  </button>
                )}
              </div>

              <select
                value={serviceForm.garment_category}
                onChange={(e) => setServiceForm((p) => ({ ...p, garment_category: e.target.value }))}
                className="w-full px-3.5 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-sm focus:outline-none focus:border-[var(--vk-gold)]"
              >
                {GARMENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {translateCategory(c, t)}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                placeholder={t('tailor.serviceTitlePlaceholder')}
                value={serviceForm.title}
                onChange={(e) => setServiceForm((p) => ({ ...p, title: e.target.value }))}
                className="w-full px-3.5 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-sm focus:outline-none focus:border-[var(--vk-gold)]"
              />
              <textarea
                rows={3}
                placeholder={t('tailor.serviceDescPlaceholder')}
                value={serviceForm.description}
                onChange={(e) => setServiceForm((p) => ({ ...p, description: e.target.value }))}
                className="w-full px-3.5 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-sm focus:outline-none focus:border-[var(--vk-gold)]"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="number"
                  required
                  placeholder={t('tailor.pricePlaceholder')}
                  value={serviceForm.base_price}
                  onChange={(e) => setServiceForm((p) => ({ ...p, base_price: e.target.value }))}
                  className="px-3.5 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-sm tabular-nums focus:outline-none focus:border-[var(--vk-gold)]"
                />
                <input
                  type="number"
                  required
                  placeholder={t('tailor.daysPlaceholder')}
                  value={serviceForm.estimated_days}
                  onChange={(e) => setServiceForm((p) => ({ ...p, estimated_days: e.target.value }))}
                  className="px-3.5 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-sm tabular-nums focus:outline-none focus:border-[var(--vk-gold)]"
                />
              </div>
              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-1.5 px-3 py-2 bg-[var(--vk-beige)] border border-[var(--vk-border)] text-[var(--vk-ink)] text-xs font-medium rounded cursor-pointer hover:border-[var(--vk-gold)] whitespace-nowrap transition-colors">
                  <Upload className="w-3.5 h-3.5 text-[var(--vk-gold)]" />
                  <span>{uploadingServiceImg ? t('common.loading') : t('tailor.uploadServiceImg')}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleServiceImageUpload(e.target.files)}
                    className="hidden"
                  />
                </label>
                {serviceForm.image_url && (
                  <img
                    src={serviceForm.image_url}
                    alt={serviceForm.title}
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 object-cover rounded border border-[var(--vk-border)]"
                  />
                )}
              </div>
              <button
                type="submit"
                className="w-full py-3 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-md hover:bg-[var(--vk-primary-hover)] cursor-pointer whitespace-nowrap transition-colors"
              >
                {editingServiceId ? t('tailor.updateServiceBtn') : t('tailor.addRateCardBtn')}
              </button>
            </form>
          </div>
        )}

        {/* SHOP PROFILE, BANK, DOCS & PORTFOLIO */}
        {section === 'profile' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <form
              onSubmit={handleSaveShop}
              className="lg:col-span-7 bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-6 md:p-7 space-y-5"
            >
              <h2 className="font-serif text-2xl font-medium text-[var(--vk-ink)]">
                {t('tailor.shopProfileTitle')}
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={shopForm.name}
                  onChange={(e) => setShopForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder={t('auth.shopName')}
                  className="px-3.5 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-sm focus:outline-none focus:border-[var(--vk-gold)]"
                />
                <input
                  type="text"
                  value={shopForm.phone}
                  onChange={(e) => setShopForm((p) => ({ ...p, phone: e.target.value }))}
                  placeholder={t('auth.phone')}
                  className="px-3.5 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-sm focus:outline-none focus:border-[var(--vk-gold)]"
                />
              </div>

              <input
                type="text"
                value={shopForm.tagline}
                onChange={(e) => setShopForm((p) => ({ ...p, tagline: e.target.value }))}
                placeholder={t('auth.specialty')}
                className="w-full px-3.5 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-sm focus:outline-none focus:border-[var(--vk-gold)]"
              />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <IndiaCityCombobox
                  value={shopForm.city}
                  onSelect={(nextCity, cityMeta) =>
                    setShopForm((p) => ({
                      ...p,
                      city: nextCity,
                      lat: cityMeta ? cityMeta.lat.toFixed(5) : p.lat,
                      lng: cityMeta ? cityMeta.lng.toFixed(5) : p.lng,
                    }))
                  }
                  ariaLabel={t('customer.profileCity')}
                />
                <input
                  type="text"
                  value={shopForm.neighborhood}
                  onChange={(e) => setShopForm((p) => ({ ...p, neighborhood: e.target.value }))}
                  placeholder={t('auth.neighborhood')}
                  className="px-3.5 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-sm focus:outline-none focus:border-[var(--vk-gold)]"
                />
                <input
                  type="text"
                  value={shopForm.pincode}
                  onChange={(e) => setShopForm((p) => ({ ...p, pincode: e.target.value }))}
                  placeholder={t('auth.pincode')}
                  className="px-3.5 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-sm font-mono tabular-nums focus:outline-none focus:border-[var(--vk-gold)]"
                />
              </div>

              <input
                type="text"
                value={shopForm.address}
                onChange={(e) => setShopForm((p) => ({ ...p, address: e.target.value }))}
                placeholder={t('auth.address')}
                className="w-full px-3.5 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-sm focus:outline-none focus:border-[var(--vk-gold)]"
              />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                <input
                  type="text"
                  value={shopForm.lat}
                  onChange={(e) => setShopForm((p) => ({ ...p, lat: e.target.value }))}
                  placeholder="Lat"
                  className="px-3.5 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-xs font-mono tabular-nums focus:outline-none focus:border-[var(--vk-gold)]"
                />
                <input
                  type="text"
                  value={shopForm.lng}
                  onChange={(e) => setShopForm((p) => ({ ...p, lng: e.target.value }))}
                  placeholder="Lng"
                  className="px-3.5 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-xs font-mono tabular-nums focus:outline-none focus:border-[var(--vk-gold)]"
                />
                <button
                  type="button"
                  onClick={handleDetectShopGPS}
                  className="px-3 py-2.5 bg-[var(--vk-beige)] border border-[var(--vk-border)] text-[var(--vk-ink)] hover:border-[var(--vk-gold)] text-xs font-medium rounded inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
                >
                  <LocateFixed className="w-3.5 h-3.5 text-[var(--vk-gold)]" /> {t('tailor.detectGps')}
                </button>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <input
                  type="text"
                  value={shopForm.working_hours}
                  onChange={(e) => setShopForm((p) => ({ ...p, working_hours: e.target.value }))}
                  placeholder={t('auth.workingHours')}
                  className="px-3 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-xs focus:outline-none focus:border-[var(--vk-gold)]"
                />
                <input
                  type="number"
                  value={shopForm.starting_price}
                  onChange={(e) => setShopForm((p) => ({ ...p, starting_price: e.target.value }))}
                  placeholder={t('tailor.pricePlaceholder')}
                  className="px-3 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-xs tabular-nums focus:outline-none focus:border-[var(--vk-gold)]"
                />
                <input
                  type="number"
                  value={shopForm.turnaround_days}
                  onChange={(e) => setShopForm((p) => ({ ...p, turnaround_days: e.target.value }))}
                  placeholder={t('tailor.daysPlaceholder')}
                  className="px-3 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-xs tabular-nums focus:outline-none focus:border-[var(--vk-gold)]"
                />
              </div>

              <input
                type="text"
                value={shopForm.specialty}
                onChange={(e) => setShopForm((p) => ({ ...p, specialty: e.target.value }))}
                placeholder={t('auth.specialty')}
                className="w-full px-3.5 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-sm focus:outline-none focus:border-[var(--vk-gold)]"
              />

              <textarea
                rows={3}
                value={shopForm.bio}
                onChange={(e) => setShopForm((p) => ({ ...p, bio: e.target.value }))}
                placeholder={t('tailor.serviceDescPlaceholder')}
                className="w-full px-3.5 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-sm focus:outline-none focus:border-[var(--vk-gold)]"
              />

              <div className="pt-3 border-t border-[var(--vk-border)] space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--vk-gold)]">
                  {t('tailor.bankUpiTitle')}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={bankForm.accountName || ''}
                    onChange={(e) => setBankForm((p) => ({ ...p, accountName: e.target.value }))}
                    placeholder={t('auth.bankAccountName')}
                    className="px-3.5 py-2 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-xs focus:outline-none focus:border-[var(--vk-gold)]"
                  />
                  <input
                    type="text"
                    value={bankForm.upiId || ''}
                    onChange={(e) => setBankForm((p) => ({ ...p, upiId: e.target.value }))}
                    placeholder={t('auth.bankUpi')}
                    className="px-3.5 py-2 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-xs focus:outline-none focus:border-[var(--vk-gold)]"
                  />
                  <input
                    type="text"
                    value={bankForm.accountNumber || ''}
                    onChange={(e) => setBankForm((p) => ({ ...p, accountNumber: e.target.value }))}
                    placeholder={t('auth.bankAccountNo')}
                    className="px-3.5 py-2 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-xs font-mono focus:outline-none focus:border-[var(--vk-gold)]"
                  />
                  <input
                    type="text"
                    value={bankForm.ifsc || ''}
                    onChange={(e) => setBankForm((p) => ({ ...p, ifsc: e.target.value.toUpperCase() }))}
                    placeholder={t('auth.bankIfsc')}
                    className="px-3.5 py-2 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-xs font-mono focus:outline-none focus:border-[var(--vk-gold)]"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="px-6 py-3 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-md hover:bg-[var(--vk-primary-hover)] cursor-pointer whitespace-nowrap transition-colors"
              >
                {t('tailor.saveProfileBankBtn')}
              </button>
            </form>

            <div className="lg:col-span-5 space-y-6">
              {/* Cover & Portfolio */}
              <div className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-6 space-y-5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-serif text-xl text-[var(--vk-ink)]">{t('tailor.coverPortfolioTitle')}</h3>
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--vk-gold)] cursor-pointer hover:underline whitespace-nowrap">
                    <Upload className="w-3.5 h-3.5" /> {t('tailor.changeCover')}
                    <input type="file" accept="image/*" onChange={handleUploadShopCover} className="hidden" />
                  </label>
                </div>

                {data.shop.cover_image && (
                  <img
                    src={data.shop.cover_image}
                    alt={data.shop.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-36 object-cover rounded-lg border border-[var(--vk-border)]"
                  />
                )}

                {data.shop.portfolio_images.length === 0 ? (
                  <p className="text-xs text-[var(--vk-muted)]">{t('shop.noPortfolio')}</p>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    {data.shop.portfolio_images.map((item, idx) => (
                      <div key={idx} className="rounded-lg border border-[var(--vk-border)] bg-[var(--vk-bg)] overflow-hidden">
                        <div className="aspect-[4/3]">
                          <MediaFrame
                            src={item.image_url}
                            alt={item.title}
                            variant={item.variant || 'craft'}
                            className="w-full h-full"
                          />
                        </div>
                        <div className="p-2.5">
                          <p className="text-xs font-medium text-[var(--vk-ink)] truncate">{item.title}</p>
                          <p className="text-[11px] text-[var(--vk-emerald)]">
                            {translateCategory(item.category, t)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="pt-3 border-t border-[var(--vk-border)] space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      placeholder={t('tailor.serviceTitlePlaceholder')}
                      value={portfolioTitle}
                      onChange={(e) => setPortfolioTitle(e.target.value)}
                      className="px-3 py-2 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-xs focus:outline-none focus:border-[var(--vk-gold)]"
                    />
                    <select
                      value={portfolioCat}
                      onChange={(e) => setPortfolioCat(e.target.value)}
                      className="px-3 py-2 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-xs focus:outline-none focus:border-[var(--vk-gold)]"
                    >
                      {GARMENT_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {translateCategory(c, t)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <label className="inline-flex items-center gap-2 px-4 py-2 bg-[var(--vk-beige)] border border-[var(--vk-border)] text-[var(--vk-ink)] hover:border-[var(--vk-gold)] text-xs font-medium rounded-md cursor-pointer whitespace-nowrap transition-colors">
                    <Upload className="w-3.5 h-3.5 text-[var(--vk-gold)]" /> {t('tailor.uploadPortfolio')}
                    <input type="file" accept="image/*" onChange={handleUploadPortfolio} className="hidden" />
                  </label>
                </div>
              </div>

              {/* Verification Documents */}
              <div className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-6 space-y-4">
                <h3 className="font-serif text-xl text-[var(--vk-ink)]">{t('tailor.verificationDocsTitle')}</h3>
                {verificationDocs.length === 0 ? (
                  <p className="text-xs text-[var(--vk-muted)]">{t('common.noData')}</p>
                ) : (
                  <div className="space-y-2">
                    {verificationDocs.map((doc) => (
                      <div
                        key={doc.url}
                        className="flex items-center justify-between p-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded text-xs"
                      >
                        <a href={doc.url} target="_blank" rel="noreferrer" className="text-[var(--vk-gold)] underline truncate">
                          {doc.name}
                        </a>
                      </div>
                    ))}
                  </div>
                )}
                <label className="inline-flex items-center gap-2 px-4 py-2 border border-[var(--vk-border)] text-[var(--vk-ink)] text-xs font-medium rounded-md cursor-pointer hover:bg-[var(--vk-beige)] whitespace-nowrap transition-colors">
                  <Upload className="w-3.5 h-3.5 text-[var(--vk-gold)]" /> {t('tailor.addDocBtn')}
                  <input type="file" accept="image/*,.pdf" multiple onChange={handleUploadDoc} className="hidden" />
                </label>
              </div>
            </div>
          </div>
        )}

        {/* EARNINGS & PAYOUTS */}
        {section === 'earnings' && (
          <div className="space-y-8">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              {[
                { label: t('tailor.grossOrderVal'), val: `₹${data.metrics.grossRevenue.toLocaleString('en-IN')}` },
                { label: t('tailor.stats.totalEarnings'), val: `₹${data.metrics.totalEarnings.toLocaleString('en-IN')}` },
                { label: t('tailor.stats.pendingPayments'), val: `₹${data.metrics.pendingPayments.toLocaleString('en-IN')}` },
                {
                  label: t('tailor.availablePayout'),
                  val: `₹${data.metrics.availablePayoutBalance.toLocaleString('en-IN')}`,
                },
              ].map((m) => (
                <div key={m.label} className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-5">
                  <p className="text-xs text-[var(--vk-muted)]">{m.label}</p>
                  <p className="font-serif text-3xl font-semibold text-[var(--vk-ink)] mt-1.5 tabular-nums">{m.val}</p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <form
                onSubmit={handleRequestPayout}
                className="lg:col-span-5 bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-6 space-y-4"
              >
                <div className="flex items-center gap-2 text-sm font-medium text-[var(--vk-ink)]">
                  <Wallet className="w-4 h-4 text-[var(--vk-gold)]" />
                  <span>{t('tailor.requestPayoutTitle')}</span>
                </div>
                <p className="text-xs text-[var(--vk-muted)]">
                  {t('tailor.commissionRateLabel', { pct: data.metrics.commissionPercent })} ·{' '}
                  {t('tailor.availablePayout')}:{' '}
                  <strong className="tabular-nums text-[var(--vk-ink)]">
                    ₹{data.metrics.availablePayoutBalance.toLocaleString('en-IN')}
                  </strong>
                </p>
                <input
                  type="number"
                  required
                  min={1}
                  placeholder={t('tailor.payoutAmountPlaceholder')}
                  value={payoutAmount}
                  onChange={(e) => setPayoutAmount(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-sm tabular-nums focus:outline-none focus:border-[var(--vk-gold)]"
                />
                <input
                  type="text"
                  placeholder={t('tailor.payoutNotePlaceholder')}
                  value={payoutNotes}
                  onChange={(e) => setPayoutNotes(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-sm focus:outline-none focus:border-[var(--vk-gold)]"
                />
                <button
                  type="submit"
                  disabled={submittingPayout}
                  className="w-full py-3 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-md hover:bg-[var(--vk-primary-hover)] cursor-pointer disabled:opacity-50 whitespace-nowrap transition-colors"
                >
                  {submittingPayout ? t('common.submitting') : t('tailor.requestPayout')}
                </button>
              </form>

              <div className="lg:col-span-7 bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl overflow-x-auto">
                <div className="px-6 py-4 border-b border-[var(--vk-border)] font-serif text-xl text-[var(--vk-ink)]">
                  {t('tailor.payoutLedger')} ({data.payouts.length})
                </div>
                {data.payouts.length === 0 ? (
                  <p className="p-8 text-center text-xs text-[var(--vk-muted)]">{t('common.noData')}</p>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[var(--vk-beige)] border-b border-[var(--vk-border)] text-[var(--vk-muted)]">
                      <tr>
                        <th className="py-3 px-4 font-medium">{t('tailor.requestedDateLabel')}</th>
                        <th className="py-3 px-4 font-medium">{t('tailor.bankUpiTitle')}</th>
                        <th className="py-3 px-4 font-medium">Status</th>
                        <th className="py-3 px-4 font-medium">Ref</th>
                        <th className="py-3 px-4 font-medium text-right">{t('tailor.pricePlaceholder')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--vk-border)] text-[var(--vk-ink)]">
                      {data.payouts.map((py) => (
                        <tr key={py.id}>
                          <td className="py-3 px-4 tabular-nums">
                            {new Date(py.requested_at).toLocaleDateString('en-IN')}
                          </td>
                          <td className="py-3 px-4">
                            {py.bank_snapshot?.upiId || py.bank_snapshot?.accountNumber || 'Bank'}
                          </td>
                          <td className="py-3 px-4 uppercase font-semibold text-[var(--vk-gold)]">{py.status}</td>
                          <td className="py-3 px-4 font-mono">{py.reference || '—'}</td>
                          <td className="py-3 px-4 text-right font-semibold tabular-nums">₹{py.amount}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        )}

        {/* REVIEWS */}
        {section === 'reviews' && (
          <div className="space-y-4">
            <h2 className="font-serif text-3xl text-[var(--vk-ink)]">
              {t('tailor.reviewsHeading')} ({data.reviews.length})
            </h2>
            {data.reviews.length === 0 ? (
              <div className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-10 text-center text-sm text-[var(--vk-muted)]">
                {t('tailor.noReviews')}
              </div>
            ) : (
              data.reviews.map((rev) => (
                <div key={rev.id} className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-6 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[var(--vk-ink)]">{rev.customer_name}</span>
                    <span className="inline-flex items-center gap-1 tabular-nums text-[var(--vk-ink)]">
                      <Star className="w-3.5 h-3.5 fill-[var(--vk-gold)] text-[var(--vk-gold)]" />
                      {rev.rating}.0
                    </span>
                  </div>
                  <DynamicTranslateText text={rev.comment} compact className="text-sm text-[var(--vk-muted)]" />
                </div>
              ))
            )}
          </div>
        )}

        {/* NOTIFICATIONS */}
        {section === 'notifications' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-serif text-3xl text-[var(--vk-ink)]">{t('tailor.notificationsHeading')}</h2>
              {unreadNotifications > 0 && (
                <button
                  type="button"
                  onClick={async () => {
                    await apiFetch('/api/notifications/read-all', { method: 'POST' });
                    await Promise.all([loadDashboard(), refreshNotifications()]);
                  }}
                  className="text-xs font-medium text-[var(--vk-gold)] underline cursor-pointer whitespace-nowrap"
                >
                  {t('notifications.markAllRead')}
                </button>
              )}
            </div>
            {data.notifications.length === 0 ? (
              <div className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-10 text-center text-sm text-[var(--vk-muted)]">
                {t('notifications.emptyTitle')}
              </div>
            ) : (
              <div className="space-y-3">
                {data.notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`p-4 rounded-xl border flex items-start justify-between gap-4 ${
                      n.is_read
                        ? 'bg-[var(--vk-surface)] border-[var(--vk-border)]'
                        : 'bg-[var(--vk-beige)] border-[var(--vk-gold)]/50'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <Bell className="w-4 h-4 text-[var(--vk-gold)] mt-0.5 shrink-0" />
                      <div>
                        <p className="text-xs font-semibold text-[var(--vk-ink)]">{n.title}</p>
                        <DynamicTranslateText
                          text={n.message}
                          compact
                          className="text-xs text-[var(--vk-muted)] mt-0.5"
                        />
                      </div>
                    </div>
                    {!n.is_read && (
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/notifications/${n.id}/read`, { method: 'PATCH' });
                          await Promise.all([loadDashboard(), refreshNotifications()]);
                        }}
                        className="text-[11px] text-[var(--vk-gold)] underline cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        {t('notifications.markRead')}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </TailorLayout>
  );
}
