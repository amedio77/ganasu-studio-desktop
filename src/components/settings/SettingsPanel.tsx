/**
 * 통합 설정 패널 컴포넌트
 *
 * - 콘텐츠 타입 설정
 * - 이미지 생성 설정
 * - 대본 분석 설정
 * - 오디오 설정
 * - 비디오 출력 설정
 * - 프로파일 관리
 */

import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Settings, X,
  Monitor, Image, Volume2, Film,
  User, Save, RotateCcw, Key,
  Palette, Clapperboard, Plus, Trash2
} from 'lucide-react';
import {
  useSettings,
  useSettingsProfiles,
  useAudioSettings,
  useVideoOutputSettings,
  useProductionSettings,
  useStyleSettings
} from '../../contexts/SettingsContext';
import {
  GLOBAL_STYLE_PRESETS,
  CHARACTER_STYLE_PRESETS
} from '../../types/settings';
import type {
  GpuAcceleration
} from '../../types/settings';
import ContentTypeSelector from './ContentTypeSelector';
import ImageSettingsPanel from './ImageSettingsPanel';
import { ProfileManager } from './ProfileManager';
import { StyleManager } from './StyleManager';

// 설정 탭 정의
type SettingsTab = 'content' | 'style' | 'image' | 'audio' | 'video' | 'production' | 'api';

interface SettingsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: SettingsTab;
}

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  isOpen,
  onClose,
  initialTab = 'content'
}) => {
  const { t } = useTranslation();
  const { settings, isDirty, saveSettings, resetToDefaults } = useSettings();
  const { profiles, activeProfileId } = useSettingsProfiles();

  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
  const [isProfileManagerOpen, setIsProfileManagerOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  if (!isOpen) return null;

  // 현재 프로파일
  const currentProfile = profiles.find(p => p.id === activeProfileId);

  // 저장 처리
  const handleSave = async () => {
    setIsSaving(true);
    try {
      await saveSettings();
    } finally {
      setIsSaving(false);
    }
  };

  // 탭 설정
  const tabs: { id: SettingsTab; icon: React.ReactNode; label: string }[] = [
    { id: 'content', icon: <Monitor size={18} />, label: t('settings.tabs.content', '콘텐츠') },
    { id: 'style', icon: <Palette size={18} />, label: t('settings.tabs.style', '스타일') },
    { id: 'image', icon: <Image size={18} />, label: t('settings.tabs.image', '이미지') },
    { id: 'audio', icon: <Volume2 size={18} />, label: t('settings.tabs.audio', '오디오') },
    { id: 'video', icon: <Film size={18} />, label: t('settings.tabs.video', '비디오') },
    { id: 'production', icon: <Clapperboard size={18} />, label: t('settings.tabs.production', '제작') },
    { id: 'api', icon: <Key size={18} />, label: t('settings.tabs.api', 'API 키') }
  ];

  return (
    <>
      <div className="settings-panel-overlay" onClick={onClose}>
        <div className="settings-panel-container" onClick={e => e.stopPropagation()}>
          {/* 헤더 */}
          <div className="settings-panel-header">
            <div className="header-left">
              <Settings size={20} />
              <h2>{t('settings.title', '설정')}</h2>
              {currentProfile && (
                <span className="current-profile-badge">
                  {currentProfile.icon || '⚙️'} {currentProfile.name}
                </span>
              )}
            </div>
            <div className="header-right">
              {isDirty && (
                <span className="unsaved-indicator">
                  {t('settings.unsaved', '저장되지 않은 변경')}
                </span>
              )}
              <button
                className="btn btn-ghost"
                onClick={() => setIsProfileManagerOpen(true)}
              >
                <User size={16} />
                {t('settings.profiles', '프로파일')}
              </button>
              <button className="btn-icon" onClick={onClose}>
                <X size={20} />
              </button>
            </div>
          </div>

          {/* 탭 네비게이션 */}
          <div className="settings-tabs">
            {tabs.map(tab => (
              <button
                key={tab.id}
                className={`settings-tab ${activeTab === tab.id ? 'active' : ''}`}
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          {/* 탭 콘텐츠 */}
          <div className="settings-content">
            {activeTab === 'content' && (
              <ContentTypeSelector />
            )}

            {activeTab === 'style' && (
              <StyleManagementTab />
            )}

            {activeTab === 'image' && (
              <ImageSettingsPanel expanded={true} />
            )}

            {activeTab === 'audio' && (
              <AudioSettingsTab />
            )}

            {activeTab === 'video' && (
              <VideoSettingsTab />
            )}

            {activeTab === 'production' && (
              <ProductionSettingsTab />
            )}

            {activeTab === 'api' && (
              <ApiSettingsTab />
            )}
          </div>

          {/* 푸터 */}
          <div className="settings-panel-footer">
            <div className="footer-left">
              <button
                className="btn btn-ghost"
                onClick={() => resetToDefaults()}
              >
                <RotateCcw size={14} />
                {t('settings.resetAll', '모두 초기화')}
              </button>
            </div>
            <div className="footer-right">
              <button className="btn btn-ghost" onClick={onClose}>
                {t('common.cancel', '취소')}
              </button>
              <button
                className="btn btn-primary"
                onClick={handleSave}
                disabled={!isDirty || isSaving}
              >
                <Save size={14} />
                {isSaving ? t('common.saving', '저장 중...') : t('common.save', '저장')}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 프로파일 매니저 모달 */}
      <ProfileManager
        isOpen={isProfileManagerOpen}
        onClose={() => setIsProfileManagerOpen(false)}
      />
    </>
  );
};

/**
 * ElevenLabs 음성 타입
 */
interface ElevenLabsVoice {
  voice_id: string;
  name: string;
  category?: string;
}

/**
 * 오디오 설정 탭 (TTS 모델 + 음성 선택)
 */
const AudioSettingsTab: React.FC = () => {
  const { t } = useTranslation();
  const { audio: audioSettings, updateAudio } = useAudioSettings();
  const { settings } = useSettings();
  const [voices, setVoices] = useState<ElevenLabsVoice[]>([]);
  const [loadingVoices, setLoadingVoices] = useState(false);

  // ElevenLabs 음성 목록 불러오기
  const loadVoices = async () => {
    setLoadingVoices(true);
    try {
      const result = await window.electronAPI?.getVoices?.();
      if (result?.success && result.voices) {
        setVoices(result.voices);
      }
    } catch (error) {
      console.error('Failed to load voices:', error);
    }
    setLoadingVoices(false);
  };

  // API 키가 있으면 음성 목록 자동 로드
  useEffect(() => {
    if (settings.api?.elevenLabsApiKey) {
      loadVoices();
    }
  }, [settings.api?.elevenLabsApiKey]);

  const hasApiKey = !!settings.api?.elevenLabsApiKey;

  return (
    <div className="settings-tab-content">
      <div className="settings-section">
        <h3>{t('settings.audio.tts', 'TTS 설정')}</h3>

        {/* 모델 선택 */}
        <div className="form-group">
          <label>{t('settings.audio.modelId', '모델')}</label>
          <select
            value={audioSettings.tts.modelId}
            onChange={(e) => updateAudio({ tts: { modelId: e.target.value } })}
          >
            <option value="eleven_v3">Eleven v3 (한국어 지원, 최신)</option>
            <option value="eleven_multilingual_v2">Multilingual v2 (한국어 지원, 권장)</option>
            <option value="eleven_flash_v2_5">Flash v2.5 (영어만, 초고속)</option>
            <option value="eleven_turbo_v2_5">Turbo v2.5 (영어만, 빠름)</option>
          </select>
        </div>

        {/* 음성 선택 */}
        <div className="form-group">
          <label>
            {t('settings.audio.voice', '음성')}
            {loadingVoices && <span style={{ marginLeft: 8, opacity: 0.7 }}>(로딩중...)</span>}
          </label>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <select
              value={audioSettings.tts.voiceId}
              onChange={(e) => updateAudio({ tts: { voiceId: e.target.value } })}
              disabled={loadingVoices}
              style={{ flex: 1 }}
            >
              <option value="">음성을 선택하세요</option>
              {voices.length > 0 ? (
                voices.map((voice) => (
                  <option key={voice.voice_id} value={voice.voice_id}>
                    {voice.name} {voice.category ? `(${voice.category})` : ''}
                  </option>
                ))
              ) : (
                <>
                  <option value="pNInz6obpgDQGcFmaJgB">Adam (남성, 딥)</option>
                  <option value="EXAVITQu4vr4xnSDxMaL">Bella (여성, 부드러운)</option>
                  <option value="ErXwobaYiN019PkySvjV">Antoni (남성, 친근한)</option>
                  <option value="MF3mGyEYCl7XYWbV9V6O">Elli (여성, 젊은)</option>
                  <option value="TxGEqnHWrfWFTfGW9XjX">Josh (남성, 젊은)</option>
                  <option value="yoZ06aMxZJJ28mfd3POQ">Sam (남성, 내레이션)</option>
                </>
              )}
            </select>
            {hasApiKey && (
              <button
                onClick={loadVoices}
                disabled={loadingVoices}
                className="btn btn-ghost"
                style={{ whiteSpace: 'nowrap' }}
              >
                {loadingVoices ? '...' : '새로고침'}
              </button>
            )}
          </div>
          {!hasApiKey && (
            <span className="form-hint" style={{ color: '#f59e0b' }}>
              API 키 탭에서 ElevenLabs API 키를 먼저 설정하세요
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

/**
 * 비디오 출력 설정 탭 (간소화됨 - 해상도, FPS, GPU 가속만)
 */
const VideoSettingsTab: React.FC = () => {
  const { t } = useTranslation();
  const { videoOutput: videoSettings, updateVideoOutput } = useVideoOutputSettings();

  return (
    <div className="settings-tab-content">
      <div className="settings-section">
        <h3>{t('settings.video.resolution', '해상도')}</h3>

        <div className="form-group">
          <label>{t('settings.video.preset', '프리셋')}</label>
          <select
            value={videoSettings.resolution.preset}
            onChange={(e) => {
              const preset = e.target.value as '720p' | '1080p' | '1440p' | '4k' | 'custom';
              const resolutions: Record<string, { width: number; height: number }> = {
                '720p': { width: 1280, height: 720 },
                '1080p': { width: 1920, height: 1080 },
                '1440p': { width: 2560, height: 1440 },
                '4k': { width: 3840, height: 2160 }
              };
              const res = resolutions[preset] || resolutions['1080p'];
              updateVideoOutput({
                resolution: { preset, ...res }
              });
            }}
          >
            <option value="720p">720p (1280x720)</option>
            <option value="1080p">1080p (1920x1080)</option>
            <option value="1440p">1440p (2560x1440)</option>
            <option value="4k">4K (3840x2160)</option>
            <option value="custom">{t('settings.custom', '커스텀')}</option>
          </select>
        </div>

        {videoSettings.resolution.preset === 'custom' && (
          <div className="form-row-2">
            <div className="form-group">
              <label>{t('settings.video.width', '너비')}</label>
              <input
                type="number"
                min={100}
                max={7680}
                step={2}
                value={videoSettings.resolution.width}
                onChange={(e) => updateVideoOutput({
                  resolution: { width: parseInt(e.target.value) || 1920 }
                })}
              />
            </div>
            <div className="form-group">
              <label>{t('settings.video.height', '높이')}</label>
              <input
                type="number"
                min={100}
                max={4320}
                step={2}
                value={videoSettings.resolution.height}
                onChange={(e) => updateVideoOutput({
                  resolution: { height: parseInt(e.target.value) || 1080 }
                })}
              />
            </div>
          </div>
        )}
      </div>

      <div className="settings-section">
        <h3>{t('settings.video.encoding', '인코딩')}</h3>

        <div className="form-group">
          <label>{t('settings.video.fps', '프레임레이트')}</label>
          <select
            value={videoSettings.encoding.fps}
            onChange={(e) => updateVideoOutput({
              encoding: { fps: parseInt(e.target.value) as 24 | 30 | 60 }
            })}
          >
            <option value={24}>24 fps (영화)</option>
            <option value={30}>30 fps (표준)</option>
            <option value={60}>60 fps (부드러움)</option>
          </select>
        </div>

        <div className="form-group">
          <label>{t('settings.video.gpuAcceleration', 'GPU 가속')}</label>
          <select
            value={videoSettings.encoding.gpuAcceleration || 'auto'}
            onChange={(e) => updateVideoOutput({
              encoding: { gpuAcceleration: e.target.value as GpuAcceleration }
            })}
          >
            <option value="auto">{t('settings.video.gpuAuto', '🔄 자동 (GPU 있으면 사용)')}</option>
            <option value="gpu">{t('settings.video.gpuForce', '⚡ GPU 강제 (NVENC)')}</option>
            <option value="cpu">{t('settings.video.cpuOnly', '💻 CPU만 사용 (libx264)')}</option>
          </select>
          <span className="form-hint">
            {t('settings.video.gpuHint', 'NVIDIA GPU가 있으면 인코딩 속도가 크게 향상됩니다')}
          </span>
        </div>
      </div>
    </div>
  );
};

// API 설정 탭
const ApiSettingsTab: React.FC = () => {
  const { t } = useTranslation();
  const { settings, updateSetting } = useSettings();
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [showElevenLabsKey, setShowElevenLabsKey] = useState(false);
  const [testingGemini, setTestingGemini] = useState(false);
  const [testingElevenLabs, setTestingElevenLabs] = useState(false);
  const [geminiResult, setGeminiResult] = useState<{ type: 'success' | 'error', message: string } | null>(null);
  const [elevenLabsResult, setElevenLabsResult] = useState<{ type: 'success' | 'error', message: string } | null>(null);

  // Gemini API 키 테스트
  const testGeminiApi = async () => {
    const apiKey = settings.api?.geminiApiKey;
    if (!apiKey) return;

    setTestingGemini(true);
    setGeminiResult(null);
    try {
      const isValid = await window.electronAPI?.validateApiKey?.('gemini', apiKey);
      if (isValid) {
        setGeminiResult({ type: 'success', message: '연결 성공' });
      } else {
        setGeminiResult({ type: 'error', message: '연결 실패' });
      }
    } catch (error: unknown) {
      const errorMsg = error instanceof Error ? error.message : '연결 실패';
      setGeminiResult({ type: 'error', message: errorMsg });
    }
    setTestingGemini(false);
  };

  // ElevenLabs API 키 테스트
  const testElevenLabsApi = async () => {
    setTestingElevenLabs(true);
    setElevenLabsResult(null);
    try {
      const result = await window.electronAPI?.testElevenLabs?.();
      if (result?.success) {
        setElevenLabsResult({ type: 'success', message: '연결 성공' });
      } else {
        setElevenLabsResult({ type: 'error', message: result?.message || '연결 실패' });
      }
    } catch (error: unknown) {
      const errorMsg = error instanceof Error ? error.message : '연결 실패';
      setElevenLabsResult({ type: 'error', message: errorMsg });
    }
    setTestingElevenLabs(false);
  };

  const geminiKey = settings.api?.geminiApiKey || '';
  const elevenLabsKey = settings.api?.elevenLabsApiKey || '';

  return (
    <div className="api-settings-container">
      {/* Gemini API 카드 */}
      <div className="api-card">
        <div className="api-card-header">
          <div className="api-card-icon gemini">
            <Image size={20} />
          </div>
          <div className="api-card-title">
            <h3>Gemini API</h3>
            <span className="api-card-subtitle">이미지 생성</span>
          </div>
          <div className={`api-status ${geminiKey ? 'configured' : 'not-configured'}`}>
            {geminiKey ? '설정됨' : '미설정'}
          </div>
        </div>

        <div className="api-card-body">
          <div className="api-input-group">
            <label>API 키</label>
            <div className="api-input-row">
              <input
                type={showGeminiKey ? 'text' : 'password'}
                value={geminiKey}
                onChange={(e) => updateSetting('api.geminiApiKey', e.target.value)}
                placeholder="AIzaSy..."
                className="api-input"
              />
              <button
                className="api-btn icon"
                onClick={() => setShowGeminiKey(!showGeminiKey)}
                title={showGeminiKey ? '숨기기' : '보기'}
              >
                {showGeminiKey ? '🙈' : '👁️'}
              </button>
              <button
                className={`api-btn test ${testingGemini ? 'loading' : ''} ${geminiResult?.type || ''}`}
                onClick={testGeminiApi}
                disabled={testingGemini || !geminiKey}
              >
                {testingGemini ? '...' : geminiResult ? (geminiResult.type === 'success' ? '✓' : '✗') : '테스트'}
              </button>
            </div>
            {geminiResult && (
              <div className={`api-result ${geminiResult.type}`}>
                {geminiResult.message}
              </div>
            )}
          </div>

          {/* 이미지 생성 모델 선택 */}
          <div className="api-input-group" style={{ marginTop: '12px' }}>
            <label>이미지 생성 모델</label>
            <select
              value={settings.api?.imageModel || ''}
              onChange={(e) => updateSetting('api.imageModel', e.target.value)}
              className="api-input"
              style={{ padding: '8px 12px' }}
            >
              <option value="gemini-3-pro-image-preview">Nano Banana Pro (고품질 4K, 권장)</option>
              <option value="gemini-2.5-flash-image">Nano Banana (빠른 생성)</option>
            </select>
          </div>

          <a
            href="https://aistudio.google.com/app/apikey"
            target="_blank"
            rel="noopener noreferrer"
            className="api-link"
          >
            <Key size={14} />
            API 키 발급받기 →
          </a>
        </div>
      </div>

      {/* ElevenLabs API 카드 */}
      <div className="api-card">
        <div className="api-card-header">
          <div className="api-card-icon elevenlabs">
            <Volume2 size={20} />
          </div>
          <div className="api-card-title">
            <h3>ElevenLabs API</h3>
            <span className="api-card-subtitle">음성 합성 (TTS)</span>
          </div>
          <div className={`api-status ${elevenLabsKey ? 'configured' : 'not-configured'}`}>
            {elevenLabsKey ? '설정됨' : '미설정'}
          </div>
        </div>

        <div className="api-card-body">
          <div className="api-input-group">
            <label>API 키</label>
            <div className="api-input-row">
              <input
                type={showElevenLabsKey ? 'text' : 'password'}
                value={elevenLabsKey}
                onChange={(e) => updateSetting('api.elevenLabsApiKey', e.target.value)}
                placeholder="sk_..."
                className="api-input"
              />
              <button
                className="api-btn icon"
                onClick={() => setShowElevenLabsKey(!showElevenLabsKey)}
                title={showElevenLabsKey ? '숨기기' : '보기'}
              >
                {showElevenLabsKey ? '🙈' : '👁️'}
              </button>
              <button
                className={`api-btn test ${testingElevenLabs ? 'loading' : ''} ${elevenLabsResult?.type || ''}`}
                onClick={testElevenLabsApi}
                disabled={testingElevenLabs || !elevenLabsKey}
              >
                {testingElevenLabs ? '...' : elevenLabsResult ? (elevenLabsResult.type === 'success' ? '✓' : '✗') : '테스트'}
              </button>
            </div>
            {elevenLabsResult && (
              <div className={`api-result ${elevenLabsResult.type}`}>
                {elevenLabsResult.message}
              </div>
            )}
          </div>

          <a
            href="https://elevenlabs.io/app/settings/api-keys"
            target="_blank"
            rel="noopener noreferrer"
            className="api-link"
          >
            <Key size={14} />
            API 키 발급받기 →
          </a>
        </div>
      </div>

    </div>
  );
};

/**
 * 스타일 관리 탭 (Phase 6: StyleManager 컴포넌트 사용)
 */
const StyleManagementTab: React.FC = () => {
  return (
    <div className="settings-tab-content">
      <StyleManager />
    </div>
  );
};

/**
 * 제작 설정 탭 (SettingsPanel2에서 이관)
 */
const ProductionSettingsTab: React.FC = () => {
  const { t } = useTranslation();
  const {
    production,
    setTargetSceneCount,
    setTargetDuration,
    setSubtitlesPerScene,
    setScriptMode,
    setSceneMode,
    setEnableAudio,
    setEnableSubtitle
  } = useProductionSettings();

  return (
    <div className="settings-tab-content">
      {/* 씬 생성 모드 */}
      <div className="settings-section">
        <h3>
          <span className="section-icon">🎬</span>
          {t('settings.production.sceneMode', '씬 생성 모드')}
        </h3>

        <div className="form-group">
          <label>{t('settings.production.sceneModeSelect', '씬 분할 방식')}</label>
          <select
            value={production.sceneMode || 'auto'}
            onChange={(e) => setSceneMode(e.target.value as 'auto' | 'fixed')}
          >
            <option value="auto">🤖 자동 (AI가 문맥별로 그룹화)</option>
            <option value="fixed">📝 고정 (1문장 = 1씬 = 1이미지)</option>
          </select>
          <span className="form-hint">
            {production.sceneMode === 'fixed'
              ? t('settings.production.sceneModeFixedHint', '각 문장마다 개별 씬과 이미지가 생성됩니다. 세밀한 제어에 적합.')
              : t('settings.production.sceneModeAutoHint', 'AI가 문맥을 분석하여 연관된 문장들을 하나의 씬으로 그룹화합니다.')}
          </span>
        </div>
      </div>

      {/* 영상 길이 설정 */}
      <div className="settings-section">
        <h3>
          <span className="section-icon">⏱️</span>
          {t('settings.production.duration', '영상 길이')}
        </h3>

        <div className="form-row-2">
          <div className="form-group">
            <label>{t('settings.production.targetScenes', '목표 씬 수')}</label>
            <input
              type="number"
              min={0}
              max={200}
              value={production.targetSceneCount || ''}
              onChange={(e) => setTargetSceneCount(parseInt(e.target.value) || 0)}
              placeholder={t('settings.production.auto', '자동')}
              disabled={production.sceneMode === 'fixed'}
            />
            <span className="form-hint">
              {production.sceneMode === 'fixed'
                ? t('settings.production.targetScenesFixedHint', '고정 모드에서는 문장 수에 따라 자동 결정')
                : t('settings.production.targetScenesHint', '0 = 자동 결정')}
            </span>
          </div>
          <div className="form-group">
            <label>{t('settings.production.targetDuration', '목표 시간 (분)')}</label>
            <input
              type="number"
              min={0}
              max={60}
              value={production.targetDuration ? production.targetDuration / 60 : ''}
              onChange={(e) => setTargetDuration((parseInt(e.target.value) || 0) * 60)}
              placeholder={t('settings.production.auto', '자동')}
            />
            <span className="form-hint">{t('settings.production.targetDurationHint', '0 = 자동 결정')}</span>
          </div>
        </div>
      </div>

      {/* 자막 설정 */}
      <div className="settings-section">
        <h3>
          <span className="section-icon">📝</span>
          {t('settings.production.subtitles', '자막 설정')}
        </h3>

        <div className="form-group">
          <label>{t('settings.production.subtitlesPerScene', '씬당 자막 수')}</label>
          {production.sceneMode === 'fixed' ? (
            <>
              <input
                type="text"
                value="1개 (고정)"
                disabled
                className="input-disabled"
              />
              <span className="form-hint">
                {t('settings.production.subtitlesFixedHint', '고정 모드에서는 씬당 1개의 자막(문장)이 할당됩니다.')}
              </span>
            </>
          ) : (
            <select
              value={production.subtitlesPerScene}
              onChange={(e) => setSubtitlesPerScene(e.target.value)}
            >
              <option value="1-3">1-3개 (짧은 씬)</option>
              <option value="2-4">2-4개 (기본)</option>
              <option value="3-6">3-6개 (중간)</option>
              <option value="3-8">3-8개 (상세)</option>
              <option value="5-10">5-10개 (긴 씬)</option>
              <option value="8-15">8-15개 (매우 긴 씬)</option>
            </select>
          )}
        </div>

        <div className="toggle-row">
          <span>{t('settings.production.enableSubtitle', '자막 표시')}</span>
          <label className="toggle-switch">
            <input
              type="checkbox"
              checked={production.enableSubtitle}
              onChange={(e) => setEnableSubtitle(e.target.checked)}
            />
            <span className="toggle-slider"></span>
          </label>
        </div>
      </div>

      {/* 대본 처리 설정 */}
      <div className="settings-section">
        <h3>
          <span className="section-icon">📄</span>
          {t('settings.production.script', '대본 처리')}
        </h3>

        <div className="form-group">
          <label>{t('settings.production.scriptMode', '대본 모드')}</label>
          <select
            value={production.scriptMode}
            onChange={(e) => setScriptMode(e.target.value as 'preserve' | 'rewrite' | 'expand')}
          >
            <option value="preserve">{t('settings.production.preserve', '원본 유지')}</option>
            <option value="rewrite">{t('settings.production.rewrite', '다시 작성')}</option>
            <option value="expand">{t('settings.production.expand', '확장')}</option>
          </select>
          <span className="form-hint">
            {production.scriptMode === 'preserve' && t('settings.production.preserveHint', '입력된 대본을 그대로 사용합니다.')}
            {production.scriptMode === 'rewrite' && t('settings.production.rewriteHint', 'AI가 대본을 다시 작성합니다.')}
            {production.scriptMode === 'expand' && t('settings.production.expandHint', 'AI가 대본을 확장합니다.')}
          </span>
        </div>
      </div>

      {/* 오디오 설정 */}
      <div className="settings-section">
        <h3>
          <span className="section-icon">🔊</span>
          {t('settings.production.audio', '오디오')}
        </h3>

        <div className="toggle-row">
          <span>{t('settings.production.enableAudio', 'TTS 음성 사용')}</span>
          <label className="toggle-switch">
            <input
              type="checkbox"
              checked={production.enableAudio}
              onChange={(e) => setEnableAudio(e.target.checked)}
            />
            <span className="toggle-slider"></span>
          </label>
        </div>
      </div>
    </div>
  );
};

export default SettingsPanel;
