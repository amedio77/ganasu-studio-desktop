/**
 * SceneEditor - 씬 편집 패널
 *
 * 씬의 이미지, 프롬프트, 자막, 효과 설정 편집
 */

import { useState, useEffect } from 'react';
import {
  X, Loader2, ImageIcon, Edit3, MessageSquare, Volume2,
  RefreshCw, Trash2, ChevronDown, ChevronUp, Move, Play, Sparkles
} from 'lucide-react';
import { Scene, Subtitle, MotionType, TransitionType, MOTION_OPTIONS, TRANSITION_OPTIONS, MOTION_DEFAULTS } from '../types';

export interface SceneEditorProps {
  scene: Scene;
  sceneIndex: number;
  onClose: () => void;
  onUpdateScene: (sceneId: string, updates: Partial<Scene>) => void;
  onUpdateSubtitle: (sceneId: string, subtitleIndex: number, updates: Partial<Subtitle>) => void;
  onRegenerateImage: (sceneId: string) => void;
  onRegenerateTTS: (sceneId: string, subtitleIndex: number) => void;
  onRegenerateVisualPrompt?: (sceneId: string) => void;  // 자막 기반 visualPrompt 재생성
  onDeleteScene: (sceneId: string) => void;
  onPlayAudio: (audioUrl: string) => void;
  isProcessing: boolean;
  onOpenLightbox?: () => void;
}

export const SceneEditor: React.FC<SceneEditorProps> = ({
  scene,
  sceneIndex,
  onClose,
  onUpdateScene,
  onUpdateSubtitle,
  onRegenerateImage,
  onRegenerateTTS,
  onRegenerateVisualPrompt,
  onDeleteScene,
  onPlayAudio,
  isProcessing,
  onOpenLightbox
}) => {
  const [isEditingPrompt, setIsEditingPrompt] = useState(false);
  const [editedPrompt, setEditedPrompt] = useState(scene.visualPrompt);
  const [expandedSubtitles, setExpandedSubtitles] = useState<Set<number>>(new Set([0]));

  // 프롬프트 변경 시 동기화
  useEffect(() => {
    setEditedPrompt(scene.visualPrompt);
  }, [scene.visualPrompt]);

  const toggleSubtitle = (index: number) => {
    setExpandedSubtitles(prev => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  };

  const handleSavePrompt = () => {
    onUpdateScene(scene.id, { visualPrompt: editedPrompt });
    setIsEditingPrompt(false);
  };

  const handleSubtitleTextChange = (index: number, text: string) => {
    onUpdateSubtitle(scene.id, index, { text });
  };

  return (
    <div className="scene-editor-panel">
      {/* 헤더 */}
      <div className="editor-header">
        <div className="editor-title">
          <span className="editor-scene-number">씬 {sceneIndex + 1}</span>
          <span className={`editor-status ${scene.status}`}>
            {scene.status === 'completed' ? '완료' :
             scene.status === 'generating' ? '생성 중' :
             scene.status === 'error' ? '오류' : '대기'}
          </span>
        </div>
        <button className="btn-icon" onClick={onClose}>
          <X size={18} />
        </button>
      </div>

      {/* 콘텐츠 */}
      <div className="editor-content">
        {/* 이미지 프리뷰 */}
        <div className="editor-section">
          <div className="editor-section-header">
            <h3><ImageIcon size={14} /> 이미지</h3>
            <button
              className="btn btn-sm btn-ghost"
              onClick={() => onRegenerateImage(scene.id)}
              disabled={isProcessing || scene.status === 'generating'}
            >
              <RefreshCw size={12} /> 재생성
            </button>
          </div>
          <div className="editor-image-preview">
            {scene.imageUrl ? (
              <img
                src={scene.imageUrl}
                alt={`Scene ${sceneIndex + 1}`}
                onClick={onOpenLightbox}
                title="클릭하여 확대 보기"
                style={{ cursor: onOpenLightbox ? 'zoom-in' : 'default' }}
              />
            ) : scene.status === 'generating' ? (
              <div className="editor-image-placeholder generating">
                <Loader2 className="spin" size={32} />
                <span>생성 중...</span>
              </div>
            ) : (
              <div className="editor-image-placeholder">
                <ImageIcon size={32} />
                <span>이미지 없음</span>
              </div>
            )}
          </div>
        </div>

        {/* 비주얼 프롬프트 */}
        <div className="editor-section">
          <div className="editor-section-header">
            <h3><Edit3 size={14} /> 비주얼 프롬프트</h3>
            <div style={{ display: 'flex', gap: '4px' }}>
              {!isEditingPrompt && onRegenerateVisualPrompt && (
                <button
                  className="btn btn-sm btn-ghost"
                  onClick={() => onRegenerateVisualPrompt(scene.id)}
                  disabled={isProcessing || scene.subtitles.length === 0}
                  title="자막 내용을 기반으로 프롬프트 재생성"
                >
                  <RefreshCw size={12} /> 자막 동기화
                </button>
              )}
              {!isEditingPrompt && (
                <button
                  className="btn btn-sm btn-ghost"
                  onClick={() => setIsEditingPrompt(true)}
                >
                  <Edit3 size={12} /> 수정
                </button>
              )}
            </div>
          </div>
          {isEditingPrompt ? (
            <div className="editor-prompt-edit">
              <textarea
                value={editedPrompt}
                onChange={(e) => setEditedPrompt(e.target.value)}
                placeholder="이미지 생성에 사용될 프롬프트..."
              />
              <div className="editor-prompt-actions">
                <button
                  className="btn btn-sm btn-ghost"
                  onClick={() => {
                    setEditedPrompt(scene.visualPrompt);
                    setIsEditingPrompt(false);
                  }}
                >
                  취소
                </button>
                <button
                  className="btn btn-sm btn-primary"
                  onClick={handleSavePrompt}
                >
                  저장
                </button>
              </div>
            </div>
          ) : (
            <p className="editor-prompt-text">{scene.visualPrompt}</p>
          )}
        </div>

        {/* 자막 목록 */}
        <div className="editor-section">
          <div className="editor-section-header">
            <h3><MessageSquare size={14} /> 자막 ({scene.subtitles.length})</h3>
          </div>
          <div className="editor-subtitles">
            {scene.subtitles.map((subtitle, idx) => (
              <div
                key={idx}
                className={`editor-subtitle-item ${expandedSubtitles.has(idx) ? 'expanded' : ''}`}
              >
                <div
                  className="subtitle-header"
                  onClick={() => toggleSubtitle(idx)}
                >
                  <div className="subtitle-index">{idx + 1}</div>
                  <div className="subtitle-preview">
                    {subtitle.text.substring(0, 40)}
                    {subtitle.text.length > 40 ? '...' : ''}
                  </div>
                  <div className="subtitle-meta">
                    {subtitle.audioUrl && (
                      <span className="subtitle-audio-badge">
                        <Volume2 size={10} />
                      </span>
                    )}
                    {subtitle.duration && (
                      <span className="subtitle-duration">{subtitle.duration.toFixed(1)}s</span>
                    )}
                    {expandedSubtitles.has(idx) ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  </div>
                </div>

                {expandedSubtitles.has(idx) && (
                  <div className="subtitle-content">
                    <textarea
                      value={subtitle.text}
                      onChange={(e) => handleSubtitleTextChange(idx, e.target.value)}
                      placeholder="자막 텍스트..."
                    />
                    <div className="subtitle-actions">
                      {subtitle.audioUrl && (
                        <button
                          className="btn btn-sm btn-ghost"
                          onClick={() => onPlayAudio(subtitle.audioUrl!)}
                        >
                          <Play size={12} /> 재생
                        </button>
                      )}
                      <button
                        className="btn btn-sm btn-ghost"
                        onClick={() => onRegenerateTTS(scene.id, idx)}
                        disabled={isProcessing}
                      >
                        <RefreshCw size={12} /> TTS {subtitle.audioUrl ? '재생성' : '생성'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* 효과 설정 */}
        <div className="editor-section">
          <div className="editor-section-header">
            <h3><Move size={14} /> 효과</h3>
          </div>
          <div className="editor-effects">
            <div className="effect-group">
              <label>모션</label>
              <div className="effect-control-row">
                <select
                  value={scene.motionType}
                  onChange={(e) => {
                    const newMotion = e.target.value as MotionType;
                    const defaults = MOTION_DEFAULTS[newMotion];
                    // 모션 변경 시 해당 모션의 기본값으로 초기화
                    onUpdateScene(scene.id, {
                      motionType: newMotion,
                      motionIntensity: defaults.intensity,
                      motionFrequency: defaults.frequency
                    });
                  }}
                >
                  {MOTION_OPTIONS.map(opt => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
                {/* AI 모션 복원 버튼 */}
                {scene.aiMotionType && scene.motionType !== scene.aiMotionType && (
                  <button
                    className="btn-icon xs ai-restore"
                    title={`AI 추천 모션으로 복원 (${scene.aiMotionType})`}
                    onClick={() => {
                      const defaults = MOTION_DEFAULTS[scene.aiMotionType!];
                      onUpdateScene(scene.id, {
                        motionType: scene.aiMotionType,
                        motionIntensity: defaults.intensity,
                        motionFrequency: defaults.frequency
                      });
                    }}
                  >
                    <Sparkles size={12} />
                  </button>
                )}
              </div>
            </div>
            <div className="effect-group">
              <label>전환</label>
              <div className="effect-control-row">
                <select
                  value={scene.transitionType || 'cut'}
                  onChange={(e) => onUpdateScene(scene.id, { transitionType: e.target.value as TransitionType })}
                >
                  {TRANSITION_OPTIONS.map(opt => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
                {/* AI 전환 복원 버튼 */}
                {scene.aiTransitionType && scene.transitionType !== scene.aiTransitionType && (
                  <button
                    className="btn-icon xs ai-restore"
                    title={`AI 추천 전환으로 복원 (${scene.aiTransitionType})`}
                    onClick={() => onUpdateScene(scene.id, { transitionType: scene.aiTransitionType })}
                  >
                    <Sparkles size={12} />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* 모션 강도/주파수 조절 */}
          {(() => {
            const motionDefaults = MOTION_DEFAULTS[scene.motionType];
            const showControls = motionDefaults.hasIntensity || motionDefaults.hasFrequency;

            if (!showControls) return null;

            return (
              <div className="editor-motion-params">
                {motionDefaults.hasIntensity && (
                  <div className="motion-param-group">
                    <div className="motion-param-header">
                      <label>강도</label>
                      <span className="motion-param-value">
                        {(scene.motionIntensity ?? motionDefaults.intensity).toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={motionDefaults.intensityRange.min}
                      max={motionDefaults.intensityRange.max}
                      step={motionDefaults.intensityRange.step}
                      value={scene.motionIntensity ?? motionDefaults.intensity}
                      onChange={(e) => onUpdateScene(scene.id, { motionIntensity: parseFloat(e.target.value) })}
                      className="motion-slider"
                    />
                    <div className="motion-param-labels">
                      <span>약함</span>
                      <span>강함</span>
                    </div>
                  </div>
                )}
                {motionDefaults.hasFrequency && (
                  <div className="motion-param-group">
                    <div className="motion-param-header">
                      <label>속도</label>
                      <span className="motion-param-value">
                        {(scene.motionFrequency ?? motionDefaults.frequency).toFixed(1)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={motionDefaults.frequencyRange.min}
                      max={motionDefaults.frequencyRange.max}
                      step={motionDefaults.frequencyRange.step}
                      value={scene.motionFrequency ?? motionDefaults.frequency}
                      onChange={(e) => onUpdateScene(scene.id, { motionFrequency: parseFloat(e.target.value) })}
                      className="motion-slider"
                    />
                    <div className="motion-param-labels">
                      <span>느림</span>
                      <span>빠름</span>
                    </div>
                  </div>
                )}
                <button
                  className="btn btn-sm btn-ghost reset-motion-btn"
                  onClick={() => onUpdateScene(scene.id, {
                    motionIntensity: motionDefaults.intensity,
                    motionFrequency: motionDefaults.frequency
                  })}
                >
                  <RefreshCw size={12} /> 기본값
                </button>
              </div>
            );
          })()}
        </div>

        {/* 씬 삭제 */}
        <div className="editor-section editor-danger-zone">
          <button
            className="btn btn-danger full-width"
            onClick={() => {
              if (confirm('이 씬을 삭제하시겠습니까?')) {
                onDeleteScene(scene.id);
                onClose();
              }
            }}
          >
            <Trash2 size={14} /> 씬 삭제
          </button>
        </div>
      </div>
    </div>
  );
};

export default SceneEditor;
