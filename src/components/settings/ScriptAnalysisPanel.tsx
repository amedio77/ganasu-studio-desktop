/**
 * 대본 분석 설정 패널 컴포넌트
 *
 * - 분석 모드 선택 (자동/가이드/수동)
 * - 씬 분할 설정
 * - 비주얼 프롬프트 생성 옵션
 * - 캐릭터 추출 설정
 * - 고급 옵션
 */

import React, { useState, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FileText, Sliders, ChevronDown, ChevronUp,
  Wand2, Sparkles, Users, Settings2, Code2,
  Eye, Zap, Info, RotateCcw
} from 'lucide-react';
import { useScriptAnalysisSettings } from '../../contexts/SettingsContext';
import {
  AnalysisMode,
  SceneDetectionMethod,
  VisualPromptStyle,
  DEFAULT_SCRIPT_ANALYSIS
} from '../../types/settings';
import { MotionType, TransitionType, MOTION_OPTIONS, TRANSITION_OPTIONS } from '../../types';

// 분석 모드 정보
const ANALYSIS_MODES: { id: AnalysisMode; name: string; icon: React.ReactNode; description: string }[] = [
  {
    id: 'auto',
    name: '자동',
    icon: <Wand2 size={18} />,
    description: 'AI가 대본을 분석하여 최적의 씬 분할을 자동으로 결정합니다.'
  },
  {
    id: 'guided',
    name: '가이드',
    icon: <Sliders size={18} />,
    description: '목표 씬 수와 설정을 지정하면 AI가 해당 조건에 맞게 분석합니다.'
  },
  {
    id: 'manual',
    name: '수동',
    icon: <Settings2 size={18} />,
    description: '문단 또는 문장 기준으로 직접 씬을 분할합니다.'
  }
];

// 씬 감지 방법
const SCENE_DETECTION_METHODS: { id: SceneDetectionMethod; name: string; description: string }[] = [
  { id: 'ai', name: 'AI 분석', description: 'AI가 내용을 분석하여 자연스러운 씬 분할' },
  { id: 'paragraph', name: '문단 기준', description: '문단(빈 줄)을 기준으로 분할' },
  { id: 'sentence', name: '문장 기준', description: '문장 단위로 분할' },
  { id: 'time', name: '시간 기준', description: '지정된 시간 간격으로 분할' }
];

// 비주얼 프롬프트 스타일
const VISUAL_PROMPT_STYLES: { id: VisualPromptStyle; name: string; description: string }[] = [
  { id: 'cinematic', name: '시네마틱', description: '영화적 분위기, 카메라 앵글, 조명 포함' },
  { id: 'descriptive', name: '상세 묘사', description: '장면의 세부사항을 상세하게 묘사' },
  { id: 'minimal', name: '미니멀', description: '핵심 요소만 간결하게 묘사' },
  { id: 'custom', name: '커스텀', description: '직접 템플릿 작성' }
];

interface ScriptAnalysisPanelProps {
  expanded?: boolean;
}

export const ScriptAnalysisPanel: React.FC<ScriptAnalysisPanelProps> = ({
  expanded = false
}) => {
  const { t } = useTranslation();
  const { scriptAnalysis, updateScriptAnalysis } = useScriptAnalysisSettings();

  const [isExpanded, setIsExpanded] = useState(expanded);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showEffectSettings, setShowEffectSettings] = useState(false);

  // 분석 모드 변경
  const handleModeChange = useCallback((mode: AnalysisMode) => {
    updateScriptAnalysis({ mode });
  }, [updateScriptAnalysis]);

  // 씬 설정 변경
  const handleSceneSettingChange = useCallback((
    key: keyof typeof scriptAnalysis.sceneSettings,
    value: number | [number, number]
  ) => {
    updateScriptAnalysis({
      sceneSettings: {
        ...scriptAnalysis.sceneSettings,
        [key]: value
      }
    });
  }, [scriptAnalysis.sceneSettings, updateScriptAnalysis]);

  // 씬 감지 방법 변경
  const handleDetectionMethodChange = useCallback((method: SceneDetectionMethod) => {
    updateScriptAnalysis({
      sceneDetection: {
        ...scriptAnalysis.sceneDetection,
        method
      }
    });
  }, [scriptAnalysis.sceneDetection, updateScriptAnalysis]);

  // 비주얼 프롬프트 스타일 변경
  const handleVisualStyleChange = useCallback((style: VisualPromptStyle) => {
    updateScriptAnalysis({
      visualPrompt: {
        ...scriptAnalysis.visualPrompt,
        style
      }
    });
  }, [scriptAnalysis.visualPrompt, updateScriptAnalysis]);

  // 텍스트 처리 변경
  const handleTextHandlingChange = useCallback((
    key: keyof typeof scriptAnalysis.textHandling,
    value: boolean | number
  ) => {
    updateScriptAnalysis({
      textHandling: {
        ...scriptAnalysis.textHandling,
        [key]: value
      }
    });
  }, [scriptAnalysis.textHandling, updateScriptAnalysis]);

  // 캐릭터 추출 설정 변경
  const handleCharacterExtractionChange = useCallback((
    key: keyof typeof scriptAnalysis.characterExtraction,
    value: boolean | number | string
  ) => {
    updateScriptAnalysis({
      characterExtraction: {
        ...scriptAnalysis.characterExtraction,
        [key]: value
      }
    });
  }, [scriptAnalysis.characterExtraction, updateScriptAnalysis]);

  // 이펙트 할당 설정 변경
  const handleEffectAssignmentChange = useCallback((
    key: keyof typeof scriptAnalysis.effectAssignment,
    value: boolean | MotionType[] | TransitionType[]
  ) => {
    updateScriptAnalysis({
      effectAssignment: {
        ...scriptAnalysis.effectAssignment,
        [key]: value
      }
    });
  }, [scriptAnalysis.effectAssignment, updateScriptAnalysis]);

  // 고급 설정 변경
  const handleAdvancedChange = useCallback((
    key: keyof typeof scriptAnalysis.advanced,
    value: string | number | boolean | object | undefined
  ) => {
    updateScriptAnalysis({
      advanced: {
        ...scriptAnalysis.advanced,
        [key]: value
      }
    });
  }, [scriptAnalysis.advanced, updateScriptAnalysis]);

  // 기본값으로 리셋
  const handleReset = useCallback(() => {
    updateScriptAnalysis(DEFAULT_SCRIPT_ANALYSIS);
  }, [updateScriptAnalysis]);

  // 현재 분석 모드 정보
  const currentMode = ANALYSIS_MODES.find(m => m.id === scriptAnalysis.mode);

  // expanded prop이 true면 헤더 없이 바로 콘텐츠 표시
  const showCollapsibleHeader = !expanded;

  return (
    <div className={`settings-panel script-analysis-panel ${expanded ? 'always-expanded' : ''}`}>
      {showCollapsibleHeader && (
        <div className="panel-header" onClick={() => setIsExpanded(!isExpanded)}>
          <div className="panel-title">
            <FileText size={18} />
            <span>{t('settings.scriptAnalysis.title', '대본 분석')}</span>
          </div>
          <div className="panel-summary">
            <span className="mode-badge">
              {currentMode?.icon} {currentMode?.name}
            </span>
            {scriptAnalysis.sceneSettings.targetCount > 0 && (
              <span className="scene-count">
                목표 {scriptAnalysis.sceneSettings.targetCount}씬
              </span>
            )}
            {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </div>
        </div>
      )}

      {(expanded || isExpanded) && (
        <div className="panel-content">
          {/* 분석 모드 선택 */}
          <div className="settings-section">
            <h4>{t('settings.scriptAnalysis.mode', '분석 모드')}</h4>
            <div className="mode-selector">
              {ANALYSIS_MODES.map(mode => (
                <button
                  key={mode.id}
                  className={`mode-btn ${scriptAnalysis.mode === mode.id ? 'selected' : ''}`}
                  onClick={() => handleModeChange(mode.id)}
                >
                  <span className="mode-icon">{mode.icon}</span>
                  <span className="mode-name">{mode.name}</span>
                </button>
              ))}
            </div>
            <p className="mode-description">
              <Info size={14} />
              {currentMode?.description}
            </p>
          </div>

          {/* 씬 설정 (가이드/수동 모드에서만 표시) */}
          {scriptAnalysis.mode !== 'auto' && (
            <div className="settings-section">
              <h4>{t('settings.scriptAnalysis.sceneSettings', '씬 설정')}</h4>

              <div className="slider-group">
                <div className="slider-row">
                  <label>
                    목표 씬 수
                    <span className="slider-value">
                      {scriptAnalysis.sceneSettings.targetCount || '자동'}
                    </span>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={50}
                    value={scriptAnalysis.sceneSettings.targetCount}
                    onChange={(e) => handleSceneSettingChange('targetCount', parseInt(e.target.value))}
                  />
                </div>

                <div className="slider-row">
                  <label>
                    씬당 최소 자막
                    <span className="slider-value">{scriptAnalysis.sceneSettings.minSubtitles}</span>
                  </label>
                  <input
                    type="range"
                    min={1}
                    max={10}
                    value={scriptAnalysis.sceneSettings.minSubtitles}
                    onChange={(e) => handleSceneSettingChange('minSubtitles', parseInt(e.target.value))}
                  />
                </div>

                <div className="slider-row">
                  <label>
                    씬당 최대 자막
                    <span className="slider-value">{scriptAnalysis.sceneSettings.maxSubtitles}</span>
                  </label>
                  <input
                    type="range"
                    min={1}
                    max={20}
                    value={scriptAnalysis.sceneSettings.maxSubtitles}
                    onChange={(e) => handleSceneSettingChange('maxSubtitles', parseInt(e.target.value))}
                  />
                </div>

                <div className="slider-row">
                  <label>
                    씬 길이 범위 (초)
                    <span className="slider-value">
                      {scriptAnalysis.sceneSettings.durationRange[0]}-{scriptAnalysis.sceneSettings.durationRange[1]}
                    </span>
                  </label>
                  <div className="dual-range">
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={scriptAnalysis.sceneSettings.durationRange[0]}
                      onChange={(e) => handleSceneSettingChange('durationRange', [
                        parseInt(e.target.value),
                        scriptAnalysis.sceneSettings.durationRange[1]
                      ])}
                    />
                    <span>~</span>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={scriptAnalysis.sceneSettings.durationRange[1]}
                      onChange={(e) => handleSceneSettingChange('durationRange', [
                        scriptAnalysis.sceneSettings.durationRange[0],
                        parseInt(e.target.value)
                      ])}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 씬 감지 방법 (수동 모드에서만 표시) */}
          {scriptAnalysis.mode === 'manual' && (
            <div className="settings-section">
              <h4>{t('settings.scriptAnalysis.detectionMethod', '씬 감지 방법')}</h4>
              <div className="detection-methods">
                {SCENE_DETECTION_METHODS.map(method => (
                  <button
                    key={method.id}
                    className={`detection-btn ${scriptAnalysis.sceneDetection.method === method.id ? 'selected' : ''}`}
                    onClick={() => handleDetectionMethodChange(method.id)}
                  >
                    <span className="method-name">{method.name}</span>
                    <span className="method-desc">{method.description}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 텍스트 처리 */}
          <div className="settings-section">
            <h4>{t('settings.scriptAnalysis.textHandling', '텍스트 처리')}</h4>

            <div className="toggle-row">
              <span>원문 유지</span>
              <label className="toggle-switch">
                <input
                  type="checkbox"
                  checked={scriptAnalysis.textHandling.preserveOriginal}
                  onChange={(e) => handleTextHandlingChange('preserveOriginal', e.target.checked)}
                />
                <span className="toggle-slider"></span>
              </label>
            </div>

            <div className="toggle-row">
              <span>리라이팅 허용</span>
              <label className="toggle-switch">
                <input
                  type="checkbox"
                  checked={scriptAnalysis.textHandling.allowRewriting}
                  onChange={(e) => handleTextHandlingChange('allowRewriting', e.target.checked)}
                />
                <span className="toggle-slider"></span>
              </label>
            </div>

            {scriptAnalysis.textHandling.allowRewriting && (
              <div className="slider-row">
                <label>
                  길이 비율
                  <span className="slider-value">
                    {Math.round(scriptAnalysis.textHandling.targetLengthRatio * 100)}%
                  </span>
                </label>
                <input
                  type="range"
                  min={50}
                  max={150}
                  value={scriptAnalysis.textHandling.targetLengthRatio * 100}
                  onChange={(e) => handleTextHandlingChange('targetLengthRatio', parseInt(e.target.value) / 100)}
                />
              </div>
            )}
          </div>

          {/* 비주얼 프롬프트 스타일 */}
          <div className="settings-section">
            <h4>
              <Eye size={16} />
              {t('settings.scriptAnalysis.visualPrompt', '비주얼 프롬프트')}
            </h4>

            <div className="visual-style-selector">
              {VISUAL_PROMPT_STYLES.map(style => (
                <button
                  key={style.id}
                  className={`style-btn ${scriptAnalysis.visualPrompt.style === style.id ? 'selected' : ''}`}
                  onClick={() => handleVisualStyleChange(style.id)}
                  title={style.description}
                >
                  {style.name}
                </button>
              ))}
            </div>

            <div className="visual-options">
              <label className="checkbox-item">
                <input
                  type="checkbox"
                  checked={scriptAnalysis.visualPrompt.includeEmotions}
                  onChange={(e) => updateScriptAnalysis({
                    visualPrompt: {
                      ...scriptAnalysis.visualPrompt,
                      includeEmotions: e.target.checked
                    }
                  })}
                />
                <span>감정 표현 포함</span>
              </label>

              <label className="checkbox-item">
                <input
                  type="checkbox"
                  checked={scriptAnalysis.visualPrompt.includeLighting}
                  onChange={(e) => updateScriptAnalysis({
                    visualPrompt: {
                      ...scriptAnalysis.visualPrompt,
                      includeLighting: e.target.checked
                    }
                  })}
                />
                <span>조명 정보 포함</span>
              </label>

              <label className="checkbox-item">
                <input
                  type="checkbox"
                  checked={scriptAnalysis.visualPrompt.includeCamera}
                  onChange={(e) => updateScriptAnalysis({
                    visualPrompt: {
                      ...scriptAnalysis.visualPrompt,
                      includeCamera: e.target.checked
                    }
                  })}
                />
                <span>카메라 앵글 포함</span>
              </label>
            </div>

            {scriptAnalysis.visualPrompt.style === 'custom' && (
              <div className="custom-template">
                <label>커스텀 템플릿</label>
                <textarea
                  value={scriptAnalysis.visualPrompt.customTemplate || ''}
                  onChange={(e) => updateScriptAnalysis({
                    visualPrompt: {
                      ...scriptAnalysis.visualPrompt,
                      customTemplate: e.target.value
                    }
                  })}
                  placeholder="비주얼 프롬프트 생성 템플릿을 입력하세요..."
                  rows={4}
                />
              </div>
            )}
          </div>

          {/* 캐릭터 추출 */}
          <div className="settings-section">
            <h4>
              <Users size={16} />
              {t('settings.scriptAnalysis.characterExtraction', '캐릭터 추출')}
            </h4>

            <div className="toggle-row">
              <span>캐릭터 자동 추출</span>
              <label className="toggle-switch">
                <input
                  type="checkbox"
                  checked={scriptAnalysis.characterExtraction.enabled}
                  onChange={(e) => handleCharacterExtractionChange('enabled', e.target.checked)}
                />
                <span className="toggle-slider"></span>
              </label>
            </div>

            {scriptAnalysis.characterExtraction.enabled && (
              <>
                <div className="slider-row">
                  <label>
                    최대 캐릭터 수
                    <span className="slider-value">{scriptAnalysis.characterExtraction.maxCharacters}</span>
                  </label>
                  <input
                    type="range"
                    min={1}
                    max={10}
                    value={scriptAnalysis.characterExtraction.maxCharacters}
                    onChange={(e) => handleCharacterExtractionChange('maxCharacters', parseInt(e.target.value))}
                  />
                </div>

                <div className="toggle-row">
                  <span>외형 설명 포함</span>
                  <label className="toggle-switch">
                    <input
                      type="checkbox"
                      checked={scriptAnalysis.characterExtraction.includeDescriptions}
                      onChange={(e) => handleCharacterExtractionChange('includeDescriptions', e.target.checked)}
                    />
                    <span className="toggle-slider"></span>
                  </label>
                </div>

                <div className="form-group">
                  <label>일관성 모드</label>
                  <select
                    value={scriptAnalysis.characterExtraction.consistencyMode}
                    onChange={(e) => handleCharacterExtractionChange('consistencyMode', e.target.value)}
                  >
                    <option value="strict">엄격 (동일한 외형 유지)</option>
                    <option value="flexible">유연 (약간의 변화 허용)</option>
                  </select>
                </div>
              </>
            )}
          </div>

          {/* 이펙트 자동 할당 */}
          <div className="settings-section collapsible">
            <button
              className="section-toggle"
              onClick={() => setShowEffectSettings(!showEffectSettings)}
            >
              <Zap size={16} />
              <span>{t('settings.scriptAnalysis.effectAssignment', '이펙트 할당')}</span>
              {showEffectSettings ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>

            {showEffectSettings && (
              <div className="effect-settings">
                <div className="toggle-row">
                  <span>자동 모션 할당</span>
                  <label className="toggle-switch">
                    <input
                      type="checkbox"
                      checked={scriptAnalysis.effectAssignment.autoMotion}
                      onChange={(e) => handleEffectAssignmentChange('autoMotion', e.target.checked)}
                    />
                    <span className="toggle-slider"></span>
                  </label>
                </div>

                <div className="toggle-row">
                  <span>자동 전환 할당</span>
                  <label className="toggle-switch">
                    <input
                      type="checkbox"
                      checked={scriptAnalysis.effectAssignment.autoTransition}
                      onChange={(e) => handleEffectAssignmentChange('autoTransition', e.target.checked)}
                    />
                    <span className="toggle-slider"></span>
                  </label>
                </div>

                {scriptAnalysis.effectAssignment.autoMotion && (
                  <div className="form-group">
                    <label>선호 모션</label>
                    <div className="multi-select-grid">
                      {MOTION_OPTIONS.map(motion => (
                        <label key={motion.value} className="checkbox-item">
                          <input
                            type="checkbox"
                            checked={scriptAnalysis.effectAssignment.preferredMotions.includes(motion.value)}
                            onChange={(e) => {
                              const motions = e.target.checked
                                ? [...scriptAnalysis.effectAssignment.preferredMotions, motion.value]
                                : scriptAnalysis.effectAssignment.preferredMotions.filter(m => m !== motion.value);
                              handleEffectAssignmentChange('preferredMotions', motions);
                            }}
                          />
                          <span>{motion.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                {scriptAnalysis.effectAssignment.autoTransition && (
                  <div className="form-group">
                    <label>선호 전환</label>
                    <div className="multi-select-grid">
                      {TRANSITION_OPTIONS.map(transition => (
                        <label key={transition.value} className="checkbox-item">
                          <input
                            type="checkbox"
                            checked={scriptAnalysis.effectAssignment.preferredTransitions.includes(transition.value)}
                            onChange={(e) => {
                              const transitions = e.target.checked
                                ? [...scriptAnalysis.effectAssignment.preferredTransitions, transition.value]
                                : scriptAnalysis.effectAssignment.preferredTransitions.filter(t => t !== transition.value);
                              handleEffectAssignmentChange('preferredTransitions', transitions);
                            }}
                          />
                          <span>{transition.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 고급 설정 */}
          <div className="settings-section collapsible">
            <button
              className="section-toggle"
              onClick={() => setShowAdvanced(!showAdvanced)}
            >
              <Code2 size={16} />
              <span>{t('settings.advanced', '고급 설정')}</span>
              {showAdvanced ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>

            {showAdvanced && (
              <div className="advanced-content">
                <div className="slider-row">
                  <label>
                    Temperature
                    <span className="slider-value">{scriptAnalysis.advanced.temperature}</span>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={scriptAnalysis.advanced.temperature * 100}
                    onChange={(e) => handleAdvancedChange('temperature', parseInt(e.target.value) / 100)}
                  />
                </div>

                <div className="form-group">
                  <label>최대 토큰</label>
                  <input
                    type="number"
                    min={1024}
                    max={8192}
                    step={256}
                    value={scriptAnalysis.advanced.maxTokens}
                    onChange={(e) => handleAdvancedChange('maxTokens', parseInt(e.target.value))}
                  />
                </div>

                <div className="form-group">
                  <label>커스텀 시스템 프롬프트</label>
                  <textarea
                    value={scriptAnalysis.advanced.customSystemPrompt || ''}
                    onChange={(e) => handleAdvancedChange('customSystemPrompt', e.target.value || undefined)}
                    placeholder="기본 시스템 프롬프트를 커스터마이징합니다..."
                    rows={4}
                  />
                </div>

                <div className="toggle-row">
                  <span>디버그 모드</span>
                  <label className="toggle-switch">
                    <input
                      type="checkbox"
                      checked={scriptAnalysis.advanced.enableDebugMode}
                      onChange={(e) => handleAdvancedChange('enableDebugMode', e.target.checked)}
                    />
                    <span className="toggle-slider"></span>
                  </label>
                </div>

                <button className="btn-secondary" onClick={handleReset}>
                  <RotateCcw size={14} />
                  기본값으로 리셋
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default ScriptAnalysisPanel;
