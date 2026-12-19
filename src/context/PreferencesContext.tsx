import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import i18n, { LANG_STORAGE_KEY, getInitialLanguage } from '../i18n';
import { SUPPORTED_LANGUAGES, type AppLanguage, type AppTheme } from '../types';
import { useAuth } from './AuthContext';

export const THEME_STORAGE_KEY = 'vastrakart_theme';

interface PreferencesContextValue {
  language: AppLanguage;
  theme: AppTheme;
  resolvedTheme: 'light' | 'dark';
  setLanguage: (lang: AppLanguage, opts?: { syncServer?: boolean }) => Promise<void>;
  setTheme: (theme: AppTheme, opts?: { syncServer?: boolean }) => Promise<void>;
  languages: typeof SUPPORTED_LANGUAGES;
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

const VALID_THEMES: AppTheme[] = ['light', 'dark', 'system'];
const VALID_LANGS: AppLanguage[] = ['en', 'kn', 'hi', 'te', 'ta', 'ml'];

function getInitialTheme(): AppTheme {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY) as AppTheme | null;
    if (saved && VALID_THEMES.includes(saved)) return saved;
  } catch {
    // ignore storage errors
  }
  return 'system';
}

function getSystemDark(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function PreferencesProvider({ children }: { children: React.ReactNode }) {
  const { user, token, apiFetch, refreshUser } = useAuth();
  const [language, setLanguageState] = useState<AppLanguage>(() => getInitialLanguage());
  const [theme, setThemeState] = useState<AppTheme>(() => getInitialTheme());
  const [systemDark, setSystemDark] = useState<boolean>(() => getSystemDark());
  const syncedUserIdRef = useRef<number | null>(null);

  const resolvedTheme: 'light' | 'dark' = useMemo(() => {
    if (theme === 'dark') return 'dark';
    if (theme === 'light') return 'light';
    return systemDark ? 'dark' : 'light';
  }, [theme, systemDark]);

  // Listen to OS dark-mode changes for System Default theme
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    setSystemDark(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Apply resolved theme immediately to <html> without page reload
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', resolvedTheme === 'dark');
    root.dataset.themeMode = theme;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [resolvedTheme, theme]);

  // Apply language to i18next and <html lang="...">
  useEffect(() => {
    document.documentElement.lang = language;
    if (i18n.language !== language) {
      i18n.changeLanguage(language).catch(() => {});
    }
    try {
      localStorage.setItem(LANG_STORAGE_KEY, language);
    } catch {
      // ignore storage errors
    }
  }, [language]);

  // Hydrate user's saved cross-device preferences upon sign-in / /api/auth/me load
  useEffect(() => {
    if (!user) {
      syncedUserIdRef.current = null;
      return;
    }
    if (syncedUserIdRef.current === user.id) return;
    syncedUserIdRef.current = user.id;

    if (user.preferred_language && VALID_LANGS.includes(user.preferred_language)) {
      setLanguageState(user.preferred_language);
    }
    if (user.preferred_theme && VALID_THEMES.includes(user.preferred_theme)) {
      setThemeState(user.preferred_theme);
    }
  }, [user]);

  const setLanguage = useCallback(
    async (nextLang: AppLanguage, opts?: { syncServer?: boolean }) => {
      if (!VALID_LANGS.includes(nextLang)) return;
      setLanguageState(nextLang);
      document.documentElement.lang = nextLang;
      await i18n.changeLanguage(nextLang).catch(() => {});
      try {
        localStorage.setItem(LANG_STORAGE_KEY, nextLang);
      } catch {
        // ignore
      }
      if (opts?.syncServer !== false && token && user) {
        try {
          await apiFetch('/api/auth/preferences', {
            method: 'PATCH',
            body: JSON.stringify({ preferred_language: nextLang }),
          });
          await refreshUser();
        } catch {
          // keep local setting active even if offline
        }
      }
    },
    [token, user, apiFetch, refreshUser]
  );

  const setTheme = useCallback(
    async (nextTheme: AppTheme, opts?: { syncServer?: boolean }) => {
      if (!VALID_THEMES.includes(nextTheme)) return;
      setThemeState(nextTheme);
      try {
        localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
      } catch {
        // ignore
      }
      if (opts?.syncServer !== false && token && user) {
        try {
          await apiFetch('/api/auth/preferences', {
            method: 'PATCH',
            body: JSON.stringify({ preferred_theme: nextTheme }),
          });
          await refreshUser();
        } catch {
          // keep local setting active even if offline
        }
      }
    },
    [token, user, apiFetch, refreshUser]
  );

  return (
    <PreferencesContext.Provider
      value={{
        language,
        theme,
        resolvedTheme,
        setLanguage,
        setTheme,
        languages: SUPPORTED_LANGUAGES,
      }}
    >
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences(): PreferencesContextValue {
  const ctx = useContext(PreferencesContext);
  if (!ctx) throw new Error('usePreferences must be used inside PreferencesProvider');
  return ctx;
}
