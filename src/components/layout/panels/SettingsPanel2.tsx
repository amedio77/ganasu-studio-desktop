/**
 * Settings Panel Component (in sidebar)
 *
 * 고급 설정 패널
 * - 제작 설정
 * - API 설정
 * - 출력 설정
 */

import React from 'react';
import { X, Settings, Cpu, Headphones, Zap, Loader2, Image } from 'lucide-react';

interface SettingsPanel2Props {
  // 제작 설정
  targetSceneCount: number;
  onTargetSceneCountChange: (count: number) => void;
  targetDuration: number;
  onTargetDurationChange: (duration: number) => void;
  subtitlesPerScene: string;
  onSubtitlesPerSceneChange: (value: string) => void;

  // API 설정
  geminiApiKey: string;
  onGeminiApiKeyChange: (key: string) => void;
  elApiKey: string;
  onElApiKeyChange: (key: string) => void;
  voiceId: string;
  onVoiceIdChange: (id: string) => void;
  elStatus: 'idle' | 'loading' | 'ok' | 'fail';
  onCheckConnection: () => void;

  // 이미지 생성 모델
  imageModel: string;
  onImageModelChange: (model: string) => void;

  onClose: () => void;
}

// 음성 목록 (간소화)
const VOICE_OPTIONS = [
  { id: 'uyVNoMrnUku1dZyVEXwD', name: '김서연 (여성)' },
  { id: 'ZF6FPAbjXT4488VcRRnw', name: '이준혁 (남성)' },
  { id: 'pNInz6obpgDQGcFmaJgB', name: 'Adam (영어 남성)' },
  { id: '21m00Tcm4TlvDq8ikWAM', name: 'Rachel (영어 여성)' },
];

// 이미지 생성 모델 목록
const IMAGE_MODEL_OPTIONS = [
  { id: 'gemini-2.0-flash-exp', name: '나노바나나', description: '빠른 생성' },
  { id: 'gemini-2.0-flash-exp-image-generation', name: '나노바나나 프로', description: '고품질' },
];

export const SettingsPanel2: React.FC<SettingsPanel2Props> = ({
  targetSceneCount,
  onTargetSceneCountChange,
  targetDuration,
  onTargetDurationChange,
  subtitlesPerScene,
  onSubtitlesPerSceneChange,
  geminiApiKey,
  onGeminiApiKeyChange,
  elApiKey,
  onElApiKeyChange,
  voiceId,
  onVoiceIdChange,
  elStatus,
  onCheckConnection,
  imageModel,
  onImageModelChange,
  onClose
}) => {
  return (
    <div className="expand-panel">
      <div className="expand-panel-header">
        <div className="expand-panel-title">
          <Settings size={18} />
          <span>설정</span>
        </div>
        <button className="btn-icon sm" onClick={onClose}>
          <X size={16} />
        </button>
      </div>

      <div className="expand-panel-content">
        {/* 제작 설정 */}
        <div className="panel-section">
          <label className="section-label">제작 설정</label>
          <div className="settings-grid-v2">
            <div className="setting-item">
              <label>목표 씬 수</label>
              <input
                type="number"
                min="0"
                max="200"
                value={targetSceneCount || ''}
                onChange={(e) => onTargetSceneCountChange(parseInt(e.target.value) || 0)}
                placeholder="자동"
                className="input-sm"
              />
            </div>
            <div className="setting-item">
              <label>영상 길이(분)</label>
              <input
                type="number"
                min="0"
                max="60"
                value={targetDuration || ''}
                onChange={(e) => onTargetDurationChange(parseInt(e.target.value) || 0)}
                placeholder="자동"
                className="input-sm"
              />
            </div>
            <div className="setting-item">
              <label>씬당 자막</label>
              <select
                value={subtitlesPerScene}
                onChange={(e) => onSubtitlesPerSceneChange(e.target.value)}
                className="select-sm"
              >
                <option value="1-3">1-3개</option>
                <option value="2-4">2-4개</option>
                <option value="3-6">3-6개</option>
                <option value="3-8">3-8개</option>
                <option value="5-10">5-10개</option>
                <option value="8-15">8-15개</option>
              </select>
            </div>
          </div>
        </div>

        {/* API 설정 */}
        <div className="panel-section">
          <label className="section-label">API 연결</label>

          {/* Gemini API */}
          <div className="api-input-row">
            <div className="api-icon">
              <Cpu size={14} />
            </div>
            <input
              type="password"
              placeholder="Gemini API Key"
              value={geminiApiKey}
              onChange={(e) => onGeminiApiKeyChange(e.target.value)}
              className="input-sm flex-1"
            />
            {geminiApiKey && (
              <div className="api-status connected">
                <Zap size={12} />
              </div>
            )}
          </div>

          {/* 이미지 생성 모델 선택 */}
          <div className="setting-item" style={{ marginTop: '8px' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Image size={14} />
              이미지 모델
            </label>
            <select
              value={imageModel}
              onChange={(e) => onImageModelChange(e.target.value)}
              className="select-sm"
            >
              {IMAGE_MODEL_OPTIONS.map((model) => (
                <option key={model.id} value={model.id}>
                  {model.name} ({model.description})
                </option>
              ))}
            </select>
          </div>

          {/* ElevenLabs API */}
          <div className="api-input-row">
            <div className="api-icon">
              <Headphones size={14} />
            </div>
            <input
              type="password"
              placeholder="ElevenLabs API Key"
              value={elApiKey}
              onChange={(e) => onElApiKeyChange(e.target.value)}
              className="input-sm flex-1"
            />
            <button
              className="btn-icon sm"
              onClick={onCheckConnection}
              disabled={!elApiKey || elStatus === 'loading'}
            >
              {elStatus === 'loading' ? (
                <Loader2 size={12} className="spin" />
              ) : (
                <Zap size={12} className={elStatus === 'ok' ? 'status-ok' : ''} />
              )}
            </button>
          </div>

          {/* 음성 선택 */}
          <div className="setting-item">
            <label>음성 선택</label>
            <select
              value={voiceId}
              onChange={(e) => onVoiceIdChange(e.target.value)}
              className="select-sm"
            >
              {VOICE_OPTIONS.map((voice) => (
                <option key={voice.id} value={voice.id}>
                  {voice.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SettingsPanel2;
