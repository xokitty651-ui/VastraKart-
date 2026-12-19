import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  CheckCircle2,
  XCircle,
  Star,
  AlertTriangle,
  Download,
  Trash2,
  Send,
  Search,
  Award,
  Plus,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AdminLayout, type AdminSectionKey } from '../layouts/AdminLayout';
import { DashboardTableSkeleton } from '../components/TailoringSkeletons';
import { DynamicTranslateText } from '../components/DynamicTranslateText';
import { translateCategory, translateIndiaState, translateOrderStatus } from '../i18n';
import type {
  BannerItem,
  BankDetails,
  CategoryItem,
  Complaint,
  PayoutItem,
  ShopReportItem,
  VerificationDoc,
} from '../types';

interface AdminOverview {
  analytics: {
    totalUsers: number;
    totalCustomers: number;
    totalTailors: number;
    approvedTailors: number;
    pendingTailors: number;
    totalOrders: number;
    activeOrders: number;
    completedOrders: number;
    cancelledOrders: number;
    delayedOrders: number;
    totalRevenue: number;
    totalGMV: number;
    platformCommission: number;
    pendingDisputes: number;
    openComplaints: number;
  };
  chartSeries: Array<{ label: string; orders: number; revenue: number }>;
  statusBreakdown: Array<{ status: string; count: number }>;
  users: Array<{
    id: number;
    name: string;
    email: string;
    phone: string;
    role: string;
    city: string;
    is_verified: number;
    status: 'active' | 'suspended';
    created_at: string;
  }>;
  tailors: Array<{
    id: number;
    owner_name: string;
    email: string;
    phone: string;
    user_status: string;
    shop_id: number;
    shop_name: string;
    state: string;
    city: string;
    neighborhood: string;
    address: string;
    specialty: string;
    experience_years: number;
    verification_status: 'pending' | 'approved' | 'rejected';
    rejection_reason?: string;
    is_featured: number;
    rating_avg: number;
    bank_details: BankDetails;
    verification_docs: VerificationDoc[];
  }>;
  orders: Array<{
    id: number;
    order_code: string;
    customer_name: string;
    shop_name: string;
    shop_city: string;
    garment_category: string;
    total_amount: number;
    status: string;
    preferred_date: string;
    estimated_completion_date?: string;
    is_delayed?: boolean;
    payment_method: string;
    payment_status: string;
    created_at: string;
  }>;
  payments: Array<{
    id: number;
    order_code: string;
    customer_name: string;
    shop_name: string;
    amount: number;
    method: string;
    transaction_ref: string;
    status: string;
    paid_at: string;
  }>;
  payouts: PayoutItem[];
  complaints: Complaint[];
  shopReports: ShopReportItem[];
  reviews: Array<{
    id: number;
    shop_name: string;
    shop_city: string;
    customer_name: string;
    rating: number;
    comment: string;
    created_at: string;
  }>;
  categories: CategoryItem[];
  banners: BannerItem[];
  settings: Record<string, string>;
}

const VALID_ADMIN_SECTIONS: AdminSectionKey[] = [
  'dashboard',
  'customers',
  'tailors',
  'orders',
  'categories',
  'payments',
  'reviews',
  'reports',
  'settings',
];

export function AdminDashboardPage() {
  const { t } = useTranslation();
  const {
    user,
    loading: authLoading,
    apiFetch,
    subscribeOrderUpdates,
    subscribeAdminUpdates,
    subscribeShopUpdates,
    pushToast,
  } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [section, setSection] = useState<AdminSectionKey>(() => {
    const param = searchParams.get('section') as AdminSectionKey | null;
    return param && VALID_ADMIN_SECTIONS.includes(param) ? param : 'dashboard';
  });
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Filters
  const [customerSearch, setCustomerSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('All');
  const [rejectReasonMap, setRejectReasonMap] = useState<Record<number, string>>({});
  const [adminNotes, setAdminNotes] = useState<Record<number, string>>({});
  const [reportNotes, setReportNotes] = useState<Record<number, string>>({});
  const [payoutRefMap, setPayoutRefMap] = useState<Record<number, string>>({});

  // Category & Banner forms
  const [catForm, setCatForm] = useState({ name: '', description: '', image_url: '', sort_order: '10' });
  const [bannerForm, setBannerForm] = useState({
    title: '',
    subtitle: '',
    cta_text: 'Explore Tailors',
    cta_link: '/explore',
  });

  // Settings & Notification Broadcast
  const [settingsForm, setSettingsForm] = useState<Record<string, string>>({});
  const [broadcastForm, setBroadcastForm] = useState({ audience: 'all', title: '', message: '' });

  useEffect(() => {
    const param = searchParams.get('section') as AdminSectionKey | null;
    if (param && VALID_ADMIN_SECTIONS.includes(param)) {
      setSection(param);
    }
  }, [searchParams]);

  const loadOverview = useCallback(async () => {
    setLoadError('');
    try {
      const res = await apiFetch<AdminOverview>('/api/admin/overview');
      setData(res);
      setSettingsForm(res.settings || {});
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : t('errors.generic'));
    } finally {
      setLoading(false);
    }
  }, [apiFetch, t]);

  useEffect(() => {
    if (!authLoading) {
      if (!user) {
        navigate('/admin/login', { replace: true });
        return;
      }
      if (user.role !== 'admin') {
        navigate('/', { replace: true });
        return;
      }
      loadOverview();
    }
  }, [user, authLoading, navigate, loadOverview]);

  useEffect(() => {
    if (user?.role !== 'admin') return;
    const unsub1 = subscribeOrderUpdates(() => loadOverview());
    const unsub2 = subscribeAdminUpdates(() => loadOverview());
    const unsub3 = subscribeShopUpdates(() => loadOverview());
    return () => {
      unsub1();
      unsub2();
      unsub3();
    };
  }, [user, subscribeOrderUpdates, subscribeAdminUpdates, subscribeShopUpdates, loadOverview]);

  const verifyTailor = async (tailorId: number, status: 'approved' | 'rejected') => {
    setErrorMsg('');
    try {
      await apiFetch(`/api/admin/tailors/${tailorId}/verify`, {
        method: 'PATCH',
        body: JSON.stringify({ status, rejection_reason: rejectReasonMap[tailorId] || '' }),
      });
      setNotice(t('common.saved'));
      loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('errors.generic'));
    }
  };

  const toggleFeatureTailor = async (tailorId: number, nextFeatured: boolean) => {
    await apiFetch(`/api/admin/tailors/${tailorId}/feature`, {
      method: 'PATCH',
      body: JSON.stringify({ is_featured: nextFeatured }),
    });
    setNotice(t('common.saved'));
    loadOverview();
  };

  const toggleUserStatus = async (userId: number, currentStatus: string) => {
    setErrorMsg('');
    try {
      const nextStatus = currentStatus === 'suspended' ? 'active' : 'suspended';
      await apiFetch(`/api/admin/users/${userId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      setNotice(t('common.saved'));
      loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('errors.generic'));
    }
  };

  const handleAdminCancelOrder = async (orderId: number) => {
    await apiFetch(`/api/orders/${orderId}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason: 'Cancelled by Operations Administrator.' }),
    });
    setNotice(t('common.saved'));
    loadOverview();
  };

  const resolveComplaint = async (complaintId: number, status: 'investigating' | 'resolved') => {
    await apiFetch(`/api/complaints/${complaintId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        status,
        admin_note: adminNotes[complaintId] || 'Reviewed by VastraKart Operations.',
      }),
    });
    setNotice(t('common.saved'));
    loadOverview();
  };

  const resolveShopReport = async (reportId: number, status: 'reviewed' | 'resolved') => {
    await apiFetch(`/api/admin/shop-reports/${reportId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, admin_note: reportNotes[reportId] || 'Reviewed by Admin.' }),
    });
    setNotice(t('common.saved'));
    loadOverview();
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/categories', {
      method: 'POST',
      body: JSON.stringify({
        ...catForm,
        sort_order: Number(catForm.sort_order) || 10,
      }),
    });
    setCatForm({ name: '', description: '', image_url: '', sort_order: '10' });
    setNotice(t('common.saved'));
    loadOverview();
  };

  const handleCreateBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/banners', {
      method: 'POST',
      body: JSON.stringify(bannerForm),
    });
    setBannerForm({ title: '', subtitle: '', cta_text: 'Explore Tailors', cta_link: '/explore' });
    setNotice(t('common.saved'));
    loadOverview();
  };

  const handleProcessPayout = async (payoutId: number, status: 'processing' | 'paid' | 'rejected') => {
    await apiFetch(`/api/admin/payouts/${payoutId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        status,
        reference: payoutRefMap[payoutId] || (status === 'paid' ? `UTR-${Date.now().toString().slice(-6)}` : ''),
      }),
    });
    setNotice(t('common.saved'));
    loadOverview();
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(settingsForm),
    });
    pushToast(t('admin.settingsHeading'), t('common.saved'), 'success');
    setNotice(t('common.saved'));
    loadOverview();
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch<{ sentCount: number }>('/api/admin/notifications', {
      method: 'POST',
      body: JSON.stringify(broadcastForm),
    });
    setBroadcastForm({ audience: 'all', title: '', message: '' });
    setNotice(`${t('common.saved')} (${res.sentCount})`);
  };

  const exportCsv = (filename: string, headers: string[], rows: Array<Array<string | number>>) => {
    const csv = [
      headers.join(','),
      ...rows.map((r) => r.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredCustomers = useMemo(() => {
    const users = (data?.users || []).filter((u) => u.role === 'customer');
    if (!customerSearch.trim()) return users;
    const q = customerSearch.toLowerCase();
    return users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.city.toLowerCase().includes(q)
    );
  }, [data?.users, customerSearch]);

  const filteredOrders = useMemo(() => {
    const list = data?.orders || [];
    if (orderStatusFilter === 'All') return list;
    if (orderStatusFilter === 'Delayed') return list.filter((o) => o.is_delayed);
    return list.filter((o) => o.status === orderStatusFilter);
  }, [data?.orders, orderStatusFilter]);

  if (authLoading || loading) {
    return (
      <div className="min-h-screen bg-[var(--vk-bg)] p-6 lg:p-10">
        <div className="max-w-[1440px] mx-auto space-y-8">
          <DashboardTableSkeleton
            theme="enterprise"
            kpiCount={4}
            rows={7}
            columns={6}
            label={t('admin.loadingMsg')}
          />
        </div>
      </div>
    );
  }

  if (loadError || !data) {
    return (
      <div className="min-h-screen bg-[var(--vk-bg)] flex items-center justify-center p-6">
        <div className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-8 max-w-md w-full text-center space-y-4">
          <p className="font-serif text-2xl text-[var(--vk-ink)]">{t('admin.loadErrorTitle')}</p>
          <p className="text-xs text-[var(--vk-muted)]">{loadError || t('errors.generic')}</p>
          <button
            type="button"
            onClick={loadOverview}
            className="px-5 py-2.5 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] hover:bg-[var(--vk-primary-hover)] text-xs font-medium rounded-md cursor-pointer whitespace-nowrap transition-colors"
          >
            {t('common.retry')}
          </button>
        </div>
      </div>
    );
  }

  const maxChartRev = Math.max(1000, ...(data.chartSeries || []).map((c) => c.revenue));

  return (
    <AdminLayout
      activeSection={section}
      onSelectSection={setSection}
      badges={{
        tailors: data.analytics.pendingTailors + data.shopReports.filter((r) => r.status !== 'resolved').length,
        orders: data.analytics.delayedOrders + data.analytics.openComplaints,
        payments: data.payouts.filter((p) => p.status === 'requested' || p.status === 'processing').length,
      }}
    >
      <div className="space-y-6">
        {notice && (
          <div className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-900/50 text-xs text-emerald-900 dark:text-emerald-200">
            {notice}
          </div>
        )}
        {errorMsg && (
          <div className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-900/50 text-xs text-red-900 dark:text-red-200">
            {errorMsg}
          </div>
        )}

        {/* 1. DASHBOARD */}
        {section === 'dashboard' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-5 gap-4">
              {[
                { label: t('admin.kpis.gmv'), val: `₹${data.analytics.totalGMV.toLocaleString('en-IN')}` },
                { label: t('admin.kpis.commission'), val: `₹${data.analytics.platformCommission.toLocaleString('en-IN')}` },
                { label: t('admin.kpis.customers'), val: String(data.analytics.totalCustomers) },
                { label: t('admin.kpis.approvedTailors'), val: String(data.analytics.approvedTailors) },
                { label: t('admin.kpis.pendingTailors'), val: String(data.analytics.pendingTailors) },
                { label: t('admin.kpis.totalOrders'), val: String(data.analytics.totalOrders) },
                { label: t('admin.kpis.activeOrders'), val: String(data.analytics.activeOrders) },
                { label: t('admin.kpis.completedOrders'), val: String(data.analytics.completedOrders) },
                { label: t('admin.kpis.cancelledOrders'), val: String(data.analytics.cancelledOrders) },
                { label: t('admin.kpis.openDisputes'), val: String(data.analytics.pendingDisputes) },
              ].map((stat) => (
                <div key={stat.label} className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-5">
                  <p className="text-[11px] font-medium text-[var(--vk-muted)]">{stat.label}</p>
                  <p className="font-serif text-2xl font-semibold text-[var(--vk-ink)] mt-1.5 tabular-nums">
                    {stat.val}
                  </p>
                </div>
              ))}
            </div>

            {data.analytics.delayedOrders > 0 && (
              <div className="p-4 rounded-lg bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-900/60 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-4">
                <span className="inline-flex items-center gap-2 font-medium">
                  <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
                  {t('admin.delayedWarning', { count: data.analytics.delayedOrders })}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setOrderStatusFilter('Delayed');
                    setSection('orders');
                  }}
                  className="underline font-semibold cursor-pointer whitespace-nowrap"
                >
                  {t('admin.inspectDelayed')}
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-6 space-y-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[var(--vk-gold)]">
                    {t('admin.gmvTitle')}
                  </p>
                  <h2 className="font-serif text-2xl text-[var(--vk-ink)]">{t('admin.gmvTrend')}</h2>
                </div>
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
                          <text x={x + barW / 2} y={y - 6} textAnchor="middle" fontSize="9.5" fill="var(--vk-ink)">
                            ₹{pt.revenue}
                          </text>
                        )}
                        <text x={x + barW / 2} y={168} textAnchor="middle" fontSize="10" fill="var(--vk-muted)">
                          {pt.label}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              <div className="lg:col-span-5 bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-6 space-y-4">
                <h2 className="font-serif text-2xl text-[var(--vk-ink)]">{t('admin.lifecycleDistribution')}</h2>
                {data.statusBreakdown.length === 0 ? (
                  <p className="text-xs text-[var(--vk-muted)] py-8 text-center">{t('admin.noOrdersYet')}</p>
                ) : (
                  <div className="space-y-3">
                    {data.statusBreakdown.map((item) => {
                      const pct =
                        data.analytics.totalOrders > 0
                          ? Math.round((item.count / data.analytics.totalOrders) * 100)
                          : 0;
                      return (
                        <div key={item.status} className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="font-medium text-[var(--vk-ink)]">
                              {translateOrderStatus(item.status, t)}
                            </span>
                            <span className="tabular-nums text-[var(--vk-muted)]">
                              {item.count} ({pct}%)
                            </span>
                          </div>
                          <div className="h-2 bg-[var(--vk-beige)] rounded overflow-hidden">
                            <div className="h-full bg-[var(--vk-primary)]" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 2. CUSTOMERS */}
        {section === 'customers' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h2 className="font-serif text-3xl text-[var(--vk-ink)]">
                {t('admin.customersHeading')} ({filteredCustomers.length})
              </h2>
              <div className="relative w-72">
                <Search className="w-4 h-4 text-[var(--vk-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  placeholder={t('admin.searchCustomersPlaceholder')}
                  className="w-full pl-9 pr-3 py-2 bg-[var(--vk-surface)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded-md text-xs focus:outline-none focus:border-[var(--vk-gold)]"
                />
              </div>
            </div>

            <div className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl overflow-x-auto">
              {filteredCustomers.length === 0 ? (
                <div className="p-10 text-center text-xs text-[var(--vk-muted)]">{t('common.noData')}</div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="bg-[var(--vk-beige)] border-b border-[var(--vk-border)] text-[var(--vk-muted)]">
                    <tr>
                      <th className="py-3.5 px-5 font-medium">{t('auth.fullName')}</th>
                      <th className="py-3.5 px-5 font-medium">{t('auth.email')} · {t('auth.phone')}</th>
                      <th className="py-3.5 px-5 font-medium">{t('auth.city')}</th>
                      <th className="py-3.5 px-5 font-medium">Status</th>
                      <th className="py-3.5 px-5 font-medium text-right">{t('common.edit')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--vk-border)] text-[var(--vk-ink)]">
                    {filteredCustomers.map((u) => (
                      <tr key={u.id}>
                        <td className="py-3.5 px-5 font-medium text-[var(--vk-ink)]">{u.name}</td>
                        <td className="py-3.5 px-5 text-[var(--vk-muted)]">
                          {u.email} · {u.phone}
                        </td>
                        <td className="py-3.5 px-5">{u.city}</td>
                        <td className="py-3.5 px-5 uppercase font-semibold">
                          <span
                            className={
                              u.status === 'suspended'
                                ? 'text-red-700 dark:text-red-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                            }
                          >
                            {u.status || 'active'}
                          </span>
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <button
                            type="button"
                            onClick={() => toggleUserStatus(u.id, u.status || 'active')}
                            className="px-3 py-1.5 border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-xs font-medium hover:bg-[var(--vk-beige)] cursor-pointer whitespace-nowrap transition-colors"
                          >
                            {u.status === 'suspended' ? t('admin.activateUser') : t('admin.suspendUser')}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {/* 3. TAILORS & SHOP REPORTS */}
        {section === 'tailors' && (
          <div className="space-y-8">
            <div className="space-y-4">
              <h2 className="font-serif text-3xl text-[var(--vk-ink)]">
                {t('admin.tailorsHeading')} ({data.tailors.length})
              </h2>
              {data.tailors.length === 0 ? (
                <div className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-10 text-center text-xs text-[var(--vk-muted)]">
                  {t('admin.noTailors')}
                </div>
              ) : (
                data.tailors.map((tlr) => (
                  <div key={tlr.id} className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-6 space-y-4">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span
                            className={`uppercase font-semibold ${
                              tlr.verification_status === 'approved'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : tlr.verification_status === 'rejected'
                                ? 'text-red-700 dark:text-red-400'
                                : 'text-[var(--vk-gold)]'
                            }`}
                          >
                            {t(`admin.verifStatus.${tlr.verification_status}`, { defaultValue: tlr.verification_status })}
                          </span>
                          <span className="text-[var(--vk-muted)]">·</span>
                          <span className="text-[var(--vk-muted)]">
                            {tlr.neighborhood}, {tlr.city}, {translateIndiaState(tlr.state, t)}
                          </span>
                          {tlr.is_featured ? (
                            <>
                              <span className="text-[var(--vk-muted)]">·</span>
                              <span className="text-[var(--vk-gold)] font-semibold uppercase">{t('common.featured')}</span>
                            </>
                          ) : null}
                        </div>
                        <h3 className="font-serif text-2xl font-medium text-[var(--vk-ink)]">{tlr.shop_name}</h3>
                        <p className="text-xs text-[var(--vk-muted)]">
                          {t('admin.ownerLabel')}: {tlr.owner_name} ({tlr.email} · {tlr.phone}) · {tlr.experience_years} {t('common.days')} · {tlr.specialty}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {tlr.verification_status === 'approved' && (
                          <button
                            type="button"
                            onClick={() => toggleFeatureTailor(tlr.id, !Boolean(tlr.is_featured))}
                            className="px-3.5 py-2 border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--vk-beige)] whitespace-nowrap transition-colors"
                          >
                            <Award className="w-3.5 h-3.5 text-[var(--vk-gold)]" />
                            {tlr.is_featured ? t('admin.unfeatureBtn') : t('admin.featureBtn')}
                          </button>
                        )}
                        {tlr.verification_status !== 'approved' && (
                          <button
                            type="button"
                            onClick={() => verifyTailor(tlr.id, 'approved')}
                            className="px-4 py-2 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded hover:bg-[var(--vk-primary-hover)] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> {t('admin.approveTailor')}
                          </button>
                        )}
                        {tlr.verification_status !== 'rejected' && (
                          <button
                            type="button"
                            onClick={() => verifyTailor(tlr.id, 'rejected')}
                            className="px-4 py-2 border border-red-300 dark:border-red-900/60 text-red-700 dark:text-red-400 text-xs font-medium rounded hover:bg-red-50 dark:hover:bg-red-950/35 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
                          >
                            <XCircle className="w-3.5 h-3.5" /> {t('admin.rejectTailor')}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-[var(--vk-border)] text-xs">
                      <div>
                        <p className="font-semibold text-[var(--vk-ink)] mb-1">{t('admin.bankPayoutInfo')}</p>
                        <p className="text-[var(--vk-muted)]">
                          UPI: {tlr.bank_details?.upiId || '—'} · A/C: {tlr.bank_details?.accountNumber || '—'} (
                          {tlr.bank_details?.ifsc || '—'})
                        </p>
                      </div>
                      <div>
                        <p className="font-semibold text-[var(--vk-ink)] mb-1">{t('admin.verifDocs')}</p>
                        {tlr.verification_docs?.length > 0 ? (
                          <div className="flex flex-wrap gap-2">
                            {tlr.verification_docs.map((doc) => (
                              <a
                                key={doc.url}
                                href={doc.url}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[var(--vk-gold)] underline"
                              >
                                {doc.name}
                              </a>
                            ))}
                          </div>
                        ) : (
                          <p className="text-[var(--vk-muted)]">{t('admin.noneAttached')}</p>
                        )}
                      </div>
                      <div>
                        <input
                          type="text"
                          placeholder={tlr.rejection_reason || t('admin.rejectReasonPlaceholder')}
                          value={rejectReasonMap[tlr.id] || ''}
                          onChange={(e) => setRejectReasonMap((p) => ({ ...p, [tlr.id]: e.target.value }))}
                          className="w-full px-3 py-1.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-xs focus:outline-none focus:border-[var(--vk-gold)]"
                        />
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Shop Reports */}
            <div className="space-y-4">
              <h3 className="font-serif text-2xl text-[var(--vk-ink)]">
                {t('admin.reportedShopsHeading')} ({data.shopReports.length})
              </h3>
              {data.shopReports.length === 0 ? (
                <div className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-8 text-center text-xs text-[var(--vk-muted)]">
                  {t('admin.noReportedShops')}
                </div>
              ) : (
                data.shopReports.map((rep) => (
                  <div key={rep.id} className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-5 space-y-3">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold text-[var(--vk-ink)]">
                        {t('admin.reportedBy', { shop: rep.shop_name, reporter: rep.reporter_name })}
                      </span>
                      <span className="uppercase font-semibold text-[var(--vk-couture)]">
                        {t(`admin.disputeStatus.${rep.status}`, { defaultValue: rep.status })}
                      </span>
                    </div>
                    <DynamicTranslateText text={rep.reason} compact className="text-xs text-[var(--vk-muted)]" />
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder={rep.admin_note || t('admin.modNotePlaceholder')}
                        value={reportNotes[rep.id] || ''}
                        onChange={(e) => setReportNotes((p) => ({ ...p, [rep.id]: e.target.value }))}
                        className="flex-1 px-3 py-1.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-xs focus:outline-none focus:border-[var(--vk-gold)]"
                      />
                      <button
                        type="button"
                        onClick={() => resolveShopReport(rep.id, 'resolved')}
                        className="px-4 py-1.5 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] hover:bg-[var(--vk-primary-hover)] text-xs rounded cursor-pointer whitespace-nowrap transition-colors"
                      >
                        {t('admin.resolveBtn')}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* 4. ORDERS & COMPLAINTS */}
        {section === 'orders' && (
          <div className="space-y-8">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <h2 className="font-serif text-3xl text-[var(--vk-ink)]">
                  {t('admin.allOrdersHeading')} ({filteredOrders.length})
                </h2>
                <select
                  value={orderStatusFilter}
                  onChange={(e) => setOrderStatusFilter(e.target.value)}
                  className="px-3.5 py-2 bg-[var(--vk-surface)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded-md text-xs focus:outline-none focus:border-[var(--vk-gold)]"
                >
                  <option value="All">{t('admin.allOrderStatuses')}</option>
                  <option value="Delayed">{t('admin.delayedOrders')}</option>
                  <option value="New Request">{translateOrderStatus('New Request', t)}</option>
                  <option value="Stitching in Progress">{translateOrderStatus('Stitching in Progress', t)}</option>
                  <option value="Delivered">{translateOrderStatus('Delivered', t)}</option>
                  <option value="Completed">{translateOrderStatus('Completed', t)}</option>
                  <option value="Cancelled">{translateOrderStatus('Cancelled', t)}</option>
                </select>
              </div>

              <div className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl overflow-x-auto">
                {filteredOrders.length === 0 ? (
                  <div className="p-10 text-center text-xs text-[var(--vk-muted)]">{t('admin.noMatchingOrders')}</div>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[var(--vk-beige)] border-b border-[var(--vk-border)] text-[var(--vk-muted)]">
                      <tr>
                        <th className="py-3.5 px-4 font-medium">{t('admin.colOrder')}</th>
                        <th className="py-3.5 px-4 font-medium">{t('admin.colCustomer')}</th>
                        <th className="py-3.5 px-4 font-medium">{t('admin.colAtelier')}</th>
                        <th className="py-3.5 px-4 font-medium">{t('admin.colStatus')}</th>
                        <th className="py-3.5 px-4 font-medium">{t('admin.colTarget')}</th>
                        <th className="py-3.5 px-4 font-medium text-right">{t('admin.colAmount')}</th>
                        <th className="py-3.5 px-4 font-medium text-right">{t('admin.colOverride')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--vk-border)] text-[var(--vk-ink)]">
                      {filteredOrders.map((o) => (
                        <tr key={o.id}>
                          <td className="py-3.5 px-4 font-mono font-medium text-[var(--vk-gold)]">{o.order_code}</td>
                          <td className="py-3.5 px-4">{o.customer_name}</td>
                          <td className="py-3.5 px-4 text-[var(--vk-muted)]">
                            {o.shop_name} ({o.shop_city})
                          </td>
                          <td className="py-3.5 px-4 font-medium">
                            {translateOrderStatus(o.status, t)}
                            {o.is_delayed ? (
                              <span className="text-red-700 dark:text-red-400 ml-1.5">{t('admin.delayedTag')}</span>
                            ) : null}
                          </td>
                          <td className="py-3.5 px-4 tabular-nums">
                            {o.estimated_completion_date || o.preferred_date}
                          </td>
                          <td className="py-3.5 px-4 text-right font-medium tabular-nums">₹{o.total_amount}</td>
                          <td className="py-3.5 px-4 text-right">
                            {!['Completed', 'Cancelled', 'Rejected'].includes(o.status) && (
                              <button
                                type="button"
                                onClick={() => handleAdminCancelOrder(o.id)}
                                className="text-red-700 dark:text-red-400 underline cursor-pointer whitespace-nowrap"
                              >
                                {t('admin.cancelRefund')}
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>

            {/* Order Disputes / Complaints */}
            <div className="space-y-4">
              <h3 className="font-serif text-2xl text-[var(--vk-ink)]">
                {t('admin.disputesHeading')} ({data.complaints.length})
              </h3>
              {data.complaints.length === 0 ? (
                <div className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-8 text-center text-xs text-[var(--vk-muted)]">
                  {t('admin.noDisputes')}
                </div>
              ) : (
                data.complaints.map((c) => (
                  <div key={c.id} className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-5 space-y-3">
                    <div className="flex justify-between text-xs">
                      <span className="font-mono text-[var(--vk-gold)]">
                        {c.order_code} · {c.customer_name}
                      </span>
                      <span className="uppercase font-semibold text-[var(--vk-couture)]">
                        {t(`admin.disputeStatus.${c.status}`, { defaultValue: c.status })}
                      </span>
                    </div>
                    <p className="font-serif text-xl text-[var(--vk-ink)]">{c.subject}</p>
                    <DynamicTranslateText text={c.description} compact className="text-xs text-[var(--vk-muted)]" />
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        placeholder={c.admin_note || t('admin.adminNotePlaceholder')}
                        value={adminNotes[c.id] || ''}
                        onChange={(e) => setAdminNotes((p) => ({ ...p, [c.id]: e.target.value }))}
                        className="flex-1 min-w-[200px] px-3 py-1.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-xs focus:outline-none focus:border-[var(--vk-gold)]"
                      />
                      <button
                        type="button"
                        onClick={() => resolveComplaint(c.id, 'investigating')}
                        className="px-3.5 py-1.5 border border-[var(--vk-border)] text-[var(--vk-ink)] hover:bg-[var(--vk-beige)] text-xs rounded cursor-pointer whitespace-nowrap transition-colors"
                      >
                        {t('admin.investigatingBtn')}
                      </button>
                      <button
                        type="button"
                        onClick={() => resolveComplaint(c.id, 'resolved')}
                        className="px-4 py-1.5 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] hover:bg-[var(--vk-primary-hover)] text-xs rounded cursor-pointer whitespace-nowrap transition-colors"
                      >
                        {t('admin.resolveBtn')}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* 5. CATEGORIES & PROMOTIONAL BANNERS */}
        {section === 'categories' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-6 space-y-4">
              <h2 className="font-serif text-2xl text-[var(--vk-ink)]">
                {t('admin.categoriesHeading')} ({data.categories.length})
              </h2>
              <form
                onSubmit={handleCreateCategory}
                className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-5 space-y-3"
              >
                <p className="text-xs font-semibold text-[var(--vk-gold)] flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5" /> {t('admin.addCategoryTitle')}
                </p>
                <input
                  type="text"
                  required
                  placeholder={t('admin.catNamePlaceholder')}
                  value={catForm.name}
                  onChange={(e) => setCatForm((p) => ({ ...p, name: e.target.value }))}
                  className="w-full px-3 py-2 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-xs focus:outline-none focus:border-[var(--vk-gold)]"
                />
                <input
                  type="text"
                  placeholder={t('admin.catDescPlaceholder')}
                  value={catForm.description}
                  onChange={(e) => setCatForm((p) => ({ ...p, description: e.target.value }))}
                  className="w-full px-3 py-2 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-xs focus:outline-none focus:border-[var(--vk-gold)]"
                />
                <button
                  type="submit"
                  className="px-4 py-2 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] hover:bg-[var(--vk-primary-hover)] text-xs font-medium rounded cursor-pointer whitespace-nowrap transition-colors"
                >
                  {t('admin.createCategoryBtn')}
                </button>
              </form>

              <div className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl divide-y divide-[var(--vk-border)]">
                {data.categories.map((cat) => (
                  <div key={cat.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-semibold text-[var(--vk-ink)]">{translateCategory(cat.name, t)}</p>
                      <p className="text-[var(--vk-muted)]">{cat.description}</p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/admin/categories/${cat.id}`, {
                            method: 'PUT',
                            body: JSON.stringify({ is_active: !Boolean(cat.is_active) }),
                          });
                          loadOverview();
                        }}
                        className="underline text-[var(--vk-gold)] cursor-pointer whitespace-nowrap"
                      >
                        {cat.is_active ? t('admin.catActive') : t('admin.catDisabled')}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/admin/categories/${cat.id}`, { method: 'DELETE' });
                          loadOverview();
                        }}
                        className="text-[var(--vk-muted)] hover:text-red-600 dark:hover:text-red-400 cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-6 space-y-4">
              <h2 className="font-serif text-2xl text-[var(--vk-ink)]">
                {t('admin.bannersHeading')} ({data.banners.length})
              </h2>
              <form
                onSubmit={handleCreateBanner}
                className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-5 space-y-3"
              >
                <p className="text-xs font-semibold text-[var(--vk-gold)] flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5" /> {t('admin.publishBannerTitle')}
                </p>
                <input
                  type="text"
                  required
                  placeholder={t('admin.bannerHeadlinePlaceholder')}
                  value={bannerForm.title}
                  onChange={(e) => setBannerForm((p) => ({ ...p, title: e.target.value }))}
                  className="w-full px-3 py-2 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-xs focus:outline-none focus:border-[var(--vk-gold)]"
                />
                <input
                  type="text"
                  placeholder={t('admin.bannerSubPlaceholder')}
                  value={bannerForm.subtitle}
                  onChange={(e) => setBannerForm((p) => ({ ...p, subtitle: e.target.value }))}
                  className="w-full px-3 py-2 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-xs focus:outline-none focus:border-[var(--vk-gold)]"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder={t('admin.bannerCtaTextPlaceholder')}
                    value={bannerForm.cta_text}
                    onChange={(e) => setBannerForm((p) => ({ ...p, cta_text: e.target.value }))}
                    className="px-3 py-2 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-xs focus:outline-none focus:border-[var(--vk-gold)]"
                  />
                  <input
                    type="text"
                    placeholder={t('admin.bannerCtaLinkPlaceholder')}
                    value={bannerForm.cta_link}
                    onChange={(e) => setBannerForm((p) => ({ ...p, cta_link: e.target.value }))}
                    className="px-3 py-2 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-xs focus:outline-none focus:border-[var(--vk-gold)]"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] hover:bg-[var(--vk-primary-hover)] text-xs font-medium rounded cursor-pointer whitespace-nowrap transition-colors"
                >
                  {t('admin.publishBannerBtn')}
                </button>
              </form>

              <div className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl divide-y divide-[var(--vk-border)]">
                {data.banners.length === 0 ? (
                  <p className="p-6 text-center text-xs text-[var(--vk-muted)]">{t('admin.noBanners')}</p>
                ) : (
                  data.banners.map((b) => (
                    <div key={b.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <p className="font-semibold text-[var(--vk-ink)]">{b.title}</p>
                        <p className="text-[var(--vk-muted)]">{b.subtitle || b.cta_link}</p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            await apiFetch(`/api/admin/banners/${b.id}`, {
                              method: 'PUT',
                              body: JSON.stringify({ is_active: !Boolean(b.is_active) }),
                            });
                            loadOverview();
                          }}
                          className="underline text-[var(--vk-gold)] cursor-pointer whitespace-nowrap"
                        >
                          {b.is_active ? t('admin.bannerLive') : t('admin.bannerHidden')}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await apiFetch(`/api/admin/banners/${b.id}`, { method: 'DELETE' });
                            loadOverview();
                          }}
                          className="text-[var(--vk-muted)] hover:text-red-600 dark:hover:text-red-400 cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* 6. PAYMENTS & TAILOR PAYOUTS */}
        {section === 'payments' && (
          <div className="space-y-8">
            <div className="space-y-4">
              <h2 className="font-serif text-3xl text-[var(--vk-ink)]">
                {t('admin.payoutsHeading')} ({data.payouts.length})
              </h2>
              <div className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl overflow-x-auto">
                {data.payouts.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[var(--vk-muted)]">{t('admin.noPayouts')}</div>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[var(--vk-beige)] border-b border-[var(--vk-border)] text-[var(--vk-muted)]">
                      <tr>
                        <th className="py-3 px-4 font-medium">{t('admin.colAtelier')}</th>
                        <th className="py-3 px-4 font-medium">{t('admin.colBankUpi')}</th>
                        <th className="py-3 px-4 font-medium">{t('admin.colAmount')}</th>
                        <th className="py-3 px-4 font-medium">{t('admin.colStatus')}</th>
                        <th className="py-3 px-4 font-medium">{t('admin.colUtrRef')}</th>
                        <th className="py-3 px-4 font-medium text-right">{t('admin.colProcess')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--vk-border)] text-[var(--vk-ink)]">
                      {data.payouts.map((py) => (
                        <tr key={py.id}>
                          <td className="py-3 px-4 font-medium">
                            {py.shop_name} ({py.owner_name})
                          </td>
                          <td className="py-3 px-4 text-[var(--vk-muted)]">
                            {py.bank_snapshot?.upiId || `${py.bank_snapshot?.accountNumber} / ${py.bank_snapshot?.ifsc}`}
                          </td>
                          <td className="py-3 px-4 font-semibold tabular-nums">₹{py.amount}</td>
                          <td className="py-3 px-4 uppercase font-semibold text-[var(--vk-gold)]">
                            {t(`admin.payoutStatus.${py.status}`, { defaultValue: py.status })}
                          </td>
                          <td className="py-3 px-4">
                            {py.status === 'paid' || py.status === 'rejected' ? (
                              <span className="font-mono">{py.reference || '—'}</span>
                            ) : (
                              <input
                                type="text"
                                placeholder={t('admin.utrPlaceholder')}
                                value={payoutRefMap[py.id] || ''}
                                onChange={(e) => setPayoutRefMap((p) => ({ ...p, [py.id]: e.target.value }))}
                                className="px-2.5 py-1 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-xs font-mono w-32 focus:outline-none focus:border-[var(--vk-gold)]"
                              />
                            )}
                          </td>
                          <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                            {(py.status === 'requested' || py.status === 'processing') && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleProcessPayout(py.id, 'paid')}
                                  className="px-3 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded cursor-pointer whitespace-nowrap transition-colors"
                                >
                                  {t('admin.markPaid')}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleProcessPayout(py.id, 'rejected')}
                                  className="px-3 py-1 border border-red-300 dark:border-red-900/60 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/35 rounded cursor-pointer whitespace-nowrap transition-colors"
                                >
                                  {t('admin.rejectBtn')}
                                </button>
                              </>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>

            <div className="space-y-4">
              <h3 className="font-serif text-2xl text-[var(--vk-ink)]">
                {t('admin.transactionsHeading')} ({data.payments.length})
              </h3>
              <div className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl overflow-x-auto">
                {data.payments.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[var(--vk-muted)]">{t('admin.noPayments')}</div>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[var(--vk-beige)] border-b border-[var(--vk-border)] text-[var(--vk-muted)]">
                      <tr>
                        <th className="py-3 px-4 font-medium">{t('admin.colTxRef')}</th>
                        <th className="py-3 px-4 font-medium">{t('admin.colOrder')}</th>
                        <th className="py-3 px-4 font-medium">{t('admin.colCustomer')}</th>
                        <th className="py-3 px-4 font-medium">{t('admin.colAtelier')}</th>
                        <th className="py-3 px-4 font-medium">{t('admin.colMethod')}</th>
                        <th className="py-3 px-4 font-medium">{t('admin.colStatus')}</th>
                        <th className="py-3 px-4 font-medium text-right">{t('admin.colAmount')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--vk-border)] text-[var(--vk-ink)]">
                      {data.payments.map((p) => (
                        <tr key={p.id}>
                          <td className="py-3 px-4 font-mono">{p.transaction_ref}</td>
                          <td className="py-3 px-4 font-mono text-[var(--vk-gold)]">{p.order_code}</td>
                          <td className="py-3 px-4">{p.customer_name}</td>
                          <td className="py-3 px-4 text-[var(--vk-muted)]">{p.shop_name}</td>
                          <td className="py-3 px-4">{p.method}</td>
                          <td className="py-3 px-4 uppercase font-semibold text-emerald-700 dark:text-emerald-400">
                            {p.status}
                          </td>
                          <td className="py-3 px-4 text-right font-medium tabular-nums">₹{p.amount}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 7. REVIEWS MODERATION */}
        {section === 'reviews' && (
          <div className="space-y-4">
            <h2 className="font-serif text-3xl text-[var(--vk-ink)]">
              {t('admin.reviewsModHeading')} ({data.reviews.length})
            </h2>
            {data.reviews.length === 0 ? (
              <div className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-10 text-center text-xs text-[var(--vk-muted)]">
                {t('admin.noReviews')}
              </div>
            ) : (
              data.reviews.map((r) => (
                <div key={r.id} className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-5 flex items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-[var(--vk-ink)]">{r.customer_name}</span>
                      <span className="text-[var(--vk-muted)]">→</span>
                      <span className="text-[var(--vk-gold)] font-medium">
                        {r.shop_name} ({r.shop_city})
                      </span>
                      <span className="inline-flex items-center gap-0.5 tabular-nums ml-2 text-[var(--vk-ink)]">
                        <Star className="w-3.5 h-3.5 fill-[var(--vk-gold)] text-[var(--vk-gold)]" />
                        {r.rating}.0
                      </span>
                    </div>
                    <DynamicTranslateText text={r.comment} compact className="text-sm text-[var(--vk-muted)]" />
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(`/api/admin/reviews/${r.id}`, { method: 'DELETE' });
                      setNotice(t('admin.reviewDeletedNotice'));
                      loadOverview();
                    }}
                    className="p-2 text-[var(--vk-muted)] hover:text-red-600 dark:hover:text-red-400 cursor-pointer shrink-0 transition-colors"
                    title={t('admin.deleteReviewTitle')}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {/* 8. REPORTS & EXPORTS */}
        {section === 'reports' && (
          <div className="space-y-6">
            <h2 className="font-serif text-3xl text-[var(--vk-ink)]">{t('admin.reportsHeading')}</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-6 space-y-4">
                <h3 className="font-serif text-xl text-[var(--vk-ink)]">{t('admin.ordersCsvTitle')}</h3>
                <p className="text-xs text-[var(--vk-muted)]">
                  {t('admin.ordersCsvDesc', { count: data.orders.length })}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    exportCsv(
                      'vastrakart-orders.csv',
                      ['Order Code', 'Customer', 'Shop', 'City', 'Category', 'Status', 'Total INR', 'Created'],
                      data.orders.map((o) => [
                        o.order_code,
                        o.customer_name,
                        o.shop_name,
                        o.shop_city,
                        o.garment_category,
                        o.status,
                        o.total_amount,
                        o.created_at,
                      ])
                    )
                  }
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] hover:bg-[var(--vk-primary-hover)] text-xs font-medium rounded cursor-pointer whitespace-nowrap transition-colors"
                >
                  <Download className="w-3.5 h-3.5" /> {t('admin.downloadOrdersCsv')}
                </button>
              </div>

              <div className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-6 space-y-4">
                <h3 className="font-serif text-xl text-[var(--vk-ink)]">{t('admin.tailorsCsvTitle')}</h3>
                <p className="text-xs text-[var(--vk-muted)]">
                  {t('admin.tailorsCsvDesc', { count: data.tailors.length })}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    exportCsv(
                      'vastrakart-tailors.csv',
                      ['Shop Name', 'Owner', 'Email', 'State', 'City', 'Verification', 'Rating'],
                      data.tailors.map((tlr) => [
                        tlr.shop_name,
                        tlr.owner_name,
                        tlr.email,
                        tlr.state,
                        tlr.city,
                        tlr.verification_status,
                        tlr.rating_avg,
                      ])
                    )
                  }
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] hover:bg-[var(--vk-primary-hover)] text-xs font-medium rounded cursor-pointer whitespace-nowrap transition-colors"
                >
                  <Download className="w-3.5 h-3.5" /> {t('admin.downloadTailorsCsv')}
                </button>
              </div>

              <div className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-6 space-y-4">
                <h3 className="font-serif text-xl text-[var(--vk-ink)]">{t('admin.payoutsCsvTitle')}</h3>
                <p className="text-xs text-[var(--vk-muted)]">
                  {t('admin.payoutsCsvDesc', { count: data.payouts.length })}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    exportCsv(
                      'vastrakart-payouts.csv',
                      ['Payout ID', 'Shop', 'Owner', 'Amount INR', 'Status', 'Reference', 'Requested'],
                      data.payouts.map((p) => [
                        p.id,
                        p.shop_name || '',
                        p.owner_name || '',
                        p.amount,
                        p.status,
                        p.reference,
                        p.requested_at,
                      ])
                    )
                  }
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] hover:bg-[var(--vk-primary-hover)] text-xs font-medium rounded cursor-pointer whitespace-nowrap transition-colors"
                >
                  <Download className="w-3.5 h-3.5" /> {t('admin.downloadPayoutsCsv')}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 9. SETTINGS & BROADCAST */}
        {section === 'settings' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <form
              onSubmit={handleSaveSettings}
              className="lg:col-span-7 bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-6 space-y-4"
            >
              <h2 className="font-serif text-2xl text-[var(--vk-ink)]">{t('admin.settingsHeading')}</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block font-medium text-[var(--vk-ink)] mb-1">{t('admin.commissionPctLabel')}</label>
                  <input
                    type="number"
                    value={settingsForm.commission_percent || '12'}
                    onChange={(e) => setSettingsForm((p) => ({ ...p, commission_percent: e.target.value }))}
                    className="w-full px-3 py-2 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded tabular-nums focus:outline-none focus:border-[var(--vk-gold)]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[var(--vk-ink)] mb-1">{t('admin.pickupFeeLabel')}</label>
                  <input
                    type="number"
                    value={settingsForm.pickup_fee || '99'}
                    onChange={(e) => setSettingsForm((p) => ({ ...p, pickup_fee: e.target.value }))}
                    className="w-full px-3 py-2 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded tabular-nums focus:outline-none focus:border-[var(--vk-gold)]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[var(--vk-ink)] mb-1">{t('admin.expressFeeLabel')}</label>
                  <input
                    type="number"
                    value={settingsForm.express_fee || '350'}
                    onChange={(e) => setSettingsForm((p) => ({ ...p, express_fee: e.target.value }))}
                    className="w-full px-3 py-2 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded tabular-nums focus:outline-none focus:border-[var(--vk-gold)]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[var(--vk-ink)] mb-1">{t('admin.minPayoutLabel')}</label>
                  <input
                    type="number"
                    value={settingsForm.min_payout_amount || '500'}
                    onChange={(e) => setSettingsForm((p) => ({ ...p, min_payout_amount: e.target.value }))}
                    className="w-full px-3 py-2 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded tabular-nums focus:outline-none focus:border-[var(--vk-gold)]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[var(--vk-ink)] mb-1">{t('admin.supportEmailLabel')}</label>
                  <input
                    type="email"
                    value={settingsForm.support_email || ''}
                    onChange={(e) => setSettingsForm((p) => ({ ...p, support_email: e.target.value }))}
                    className="w-full px-3 py-2 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded focus:outline-none focus:border-[var(--vk-gold)]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[var(--vk-ink)] mb-1">{t('admin.supportPhoneLabel')}</label>
                  <input
                    type="text"
                    value={settingsForm.support_phone || ''}
                    onChange={(e) => setSettingsForm((p) => ({ ...p, support_phone: e.target.value }))}
                    className="w-full px-3 py-2 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded focus:outline-none focus:border-[var(--vk-gold)]"
                  />
                </div>
              </div>
              <div className="text-xs">
                <label className="block font-medium text-[var(--vk-ink)] mb-1">
                  {t('admin.platformNoticeLabel')}
                </label>
                <input
                  type="text"
                  placeholder={t('admin.platformNoticePlaceholder')}
                  value={settingsForm.platform_notice || ''}
                  onChange={(e) => setSettingsForm((p) => ({ ...p, platform_notice: e.target.value }))}
                  className="w-full px-3 py-2 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded focus:outline-none focus:border-[var(--vk-gold)]"
                />
              </div>
              <button
                type="submit"
                className="px-6 py-2.5 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] hover:bg-[var(--vk-primary-hover)] text-xs font-medium rounded cursor-pointer whitespace-nowrap transition-colors"
              >
                {t('admin.savePlatformSettings')}
              </button>
            </form>

            <form
              onSubmit={handleSendBroadcast}
              className="lg:col-span-5 bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-6 space-y-4 h-fit"
            >
              <div className="flex items-center gap-2 text-sm font-medium text-[var(--vk-ink)]">
                <Send className="w-4 h-4 text-[var(--vk-gold)]" />
                <span>{t('admin.broadcastTitle')}</span>
              </div>
              <select
                value={broadcastForm.audience}
                onChange={(e) => setBroadcastForm((p) => ({ ...p, audience: e.target.value }))}
                className="w-full px-3 py-2 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-xs focus:outline-none focus:border-[var(--vk-gold)]"
              >
                <option value="all">{t('admin.audienceAll')}</option>
                <option value="customer">{t('admin.audienceCustomers')}</option>
                <option value="tailor">{t('admin.audienceTailors')}</option>
              </select>
              <input
                type="text"
                required
                placeholder={t('admin.broadcastTitlePlaceholder')}
                value={broadcastForm.title}
                onChange={(e) => setBroadcastForm((p) => ({ ...p, title: e.target.value }))}
                className="w-full px-3 py-2 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-xs focus:outline-none focus:border-[var(--vk-gold)]"
              />
              <textarea
                rows={4}
                required
                placeholder={t('admin.broadcastMsgPlaceholder')}
                value={broadcastForm.message}
                onChange={(e) => setBroadcastForm((p) => ({ ...p, message: e.target.value }))}
                className="w-full px-3 py-2 bg-[var(--vk-bg)] border border-[var(--vk-border)] text-[var(--vk-ink)] rounded text-xs focus:outline-none focus:border-[var(--vk-gold)]"
              />
              <button
                type="submit"
                className="w-full py-2.5 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] hover:bg-[var(--vk-primary-hover)] text-xs font-medium rounded cursor-pointer whitespace-nowrap transition-colors"
              >
                {t('admin.broadcastBtn')}
              </button>
            </form>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
