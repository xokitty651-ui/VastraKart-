import React, { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { X, Bell, CheckCircle2, AlertCircle } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { PreferencesProvider } from './context/PreferencesContext';
import { CustomerLayout } from './layouts/CustomerLayout';
import { RouteClothLoader } from './components/RouteClothLoader';
import { ScrollStitchProgress } from './components/ScrollStitchProgress';
import { OfflineIndicator } from './components/PWAInstallUI';
import { HomePage } from './pages/HomePage';
import { ExploreTailorsPage } from './pages/ExploreTailorsPage';
import { TailorProfilePage } from './pages/TailorProfilePage';
import { OrderFlowPage } from './pages/OrderFlowPage';
import { AuthPage } from './pages/AuthPage';
import { CustomerDashboardPage } from './pages/CustomerDashboardPage';
import { TailorDashboardPage } from './pages/TailorDashboardPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AdminAuthPage } from './pages/AdminAuthPage';
import { Studio3DPage } from './pages/Studio3DPage';
import { SavedDesignsPage } from './pages/SavedDesignsPage';
import { CartPage } from './pages/CartPage';
import { SettingsPage } from './pages/SettingsPage';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname]);
  return null;
}

function ToastOverlay() {
  const { t } = useTranslation();
  const { toasts, dismissToast } = useAuth();
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-20 lg:bottom-5 right-4 lg:right-5 z-50 flex flex-col gap-3 max-w-sm w-[calc(100vw-2rem)] pointer-events-none"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="pointer-events-auto bg-[var(--vk-surface)] border border-[var(--vk-border)] shadow-[var(--vk-shadow)] rounded-xl p-4 flex items-start gap-3"
        >
          <div className="mt-0.5 shrink-0">
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-[var(--vk-emerald)]" />
            ) : toast.type === 'error' ? (
              <AlertCircle className="w-4 h-4 text-[var(--vk-couture)]" />
            ) : (
              <Bell className="w-4 h-4 text-[var(--vk-gold)]" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-[var(--vk-ink)]">{toast.title}</p>
            <p className="text-xs text-[var(--vk-muted)] mt-0.5 leading-relaxed">{toast.message}</p>
          </div>
          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            aria-label={t('common.dismiss')}
            className="text-[var(--vk-muted)] hover:text-[var(--vk-ink)] shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}

export default function App() {
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
    };
  }, []);

  return (
    <AuthProvider>
      <PreferencesProvider>
        <BrowserRouter>
          <ScrollToTop />
          <ScrollStitchProgress />
          <RouteClothLoader />
          {quotaExceeded && (
            <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
              <span>
                Google Maps Platform quota reached. If you are the app owner, visit{' '}
                <a
                  href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline font-semibold text-amber-950 hover:text-amber-800"
                >
                  maps developer site
                </a>{' '}
                for instructions to update your account.
              </span>
            </div>
          )}

          <Routes>
            {/* 1. CUSTOMER WEBSITE */}
            <Route element={<CustomerLayout />}>
              <Route path="/" element={<HomePage />} />
              <Route path="/studio-3d" element={<Studio3DPage />} />
              <Route path="/explore" element={<ExploreTailorsPage />} />
              <Route path="/tailors/:id" element={<TailorProfilePage />} />
              <Route path="/order" element={<OrderFlowPage />} />
              <Route path="/auth" element={<AuthPage />} />
              <Route path="/dashboard" element={<CustomerDashboardPage />} />
              <Route path="/orders" element={<CustomerDashboardPage initialTab="orders" />} />
              <Route path="/profile" element={<CustomerDashboardPage initialTab="profile" />} />
              <Route path="/saved-designs" element={<SavedDesignsPage />} />
              <Route path="/cart" element={<CartPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="*" element={<HomePage />} />
            </Route>

            {/* 2. DEDICATED TAILOR WEBSITE */}
            <Route path="/tailor-dashboard" element={<TailorDashboardPage />} />

            {/* 3. DEDICATED ADMIN WEBSITE */}
            <Route path="/admin/login" element={<AdminAuthPage />} />
            <Route path="/admin" element={<AdminDashboardPage />} />
          </Routes>

          <OfflineIndicator />
          <ToastOverlay />
        </BrowserRouter>
      </PreferencesProvider>
    </AuthProvider>
  );
}
