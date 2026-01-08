/**
 * 콘텐츠 타입 선택기 컴포넌트
 *
 * - 플랫폼 프리셋 선택 (YouTube, TikTok, Instagram)
 * - 화면비 및 해상도 설정
 * - 콘텐츠 타입별 권장 설정 자동 적용
 */

import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Monitor, Smartphone, Square, Settings, Check, ChevronDown
} from 'lucide-react';
import { useContentTypeSettings, useSettings } from '../../contexts/SettingsContext';
import {
  ContentTypePreset,
  CONTENT_TYPE_PRESETS,
  Platform,
  AspectRatio
} from '../../types/settings';

interface ContentTypeSelectorProps {
  compact?: boolean;
  onPresetSelect?: (preset: ContentTypePreset) => void;
}

export const ContentTypeSelector: React.FC<ContentTypeSelectorProps> = ({
  compact = false,
  onPresetSelect
}) => {
  const { t } = useTranslation();
  const { contentType, updateContentType } = useContentTypeSettings();
  const { settings } = useSettings();
  const [isExpanded, setIsExpanded] = useState(!compact);

  // 현재 선택된 프리셋 찾기
  const currentPreset = CONTENT_TYPE_PRESETS.find(
    p => p.platform === contentType.platform && p.aspectRatio === contentType.aspectRatio
  );

  const handlePresetSelect = (preset: ContentTypePreset) => {
    updateContentType({
      platform: preset.platform,
      aspectRatio: preset.aspectRatio,
      orientation: preset.orientation,
      maxDuration: preset.maxDuration,
      recommendedStyles: preset.recommendedStyles
    });
    onPresetSelect?.(preset);
  };

  const handleCustomAspectRatio = (width: number, height: number) => {
    updateContentType({
      aspectRatio: 'custom',
      customAspectRatio: { width, height }
    });
  };

  // 화면비 아이콘
  const getOrientationIcon = (orientation: string) => {
    switch (orientation) {
      case 'landscape': return <Monitor size={16} />;
      case 'portrait': return <Smartphone size={16} />;
      case 'square': return <Square size={16} />;
      default: return <Monitor size={16} />;
    }
  };

  // 플랫폼별 그룹화
  const platformGroups = {
    youtube: CONTENT_TYPE_PRESETS.filter(p => p.platform === 'youtube'),
    tiktok: CONTENT_TYPE_PRESETS.filter(p => p.platform === 'tiktok'),
    instagram: CONTENT_TYPE_PRESETS.filter(p => p.platform === 'instagram')
  };

  if (compact) {
    return (
      <div className="content-type-selector compact">
        <button
          className="content-type-current"
          onClick={() => setIsExpanded(!isExpanded)}
        >
          <span className="preset-icon">{currentPreset?.icon || '📺'}</span>
          <span className="preset-name">{currentPreset?.name || t('settings.customFormat')}</span>
          <ChevronDown size={16} className={isExpanded ? 'rotated' : ''} />
        </button>

        {isExpanded && (
          <div className="content-type-dropdown">
            {CONTENT_TYPE_PRESETS.map(preset => (
              <button
                key={preset.id}
                className={`preset-option ${currentPreset?.id === preset.id ? 'selected' : ''}`}
                onClick={() => {
                  handlePresetSelect(preset);
                  setIsExpanded(false);
                }}
              >
                <span className="preset-icon">{preset.icon}</span>
                <span className="preset-name">{preset.name}</span>
                <span className="preset-resolution">
                  {preset.resolution.width}x{preset.resolution.height}
                </span>
                {currentPreset?.id === preset.id && <Check size={14} />}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="content-type-selector full">
      <div className="section-header">
        <h3>{t('settings.contentType.title', '콘텐츠 타입')}</h3>
        <p className="section-desc">
          {t('settings.contentType.description', '플랫폼에 맞는 최적화된 설정을 선택하세요')}
        </p>
      </div>

      {/* 플랫폼별 프리셋 */}
      {Object.entries(platformGroups).map(([platform, presets]) => (
        <div key={platform} className="platform-group">
          <h4 className="platform-label">
            {platform === 'youtube' && '📺 YouTube'}
            {platform === 'tiktok' && '🎵 TikTok'}
            {platform === 'instagram' && '📷 Instagram'}
          </h4>

          <div className="preset-grid">
            {presets.map(preset => (
              <button
                key={preset.id}
                className={`preset-card ${currentPreset?.id === preset.id ? 'selected' : ''}`}
                onClick={() => handlePresetSelect(preset)}
              >
                <div className="preset-header">
                  <span className="preset-icon">{preset.icon}</span>
                  <span className="preset-name">{preset.name}</span>
                  {currentPreset?.id === preset.id && (
                    <span className="selected-badge"><Check size={12} /></span>
                  )}
                </div>

                <div className="preset-details">
                  <div className="detail-row">
                    {getOrientationIcon(preset.orientation)}
                    <span>{preset.resolution.width}x{preset.resolution.height}</span>
                  </div>
                  <div className="detail-row">
                    <span className="detail-label">{preset.fps}fps</span>
                    {preset.maxDuration && (
                      <span className="detail-label">최대 {preset.maxDuration}초</span>
                    )}
                  </div>
                </div>

                <div className="preset-tags">
                  {preset.recommendedStyles.slice(0, 3).map(style => (
                    <span key={style} className="style-tag">{style}</span>
                  ))}
                </div>
              </button>
            ))}
          </div>
        </div>
      ))}

      {/* 커스텀 설정 */}
      <div className="custom-settings">
        <h4 className="platform-label">
          <Settings size={16} />
          {t('settings.contentType.custom', '커스텀 설정')}
        </h4>

        <div className="custom-form">
          <div className="form-row">
            <label>{t('settings.contentType.aspectRatio', '화면비')}</label>
            <select
              value={contentType.aspectRatio}
              onChange={(e) => updateContentType({ aspectRatio: e.target.value as AspectRatio })}
            >
              <option value="16:9">16:9 (가로)</option>
              <option value="9:16">9:16 (세로)</option>
              <option value="1:1">1:1 (정사각형)</option>
              <option value="4:5">4:5 (Instagram)</option>
              <option value="custom">{t('settings.custom', '커스텀')}</option>
            </select>
          </div>

          {contentType.aspectRatio === 'custom' && (
            <div className="form-row custom-ratio">
              <input
                type="number"
                min={1}
                max={9999}
                value={contentType.customAspectRatio?.width || 1920}
                onChange={(e) => handleCustomAspectRatio(
                  parseInt(e.target.value) || 1920,
                  contentType.customAspectRatio?.height || 1080
                )}
                placeholder="너비"
              />
              <span>x</span>
              <input
                type="number"
                min={1}
                max={9999}
                value={contentType.customAspectRatio?.height || 1080}
                onChange={(e) => handleCustomAspectRatio(
                  contentType.customAspectRatio?.width || 1920,
                  parseInt(e.target.value) || 1080
                )}
                placeholder="높이"
              />
            </div>
          )}

          <div className="form-row">
            <label>{t('settings.contentType.maxDuration', '최대 길이')}</label>
            <div className="input-with-unit">
              <input
                type="number"
                min={0}
                max={3600}
                value={contentType.maxDuration || 0}
                onChange={(e) => updateContentType({
                  maxDuration: parseInt(e.target.value) || undefined
                })}
                placeholder="제한 없음"
              />
              <span className="unit">{t('common.seconds', '초')}</span>
            </div>
          </div>
        </div>
      </div>

      {/* 현재 설정 미리보기 */}
      <div className="current-settings-preview">
        <h4>{t('settings.contentType.currentSettings', '현재 설정')}</h4>
        <div className="preview-grid">
          <div className="preview-item">
            <span className="preview-label">{t('settings.platform', '플랫폼')}</span>
            <span className="preview-value">{contentType.platform}</span>
          </div>
          <div className="preview-item">
            <span className="preview-label">{t('settings.aspectRatio', '화면비')}</span>
            <span className="preview-value">
              {contentType.aspectRatio === 'custom'
                ? `${contentType.customAspectRatio?.width}:${contentType.customAspectRatio?.height}`
                : contentType.aspectRatio}
            </span>
          </div>
          <div className="preview-item">
            <span className="preview-label">{t('settings.orientation', '방향')}</span>
            <span className="preview-value">
              {getOrientationIcon(contentType.orientation)}
              {contentType.orientation}
            </span>
          </div>
          {contentType.maxDuration && (
            <div className="preview-item">
              <span className="preview-label">{t('settings.maxDuration', '최대 길이')}</span>
              <span className="preview-value">{contentType.maxDuration}초</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ContentTypeSelector;
