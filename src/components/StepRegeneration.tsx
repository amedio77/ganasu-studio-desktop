/**
 * StepRegeneration Component
 *
 * 단계별 재생성 현황을 보여주고 재시도/선택 재생성 기능 제공
 */

import React from 'react';
import { Scene, RegenerationStats } from '../types';

interface StepRegenerationProps {
  scenes: Scene[];
  isProcessing: boolean;
  onRetryFailedImages: () => void;
  onRetryFailedTTS: () => void;
  onRegenerateAllImages: () => void;
  onRegenerateAllTTS: () => void;
  onRegenerateSelectedImages: () => void;
  onRegenerateSelectedTTS: () => void;
}

// 재생성 통계 계산
export const calculateRegenerationStats = (scenes: Scene[]): RegenerationStats => {
  const selectedScenes = scenes.filter(s => s.selected);

  // 이미지 통계
  const imageCompleted = selectedScenes.filter(s => s.status === 'completed' && s.imageUrl).length;
  const imageFailed = selectedScenes.filter(s => s.status === 'error').length;
  const imagePending = selectedScenes.filter(s => s.status === 'pending' || s.status === 'generating').length;

  // TTS 통계
  let ttsCompleted = 0;
  let ttsFailed = 0;
  let ttsPending = 0;

  selectedScenes.forEach(scene => {
    scene.subtitles.forEach(sub => {
      if (sub.audioUrl && sub.audioStatus !== 'error') {
        ttsCompleted++;
      } else if (sub.audioStatus === 'error') {
        ttsFailed++;
      } else {
        ttsPending++;
      }
    });
  });

  return {
    images: {
      completed: imageCompleted,
      failed: imageFailed,
      pending: imagePending,
      total: selectedScenes.length
    },
    tts: {
      completed: ttsCompleted,
      failed: ttsFailed,
      pending: ttsPending,
      total: ttsCompleted + ttsFailed + ttsPending
    }
  };
};

const StepRegeneration: React.FC<StepRegenerationProps> = ({
  scenes,
  isProcessing,
  onRetryFailedImages,
  onRetryFailedTTS,
  onRegenerateAllImages,
  onRegenerateAllTTS,
  onRegenerateSelectedImages,
  onRegenerateSelectedTTS
}) => {
  const stats = calculateRegenerationStats(scenes);
  const selectedCount = scenes.filter(s => s.selected).length;

  // 실패 항목 있는지 확인
  const hasFailedImages = stats.images.failed > 0;
  const hasFailedTTS = stats.tts.failed > 0;

  // 선택된 항목 있는지 확인
  const hasSelected = selectedCount > 0;

  // 내보내기 준비 상태
  const isReadyToExport = stats.images.completed > 0 && stats.tts.completed > 0;

  return (
    <div className="step-regeneration">
      <h3 className="step-regeneration-title">단계별 생성 현황</h3>

      {/* 이미지 생성 섹션 */}
      <div className="step-section">
        <div className="step-header">
          <span className="step-number">1</span>
          <span className="step-name">이미지 생성</span>
        </div>
        <div className="step-stats">
          <span className="stat completed">
            <span className="stat-icon">✓</span>
            완료: {stats.images.completed}
          </span>
          {stats.images.failed > 0 && (
            <span className="stat failed">
              <span className="stat-icon">✗</span>
              실패: {stats.images.failed}
            </span>
          )}
          {stats.images.pending > 0 && (
            <span className="stat pending">
              <span className="stat-icon">○</span>
              대기: {stats.images.pending}
            </span>
          )}
        </div>
        <div className="step-actions">
          {hasFailedImages && (
            <button
              className="btn-retry"
              onClick={onRetryFailedImages}
              disabled={isProcessing}
              title="실패한 이미지만 다시 생성"
            >
              실패 재시도 ({stats.images.failed})
            </button>
          )}
          {hasSelected && (
            <button
              className="btn-regenerate"
              onClick={onRegenerateSelectedImages}
              disabled={isProcessing}
              title="선택된 씬의 이미지 재생성"
            >
              선택 재생성
            </button>
          )}
          <button
            className="btn-regenerate-all"
            onClick={onRegenerateAllImages}
            disabled={isProcessing || !hasSelected}
            title="모든 이미지 새로 생성"
          >
            전체 재생성
          </button>
        </div>
      </div>

      {/* TTS 생성 섹션 */}
      <div className="step-section">
        <div className="step-header">
          <span className="step-number">2</span>
          <span className="step-name">TTS 생성</span>
        </div>
        <div className="step-stats">
          <span className="stat completed">
            <span className="stat-icon">✓</span>
            완료: {stats.tts.completed}
          </span>
          {stats.tts.failed > 0 && (
            <span className="stat failed">
              <span className="stat-icon">✗</span>
              실패: {stats.tts.failed}
            </span>
          )}
          {stats.tts.pending > 0 && (
            <span className="stat pending">
              <span className="stat-icon">○</span>
              대기: {stats.tts.pending}
            </span>
          )}
        </div>
        <div className="step-actions">
          {hasFailedTTS && (
            <button
              className="btn-retry"
              onClick={onRetryFailedTTS}
              disabled={isProcessing}
              title="실패한 TTS만 다시 생성"
            >
              실패 재시도 ({stats.tts.failed})
            </button>
          )}
          {hasSelected && (
            <button
              className="btn-regenerate"
              onClick={onRegenerateSelectedTTS}
              disabled={isProcessing}
              title="선택된 씬의 TTS 재생성"
            >
              선택 재생성
            </button>
          )}
          <button
            className="btn-regenerate-all"
            onClick={onRegenerateAllTTS}
            disabled={isProcessing || !hasSelected}
            title="모든 TTS 새로 생성"
          >
            전체 재생성
          </button>
        </div>
      </div>

      {/* 내보내기 준비 상태 */}
      <div className="step-section export-ready">
        <div className="step-header">
          <span className="step-number">3</span>
          <span className="step-name">내보내기</span>
        </div>
        <div className="step-stats">
          {isReadyToExport ? (
            <span className="stat ready">
              <span className="stat-icon">✓</span>
              준비됨 (이미지 {stats.images.completed}개, TTS {stats.tts.completed}개)
            </span>
          ) : (
            <span className="stat not-ready">
              <span className="stat-icon">○</span>
              {stats.images.completed === 0 && stats.tts.completed === 0
                ? '이미지와 TTS 생성이 필요합니다'
                : stats.images.completed === 0
                ? '이미지 생성이 필요합니다'
                : 'TTS 생성이 필요합니다'}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

export default StepRegeneration;
