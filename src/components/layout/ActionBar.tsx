/**
 * Action Bar Component
 *
 * 하단 고정 액션 바
 * - 진행률 표시
 * - 주요 액션 버튼
 */

import React from 'react';
import { Sparkles, Download, Square, Loader2, ImageIcon, Volume2, Layers, RefreshCw } from 'lucide-react';

interface ActionBarProps {
  // 진행률
  progress?: {
    current: number;
    total: number;
    stage: string;
  } | null;

  // 액션 상태
  isProcessing: boolean;
  canStartProduction: boolean;
  canExportVideo: boolean;

  // 대기 중인 작업 수
  pendingImageCount: number;
  pendingTTSCount: number;

  // 재생성용 - 이미 존재하는 항목 수
  existingImageCount?: number;  // 이미지가 있는 씬 수
  existingTTSCount?: number;    // TTS가 있는 자막 수

  // 이벤트 핸들러
  onStartProduction: () => void;
  onGenerateImages: () => void;
  onRegenerateAllImages?: () => void;  // 이미지 전체 재생성
  onGenerateTTS: () => void;
  onRegenerateAllTTS?: () => void;     // TTS 전체 재생성
  onExportVideo: () => void;
  onCancel: () => void;

  // 옵션
  enableAudio: boolean;
  hasScenes: boolean;

  // Phase 8: 일괄 효과 설정
  showBatchEffects?: boolean;
  onToggleBatchEffects?: () => void;
  selectedSceneCount?: number;
}

export const ActionBar: React.FC<ActionBarProps> = ({
  progress,
  isProcessing,
  canStartProduction,
  canExportVideo,
  pendingImageCount,
  pendingTTSCount,
  existingImageCount = 0,
  existingTTSCount = 0,
  onStartProduction,
  onGenerateImages,
  onRegenerateAllImages,
  onGenerateTTS,
  onRegenerateAllTTS,
  onExportVideo,
  onCancel,
  enableAudio,
  hasScenes,
  showBatchEffects,
  onToggleBatchEffects,
  selectedSceneCount = 0
}) => {
  const progressPercent = progress && progress.total > 0
    ? Math.round((progress.current / progress.total) * 100)
    : 0;

  return (
    <div className="action-bar">
      {/* 진행률 영역 */}
      <div className="action-bar-progress">
        {progress ? (
          <>
            <div className="progress-bar-mini">
              <div
                className="progress-fill-mini"
                style={{ width: `${progressPercent}%` }}
              >
                {progressPercent > 10 && (
                  <span className="progress-percent">{progressPercent}%</span>
                )}
              </div>
            </div>
            <span className="progress-text">
              {progressPercent < 10 && `${progressPercent}% `}
              {progress.stage}
            </span>
          </>
        ) : (
          <span className="progress-text idle">준비됨</span>
        )}
      </div>

      {/* 액션 버튼 영역 */}
      <div className="action-bar-buttons">
        {isProcessing ? (
          <button className="btn btn-danger" onClick={onCancel}>
            <Square size={16} />
            취소
          </button>
        ) : (
          <>
            {/* 씬분할 (대본 분석) - 맨 왼쪽 */}
            <button
              className="btn btn-primary"
              onClick={onStartProduction}
              disabled={!canStartProduction}
            >
              <Sparkles size={16} />
              씬분할
            </button>

            {/* Phase 8: 일괄 효과 설정 토글 - 씬분할 다음 */}
            {hasScenes && onToggleBatchEffects && (
              <button
                className={`btn btn-toggle ${showBatchEffects ? 'active' : ''}`}
                onClick={onToggleBatchEffects}
                title="씬 애니메이션 일괄 설정"
              >
                <Layers size={16} />
                효과 {selectedSceneCount > 0 && `(${selectedSceneCount})`}
              </button>
            )}

            {/* 이미지 생성 버튼 - 이미지 없는 씬이 있을 때 */}
            {hasScenes && pendingImageCount > 0 && (
              <button
                className="btn btn-secondary"
                onClick={onGenerateImages}
              >
                <ImageIcon size={16} />
                이미지 ({pendingImageCount})
              </button>
            )}

            {/* 이미지 전체 재생성 버튼 - 이미 이미지가 있고, 대기 중인 게 없을 때 */}
            {hasScenes && existingImageCount > 0 && pendingImageCount === 0 && onRegenerateAllImages && (
              <button
                className="btn btn-ghost"
                onClick={onRegenerateAllImages}
                title="모든 이미지 재생성 (현재 스타일 설정 적용)"
              >
                <RefreshCw size={16} />
                이미지 재생성
              </button>
            )}

            {/* TTS 생성 버튼 */}
            {enableAudio && hasScenes && pendingTTSCount > 0 && (
              <button
                className="btn btn-secondary"
                onClick={onGenerateTTS}
              >
                <Volume2 size={16} />
                TTS ({pendingTTSCount})
              </button>
            )}

            {/* TTS 전체 재생성 버튼 - 이미 TTS가 있을 때만 표시 */}
            {enableAudio && hasScenes && existingTTSCount > 0 && pendingTTSCount === 0 && onRegenerateAllTTS && (
              <button
                className="btn btn-ghost"
                onClick={onRegenerateAllTTS}
                title="모든 TTS 재생성"
              >
                <RefreshCw size={16} />
                TTS 재생성
              </button>
            )}

            {/* 내보내기 */}
            {canExportVideo && (
              <button
                className="btn btn-success"
                onClick={onExportVideo}
              >
                <Download size={16} />
                내보내기
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default ActionBar;
