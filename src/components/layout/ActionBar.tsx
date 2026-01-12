/**
 * Action Bar Component
 *
 * 하단 고정 액션 바
 * - 진행률 표시
 * - 주요 액션 버튼
 */

import React from 'react';
import { Sparkles, Download, Square, Loader2, ImageIcon, Volume2 } from 'lucide-react';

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

  // 이벤트 핸들러
  onStartProduction: () => void;
  onGenerateImages: () => void;
  onGenerateTTS: () => void;
  onExportVideo: () => void;
  onCancel: () => void;

  // 옵션
  enableAudio: boolean;
  hasScenes: boolean;
}

export const ActionBar: React.FC<ActionBarProps> = ({
  progress,
  isProcessing,
  canStartProduction,
  canExportVideo,
  pendingImageCount,
  pendingTTSCount,
  onStartProduction,
  onGenerateImages,
  onGenerateTTS,
  onExportVideo,
  onCancel,
  enableAudio,
  hasScenes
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
            {/* 이미지 생성 버튼 */}
            {hasScenes && pendingImageCount > 0 && (
              <button
                className="btn btn-secondary"
                onClick={onGenerateImages}
              >
                <ImageIcon size={16} />
                이미지 ({pendingImageCount})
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

            {/* 메인 액션: AI 제작 */}
            <button
              className="btn btn-primary"
              onClick={onStartProduction}
              disabled={!canStartProduction}
            >
              <Sparkles size={16} />
              AI 제작
            </button>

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
