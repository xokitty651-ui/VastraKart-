import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Home,
  Compass,
  Box,
  ClipboardList,
  Bookmark,
  ShoppingBag,
  Settings,
  LogOut,
  Scissors,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';

export function MobileBottomNav() {
  const { t } = useTranslation();
  const { user, cartCount, unreadNotificationCount, logout } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();

  const tabs: Array<{
    label: string;
    to: string;
    icon: React.ComponentType<{ className?: string }>;
    active: boolean;
    badge?: number;
    dot?: boolean;
  }> = [
    {
      label: t('nav.home'),
      to: '/',
      icon: Home,
      active: pathname === '/',
    },
    {
      label: t('nav.exploreTailors'),
      to: '/explore',
      icon: Compass,
      active: pathname.startsWith('/explore') || pathname.startsWith('/tailors'),
    },
    {
      label: t('nav.studio3d'),
      to: '/studio-3d',
      icon: Box,
      active: pathname.startsWith('/studio-3d'),
    },
    {
      label: t('nav.myOrders'),
      to: user ? '/dashboard' : '/order',
      icon: ClipboardList,
      active: pathname === '/dashboard' || pathname === '/orders' || pathname === '/order' || pathname === '/profile',
      dot: unreadNotificationCount > 0,
    },
    {
      label: t('nav.savedDesigns'),
      to: '/saved-designs',
      icon: Bookmark,
      active: pathname === '/saved-designs',
    },
    {
      label: t('nav.cart'),
      to: '/cart',
      icon: ShoppingBag,
      active: pathname === '/cart',
      badge: cartCount > 0 ? cartCount : undefined,
    },
    {
      label: t('nav.settings'),
      to: '/settings',
      icon: Settings,
      active: pathname === '/settings',
    },
  ];

  return (
    <nav
      aria-label={t('nav.mobileNavLabel', 'Mobile Navigation')}
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[var(--vk-surface)]/95 backdrop-blur-md border-t border-[var(--vk-border)] pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_-12px_rgba(18,21,28,0.16)]"
    >
      <div className="flex items-center justify-around h-14 px-1 overflow-x-auto touch-pan-x no-scrollbar">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <Link
              key={tab.to}
              to={tab.to}
              aria-label={tab.label}
              title={tab.label}
              className={`relative flex items-center justify-center min-w-[40px] min-h-[48px] px-1.5 transition-colors shrink-0 ${
                tab.active
                  ? 'text-[var(--vk-gold)]'
                  : 'text-[var(--vk-muted)] hover:text-[var(--vk-ink)]'
              }`}
            >
              {tab.active && (
                <span className="absolute top-0 inset-x-2 h-[2px] rounded-b-full bg-[var(--vk-gold)]" />
              )}
              <span className="relative">
                <Icon className="w-5 h-5" />
                {tab.badge !== undefined && (
                  <span className="absolute -top-1 -right-2 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[var(--vk-gold)] text-[#0E1015] text-[9px] font-mono font-bold flex items-center justify-center tabular-nums">
                    {tab.badge}
                  </span>
                )}
                {tab.dot && !tab.badge && (
                  <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[var(--vk-couture)]" />
                )}
              </span>
            </Link>
          );
        })}

        {user ? (
          <button
            type="button"
            onClick={() => {
              logout();
              navigate('/');
            }}
            aria-label={t('nav.signOut')}
            title={t('nav.signOut')}
            className="relative flex items-center justify-center min-w-[40px] min-h-[48px] px-1.5 text-[var(--vk-muted)] hover:text-[var(--vk-ink)] cursor-pointer transition-colors shrink-0"
          >
            <LogOut className="w-5 h-5" />
          </button>
        ) : (
          <Link
            to="/auth?mode=partner"
            aria-label={t('nav.joinAtelier')}
            title={t('nav.joinAtelier')}
            className={`relative flex items-center justify-center min-w-[40px] min-h-[48px] px-1.5 transition-colors shrink-0 ${
              pathname === '/auth'
                ? 'text-[var(--vk-gold)]'
                : 'text-[var(--vk-muted)] hover:text-[var(--vk-gold)]'
            }`}
          >
            <Scissors className="w-5 h-5" />
          </Link>
        )}
      </div>
    </nav>
  );
}
