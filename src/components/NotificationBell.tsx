import React, { useEffect, useRef, useState } from 'react';
import { Bell, Check, CheckCheck, ExternalLink, Trash2, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { DynamicTranslateText } from './DynamicTranslateText';

interface NotificationBellProps {
  onOpenPortalNotifications?: () => void;
  alignRight?: boolean;
}

export function NotificationBell({ onOpenPortalNotifications, alignRight = true }: NotificationBellProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const {
    user,
    notifications,
    unreadNotificationCount,
    markNotificationRead,
    markAllNotificationsRead,
    deleteNotification,
    clearReadNotifications,
    refreshNotifications,
  } = useAuth();

  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    if (open) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleEsc);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  if (!user) return null;

  const formatTimestamp = (iso: string) => {
    try {
      const date = new Date(iso);
      const diffMs = Date.now() - date.getTime();
      if (diffMs < 60_000) return t('notifications.justNow');
      return date.toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  };

  const handleOpenDrawer = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next) void refreshNotifications();
      return next;
    });
  };

  const handleViewAll = () => {
    setOpen(false);
    if (onOpenPortalNotifications) {
      onOpenPortalNotifications();
      return;
    }
    if (user.role === 'tailor') {
      navigate('/tailor-dashboard');
    } else if (user.role === 'admin') {
      navigate('/admin');
    } else {
      navigate('/dashboard?tab=orders');
    }
  };

  const hasRead = notifications.some((n) => Boolean(n.is_read));

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={handleOpenDrawer}
        aria-label={t('nav.notifications')}
        aria-expanded={open}
        className="relative inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-lg border border-[var(--vk-border)] bg-[var(--vk-surface)] text-[var(--vk-ink)] hover:border-[var(--vk-gold)] transition-colors cursor-pointer"
      >
        <Bell className="w-4 h-4 text-[var(--vk-gold)]" />
        {unreadNotificationCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--vk-couture)] text-white text-[10px] font-mono font-semibold tabular-nums flex items-center justify-center shadow-sm">
            {unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={t('notifications.title')}
          className={`absolute mt-2 w-[min(22rem,calc(100vw-1.5rem))] sm:w-96 rounded-xl bg-[var(--vk-surface)] border border-[var(--vk-border)] shadow-[var(--vk-shadow)] z-50 overflow-hidden ${
            alignRight ? 'right-0' : 'left-0'
          }`}
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-[var(--vk-border)] bg-[var(--vk-beige)]/60 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="font-serif text-base font-medium text-[var(--vk-ink)] flex items-center gap-1.5">
                <Bell className="w-3.5 h-3.5 text-[var(--vk-gold)] shrink-0" />
                <span>{t('notifications.title')}</span>
              </p>
              <p className="text-[11px] text-[var(--vk-muted)] tabular-nums">
                {unreadNotificationCount > 0
                  ? t('notifications.unreadCount', { count: unreadNotificationCount })
                  : t('notifications.allCaughtUp')}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {unreadNotificationCount > 0 && (
                <button
                  type="button"
                  onClick={() => void markAllNotificationsRead()}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[var(--vk-border)] bg-[var(--vk-surface)] text-[10px] font-medium text-[var(--vk-ink)] hover:border-[var(--vk-gold)] cursor-pointer whitespace-nowrap"
                >
                  <CheckCheck className="w-3 h-3 text-[var(--vk-emerald)]" />
                  <span>{t('notifications.markAllRead')}</span>
                </button>
              )}
              {hasRead && (
                <button
                  type="button"
                  onClick={() => void clearReadNotifications()}
                  className="px-2 py-1 rounded border border-[var(--vk-border)] bg-[var(--vk-surface)] text-[10px] font-medium text-[var(--vk-muted)] hover:text-[var(--vk-ink)] cursor-pointer whitespace-nowrap"
                >
                  {t('notifications.clearRead')}
                </button>
              )}
            </div>
          </div>

          {/* List */}
          <div className="max-h-96 overflow-y-auto divide-y divide-[var(--vk-border)]">
            {notifications.length === 0 ? (
              <div className="py-10 px-6 text-center space-y-2">
                <Sparkles className="w-6 h-6 text-[var(--vk-gold)] mx-auto" />
                <p className="font-serif text-base font-medium text-[var(--vk-ink)]">
                  {t('notifications.emptyTitle')}
                </p>
                <p className="text-xs text-[var(--vk-muted)] leading-relaxed">
                  {t('notifications.emptyDesc')}
                </p>
              </div>
            ) : (
              notifications.slice(0, 20).map((item) => {
                const isUnread = !item.is_read;
                return (
                  <div
                    key={item.id}
                    className={`px-4 py-3.5 transition-colors ${
                      isUnread ? 'bg-[var(--vk-beige)]/45' : 'bg-[var(--vk-surface)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2">
                          {isUnread && (
                            <span
                              className="w-2 h-2 rounded-full bg-[var(--vk-gold)] shrink-0"
                              aria-hidden="true"
                            />
                          )}
                          <p className="text-xs font-semibold text-[var(--vk-ink)] leading-snug">
                            {item.title}
                          </p>
                        </div>
                        <DynamicTranslateText
                          text={item.message}
                          compact
                          className="text-xs text-[var(--vk-muted)] leading-relaxed"
                        />
                        <p className="text-[10px] font-mono tabular-nums text-[var(--vk-muted)]">
                          {formatTimestamp(item.created_at)}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {isUnread && (
                          <button
                            type="button"
                            onClick={() => void markNotificationRead(item.id)}
                            title={t('notifications.markRead')}
                            aria-label={t('notifications.markRead')}
                            className="p-1.5 rounded border border-[var(--vk-border)] text-[var(--vk-emerald)] hover:bg-[var(--vk-beige)] cursor-pointer"
                          >
                            <Check className="w-3 h-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void deleteNotification(item.id)}
                          title={t('notifications.deleteOne')}
                          aria-label={t('notifications.deleteOne')}
                          className="p-1.5 rounded border border-[var(--vk-border)] text-[var(--vk-muted)] hover:text-red-600 dark:hover:text-red-400 hover:bg-[var(--vk-beige)] cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer */}
          <div className="px-4 py-2.5 border-t border-[var(--vk-border)] bg-[var(--vk-bg)] flex items-center justify-between">
            <button
              type="button"
              onClick={handleViewAll}
              className="w-full py-1.5 text-xs font-medium text-[var(--vk-primary)] hover:text-[var(--vk-gold)] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <span>{t('notifications.viewPortal')}</span>
              <ExternalLink className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
