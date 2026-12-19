import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { io, type Socket } from 'socket.io-client';
import i18n from '../i18n';
import { getResilientPosition } from '../utils/geolocation';
import type { User, Order, OrderMessage, Notification, DetectedLocation } from '../types';

interface ToastMessage {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'error';
}

export interface PublicPlatformConfig {
  pickupFee: number;
  expressFee: number;
  commissionPercent: number;
  supportEmail: string;
  supportPhone: string;
  appUrl: string;
  platformNotice: string;
  onlinePaymentsEnabled: boolean;
  smsGatewayConfigured: boolean;
}

interface AuthContextValue {
  user: User | null;
  token: string | null;
  loading: boolean;
  selectedCity: string;
  setSelectedCity: (city: string) => void;
  userCoords: { lat: number; lng: number } | null;
  setUserCoords: (coords: { lat: number; lng: number } | null) => void;
  detectedLocation: DetectedLocation | null;
  detectingLocation: boolean;
  detectLiveLocation: (opts?: { silent?: boolean }) => Promise<DetectedLocation | null>;
  mapsApiKey: string;
  publicConfig: PublicPlatformConfig;
  refreshPublicConfig: () => void;
  cartCount: number;
  refreshCartCount: () => void;
  notifications: Notification[];
  unreadNotificationCount: number;
  notificationsLoading: boolean;
  refreshNotifications: () => Promise<void>;
  markNotificationRead: (id: number) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  deleteNotification: (id: number) => Promise<void>;
  clearReadNotifications: () => Promise<void>;
  loginWithToken: (token: string, user: User) => void;
  logout: () => void;
  refreshUser: () => Promise<void>;
  apiFetch: <T = unknown>(url: string, options?: RequestInit) => Promise<T>;
  socket: Socket | null;
  toasts: ToastMessage[];
  pushToast: (title: string, message: string, type?: 'info' | 'success' | 'error') => void;
  dismissToast: (id: string) => void;
  subscribeOrderUpdates: (cb: (payload: { orderId?: number; status?: string; order?: Order }) => void) => () => void;
  subscribeOrderMessages: (cb: (payload: { orderId: number; message: OrderMessage }) => void) => () => void;
  subscribeShopUpdates: (cb: (payload: { shopId?: number; is_available?: boolean }) => void) => () => void;
  subscribeAdminUpdates: (cb: (payload: { type?: string }) => void) => () => void;
  subscribePlatformUpdates: (cb: (payload: { type?: string }) => void) => () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const TOKEN_KEY = 'vastrakart_token';
const CITY_KEY = 'vastrakart_city';
const DRAFT_KEY = 'vastrakart_order_draft_v2';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(localStorage.getItem(TOKEN_KEY)));
  const [selectedCity, setSelectedCityState] = useState<string>(() => localStorage.getItem(CITY_KEY) || 'All');
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [detectedLocation, setDetectedLocation] = useState<DetectedLocation | null>(null);
  const [detectingLocation, setDetectingLocation] = useState<boolean>(false);
  const [mapsApiKey, setMapsApiKey] = useState<string>(
    (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_GOOGLE_MAPS_API_KEY || ''
  );
  const [publicConfig, setPublicConfig] = useState<PublicPlatformConfig>({
    pickupFee: 99,
    expressFee: 350,
    commissionPercent: 12,
    supportEmail: 'concierge@vastrakart.in',
    supportPhone: '+91 22 4890 2210',
    appUrl: 'https://www.vastraKart.in',
    platformNotice: '',
    onlinePaymentsEnabled: false,
    smsGatewayConfigured: false,
  });
  const [cartCount, setCartCount] = useState<number>(0);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState<boolean>(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const socketRef = useRef<Socket | null>(null);
  const [socketState, setSocketState] = useState<Socket | null>(null);
  const orderListenersRef = useRef<Set<(payload: { orderId?: number; status?: string; order?: Order }) => void>>(
    new Set()
  );
  const messageListenersRef = useRef<Set<(payload: { orderId: number; message: OrderMessage }) => void>>(new Set());
  const shopListenersRef = useRef<Set<(payload: { shopId?: number; is_available?: boolean }) => void>>(new Set());
  const adminListenersRef = useRef<Set<(payload: { type?: string }) => void>>(new Set());
  const platformListenersRef = useRef<Set<(payload: { type?: string }) => void>>(new Set());

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (title: string, message: string, type: 'info' | 'success' | 'error' = 'info') => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, message, type }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 5500);
    },
    []
  );

  const setSelectedCity = useCallback((city: string) => {
    setSelectedCityState(city);
    localStorage.setItem(CITY_KEY, city);
  }, []);

  const detectLiveLocation = useCallback(
    async (opts?: { silent?: boolean }): Promise<DetectedLocation | null> => {
      setDetectingLocation(true);
      try {
        const lang = (i18n.language || 'en').slice(0, 2);
        const pos = await getResilientPosition(lang);
        if (!pos) {
          if (!opts?.silent) {
            pushToast(
              i18n.t('common.liveLocation', { defaultValue: 'Live GPS' }),
              i18n.t('explore.gpsDenied', {
                defaultValue: 'Unable to detect GPS location. Choose a city manually.',
              }),
              'info'
            );
          }
          return null;
        }

        const { lat, lng } = pos;
        setUserCoords({ lat, lng });

        let geo: DetectedLocation | null = null;
        try {
          const res = await fetch(
            `/api/location/reverse-geocode?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}&lang=${encodeURIComponent(lang)}`
          );
          if (res.status === 429) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
          if (res.ok) {
            geo = (await res.json()) as DetectedLocation;
          }
        } catch {
          // Use preResolved IP metadata below if reverse-geocode failed
        }

        if (!geo && pos.preResolved) {
          geo = pos.preResolved;
        }
        if (!geo) {
          throw new Error('Reverse geocode failed');
        }

        const mergedGeo: DetectedLocation = {
          ...geo,
          approximate: pos.mode === 'ip_fallback' || geo.approximate,
          source: pos.mode === 'ip_fallback' && geo.source === 'geonames_fallback' ? 'ip_fallback' : geo.source,
        };

        setDetectedLocation(mergedGeo);
        if (mergedGeo.city && (!mergedGeo.countryCode || mergedGeo.countryCode.toUpperCase() === 'IN')) {
          setSelectedCity(mergedGeo.city);
        }

        if (!opts?.silent) {
          const placeLabel =
            mergedGeo.locality && mergedGeo.locality !== mergedGeo.city
              ? `${mergedGeo.locality}, ${mergedGeo.city}`
              : mergedGeo.city;
          if (pos.mode === 'ip_fallback') {
            pushToast(
              i18n.t('common.liveLocation', { defaultValue: 'Live GPS' }),
              i18n.t('explore.ipFallbackCity', {
                city: placeLabel,
                defaultValue: `Browser GPS was blocked in preview — estimated near ${placeLabel}. Allow Location permission for exact GPS.`,
              }),
              'info'
            );
          } else {
            pushToast(
              i18n.t('common.liveLocation', { defaultValue: 'Live GPS' }),
              i18n.t('explore.gpsDetectedCity', {
                city: placeLabel,
                defaultValue: `Detected ${mergedGeo.city}${mergedGeo.state ? `, ${mergedGeo.state}` : ''} — showing nearby tailoring shops.`,
              }),
              'success'
            );
          }
        }
        return mergedGeo;
      } catch {
        if (!opts?.silent) {
          pushToast(
            i18n.t('common.liveLocation', { defaultValue: 'Live GPS' }),
            i18n.t('explore.gpsDenied', {
              defaultValue: 'Unable to detect GPS location. Choose a city manually.',
            }),
            'info'
          );
        }
        return null;
      } finally {
        setDetectingLocation(false);
      }
    },
    [pushToast, setSelectedCity]
  );

  useEffect(() => {
    let cancelled = false;
    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((status) => {
          if (!cancelled && status.state === 'granted') {
            void detectLiveLocation({ silent: true });
          }
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [detectLiveLocation]);

  const refreshCartCount = useCallback(() => {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) {
        setCartCount(0);
        return;
      }
      const parsed = JSON.parse(raw);
      setCartCount(parsed && (parsed.selectedShopId || parsed.garmentCategory) ? 1 : 0);
    } catch {
      setCartCount(0);
    }
  }, []);

  useEffect(() => {
    refreshCartCount();
    const onStorage = () => refreshCartCount();
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [refreshCartCount]);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
    setNotifications([]);
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
      setSocketState(null);
    }
  }, []);

  const loginWithToken = useCallback((newToken: string, newUser: User) => {
    localStorage.setItem(TOKEN_KEY, newToken);
    setToken(newToken);
    setUser(newUser);
  }, []);

  const apiFetch = useCallback(
    async <T = unknown>(url: string, options: RequestInit = {}): Promise<T> => {
      const headers = new Headers(options.headers || {});
      const activeToken = localStorage.getItem(TOKEN_KEY);
      if (activeToken && !headers.has('Authorization')) {
        headers.set('Authorization', `Bearer ${activeToken}`);
      }
      if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }

      const res = await fetch(url, { ...options, headers });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const errMsg = (data as { error?: string }).error || `Request failed (${res.status})`;
        const isSessionInvalid =
          res.status === 401 &&
          activeToken &&
          !url.startsWith('/api/auth/login') &&
          !url.startsWith('/api/auth/change-password') &&
          !url.startsWith('/api/auth/register') &&
          !url.startsWith('/api/auth/reset-password');
        if (isSessionInvalid || ((res.status === 401 || res.status === 403) && activeToken && url === '/api/auth/me')) {
          logout();
        }
        throw new Error(errMsg);
      }
      return data as T;
    },
    [logout]
  );

  const refreshNotifications = useCallback(async () => {
    const activeToken = localStorage.getItem(TOKEN_KEY);
    if (!activeToken) {
      setNotifications([]);
      return;
    }
    setNotificationsLoading(true);
    try {
      const data = await apiFetch<{ notifications: Notification[] }>('/api/notifications');
      setNotifications(Array.isArray(data.notifications) ? data.notifications : []);
    } catch {
      // keep existing notifications if transient network failure
    } finally {
      setNotificationsLoading(false);
    }
  }, [apiFetch]);

  const markNotificationRead = useCallback(
    async (id: number) => {
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n)));
      try {
        await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
      } catch {
        // optimistic update kept
      }
    },
    [apiFetch]
  );

  const markAllNotificationsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
    try {
      await apiFetch('/api/notifications/read-all', { method: 'POST' });
    } catch {
      // optimistic update kept
    }
  }, [apiFetch]);

  const deleteNotification = useCallback(
    async (id: number) => {
      setNotifications((prev) => prev.filter((n) => n.id !== id));
      try {
        await apiFetch(`/api/notifications/${id}`, { method: 'DELETE' });
      } catch {
        void refreshNotifications();
      }
    },
    [apiFetch, refreshNotifications]
  );

  const clearReadNotifications = useCallback(async () => {
    setNotifications((prev) => prev.filter((n) => !n.is_read));
    try {
      await apiFetch('/api/notifications', { method: 'DELETE' });
    } catch {
      void refreshNotifications();
    }
  }, [apiFetch, refreshNotifications]);

  const refreshUser = useCallback(async () => {
    const activeToken = localStorage.getItem(TOKEN_KEY);
    if (!activeToken) {
      setUser(null);
      setNotifications([]);
      setLoading(false);
      return;
    }
    try {
      const data = await apiFetch<{ user: User }>('/api/auth/me');
      setUser(data.user);
    } catch {
      // Invalid/expired/suspended tokens are already cleared inside apiFetch
    } finally {
      setLoading(false);
    }
  }, [apiFetch, logout]);

  const refreshPublicConfig = useCallback(() => {
    fetch('/api/config/public')
      .then((r) => r.json())
      .then((d) => {
        if (d.mapsApiKey && !mapsApiKey) setMapsApiKey(d.mapsApiKey);
        setPublicConfig({
          pickupFee: Number(d.pickupFee ?? 99),
          expressFee: Number(d.expressFee ?? 350),
          commissionPercent: Number(d.commissionPercent ?? 12),
          supportEmail: d.supportEmail || 'concierge@vastrakart.in',
          supportPhone: d.supportPhone || '+91 22 4890 2210',
          appUrl: d.appUrl || 'https://www.vastraKart.in',
          platformNotice: d.platformNotice || '',
          onlinePaymentsEnabled: Boolean(d.onlinePaymentsEnabled),
          smsGatewayConfigured: Boolean(d.smsGatewayConfigured),
        });
      })
      .catch(() => {});
  }, [mapsApiKey]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    if (user && token) {
      void refreshNotifications();
    } else {
      setNotifications([]);
    }
  }, [user, token, refreshNotifications]);

  useEffect(() => {
    refreshPublicConfig();
  }, [refreshPublicConfig]);

  // Real-time Socket.IO connection whenever authenticated
  useEffect(() => {
    if (!token || !user) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
        setSocketState(null);
      }
      return;
    }

    const s = io({
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 10,
    });

    s.on('order:created', (order: Order) => {
      const catLabel = i18n.t(`categories.${order.garment_category}`, { defaultValue: order.garment_category });
      pushToast(
        i18n.t('notifications.newOrderToastTitle', { code: order.order_code, defaultValue: `New Order ${order.order_code}` }),
        i18n.t('notifications.newOrderToastMsg', {
          category: catLabel,
          amount: order.total_amount ?? 0,
          defaultValue: `${catLabel} commissioned by ${order.customer_name || 'Customer'}`,
        }),
        'info'
      );
      orderListenersRef.current.forEach((cb) => cb({ order }));
      void refreshNotifications();
    });

    s.on('order:status_updated', (payload: { orderId: number; orderCode: string; status: string }) => {
      const statusLabel = i18n.t(`status.${payload.status}`, { defaultValue: payload.status });
      pushToast(
        i18n.t('notifications.statusToastTitle', { code: payload.orderCode, defaultValue: `Order ${payload.orderCode}` }),
        i18n.t('notifications.statusToastMsg', { status: statusLabel, defaultValue: `Moved to ${statusLabel}` }),
        'success'
      );
      orderListenersRef.current.forEach((cb) => cb({ orderId: payload.orderId, status: payload.status }));
      void refreshNotifications();
    });

    s.on('order:message_new', (payload: { orderId: number; message: OrderMessage }) => {
      messageListenersRef.current.forEach((cb) => cb(payload));
    });

    s.on('shop:updated', (payload: { shopId?: number; is_available?: boolean }) => {
      shopListenersRef.current.forEach((cb) => cb(payload));
    });

    s.on('admin:updated', (payload: { type?: string }) => {
      adminListenersRef.current.forEach((cb) => cb(payload));
    });

    s.on('platform:updated', (payload: { type?: string }) => {
      refreshPublicConfig();
      platformListenersRef.current.forEach((cb) => cb(payload));
    });

    s.on('notification:new', (notif: { id?: number; title: string; message: string; orderId?: number | null }) => {
      pushToast(notif.title, notif.message, 'info');
      const liveItem: Notification = {
        id: typeof notif.id === 'number' ? notif.id : Date.now(),
        user_id: user.id,
        title: notif.title,
        message: notif.message,
        order_id: notif.orderId ?? null,
        is_read: 0,
        created_at: new Date().toISOString(),
      };
      setNotifications((prev) => [liveItem, ...prev.filter((p) => p.id !== liveItem.id)].slice(0, 40));
      void refreshNotifications();
    });

    socketRef.current = s;
    setSocketState(s);

    return () => {
      s.disconnect();
      socketRef.current = null;
      setSocketState(null);
    };
  }, [token, user, pushToast, refreshPublicConfig, refreshNotifications]);

  const subscribeOrderUpdates = useCallback(
    (cb: (payload: { orderId?: number; status?: string; order?: Order }) => void) => {
      orderListenersRef.current.add(cb);
      return () => {
        orderListenersRef.current.delete(cb);
      };
    },
    []
  );

  const subscribeOrderMessages = useCallback(
    (cb: (payload: { orderId: number; message: OrderMessage }) => void) => {
      messageListenersRef.current.add(cb);
      return () => {
        messageListenersRef.current.delete(cb);
      };
    },
    []
  );

  const subscribeShopUpdates = useCallback(
    (cb: (payload: { shopId?: number; is_available?: boolean }) => void) => {
      shopListenersRef.current.add(cb);
      return () => {
        shopListenersRef.current.delete(cb);
      };
    },
    []
  );

  const subscribeAdminUpdates = useCallback((cb: (payload: { type?: string }) => void) => {
    adminListenersRef.current.add(cb);
    return () => {
      adminListenersRef.current.delete(cb);
    };
  }, []);

  const subscribePlatformUpdates = useCallback((cb: (payload: { type?: string }) => void) => {
    platformListenersRef.current.add(cb);
    return () => {
      platformListenersRef.current.delete(cb);
    };
  }, []);

  const unreadNotificationCount = notifications.filter((n) => !n.is_read).length;

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        selectedCity,
        setSelectedCity,
        userCoords,
        setUserCoords,
        detectedLocation,
        detectingLocation,
        detectLiveLocation,
        mapsApiKey,
        publicConfig,
        refreshPublicConfig,
        cartCount,
        refreshCartCount,
        notifications,
        unreadNotificationCount,
        notificationsLoading,
        refreshNotifications,
        markNotificationRead,
        markAllNotificationsRead,
        deleteNotification,
        clearReadNotifications,
        loginWithToken,
        logout,
        refreshUser,
        apiFetch,
        socket: socketState,
        toasts,
        pushToast,
        dismissToast,
        subscribeOrderUpdates,
        subscribeOrderMessages,
        subscribeShopUpdates,
        subscribeAdminUpdates,
        subscribePlatformUpdates,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
