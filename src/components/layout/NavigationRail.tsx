/**
 * Navigation Rail Component
 *
 * 좌측 48px 네비게이션 레일
 * - 아이콘 버튼으로 패널 전환
 * - 활성 상태 표시
 */

import React from 'react';
import { FileText, Palette, Image, Settings, LucideIcon } from 'lucide-react';

export type PanelType = 'script' | 'style' | 'references' | 'settings' | null;

interface NavItem {
  id: PanelType;
  icon: LucideIcon;
  label: string;
  shortcut?: string;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'script', icon: FileText, label: '대본', shortcut: '1' },
  { id: 'style', icon: Palette, label: '스타일', shortcut: '2' },
  { id: 'references', icon: Image, label: '참조 이미지', shortcut: '3' },
  { id: 'settings', icon: Settings, label: '설정', shortcut: '4' },
];

interface NavigationRailProps {
  activePanel: PanelType;
  onPanelChange: (panel: PanelType) => void;
  apiStatus?: {
    gemini: boolean;
    elevenlabs: boolean;
  };
}

export const NavigationRail: React.FC<NavigationRailProps> = ({
  activePanel,
  onPanelChange,
  apiStatus
}) => {
  const handleClick = (panel: PanelType) => {
    // 같은 패널 클릭 시 닫기
    if (activePanel === panel) {
      onPanelChange(null);
    } else {
      onPanelChange(panel);
    }
  };

  return (
    <nav className="nav-rail">
      <div className="nav-rail-items">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activePanel === item.id;

          return (
            <button
              key={item.id}
              className={`nav-rail-item ${isActive ? 'active' : ''}`}
              onClick={() => handleClick(item.id)}
              title={`${item.label} (${item.shortcut})`}
            >
              <Icon size={20} />
            </button>
          );
        })}
      </div>

      {/* API 상태 표시 (하단) */}
      {apiStatus && (
        <div className="nav-rail-status">
          <div
            className={`status-dot ${apiStatus.gemini ? 'connected' : 'disconnected'}`}
            title={`Gemini: ${apiStatus.gemini ? '연결됨' : '연결 안됨'}`}
          />
          <div
            className={`status-dot ${apiStatus.elevenlabs ? 'connected' : 'disconnected'}`}
            title={`ElevenLabs: ${apiStatus.elevenlabs ? '연결됨' : '연결 안됨'}`}
          />
        </div>
      )}
    </nav>
  );
};

export default NavigationRail;
