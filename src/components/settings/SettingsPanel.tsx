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
  Settings, X, ChevronLeft, ChevronRight,
  Monitor, Image, FileText, Volume2, Film,
  User, Save, RotateCcw, Download, Upload, Key
} from 'lucide-react';
import {
  useSettings,
  useSettingsProfiles,
  useAudioSettings,
  useVideoOutputSettings
} from '../../contexts/SettingsContext';
import type {
  TTSProvider,
  VideoCodec,
  EncodingPreset,
  SubtitleAnimation
} from '../../types/settings';
import ContentTypeSelector from './ContentTypeSelector';
import ImageSettingsPanel from './ImageSettingsPanel';
import { ScriptAnalysisPanel } from './ScriptAnalysisPanel';
import { ProfileManager } from './ProfileManager';

// 설정 탭 정의
type SettingsTab = 'content' | 'image' | 'script' | 'audio' | 'video' | 'api';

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
    { id: 'script', icon: <FileText size={18} />, label: t('settings.tabs.script', '대본') },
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

            {activeTab === 'script' && (
              <ScriptAnalysisPanel expanded={true} />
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
 * 오디오 설정 탭
 */
const AudioSettingsTab: React.FC = () => {
  const { t } = useTranslation();
  const { audio: audioSettings, updateAudio } = useAudioSettings();

  return (
    <div className="settings-tab-content">
      <div className="settings-section">
        <h3>{t('settings.audio.tts', 'TTS 설정')}</h3>

        <div className="form-group">
          <label>{t('settings.audio.provider', 'TTS 제공자')}</label>
          <select
            value={audioSettings.tts.provider}
            onChange={(e) => updateAudio({ tts: { provider: e.target.value as TTSProvider } })}
          >
            <option value="elevenlabs">ElevenLabs</option>
            <option value="google">Google Cloud TTS</option>
            <option value="azure">Azure TTS</option>
          </select>
        </div>

        <div className="form-group">
          <label>{t('settings.audio.voiceId', '음성 ID')}</label>
          <input
            type="text"
            value={audioSettings.tts.voiceId}
            onChange={(e) => updateAudio({ tts: { voiceId: e.target.value } })}
            placeholder="음성 ID..."
          />
        </div>

        <div className="slider-row">
          <label>
            {t('settings.audio.stability', '안정성')}
            <span className="slider-value">{Math.round(audioSettings.tts.stability * 100)}%</span>
          </label>
          <input
            type="range"
            min={0}
            max={100}
            value={audioSettings.tts.stability * 100}
            onChange={(e) => updateAudio({ tts: { stability: parseInt(e.target.value) / 100 } })}
          />
        </div>

        <div className="slider-row">
          <label>
            {t('settings.audio.similarity', '유사성')}
            <span className="slider-value">{Math.round(audioSettings.tts.similarity * 100)}%</span>
          </label>
          <input
            type="range"
            min={0}
            max={100}
            value={audioSettings.tts.similarity * 100}
            onChange={(e) => updateAudio({ tts: { similarity: parseInt(e.target.value) / 100 } })}
          />
        </div>

        <div className="slider-row">
          <label>
            {t('settings.audio.speed', '속도')}
            <span className="slider-value">{audioSettings.tts.speed.toFixed(1)}x</span>
          </label>
          <input
            type="range"
            min={50}
            max={200}
            value={audioSettings.tts.speed * 100}
            onChange={(e) => updateAudio({ tts: { speed: parseInt(e.target.value) / 100 } })}
          />
        </div>
      </div>

      <div className="settings-section">
        <h3>{t('settings.audio.processing', '오디오 처리')}</h3>

        <div className="toggle-row">
          <label>{t('settings.audio.normalizeVolume', '볼륨 정규화')}</label>
          <label className="toggle-switch">
            <input
              type="checkbox"
              checked={audioSettings.processing.normalizeVolume}
              onChange={(e) => updateAudio({
                processing: { normalizeVolume: e.target.checked }
              })}
            />
            <span className="toggle-slider"></span>
          </label>
        </div>

        {audioSettings.processing.normalizeVolume && (
          <div className="form-group">
            <label>{t('settings.audio.targetLoudness', '목표 라우드니스 (LUFS)')}</label>
            <input
              type="number"
              min={-30}
              max={0}
              value={audioSettings.processing.targetLoudness}
              onChange={(e) => updateAudio({
                processing: { targetLoudness: parseInt(e.target.value) || -14 }
              })}
            />
          </div>
        )}

        <div className="toggle-row">
          <label>{t('settings.audio.removeSilence', '무음 제거')}</label>
          <label className="toggle-switch">
            <input
              type="checkbox"
              checked={audioSettings.processing.removeSilence}
              onChange={(e) => updateAudio({
                processing: { removeSilence: e.target.checked }
              })}
            />
            <span className="toggle-slider"></span>
          </label>
        </div>

        <div className="form-group">
          <label>{t('settings.audio.addPadding', '오디오 패딩 (ms)')}</label>
          <input
            type="number"
            min={0}
            max={2000}
            step={50}
            value={audioSettings.processing.addPadding}
            onChange={(e) => updateAudio({
              processing: { addPadding: parseInt(e.target.value) || 0 }
            })}
          />
        </div>
      </div>

      <div className="settings-section">
        <h3>{t('settings.audio.mixing', '배경음악')}</h3>

        <div className="toggle-row">
          <label>{t('settings.audio.bgMusicEnabled', '배경음악 사용')}</label>
          <label className="toggle-switch">
            <input
              type="checkbox"
              checked={audioSettings.mixing.bgMusicEnabled}
              onChange={(e) => updateAudio({
                mixing: { bgMusicEnabled: e.target.checked }
              })}
            />
            <span className="toggle-slider"></span>
          </label>
        </div>

        {audioSettings.mixing.bgMusicEnabled && (
          <>
            <div className="slider-row">
              <label>
                {t('settings.audio.bgMusicVolume', '배경음악 볼륨')}
                <span className="slider-value">
                  {Math.round(audioSettings.mixing.bgMusicVolume * 100)}%
                </span>
              </label>
              <input
                type="range"
                min={0}
                max={100}
                value={audioSettings.mixing.bgMusicVolume * 100}
                onChange={(e) => updateAudio({
                  mixing: { bgMusicVolume: parseInt(e.target.value) / 100 }
                })}
              />
            </div>

            <div className="toggle-row">
              <label>{t('settings.audio.ducking', '덕킹 (음성 시 볼륨 낮춤)')}</label>
              <label className="toggle-switch">
                <input
                  type="checkbox"
                  checked={audioSettings.mixing.ducking}
                  onChange={(e) => updateAudio({
                    mixing: { ducking: e.target.checked }
                  })}
                />
                <span className="toggle-slider"></span>
              </label>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

/**
 * 비디오 출력 설정 탭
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
          <label>{t('settings.video.codec', '코덱')}</label>
          <select
            value={videoSettings.encoding.codec}
            onChange={(e) => updateVideoOutput({
              encoding: { codec: e.target.value as VideoCodec }
            })}
          >
            <option value="h264">H.264 (호환성 최고)</option>
            <option value="h265">H.265/HEVC (효율적)</option>
            <option value="vp9">VP9 (웹 최적화)</option>
            <option value="av1">AV1 (최신)</option>
          </select>
        </div>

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

        <div className="slider-row">
          <label>
            {t('settings.video.quality', '품질 (CRF)')}
            <span className="slider-value">{videoSettings.encoding.crf}</span>
          </label>
          <input
            type="range"
            min={0}
            max={51}
            value={videoSettings.encoding.crf}
            onChange={(e) => updateVideoOutput({
              encoding: { crf: parseInt(e.target.value) }
            })}
          />
          <span className="slider-hint">낮을수록 고품질</span>
        </div>

        <div className="form-group">
          <label>{t('settings.video.preset', '인코딩 속도')}</label>
          <select
            value={videoSettings.encoding.preset}
            onChange={(e) => updateVideoOutput({
              encoding: { preset: e.target.value as EncodingPreset }
            })}
          >
            <option value="ultrafast">{t('settings.video.ultrafast', '초고속')}</option>
            <option value="fast">{t('settings.video.fast', '빠름')}</option>
            <option value="medium">{t('settings.video.medium', '보통')}</option>
            <option value="slow">{t('settings.video.slow', '느림')}</option>
            <option value="veryslow">{t('settings.video.veryslow', '매우 느림')}</option>
          </select>
        </div>
      </div>

      <div className="settings-section">
        <h3>{t('settings.video.subtitle', '자막')}</h3>

        <div className="toggle-row">
          <label>{t('settings.video.subtitleEnabled', '자막 사용')}</label>
          <label className="toggle-switch">
            <input
              type="checkbox"
              checked={videoSettings.subtitle.enabled}
              onChange={(e) => updateVideoOutput({
                subtitle: { enabled: e.target.checked }
              })}
            />
            <span className="toggle-slider"></span>
          </label>
        </div>

        {videoSettings.subtitle.enabled && (
          <>
            <div className="toggle-row">
              <label>{t('settings.video.burnIn', '자막 번인 (영상에 굽기)')}</label>
              <label className="toggle-switch">
                <input
                  type="checkbox"
                  checked={videoSettings.subtitle.burnIn}
                  onChange={(e) => updateVideoOutput({
                    subtitle: { burnIn: e.target.checked }
                  })}
                />
                <span className="toggle-slider"></span>
              </label>
            </div>

            <div className="form-row-2">
              <div className="form-group">
                <label>{t('settings.video.font', '글꼴')}</label>
                <input
                  type="text"
                  value={videoSettings.subtitle.font}
                  onChange={(e) => updateVideoOutput({
                    subtitle: { font: e.target.value }
                  })}
                />
              </div>
              <div className="form-group">
                <label>{t('settings.video.fontSize', '글꼴 크기')}</label>
                <input
                  type="number"
                  min={12}
                  max={200}
                  value={videoSettings.subtitle.fontSize}
                  onChange={(e) => updateVideoOutput({
                    subtitle: { fontSize: parseInt(e.target.value) || 48 }
                  })}
                />
              </div>
            </div>

            <div className="form-row-2">
              <div className="form-group">
                <label>{t('settings.video.fontColor', '글꼴 색상')}</label>
                <input
                  type="color"
                  value={videoSettings.subtitle.fontColor}
                  onChange={(e) => updateVideoOutput({
                    subtitle: { fontColor: e.target.value }
                  })}
                />
              </div>
              <div className="form-group">
                <label>{t('settings.video.outlineColor', '테두리 색상')}</label>
                <input
                  type="color"
                  value={videoSettings.subtitle.outlineColor}
                  onChange={(e) => updateVideoOutput({
                    subtitle: { outlineColor: e.target.value }
                  })}
                />
              </div>
            </div>

            <div className="form-group">
              <label>{t('settings.video.position', '위치')}</label>
              <select
                value={videoSettings.subtitle.position}
                onChange={(e) => updateVideoOutput({
                  subtitle: { position: e.target.value as 'top' | 'center' | 'bottom' }
                })}
              >
                <option value="top">{t('settings.video.posTop', '상단')}</option>
                <option value="center">{t('settings.video.posCenter', '중앙')}</option>
                <option value="bottom">{t('settings.video.posBottom', '하단')}</option>
              </select>
            </div>

            <div className="form-group">
              <label>{t('settings.video.animation', '애니메이션')}</label>
              <select
                value={videoSettings.subtitle.animation}
                onChange={(e) => updateVideoOutput({
                  subtitle: { animation: e.target.value as SubtitleAnimation }
                })}
              >
                <option value="none">{t('settings.video.animNone', '없음')}</option>
                <option value="fade">{t('settings.video.animFade', '페이드')}</option>
                <option value="slide">{t('settings.video.animSlide', '슬라이드')}</option>
                <option value="typewriter">{t('settings.video.animTypewriter', '타자기')}</option>
              </select>
            </div>
          </>
        )}
      </div>

      <div className="settings-section">
        <h3>{t('settings.video.effects', '효과')}</h3>

        <div className="form-row-2">
          <div className="form-group">
            <label>{t('settings.video.fadeIn', '페이드 인 (초)')}</label>
            <input
              type="number"
              min={0}
              max={5}
              step={0.1}
              value={videoSettings.effects.fadeIn}
              onChange={(e) => updateVideoOutput({
                effects: { fadeIn: parseFloat(e.target.value) || 0 }
              })}
            />
          </div>
          <div className="form-group">
            <label>{t('settings.video.fadeOut', '페이드 아웃 (초)')}</label>
            <input
              type="number"
              min={0}
              max={5}
              step={0.1}
              value={videoSettings.effects.fadeOut}
              onChange={(e) => updateVideoOutput({
                effects: { fadeOut: parseFloat(e.target.value) || 0 }
              })}
            />
          </div>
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
