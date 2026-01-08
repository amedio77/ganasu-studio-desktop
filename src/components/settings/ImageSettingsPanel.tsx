/**
 * 이미지 생성 설정 패널 컴포넌트
 *
 * - 스타일 프리셋 선택
 * - 프롬프트 모듈 활성화/비활성화
 * - AI 향상 옵션
 * - 추가 프롬프트 및 네거티브 프롬프트
 */

import React, { useState, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Sliders, Sparkles, ChevronDown, ChevronUp,
  GripVertical, Check, X, Plus, RotateCcw, ImagePlus, Wand2
} from 'lucide-react';
import { useImageGenerationSettings } from '../../contexts/SettingsContext';
import { PromptModule, DEFAULT_PROMPT_MODULES } from '../../types/settings';
import ReferenceImageManager from './ReferenceImageManager';
import PromptBuilder from './PromptBuilder';

// 스타일 프리셋
const STYLE_PRESETS = [
  { id: 'cinematic', name: '시네마틱', icon: '🎬', description: '영화 같은 분위기' },
  { id: 'ghibli', name: '지브리', icon: '🍃', description: '스튜디오 지브리 스타일' },
  { id: 'pixar', name: '픽사', icon: '🎨', description: '3D 애니메이션 스타일' },
  { id: 'stickman', name: '스틱맨', icon: '🏃', description: '심플한 스틱맨 일러스트' },
  { id: 'minimal', name: '미니멀', icon: '◻️', description: '깔끔한 미니멀 디자인' },
  { id: 'webtoon', name: '웹툰', icon: '📱', description: '한국 웹툰 스타일' },
  { id: 'watercolor', name: '수채화', icon: '💧', description: '수채화 기법' },
  { id: 'retro', name: '레트로', icon: '📼', description: '레트로/빈티지 스타일' },
  { id: 'realistic', name: '사실적', icon: '📷', description: '포토리얼리스틱' },
  { id: 'custom', name: '커스텀', icon: '⚙️', description: '직접 프롬프트 작성' }
];

// 카테고리별 아이콘
const CATEGORY_ICONS: Record<string, string> = {
  style: '🎨',
  constraint: '🚫',
  quality: '✨',
  character: '👤',
  scene: '🌄'
};

interface ImageSettingsPanelProps {
  expanded?: boolean;
}

export const ImageSettingsPanel: React.FC<ImageSettingsPanelProps> = ({
  expanded = false
}) => {
  const { t } = useTranslation();
  const { imageGeneration, updateImageGeneration } = useImageGenerationSettings();

  const [isExpanded, setIsExpanded] = useState(expanded);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showPromptBuilder, setShowPromptBuilder] = useState(false);

  // 현재 스타일 프리셋
  const currentStyle = STYLE_PRESETS.find(s => s.id === imageGeneration.style.presetId);

  // 스타일 프리셋 선택
  const handleStyleSelect = useCallback((styleId: string) => {
    const preset = STYLE_PRESETS.find(s => s.id === styleId);
    if (preset) {
      updateImageGeneration({
        style: {
          ...imageGeneration.style,
          presetId: styleId,
          baseStyle: styleId === 'custom' ? imageGeneration.style.customPrompt || '' : ''
        }
      });
    }
  }, [imageGeneration.style, updateImageGeneration]);

  // 프롬프트 모듈 토글
  const handleModuleToggle = useCallback((moduleId: string) => {
    const modules = imageGeneration.promptModules.map(m =>
      m.id === moduleId ? { ...m, enabled: !m.enabled } : m
    );
    updateImageGeneration({ promptModules: modules });
  }, [imageGeneration.promptModules, updateImageGeneration]);

  // 모듈 순서 변경
  const handleModuleReorder = useCallback((fromIndex: number, toIndex: number) => {
    const modules = [...imageGeneration.promptModules];
    const [removed] = modules.splice(fromIndex, 1);
    modules.splice(toIndex, 0, removed);
    modules.forEach((m, i) => m.order = i + 1);
    updateImageGeneration({ promptModules: modules });
  }, [imageGeneration.promptModules, updateImageGeneration]);

  // 프롬프트 모듈 리셋
  const handleResetModules = useCallback(() => {
    updateImageGeneration({ promptModules: DEFAULT_PROMPT_MODULES });
  }, [updateImageGeneration]);

  // 활성화된 모듈 수
  const activeModulesCount = imageGeneration.promptModules.filter(m => m.enabled).length;

  // expanded prop이 true면 헤더 없이 바로 콘텐츠 표시
  const showCollapsibleHeader = !expanded;

  return (
    <div className={`settings-panel image-settings-panel ${expanded ? 'always-expanded' : ''}`}>
      {showCollapsibleHeader && (
        <div className="panel-header" onClick={() => setIsExpanded(!isExpanded)}>
          <div className="panel-title">
            <Sliders size={18} />
            <span>{t('settings.imageGeneration.title', '이미지 생성')}</span>
          </div>
          <div className="panel-summary">
            <span className="style-badge">
              {currentStyle?.icon} {currentStyle?.name || '커스텀'}
            </span>
            <span className="module-count">{activeModulesCount}개 모듈 활성</span>
            {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </div>
        </div>
      )}

      {(expanded || isExpanded) && (
        <div className="panel-content">
          {/* 스타일 프리셋 섹션 */}
          <div className="settings-section">
            <h4>{t('settings.imageGeneration.stylePreset', '스타일 프리셋')}</h4>
            <div className="style-grid">
              {STYLE_PRESETS.map(style => (
                <button
                  key={style.id}
                  className={`style-preset-btn ${currentStyle?.id === style.id ? 'selected' : ''}`}
                  onClick={() => handleStyleSelect(style.id)}
                  title={style.description}
                >
                  <span className="style-icon">{style.icon}</span>
                  <span className="style-name">{style.name}</span>
                  {currentStyle?.id === style.id && <Check size={12} className="check-icon" />}
                </button>
              ))}
            </div>
          </div>

          {/* 커스텀 스타일 프롬프트 */}
          {imageGeneration.style.presetId === 'custom' && (
            <div className="settings-section">
              <h4>{t('settings.imageGeneration.customStyle', '커스텀 스타일')}</h4>
              <textarea
                className="custom-prompt-input"
                value={imageGeneration.style.customPrompt || ''}
                onChange={(e) => updateImageGeneration({
                  style: {
                    ...imageGeneration.style,
                    customPrompt: e.target.value,
                    baseStyle: e.target.value
                  }
                })}
                placeholder="스타일 프롬프트를 입력하세요..."
                rows={3}
              />
            </div>
          )}

          {/* 프롬프트 모듈 섹션 */}
          <div className="settings-section">
            <div className="section-header-row">
              <h4>{t('settings.imageGeneration.promptModules', '프롬프트 모듈')}</h4>
              <div className="section-actions">
                <button
                  className="btn-secondary sm"
                  onClick={() => setShowPromptBuilder(true)}
                  title="프롬프트 빌더 열기"
                >
                  <Wand2 size={14} />
                  프롬프트 빌더
                </button>
                <button className="btn-icon sm" onClick={handleResetModules} title="기본값으로 리셋">
                  <RotateCcw size={14} />
                </button>
              </div>
            </div>
            <p className="section-hint">
              모듈을 활성화하여 이미지 생성 프롬프트를 구성하세요
            </p>

            <div className="modules-list">
              {imageGeneration.promptModules
                .sort((a, b) => a.order - b.order)
                .map((module, index) => (
                  <div
                    key={module.id}
                    className={`module-item ${module.enabled ? 'enabled' : 'disabled'}`}
                  >
                    <div className="module-drag">
                      <GripVertical size={14} />
                    </div>
                    <button
                      className="module-toggle"
                      onClick={() => handleModuleToggle(module.id)}
                    >
                      {module.enabled ? <Check size={14} /> : <X size={14} />}
                    </button>
                    <span className="module-category-icon">
                      {CATEGORY_ICONS[module.category] || '📦'}
                    </span>
                    <div className="module-info">
                      <span className="module-name">{module.name}</span>
                      <span className="module-template">{module.template.slice(0, 50)}...</span>
                    </div>
                  </div>
                ))}
            </div>
          </div>

          {/* AI 향상 섹션 */}
          <div className="settings-section">
            <h4>
              <Sparkles size={16} />
              {t('settings.imageGeneration.aiEnhancement', 'AI 향상')}
            </h4>

            <div className="toggle-row">
              <span>{t('settings.imageGeneration.enableAI', 'AI 향상 활성화')}</span>
              <label className="toggle-switch">
                <input
                  type="checkbox"
                  checked={imageGeneration.aiEnhancement.enabled}
                  onChange={(e) => updateImageGeneration({
                    aiEnhancement: {
                      ...imageGeneration.aiEnhancement,
                      enabled: e.target.checked
                    }
                  })}
                />
                <span className="toggle-slider"></span>
              </label>
            </div>

            {imageGeneration.aiEnhancement.enabled && (
              <div className="slider-group">
                <div className="slider-row">
                  <label>
                    {t('settings.imageGeneration.creativity', '창의성')}
                    <span className="slider-value">
                      {Math.round(imageGeneration.aiEnhancement.creativity * 100)}%
                    </span>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={imageGeneration.aiEnhancement.creativity * 100}
                    onChange={(e) => updateImageGeneration({
                      aiEnhancement: {
                        ...imageGeneration.aiEnhancement,
                        creativity: parseInt(e.target.value) / 100
                      }
                    })}
                  />
                </div>

                <div className="slider-row">
                  <label>
                    {t('settings.imageGeneration.consistency', '일관성')}
                    <span className="slider-value">
                      {Math.round(imageGeneration.aiEnhancement.consistency * 100)}%
                    </span>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={imageGeneration.aiEnhancement.consistency * 100}
                    onChange={(e) => updateImageGeneration({
                      aiEnhancement: {
                        ...imageGeneration.aiEnhancement,
                        consistency: parseInt(e.target.value) / 100
                      }
                    })}
                  />
                </div>
              </div>
            )}
          </div>

          {/* 참조 이미지 섹션 */}
          <ReferenceImageManager expanded={true} />

          {/* 고급 설정 */}
          <div className="settings-section collapsible">
            <button
              className="section-toggle"
              onClick={() => setShowAdvanced(!showAdvanced)}
            >
              <span>{t('settings.advanced', '고급 설정')}</span>
              {showAdvanced ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>

            {showAdvanced && (
              <div className="advanced-content">
                <div className="form-group">
                  <label>{t('settings.imageGeneration.additionalPrompt', '추가 프롬프트')}</label>
                  <textarea
                    value={imageGeneration.additionalPrompt}
                    onChange={(e) => updateImageGeneration({
                      additionalPrompt: e.target.value
                    })}
                    placeholder="모든 이미지에 추가할 프롬프트..."
                    rows={2}
                  />
                </div>

                <div className="form-group">
                  <label>{t('settings.imageGeneration.negativePrompt', '네거티브 프롬프트')}</label>
                  <textarea
                    value={imageGeneration.negativePrompt}
                    onChange={(e) => updateImageGeneration({
                      negativePrompt: e.target.value
                    })}
                    placeholder="피할 요소들..."
                    rows={2}
                  />
                </div>

                {/* 레거시 제약조건 (이전 버전 호환) */}
                <div className="constraints-section">
                  <label>{t('settings.imageGeneration.constraints', '이미지 제약조건')}</label>
                  <div className="constraint-toggles">
                    {Object.entries(imageGeneration.constraints).map(([key, value]) => (
                      <label key={key} className="constraint-item">
                        <input
                          type="checkbox"
                          checked={value}
                          onChange={(e) => updateImageGeneration({
                            constraints: {
                              ...imageGeneration.constraints,
                              [key]: e.target.checked
                            }
                          })}
                        />
                        <span>{key}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 프롬프트 빌더 모달 */}
      {showPromptBuilder && (
        <PromptBuilder
          isOpen={showPromptBuilder}
          onClose={() => setShowPromptBuilder(false)}
        />
      )}
    </div>
  );
};

export default ImageSettingsPanel;
