import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Home,
  Compass,
  Box,
  ClipboardList,
  Bookmark,
  User as UserIcon,
  Scissors,
  ShoppingBag,
  ShieldCheck,
  LocateFixed,
  Loader2,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { HeaderPreferenceControls } from './PreferenceControls';
import { NotificationBell } from './NotificationBell';
import { IndiaCityCombobox } from './IndiaCityCombobox';
import { VastraKartLogo } from './VastraKartLogo';
import { PWAInstallButton } from './PWAInstallUI';

export function Navbar() {
  const { t } = useTranslation();
  const {
    user,
    selectedCity,
    setSelectedCity,
    detectedLocation,
    detectingLocation,
    detectLiveLocation,
    logout,
    cartCount,
    publicConfig,
  } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const navItems: Array<{
    label: string;
    to: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { label: t('nav.home'), to: '/', icon: Home },
    { label: t('nav.exploreTailors'), to: '/explore', icon: Compass },
    { label: t('nav.studio3d'), to: '/studio-3d', icon: Box },
    { label: t('nav.myOrders'), to: '/dashboard', icon: ClipboardList },
    { label: t('nav.savedDesigns'), to: '/saved-designs', icon: Bookmark },
    { label: t('nav.cart'), to: '/cart', icon: ShoppingBag, badge: cartCount > 0 ? cartCount : undefined },
  ];

  const accountRoute = user
    ? user.role === 'admin'
      ? '/admin'
      : user.role === 'tailor'
      ? '/tailor-dashboard'
      : '/profile'
    : '/auth';

  const accountLabel = user
    ? user.role === 'admin'
      ? t('nav.adminConsole')
      : user.role === 'tailor'
      ? t('nav.tailorStudio')
      : t('nav.profile')
    : t('nav.signIn');

  return (
    <>
      {publicConfig.platformNotice && (
        <div className="bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] px-4 py-2 text-xs text-center border-b border-[var(--vk-gold)]/30">
          {publicConfig.platformNotice}
        </div>
      )}
      <header className="sticky top-0 z-40 bg-[var(--vk-bg)]/95 backdrop-blur-md border-b border-[var(--vk-border)] transition-colors">
        <div className="max-w-7xl mx-auto px-2.5 sm:px-4 xl:px-8 h-14 md:h-[72px] flex items-center justify-between gap-1.5 sm:gap-3">
          {/* Zone 1: Single Responsive Brand Wordmark */}
          <Link
            to="/"
            className="whitespace-nowrap shrink-0 inline-flex items-center"
            aria-label={t('brand.name')}
          >
            <VastraKartLogo variant="header" label={t('brand.name')} />
          </Link>

          {/* Zone 2: Desktop Navigation Links */}
          <nav className="hidden lg:flex items-center gap-3.5 xl:gap-6 text-xs xl:text-[13px] font-medium text-[var(--vk-muted)] min-w-0">
            {navItems.map((item) => {
              const active =
                item.to === '/'
                  ? location.pathname === '/'
                  : location.pathname === item.to ||
                    (item.to === '/dashboard' && (location.pathname === '/orders' || location.pathname === '/profile'));
              return (
                <button
                  key={item.to}
                  type="button"
                  onClick={() => navigate(item.to)}
                  className={`relative py-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer hover:text-[var(--vk-ink)] inline-flex items-center gap-1.5 ${
                    active ? 'text-[var(--vk-ink)] font-semibold' : ''
                  }`}
                >
                  {item.to === '/cart' && <ShoppingBag className="w-3.5 h-3.5 text-[var(--vk-gold)]" />}
                  <span>{item.label}</span>
                  {item.badge !== undefined && (
                    <span className="text-[11px] font-mono tabular-nums text-[var(--vk-gold)] font-semibold">
                      ({item.badge})
                    </span>
                  )}
                  <span
                    className={`absolute left-0 right-0 -bottom-0.5 h-[1.5px] bg-[var(--vk-gold)] transition-transform duration-200 origin-left ${
                      active ? 'scale-x-100' : 'scale-x-0'
                    }`}
                  />
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Unified Utility & Account Controls */}
          <div className="flex items-center gap-1 sm:gap-1.5 xl:gap-2 shrink-0">
            <IndiaCityCombobox
              variant="navbar"
              includeAllOption
              allLabel={t('nav.allIndia')}
              value={selectedCity}
              onSelect={(city) => setSelectedCity(city)}
              ariaLabel={t('nav.switchCity')}
              className="max-w-[54px] sm:max-w-[110px] xl:max-w-[150px]"
            />

            <button
              type="button"
              onClick={() => void detectLiveLocation()}
              disabled={detectingLocation}
              aria-label={t('common.nearMe')}
              title={detectedLocation ? `${detectedLocation.locality || detectedLocation.city}, ${detectedLocation.state}` : t('explore.useGps')}
              className={`inline-flex items-center justify-center gap-1.5 w-8 h-8 sm:w-auto sm:h-auto sm:px-2 sm:py-1.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                detectedLocation
                  ? 'bg-[var(--vk-beige)] border-[var(--vk-gold)] text-[var(--vk-ink)]'
                  : 'bg-[var(--vk-surface)] border-[var(--vk-border)] text-[var(--vk-ink)] lg:text-[var(--vk-muted)] hover:text-[var(--vk-ink)] hover:border-[var(--vk-primary)]'
              }`}
            >
              {detectingLocation ? (
                <Loader2 className="w-4 h-4 xl:w-3.5 xl:h-3.5 animate-spin text-[var(--vk-gold)]" />
              ) : (
                <LocateFixed className="w-4 h-4 xl:w-3.5 xl:h-3.5 text-[var(--vk-gold)]" />
              )}
              <span className="hidden xl:inline">
                {detectingLocation ? t('common.detecting', 'Detecting...') : t('common.nearMe')}
              </span>
            </button>

            <div className="hidden lg:block">
              <HeaderPreferenceControls compact />
            </div>

            <PWAInstallButton variant="compact" />

            <NotificationBell />

            {user ? (
              <div className="flex items-center gap-1.5 shrink-0">
                <Link
                  to={accountRoute}
                  aria-label={accountLabel}
                  title={accountLabel}
                  className="inline-flex items-center justify-center gap-1.5 px-2 py-1.5 sm:px-3 sm:py-1.5 lg:px-3.5 lg:py-2 text-[11px] lg:text-xs font-medium bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] rounded-lg hover:bg-[var(--vk-primary-hover)] transition-colors whitespace-nowrap shrink-0"
                >
                  {user.role === 'admin' ? (
                    <ShieldCheck className="w-3.5 h-3.5" />
                  ) : user.role === 'tailor' ? (
                    <Scissors className="w-3.5 h-3.5" />
                  ) : (
                    <UserIcon className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden sm:inline">{accountLabel}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    navigate('/');
                  }}
                  className="hidden xl:inline-flex text-xs font-medium text-[var(--vk-muted)] hover:text-[var(--vk-ink)] transition-colors whitespace-nowrap shrink-0 cursor-pointer px-1"
                >
                  {t('nav.signOut')}
                </button>
              </div>
            ) : (
              <Link
                to="/auth"
                className="px-2 sm:px-3 lg:px-3.5 py-1.5 lg:py-2 text-[11px] sm:text-xs font-medium bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] rounded-lg hover:bg-[var(--vk-primary-hover)] transition-colors whitespace-nowrap shrink-0"
              >
                {t('nav.signIn')}
              </Link>
            )}
          </div>
        </div>
      </header>
    </>
  );
}
