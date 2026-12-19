import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  ClipboardList,
  Scissors,
  Store,
  Wallet,
  Star,
  Bell,
  LogOut,
  ExternalLink,
  Settings,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { HeaderPreferenceControls } from '../components/PreferenceControls';
import { NotificationBell } from '../components/NotificationBell';
import { VastraKartLogo } from '../components/VastraKartLogo';
import { PWAInstallButton } from '../components/PWAInstallUI';

export type TailorSectionKey =
  | 'overview'
  | 'orders'
  | 'services'
  | 'profile'
  | 'earnings'
  | 'reviews'
  | 'notifications';

interface TailorLayoutProps {
  shopName: string;
  verificationStatus: string;
  isAvailable: boolean;
  onToggleAvailability: () => void;
  activeSection: TailorSectionKey;
  onSelectSection: (sec: TailorSectionKey) => void;
  badges?: Partial<Record<TailorSectionKey, number>>;
  children: React.ReactNode;
}

export function TailorLayout({
  shopName,
  verificationStatus,
  isAvailable,
  onToggleAvailability,
  activeSection,
  onSelectSection,
  badges = {},
  children,
}: TailorLayoutProps) {
  const { t } = useTranslation();
  const { user, logout, unreadNotificationCount } = useAuth();
  const navigate = useNavigate();

  const TAILOR_NAV: Array<{ key: TailorSectionKey; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { key: 'overview', label: t('tailor.nav.overview'), icon: LayoutDashboard },
    { key: 'orders', label: t('tailor.nav.orders'), icon: ClipboardList },
    { key: 'services', label: t('tailor.nav.services'), icon: Scissors },
    { key: 'profile', label: t('tailor.nav.profile'), icon: Store },
    { key: 'earnings', label: t('tailor.nav.earnings'), icon: Wallet },
    { key: 'reviews', label: t('tailor.nav.reviews'), icon: Star },
    { key: 'notifications', label: t('tailor.nav.notifications'), icon: Bell },
  ];

  const activeLabel = TAILOR_NAV.find((i) => i.key === activeSection)?.label || activeSection;

  return (
    <div className="min-h-screen flex bg-[var(--vk-bg)] text-[var(--vk-ink)] transition-colors pb-14 lg:pb-0">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-[var(--vk-surface)] border-r border-[var(--vk-border)] shrink-0">
        <div className="h-16 px-5 border-b border-[var(--vk-border)] flex items-center justify-between">
          <Link to="/tailor-dashboard" className="inline-flex items-center" aria-label={t('brand.name')}>
            <VastraKartLogo variant="header" size="sm" label={t('brand.name')} />
          </Link>
        </div>

        <div className="px-5 py-4 border-b border-[var(--vk-border)] space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--vk-gold)]">
            {verificationStatus === 'approved'
              ? t('tailor.nav.verified')
              : verificationStatus === 'rejected'
              ? t('tailor.nav.rejected')
              : t('tailor.nav.pending')}
          </p>
          <p className="font-serif text-lg font-medium text-[var(--vk-ink)] truncate">{shopName}</p>
          <p className="text-xs text-[var(--vk-muted)] truncate">{user?.name}</p>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {TAILOR_NAV.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.key;
            const count =
              item.key === 'notifications'
                ? badges.notifications ?? unreadNotificationCount
                : badges[item.key];
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onSelectSection(item.key)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--vk-primary)] text-[var(--vk-btn-fg)]'
                    : 'text-[var(--vk-muted)] hover:bg-[var(--vk-beige)] hover:text-[var(--vk-ink)]'
                }`}
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {count !== undefined && count > 0 && (
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      active ? 'text-[var(--vk-btn-fg)]' : 'text-[var(--vk-gold)] font-semibold'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[var(--vk-border)] space-y-1.5">
          <Link
            to="/settings"
            className="w-full flex items-center justify-between px-3 py-2 text-xs text-[var(--vk-muted)] hover:text-[var(--vk-ink)] rounded-lg hover:bg-[var(--vk-beige)]"
          >
            <span>{t('nav.settings')}</span>
            <Settings className="w-3.5 h-3.5 text-[var(--vk-gold)]" />
          </Link>
          <Link
            to="/"
            className="w-full flex items-center justify-between px-3 py-2 text-xs text-[var(--vk-muted)] hover:text-[var(--vk-ink)] rounded-lg hover:bg-[var(--vk-beige)]"
          >
            <span>{t('tailor.nav.customerSite')}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
          <button
            type="button"
            onClick={() => {
              logout();
              navigate('/auth?mode=partner');
            }}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10 rounded-lg cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t('nav.signOut')}</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-[var(--vk-surface)] border-b border-[var(--vk-border)] sticky top-0 z-30">
          <div className="h-14 md:h-16 px-3 sm:px-5 lg:px-8 flex items-center justify-between gap-2 sm:gap-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <Link to="/tailor-dashboard" className="lg:hidden shrink-0 inline-flex items-center" aria-label={t('brand.name')}>
                <VastraKartLogo variant="mark" size="sm" />
              </Link>
              <div className="text-xs text-[var(--vk-muted)] truncate">
                <span className="font-medium text-[var(--vk-gold)]">{t('nav.tailorStudio')}</span>
                <span className="mx-1.5 sm:mx-2 hidden sm:inline">/</span>
                <span className="text-[var(--vk-ink)] font-medium hidden sm:inline">{activeLabel}</span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <div className="hidden sm:block">
                <HeaderPreferenceControls compact />
              </div>
              <PWAInstallButton variant="compact" />
              <NotificationBell onOpenPortalNotifications={() => onSelectSection('notifications')} />
              <Link
                to="/settings"
                aria-label={t('nav.settings')}
                title={t('nav.settings')}
                className="lg:hidden inline-flex items-center justify-center min-w-[36px] min-h-[36px] text-[var(--vk-ink)] hover:text-[var(--vk-gold)]"
              >
                <Settings className="w-4 h-4 text-[var(--vk-gold)]" />
              </Link>
              <button
                type="button"
                onClick={onToggleAvailability}
                className={`px-2.5 sm:px-3.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                  isAvailable
                    ? 'bg-[var(--vk-emerald)] text-[var(--vk-btn-fg)] border-[var(--vk-emerald)]'
                    : 'bg-[var(--vk-surface)] text-[var(--vk-couture)] border-[var(--vk-border)]'
                }`}
              >
                {isAvailable ? t('tailor.nav.shopOpen') : t('tailor.nav.shopPaused')}
              </button>
              <button
                type="button"
                onClick={() => {
                  logout();
                  navigate('/auth?mode=partner');
                }}
                aria-label={t('nav.signOut')}
                title={t('nav.signOut')}
                className="lg:hidden inline-flex items-center justify-center min-w-[36px] min-h-[36px] text-red-600 dark:text-red-400 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-5 lg:p-8 max-w-7xl w-full mx-auto vk-stitch-container">{children}</main>

        {/* Mobile Bottom Icon Navbar */}
        <nav
          aria-label={t('nav.mobileNavLabel', 'Mobile Navigation')}
          className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[var(--vk-surface)]/95 backdrop-blur-md border-t border-[var(--vk-border)] pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_-12px_rgba(18,21,28,0.16)]"
        >
          <div className="flex items-center justify-around h-14 px-1 overflow-x-auto touch-pan-x no-scrollbar">
            {TAILOR_NAV.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.key;
              const count =
                item.key === 'notifications'
                  ? badges.notifications ?? unreadNotificationCount
                  : badges[item.key];
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onSelectSection(item.key)}
                  aria-label={item.label}
                  title={item.label}
                  className={`relative flex items-center justify-center min-w-[40px] min-h-[48px] px-1.5 cursor-pointer transition-colors shrink-0 ${
                    active ? 'text-[var(--vk-gold)]' : 'text-[var(--vk-muted)] hover:text-[var(--vk-ink)]'
                  }`}
                >
                  {active && <span className="absolute top-0 inset-x-2 h-[2px] rounded-b-full bg-[var(--vk-gold)]" />}
                  <span className="relative">
                    <Icon className="w-5 h-5" />
                    {count !== undefined && count > 0 && (
                      <span className="absolute -top-1 -right-2 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[var(--vk-gold)] text-[#0E1015] text-[9px] font-mono font-bold flex items-center justify-center tabular-nums">
                        {count}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
            <Link
              to="/"
              aria-label={t('tailor.nav.customerSite')}
              title={t('tailor.nav.customerSite')}
              className="relative flex items-center justify-center min-w-[40px] min-h-[48px] px-1.5 text-[var(--vk-muted)] hover:text-[var(--vk-ink)] shrink-0"
            >
              <ExternalLink className="w-5 h-5" />
            </Link>
          </div>
        </nav>
      </div>
    </div>
  );
}
