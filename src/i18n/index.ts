/**
 * i18n Configuration
 *
 * 다국어 지원을 위한 i18next 설정
 */

import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from './locales/en.json';
import ko from './locales/ko.json';

// 브라우저 언어 감지
const getDefaultLanguage = (): string => {
  const browserLang = navigator.language.split('-')[0];
  return ['en', 'ko'].includes(browserLang) ? browserLang : 'ko';
};

i18n
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: en },
      ko: { translation: ko }
    },
    lng: getDefaultLanguage(),
    fallbackLng: 'ko',
    interpolation: {
      escapeValue: false // React에서는 XSS 방지가 기본으로 됨
    },
    react: {
      useSuspense: false
    }
  });

export default i18n;

// 언어 변경 함수
export const changeLanguage = (lang: string) => {
  i18n.changeLanguage(lang);
  // 설정 저장
  if (window.electronAPI) {
    window.electronAPI.storeSet('language', lang);
  }
};

// 저장된 언어 설정 로드
export const loadSavedLanguage = async () => {
  if (window.electronAPI) {
    const savedLang = await window.electronAPI.storeGet<string>('language');
    if (savedLang && ['en', 'ko'].includes(savedLang)) {
      i18n.changeLanguage(savedLang);
    }
  }
};
