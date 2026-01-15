/**
 * Style Panel Component (단순화 버전)
 *
 * Phase 4: 2-레벨 스타일 선택 UI
 * - 전체 스타일 (화풍) 선택
 * - 캐릭터 스타일 선택
 * - 커스텀 스타일 관리는 SettingsPanel > 스타일 탭으로 이동
 */

import React from 'react';
import { X, Palette, Check, Cpu } from 'lucide-react';
import { useStyleSettings, useApiSettings } from '../../../contexts/SettingsContext';
import {
  GLOBAL_STYLE_PRESETS,
  CHARACTER_STYLE_PRESETS,
  GlobalStyleId,
  CharacterStyleId
} from '../../../types/settings';

// 이미지 생성 모델 목록
// 참고: https://ai.google.dev/gemini-api/docs/image-generation
const IMAGE_MODELS = [
  { id: 'gemini-3-pro-image-preview', label: 'Nano Banana Pro', desc: '고품질 4K (권장)' },
  { id: 'gemini-2.5-flash-image', label: 'Nano Banana', desc: '빠른 생성' }
] as const;

interface StylePanelProps {
  onClose: () => void;
}

export const StylePanel: React.FC<StylePanelProps> = ({ onClose }) => {
  const {
    globalStyleId,
    characterStyleId,
    customGlobalStyles,
    customCharacters,
    selectedCustomGlobalId,
    selectedCustomCharacterId,
    setGlobalStyle,
    selectCustomGlobalStyle,
    setCharacterStyle,
    selectCustomCharacter
  } = useStyleSettings();

  const { api, setImageModel } = useApiSettings();

  // 현재 선택된 전체 스타일 확인
  const isGlobalStyleSelected = (id: string, isCustom: boolean = false) => {
    if (isCustom) {
      return globalStyleId === 'custom' && selectedCustomGlobalId === id;
    }
    return globalStyleId === id;
  };

  // 현재 선택된 캐릭터 스타일 확인
  const isCharacterStyleSelected = (id: string, isCustom: boolean = false) => {
    if (isCustom) {
      return characterStyleId === 'custom' && selectedCustomCharacterId === id;
    }
    return characterStyleId === id;
  };

  return (
    <div className="expand-panel">
      <div className="expand-panel-header">
        <div className="expand-panel-title">
          <Palette size={18} />
          <span>스타일 선택</span>
        </div>
        <button className="btn-icon sm" onClick={onClose}>
          <X size={16} />
        </button>
      </div>

      <div className="expand-panel-content">
        {/* 전체 스타일 (화풍) 선택 */}
        <div className="panel-section">
          <label className="section-label">🎨 화풍</label>
          <div className="style-grid-2level">
            {Object.entries(GLOBAL_STYLE_PRESETS).map(([id, preset]) => (
              <button
                key={id}
                className={`style-chip-2level ${isGlobalStyleSelected(id) ? 'active' : ''}`}
                onClick={() => setGlobalStyle(id as GlobalStyleId)}
                title={preset.prompt.slice(0, 50) + '...'}
              >
                <span className="style-icon">{preset.icon}</span>
                <span className="style-name">{preset.label}</span>
                {isGlobalStyleSelected(id) && <Check size={12} className="check-icon" />}
              </button>
            ))}

            {/* 커스텀 전체 스타일 */}
            {customGlobalStyles.map((style) => (
              <button
                key={style.id}
                className={`style-chip-2level custom ${isGlobalStyleSelected(style.id, true) ? 'active' : ''}`}
                onClick={() => selectCustomGlobalStyle(style.id)}
                title={style.prompt.slice(0, 50) + '...'}
              >
                <span className="style-icon">🎨</span>
                <span className="style-name">{style.name}</span>
                {isGlobalStyleSelected(style.id, true) && <Check size={12} className="check-icon" />}
              </button>
            ))}
          </div>
        </div>

        {/* 캐릭터 스타일 선택 */}
        <div className="panel-section">
          <label className="section-label">👤 캐릭터</label>
          <div className="style-grid-2level">
            {/* 없음을 맨 앞에, 나머지 프리셋 순서대로 */}
            {['none', ...Object.keys(CHARACTER_STYLE_PRESETS).filter(k => k !== 'none')].map((id) => {
              const preset = CHARACTER_STYLE_PRESETS[id as CharacterStyleId];
              return (
                <button
                  key={id}
                  className={`style-chip-2level ${isCharacterStyleSelected(id) ? 'active' : ''}`}
                  onClick={() => setCharacterStyle(id as CharacterStyleId)}
                  title={preset.prompt ? preset.prompt.slice(0, 50) + '...' : '캐릭터 스타일 없음'}
                >
                  <span className="style-icon">{preset.icon}</span>
                  <span className="style-name">{preset.label}</span>
                  {isCharacterStyleSelected(id) && <Check size={12} className="check-icon" />}
                </button>
              );
            })}

            {/* 커스텀 캐릭터 */}
            {customCharacters.map((char) => (
              <button
                key={char.id}
                className={`style-chip-2level custom ${isCharacterStyleSelected(char.id, true) ? 'active' : ''}`}
                onClick={() => selectCustomCharacter(char.id)}
                title={char.prompt || char.name}
              >
                <span className="style-icon">👤</span>
                <span className="style-name">{char.name}</span>
                {isCharacterStyleSelected(char.id, true) && <Check size={12} className="check-icon" />}
              </button>
            ))}
          </div>
        </div>

        {/* 이미지 생성 모델 선택 */}
        <div className="panel-section">
          <label className="section-label">
            <Cpu size={14} style={{ marginRight: '4px', verticalAlign: 'middle' }} />
            이미지 생성 모델
          </label>
          <div className="style-grid-2level">
            {IMAGE_MODELS.map((model) => (
              <button
                key={model.id}
                className={`style-chip-2level ${api.imageModel === model.id ? 'active' : ''}`}
                onClick={() => setImageModel(model.id)}
                title={model.desc}
              >
                <span className="style-icon">🖼️</span>
                <span className="style-name">{model.label}</span>
                {api.imageModel === model.id && <Check size={12} className="check-icon" />}
              </button>
            ))}
          </div>
          {!api.imageModel && (
            <p className="section-hint" style={{ color: '#f59e0b', marginTop: '8px' }}>
              ⚠️ 모델을 선택해주세요
            </p>
          )}
        </div>

        {/* 도움말 */}
        <div className="panel-section">
          <p className="section-hint">
            💡 커스텀 스타일 추가/삭제는 설정 &gt; 스타일 탭에서 관리하세요.
          </p>
        </div>
      </div>
    </div>
  );
};

export default StylePanel;
