import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import type { TFunction } from 'i18next';
import en from './locales/en.json';
import kn from './locales/kn.json';
import hi from './locales/hi.json';
import te from './locales/te.json';
import ta from './locales/ta.json';
import ml from './locales/ml.json';
import type { AppLanguage } from '../types';

export const LANG_STORAGE_KEY = 'vastrakart_lang';

const VALID_LANGS: AppLanguage[] = ['en', 'kn', 'hi', 'te', 'ta', 'ml'];

export function getInitialLanguage(): AppLanguage {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY) as AppLanguage | null;
    if (saved && VALID_LANGS.includes(saved)) {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return 'en';
}

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    kn: { translation: kn },
    hi: { translation: hi },
    te: { translation: te },
    ta: { translation: ta },
    ml: { translation: ml },
  },
  lng: getInitialLanguage(),
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false,
  },
  returnNull: false,
  returnEmptyString: false,
});

export function translateOrderStatus(status: string, t: TFunction): string {
  const key = `status.${status}`;
  const translated = t(key, { defaultValue: status });
  return translated || status;
}

export function translateCategory(category: string, t: TFunction): string {
  if (!category) return category;
  return t(`categories.${category}`, { defaultValue: category }) || category;
}

export function translateWeave(weave: string, t: TFunction): string {
  if (!weave) return weave;
  return t(`weaves.${weave}`, { defaultValue: weave }) || weave;
}

export function translateFabricTexture(texture: string, t: TFunction): string {
  if (!texture) return texture;
  return t(`textures.${texture}`, { defaultValue: texture }) || texture;
}

export function translateZari(zari: string, t: TFunction): string {
  if (!zari) return zari;
  return t(`zari.${zari}`, { defaultValue: zari }) || zari;
}

export function translateShadeFamily(family: string, t: TFunction): string {
  if (!family) return family;
  return t(`shadeFamilies.${family}`, { defaultValue: family }) || family;
}

export function translateIndiaState(stateName: string, t: TFunction): string {
  if (!stateName) return stateName;
  return t(`states.${stateName}`, { defaultValue: stateName }) || stateName;
}

export default i18n;

