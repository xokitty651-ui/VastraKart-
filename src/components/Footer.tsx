import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { VastraKartLogo } from './VastraKartLogo';

export function Footer() {
  const { t } = useTranslation();
  const { publicConfig } = useAuth();
  const { pathname } = useLocation();
  const isHomePage = pathname === '/';

  return (
    <footer
      className={`relative z-10 border-t border-[var(--vk-border)] text-[var(--vk-ink)] transition-colors ${
        isHomePage ? 'bg-[var(--vk-beige)]/74 backdrop-blur-[5px]' : 'bg-[var(--vk-beige)]'
      }`}
    >
      <div className="max-w-7xl mx-auto px-6 lg:px-10 py-16 md:py-20">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-12 pb-14 border-b border-[var(--vk-border)]">
          <div className="md:col-span-5 space-y-4">
            <Link to="/" className="inline-flex items-center" aria-label={t('brand.name')}>
              <VastraKartLogo variant="full" label={t('brand.name')} subtitle={t('brand.tagline')} />
            </Link>
            <p className="text-sm leading-relaxed text-[var(--vk-muted)] max-w-sm">
              {t('footer.tagline')}
            </p>
          </div>

          <div className="md:col-span-2 space-y-3">
            <h4 className="text-xs font-semibold tracking-wider text-[var(--vk-gold)] uppercase">
              {t('footer.marketplace')}
            </h4>
            <ul className="space-y-2.5 text-sm text-[var(--vk-muted)]">
              <li>
                <Link to="/studio-3d" className="hover:text-[var(--vk-ink)] transition-colors">
                  {t('nav.studio3d')}
                </Link>
              </li>
              <li>
                <Link to="/explore" className="hover:text-[var(--vk-ink)] transition-colors">
                  {t('nav.exploreTailors')}
                </Link>
              </li>
              <li>
                <Link to="/saved-designs" className="hover:text-[var(--vk-ink)] transition-colors">
                  {t('nav.savedDesigns')}
                </Link>
              </li>
              <li>
                <Link to="/explore?category=Own%20Fabric" className="hover:text-[var(--vk-ink)] transition-colors">
                  {t('categories.Own Fabric')}
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-2 space-y-3">
            <h4 className="text-xs font-semibold tracking-wider text-[var(--vk-gold)] uppercase">
              {t('footer.partners')}
            </h4>
            <ul className="space-y-2.5 text-sm text-[var(--vk-muted)]">
              <li>
                <Link to="/auth?mode=partner" className="hover:text-[var(--vk-ink)] transition-colors">
                  {t('nav.joinAtelier')}
                </Link>
              </li>
              <li>
                <Link to="/tailor-dashboard" className="hover:text-[var(--vk-ink)] transition-colors">
                  {t('nav.tailorStudio')}
                </Link>
              </li>
              <li>
                <Link to="/orders" className="hover:text-[var(--vk-ink)] transition-colors">
                  {t('nav.myOrders')}
                </Link>
              </li>
              <li>
                <Link to="/admin/login" className="hover:text-[var(--vk-ink)] transition-colors">
                  {t('nav.adminConsole')}
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h4 className="text-xs font-semibold tracking-wider text-[var(--vk-gold)] uppercase">
              {t('footer.concierge')}
            </h4>
            <p className="text-sm text-[var(--vk-muted)] leading-relaxed">
              {t('home.heroDesc')}
            </p>
            <p className="text-xs text-[var(--vk-muted)] pt-1">
              {publicConfig.supportEmail} · {publicConfig.supportPhone}
            </p>
            <p className="text-xs text-[var(--vk-muted)]">
              <a
                href={publicConfig.appUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-[var(--vk-gold)] underline underline-offset-4 transition-colors"
              >
                {publicConfig.appUrl.replace(/^https?:\/\//i, '')}
              </a>
            </p>
            <div className="pt-2">
              <Link
                to="/settings"
                className="text-xs font-medium text-[var(--vk-primary)] hover:text-[var(--vk-gold)] underline underline-offset-4 transition-colors"
              >
                {t('settings.title')}
              </Link>
            </div>
          </div>
        </div>

        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--vk-muted)]">
          <p>
            © {new Date().getFullYear()} {t('brand.name')} · {t('footer.rights')}
          </p>
          <div className="flex items-center gap-6">
            <Link to="/studio-3d" className="hover:text-[var(--vk-ink)]">
              {t('nav.studio3d')}
            </Link>
            <Link to="/settings" className="hover:text-[var(--vk-ink)]">
              {t('nav.settings')}
            </Link>
            <Link to="/cart" className="hover:text-[var(--vk-ink)]">
              {t('nav.cart')}
            </Link>
            <Link to="/auth" className="hover:text-[var(--vk-ink)]">
              {t('nav.signIn')}
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
