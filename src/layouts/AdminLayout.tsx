import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Scissors,
  ClipboardList,
  FolderKanban,
  CreditCard,
  MessageSquare,
  BarChart3,
  Settings,
  LogOut,
  ShieldCheck,
  ExternalLink,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { HeaderPreferenceControls } from '../components/PreferenceControls';
import { NotificationBell } from '../components/NotificationBell';
import { VastraKartLogo } from '../components/VastraKartLogo';
import { PWAInstallButton } from '../components/PWAInstallUI';

export type AdminSectionKey =
  | 'dashboard'
  | 'customers'
  | 'tailors'
  | 'orders'
  | 'categories'
  | 'payments'
  | 'reviews'
  | 'reports'
  | 'settings';

interface AdminLayoutProps {
  activeSection: AdminSectionKey;
  onSelectSection: (sec: AdminSectionKey) => void;
  badges?: Partial<Record<AdminSectionKey, number>>;
  children: React.ReactNode;
}

export function AdminLayout({ activeSection, onSelectSection, badges = {}, children }: AdminLayoutProps) {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const ADMIN_NAV: Array<{ key: AdminSectionKey; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { key: 'dashboard', label: t('admin.nav.dashboard'), icon: LayoutDashboard },
    { key: 'customers', label: t('admin.nav.customers'), icon: Users },
    { key: 'tailors', label: t('admin.nav.tailors'), icon: Scissors },
    { key: 'orders', label: t('admin.nav.orders'), icon: ClipboardList },
    { key: 'categories', label: t('admin.nav.categories'), icon: FolderKanban },
    { key: 'payments', label: t('admin.nav.payments'), icon: CreditCard },
    { key: 'reviews', label: t('admin.nav.reviews'), icon: MessageSquare },
    { key: 'reports', label: t('admin.nav.reports'), icon: BarChart3 },
    { key: 'settings', label: t('admin.nav.settings'), icon: Settings },
  ];

  const activeLabel = ADMIN_NAV.find((i) => i.key === activeSection)?.label || activeSection;

  return (
    <div className="min-h-screen flex bg-[var(--vk-bg)] text-[var(--vk-ink)] transition-colors pb-14 lg:pb-0">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-[#0E1015] text-slate-200 border-r border-slate-800/90 shrink-0">
        <div className="h-16 px-5 border-b border-slate-800 flex items-center justify-between gap-2">
          <VastraKartLogo variant="header" size="sm" surface="dark" label={t('brand.name')} />
          <ShieldCheck className="w-4 h-4 text-[#D4A853] shrink-0" />
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.key;
            const count = badges[item.key];
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onSelectSection(item.key)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#D4A853] text-[#0E1015] font-semibold'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {count !== undefined && count > 0 && (
                  <span className={`font-mono text-[11px] tabular-nums ${active ? 'text-[#0E1015]' : 'text-[#D4A853]'}`}>
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-1.5">
          <div className="px-3 py-2 text-xs text-slate-400">
            <p className="font-medium text-slate-200 truncate">{user?.name}</p>
            <p className="text-[11px] truncate">{user?.email}</p>
          </div>
          <Link
            to="/settings"
            className="w-full flex items-center justify-between px-3 py-2 text-xs text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg"
          >
            <span>{t('nav.settings')}</span>
            <Settings className="w-3.5 h-3.5 text-[#D4A853]" />
          </Link>
          <Link
            to="/"
            className="w-full flex items-center justify-between px-3 py-2 text-xs text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg"
          >
            <span>{t('admin.nav.backToSite')}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
          <button
            type="button"
            onClick={() => {
              logout();
              navigate('/admin/login');
            }}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-red-400 hover:bg-slate-800 rounded-lg cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t('nav.signOut')}</span>
          </button>
        </div>
      </aside>

      {/* Main Enterprise Viewport */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-[var(--vk-surface)] border-b border-[var(--vk-border)] sticky top-0 z-30">
          <div className="h-14 md:h-16 px-3 sm:px-5 lg:px-8 flex items-center justify-between gap-2 sm:gap-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <Link to="/admin" className="lg:hidden shrink-0 inline-flex items-center" aria-label={t('brand.name')}>
                <VastraKartLogo variant="mark" size="sm" />
              </Link>
              <div className="text-xs text-[var(--vk-muted)] truncate">
                <span className="font-semibold text-[var(--vk-ink)]">{t('admin.eyebrow')}</span>
                <span className="mx-1.5 sm:mx-2 hidden sm:inline">/</span>
                <span className="font-medium text-[var(--vk-gold)] hidden sm:inline">{activeLabel}</span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              <div className="hidden sm:block">
                <HeaderPreferenceControls compact />
              </div>
              <PWAInstallButton variant="compact" />
              <NotificationBell onOpenPortalNotifications={() => onSelectSection('orders')} />
              <Link
                to="/settings"
                aria-label={t('nav.settings')}
                title={t('nav.settings')}
                className="lg:hidden inline-flex items-center justify-center min-w-[36px] min-h-[36px] text-[var(--vk-ink)] hover:text-[var(--vk-gold)]"
              >
                <Settings className="w-4 h-4 text-[var(--vk-gold)]" />
              </Link>
              <span className="text-xs text-[var(--vk-muted)] hidden xl:inline">
                <strong className="text-[var(--vk-ink)]">{user?.name}</strong>
              </span>
              <button
                type="button"
                onClick={() => {
                  logout();
                  navigate('/admin/login');
                }}
                aria-label={t('nav.signOut')}
                title={t('nav.signOut')}
                className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] lg:px-3 lg:py-1.5 lg:min-h-0 lg:border lg:border-[var(--vk-border)] rounded-lg text-xs font-medium text-[var(--vk-ink)] hover:bg-[var(--vk-beige)] cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-4 h-4 lg:hidden text-red-600 dark:text-red-400" />
                <span className="hidden lg:inline">{t('nav.signOut')}</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-5 lg:p-8 max-w-[1440px] w-full mx-auto vk-stitch-container">{children}</main>

        {/* Mobile Bottom Icon Navbar */}
        <nav
          aria-label={t('nav.mobileNavLabel', 'Mobile Navigation')}
          className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[var(--vk-surface)]/95 backdrop-blur-md border-t border-[var(--vk-border)] pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_-12px_rgba(18,21,28,0.16)]"
        >
          <div className="flex items-center justify-around h-14 px-1 overflow-x-auto touch-pan-x no-scrollbar">
            {ADMIN_NAV.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.key;
              const count = badges[item.key];
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onSelectSection(item.key)}
                  aria-label={item.label}
                  title={item.label}
                  className={`relative flex items-center justify-center min-w-[36px] min-h-[48px] px-1 cursor-pointer transition-colors shrink-0 ${
                    active ? 'text-[var(--vk-gold)]' : 'text-[var(--vk-muted)] hover:text-[var(--vk-ink)]'
                  }`}
                >
                  {active && <span className="absolute top-0 inset-x-1.5 h-[2px] rounded-b-full bg-[var(--vk-gold)]" />}
                  <span className="relative">
                    <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
                    {count !== undefined && count > 0 && (
                      <span className="absolute -top-1 -right-1.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[var(--vk-gold)] text-[#0E1015] text-[9px] font-mono font-bold flex items-center justify-center tabular-nums">
                        {count}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
            <Link
              to="/"
              aria-label={t('admin.nav.backToSite')}
              title={t('admin.nav.backToSite')}
              className="relative flex items-center justify-center min-w-[36px] min-h-[48px] px-1 text-[var(--vk-muted)] hover:text-[var(--vk-ink)] shrink-0"
            >
              <ExternalLink className="w-4 h-4 sm:w-5 sm:h-5" />
            </Link>
          </div>
        </nav>
      </div>
    </div>
  );
}
