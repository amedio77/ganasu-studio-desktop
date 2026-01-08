/**
 * React Entry Point
 *
 * Ganasu Studio Desktop Application
 */

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

// i18n 초기화 (반드시 App 렌더링 전에 import)
import './i18n';
import { loadSavedLanguage } from './i18n';

// 설정 컨텍스트
import { SettingsProvider } from './contexts/SettingsContext';

// Mock API for web testing (Electron 없이 실행 시)
import { injectMockAPI } from './mocks/mockElectronAPI';

// ElectronAPI 타입은 src/types/index.ts에서 전역으로 선언됨

// 웹 환경에서 Mock API 주입 (Electron API 없을 때만)
if (typeof window !== 'undefined' && !window.electronAPI) {
  injectMockAPI();
}

// 로딩 화면 제거
const removeLoading = () => {
  const loading = document.getElementById('loading');
  if (loading) {
    loading.style.opacity = '0';
    loading.style.transition = 'opacity 0.3s ease';
    setTimeout(() => loading.remove(), 300);
  }
};

// React 앱 마운트
const container = document.getElementById('root');
if (container) {
  const root = createRoot(container);

  // 저장된 언어 설정 로드 후 렌더링
  loadSavedLanguage().then(() => {
    root.render(
      <StrictMode>
        <SettingsProvider>
          <App />
        </SettingsProvider>
      </StrictMode>
    );
    // 앱 로드 후 로딩 화면 제거
    setTimeout(removeLoading, 100);
  });
}

// 개발 모드 HMR
if (import.meta.hot) {
  import.meta.hot.accept();
}
