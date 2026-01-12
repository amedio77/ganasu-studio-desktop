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
  User, Save, RotateCcw, Key
} from 'lucide-react';
import {
  useSettings,
  useSettingsProfiles,
  useAudioSettings,
  useVideoOutputSettings
} from '../../contexts/SettingsContext';
import type {
  GpuAcceleration
} from '../../types/settings';
import ContentTypeSelector from './ContentTypeSelector';
import ImageSettingsPanel from './ImageSettingsPanel';
import { ProfileManager } from './ProfileManager';

// 설정 탭 정의
type SettingsTab = 'content' | 'image' | 'audio' | 'video' | 'api';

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
    { id: 'image', icon: <Image size={18} />, label: t('settings.tabs.image', '이미지') },
    { id: 'audio', icon: <Volume2 size={18} />, label: t('settings.tabs.audio', '오디오') },
    { id: 'video', icon: <Film size={18} />, label: t('settings.tabs.video', '비디오') },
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

            {activeTab === 'image' && (
              <ImageSettingsPanel expanded={true} />
            )}

            {activeTab === 'audio' && (
              <AudioSettingsTab />
            )}

            {activeTab === 'video' && (
              <VideoSettingsTab />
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
 * 오디오 설정 탭 (간소화됨 - TTS 음성 설정만)
 */
const AudioSettingsTab: React.FC = () => {
  const { t } = useTranslation();
  const { audio: audioSettings, updateAudio } = useAudioSettings();

  return (
    <div className="settings-tab-content">
      <div className="settings-section">
        <h3>{t('settings.audio.tts', 'TTS 설정')}</h3>

        <div className="form-group">
          <label>{t('settings.audio.voiceId', '음성 ID')}</label>
          <input
            type="text"
            value={audioSettings.tts.voiceId}
            onChange={(e) => updateAudio({ tts: { voiceId: e.target.value } })}
            placeholder="음성 ID..."
          />
          <span className="form-hint">
            {t('settings.audio.voiceIdHint', 'ElevenLabs 대시보드에서 음성 ID를 확인하세요')}
          </span>
        </div>

        <div className="form-group">
          <label>{t('settings.audio.modelId', '모델 ID')}</label>
          <select
            value={audioSettings.tts.modelId}
            onChange={(e) => updateAudio({ tts: { modelId: e.target.value } })}
          >
            <option value="eleven_multilingual_v2">Multilingual v2 (권장)</option>
            <option value="eleven_turbo_v2_5">Turbo v2.5 (빠름)</option>
            <option value="eleven_turbo_v2">Turbo v2</option>
            <option value="eleven_monolingual_v1">Monolingual v1</option>
          </select>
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
  const [testResult, setTestResult] = useState<{ type: 'success' | 'error', message: string } | null>(null);

  // API 키 테스트
  const testGeminiApi = async () => {
    const apiKey = settings.api?.geminiApiKey;
    if (!apiKey) return;

    setTestingGemini(true);
    setTestResult(null);
    try {
      const isValid = await window.electronAPI?.validateApiKey?.('gemini', apiKey);
      if (isValid) {
        setTestResult({ type: 'success', message: t('settings.api.geminiSuccess', 'Gemini API 연결 성공!') });
      } else {
        setTestResult({ type: 'error', message: t('settings.api.geminiError', 'Gemini API 연결 실패') });
      }
    } catch (error: unknown) {
      const errorMsg = error instanceof Error ? error.message : t('settings.api.geminiError', 'Gemini API 연결 실패');
      setTestResult({ type: 'error', message: errorMsg });
    }
    setTestingGemini(false);
  };

  const testElevenLabsApi = async () => {
    setTestingElevenLabs(true);
    setTestResult(null);
    try {
      const result = await window.electronAPI?.testElevenLabs?.();
      if (result?.success) {
        setTestResult({ type: 'success', message: t('settings.api.elevenLabsSuccess', 'ElevenLabs API 연결 성공!') });
      } else {
        setTestResult({ type: 'error', message: result?.message || t('settings.api.elevenLabsError', 'ElevenLabs API 연결 실패') });
      }
    } catch (error: unknown) {
      const errorMsg = error instanceof Error ? error.message : t('settings.api.elevenLabsError', 'ElevenLabs API 연결 실패');
      setTestResult({ type: 'error', message: errorMsg });
    }
    setTestingElevenLabs(false);
  };

  return (
    <div className="settings-tab api-settings-tab">
      {testResult && (
        <div className={`api-test-result ${testResult.type}`}>
          {testResult.type === 'success' ? '✅' : '❌'} {testResult.message}
        </div>
      )}

      <div className="settings-section">
        <h3>
          <span className="section-icon">🤖</span>
          {t('settings.api.gemini', 'Gemini API')}
        </h3>
        <p className="section-description">
          {t('settings.api.geminiDesc', 'Google Gemini API를 사용하여 이미지를 생성합니다.')}
        </p>

        <div className="form-group api-key-group">
          <label>{t('settings.api.geminiKey', 'Gemini API 키')}</label>
          <div className="api-key-input">
            <input
              type={showGeminiKey ? 'text' : 'password'}
              value={settings.api?.geminiApiKey || ''}
              onChange={(e) => updateSetting('api.geminiApiKey', e.target.value)}
              placeholder="AIza..."
            />
            <button
              className="btn-icon"
              onClick={() => setShowGeminiKey(!showGeminiKey)}
              title={showGeminiKey ? t('settings.api.hide', '숨기기') : t('settings.api.show', '보기')}
            >
              {showGeminiKey ? '👁️' : '👁️‍🗨️'}
            </button>
            <button
              className="btn-secondary"
              onClick={testGeminiApi}
              disabled={testingGemini || !settings.api?.geminiApiKey}
            >
              {testingGemini ? '⏳' : '🔗'} {t('settings.api.test', '테스트')}
            </button>
          </div>
          <a
            href="https://aistudio.google.com/app/apikey"
            target="_blank"
            rel="noopener noreferrer"
            className="api-key-link"
          >
            🔑 {t('settings.api.getGeminiKey', 'Gemini API 키 발급받기')}
          </a>
        </div>
      </div>

      <div className="settings-section">
        <h3>
          <span className="section-icon">🎙️</span>
          {t('settings.api.elevenLabs', 'ElevenLabs API')}
        </h3>
        <p className="section-description">
          {t('settings.api.elevenLabsDesc', 'ElevenLabs API를 사용하여 고품질 음성을 생성합니다.')}
        </p>

        <div className="form-group api-key-group">
          <label>{t('settings.api.elevenLabsKey', 'ElevenLabs API 키')}</label>
          <div className="api-key-input">
            <input
              type={showElevenLabsKey ? 'text' : 'password'}
              value={settings.api?.elevenLabsApiKey || ''}
              onChange={(e) => updateSetting('api.elevenLabsApiKey', e.target.value)}
              placeholder="sk_..."
            />
            <button
              className="btn-icon"
              onClick={() => setShowElevenLabsKey(!showElevenLabsKey)}
              title={showElevenLabsKey ? t('settings.api.hide', '숨기기') : t('settings.api.show', '보기')}
            >
              {showElevenLabsKey ? '👁️' : '👁️‍🗨️'}
            </button>
            <button
              className="btn-secondary"
              onClick={testElevenLabsApi}
              disabled={testingElevenLabs || !settings.api?.elevenLabsApiKey}
            >
              {testingElevenLabs ? '⏳' : '🔗'} {t('settings.api.test', '테스트')}
            </button>
          </div>
          <a
            href="https://elevenlabs.io/app/settings/api-keys"
            target="_blank"
            rel="noopener noreferrer"
            className="api-key-link"
          >
            🔑 {t('settings.api.getElevenLabsKey', 'ElevenLabs API 키 발급받기')}
          </a>
        </div>

        <div className="form-group">
          <label>{t('settings.api.voice', '음성 선택')}</label>
          <select
            value={settings.audio?.tts?.voiceId || 'pNInz6obpgDQGcFmaJgB'}
            onChange={(e) => updateSetting('audio.tts.voiceId', e.target.value)}
          >
            <option value="pNInz6obpgDQGcFmaJgB">Adam (남성, 딥)</option>
            <option value="EXAVITQu4vr4xnSDxMaL">Bella (여성, 부드러운)</option>
            <option value="ErXwobaYiN019PkySvjV">Antoni (남성, 친근한)</option>
            <option value="MF3mGyEYCl7XYWbV9V6O">Elli (여성, 젊은)</option>
            <option value="TxGEqnHWrfWFTfGW9XjX">Josh (남성, 젊은)</option>
            <option value="VR6AewLTigWG4xSOukaG">Arnold (남성, 강한)</option>
            <option value="pMsXgVXv3BLzUgSXRplE">Serena (여성, 부드러운)</option>
            <option value="yoZ06aMxZJJ28mfd3POQ">Sam (남성, 내레이션)</option>
          </select>
        </div>
      </div>

      <div className="settings-section">
        <h3>
          <span className="section-icon">💡</span>
          {t('settings.api.tips', 'API 사용 팁')}
        </h3>
        <div className="api-tips">
          <div className="tip-card">
            <span className="tip-icon">🆓</span>
            <div className="tip-content">
              <strong>{t('settings.api.freeTierTitle', '무료 티어')}</strong>
              <p>{t('settings.api.freeTierDesc', 'Gemini와 ElevenLabs 모두 무료 티어를 제공합니다.')}</p>
            </div>
          </div>
          <div className="tip-card">
            <span className="tip-icon">🔒</span>
            <div className="tip-content">
              <strong>{t('settings.api.securityTitle', '보안')}</strong>
              <p>{t('settings.api.securityDesc', 'API 키는 로컬에 안전하게 저장됩니다.')}</p>
            </div>
          </div>
          <div className="tip-card">
            <span className="tip-icon">📊</span>
            <div className="tip-content">
              <strong>{t('settings.api.usageTitle', '사용량')}</strong>
              <p>{t('settings.api.usageDesc', '각 서비스 대시보드에서 사용량을 확인하세요.')}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SettingsPanel;
