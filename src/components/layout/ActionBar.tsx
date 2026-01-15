/**
 * Action Bar Component (v2)
 *
 * 하단 고정 액션 바 - 2줄 레이아웃
 * - 상단: 진행률 표시
 * - 하단: 3그룹 버튼 (준비 | 생성 | 출력)
 */

import React from 'react';
import {
  Sparkles, Download, Square, ImageIcon, Volume2,
  Layers, RefreshCw, FolderDown, Play, CheckCircle2
} from 'lucide-react';
import { DropdownButton, DropdownItem } from '../ui';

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
  existingImageCount?: number;
  existingTTSCount?: number;

  // 이벤트 핸들러
  onStartProduction: () => void;
  onGenerateImages: () => void;
  onRegenerateAllImages?: () => void;
  onGenerateTTS: () => void;
  onRegenerateAllTTS?: () => void;
  onExportVideo: () => void;
  onDownloadAllImages?: () => void;
  onCancel: () => void;

  // 옵션
  enableAudio: boolean;
  hasScenes: boolean;

  // 일괄 효과 설정
  showBatchEffects?: boolean;
  onToggleBatchEffects?: () => void;
  selectedSceneCount?: number;

  // AI 모션 복원
  modifiedMotionCount?: number;
  onRestoreAllAiMotions?: () => void;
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
  onDownloadAllImages,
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
  selectedSceneCount = 0,
  modifiedMotionCount = 0,
  onRestoreAllAiMotions
}) => {
  const progressPercent = progress && progress.total > 0
    ? Math.round((progress.current / progress.total) * 100)
    : 0;

  // 이미지 드롭다운 항목
  const imageDropdownItems: DropdownItem[] = [
    {
      id: 'generate',
      label: '생성',
      icon: <Play size={14} />,
      count: pendingImageCount,
      onClick: onGenerateImages,
      disabled: pendingImageCount === 0
    },
    {
      id: 'regenerate',
      label: '전체 재생성',
      icon: <RefreshCw size={14} />,
      count: existingImageCount,
      onClick: onRegenerateAllImages || (() => {}),
      disabled: existingImageCount === 0 || !onRegenerateAllImages
    }
  ];

  // TTS 드롭다운 항목
  const ttsDropdownItems: DropdownItem[] = [
    {
      id: 'generate',
      label: '생성',
      icon: <Play size={14} />,
      count: pendingTTSCount,
      onClick: onGenerateTTS,
      disabled: pendingTTSCount === 0
    },
    {
      id: 'regenerate',
      label: '전체 재생성',
      icon: <RefreshCw size={14} />,
      count: existingTTSCount,
      onClick: onRegenerateAllTTS || (() => {}),
      disabled: existingTTSCount === 0 || !onRegenerateAllTTS
    }
  ];

  // 상태 요약 텍스트
  const getStatusSummary = () => {
    if (!hasScenes) return '대본을 입력하고 씬분할을 시작하세요';

    const parts: string[] = [];
    if (existingImageCount > 0) {
      parts.push(`이미지 ${existingImageCount}개`);
    }
    if (existingTTSCount > 0) {
      parts.push(`TTS ${existingTTSCount}개`);
    }

    if (parts.length === 0) {
      if (pendingImageCount > 0) {
        return `이미지 ${pendingImageCount}개 생성 대기`;
      }
      return '씬 분할 완료 - 이미지를 생성하세요';
    }

    const status = parts.join(', ') + ' 완료';
    const pending: string[] = [];
    if (pendingImageCount > 0) pending.push(`이미지 ${pendingImageCount}개`);
    if (pendingTTSCount > 0) pending.push(`TTS ${pendingTTSCount}개`);

    if (pending.length > 0) {
      return `${status} / ${pending.join(', ')} 대기`;
    }

    return status;
  };

  return (
    <div className="action-bar">
      {/* 상단: 진행률 영역 */}
      <div className="action-bar-progress">
        {progress ? (
          <>
            <div className="progress-bar-container">
              <div
                className="progress-bar-fill"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <div className="progress-info">
              <span className="progress-percent">{progressPercent}%</span>
              <span className="progress-stage">{progress.stage}</span>
            </div>
          </>
        ) : (
          <div className="progress-info idle">
            <CheckCircle2 size={14} className="status-icon" />
            <span className="progress-stage">{getStatusSummary()}</span>
          </div>
        )}
      </div>

      {/* 하단: 버튼 영역 */}
      <div className="action-bar-buttons">
        {isProcessing ? (
          // 처리 중일 때 - 취소 버튼만 표시
          <div className="button-group processing">
            <button className="btn btn-danger" onClick={onCancel}>
              <Square size={16} />
              취소
            </button>
          </div>
        ) : (
          <>
            {/* 준비 그룹 */}
            <div className="button-group prepare">
              <span className="group-label">준비</span>
              <div className="group-buttons">
                <button
                  className="btn btn-primary"
                  onClick={onStartProduction}
                  disabled={!canStartProduction}
                >
                  <Sparkles size={16} />
                  씬분할
                </button>

                {hasScenes && onToggleBatchEffects && (
                  <button
                    className={`btn btn-ghost ${showBatchEffects ? 'active' : ''}`}
                    onClick={onToggleBatchEffects}
                    title="씬 애니메이션 일괄 설정"
                  >
                    <Layers size={16} />
                    효과
                    {selectedSceneCount > 0 && (
                      <span className="btn-badge">{selectedSceneCount}</span>
                    )}
                  </button>
                )}

                {hasScenes && modifiedMotionCount > 0 && onRestoreAllAiMotions && (
                  <button
                    className="btn btn-ghost"
                    onClick={onRestoreAllAiMotions}
                    title={`${modifiedMotionCount}개 씬의 모션을 AI 추천으로 복원`}
                  >
                    <Sparkles size={16} />
                    AI복원
                    <span className="btn-badge">{modifiedMotionCount}</span>
                  </button>
                )}
              </div>
            </div>

            {/* 생성 그룹 */}
            {hasScenes && (
              <div className="button-group generate">
                <span className="group-label">생성</span>
                <div className="group-buttons">
                  <DropdownButton
                    label="이미지"
                    icon={<ImageIcon size={16} />}
                    items={imageDropdownItems}
                    variant="secondary"
                    badge={pendingImageCount > 0 ? pendingImageCount : undefined}
                    disabled={existingImageCount === 0 && pendingImageCount === 0}
                  />

                  <DropdownButton
                    label="TTS"
                    icon={<Volume2 size={16} />}
                    items={ttsDropdownItems}
                    variant="secondary"
                    badge={pendingTTSCount > 0 ? pendingTTSCount : undefined}
                    disabled={!enableAudio}
                  />
                </div>
              </div>
            )}

            {/* 출력 그룹 */}
            {hasScenes && existingImageCount > 0 && (
              <div className="button-group output">
                <span className="group-label">출력</span>
                <div className="group-buttons">
                  {onDownloadAllImages && (
                    <button
                      className="btn btn-ghost"
                      onClick={onDownloadAllImages}
                      title="모든 이미지를 폴더에 저장"
                    >
                      <FolderDown size={16} />
                      저장
                    </button>
                  )}

                  <button
                    className={`btn ${canExportVideo ? 'btn-success' : 'btn-ghost'}`}
                    onClick={onExportVideo}
                    disabled={!canExportVideo}
                    title={canExportVideo ? '영상 내보내기' : '모든 작업 완료 후 내보내기 가능'}
                  >
                    <Download size={16} />
                    내보내기
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default ActionBar;
