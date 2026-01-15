/**
 * Transcribe Result Modal Component
 *
 * 음성 인식 결과 확인 및 편집 모달
 * - 자막 목록 표시 (타임스탬프 포함)
 * - 자막 텍스트 편집
 * - 씬 그룹화 미리보기
 * - 적용/취소 액션
 */

import React, { useState, useCallback, useMemo } from 'react';
import { X, Check, Edit2, Clock, Film, ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';

interface SplitSubtitle {
  text: string;
  startTime: number;
  endTime: number;
}

interface GroupedScene {
  subtitles: SplitSubtitle[];
  startTime: number;
  endTime: number;
  duration: number;
}

interface TranscribeResultModalProps {
  /** 모달 표시 여부 */
  isOpen: boolean;
  /** 자막 목록 */
  subtitles: SplitSubtitle[];
  /** 씬 그룹 */
  scenes: GroupedScene[];
  /** 원본 오디오 정보 */
  audioInfo?: {
    name: string;
    duration?: number;
  };
  /** 모달 닫기 */
  onClose: () => void;
  /** 결과 적용 */
  onApply: (subtitles: SplitSubtitle[], scenes: GroupedScene[]) => void;
  /** 다시 분석 요청 */
  onReanalyze?: () => void;
}

export const TranscribeResultModal: React.FC<TranscribeResultModalProps> = ({
  isOpen,
  subtitles: initialSubtitles,
  scenes: initialScenes,
  audioInfo,
  onClose,
  onApply,
  onReanalyze
}) => {
  // 편집 가능한 자막 상태
  const [editedSubtitles, setEditedSubtitles] = useState<SplitSubtitle[]>(initialSubtitles);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editText, setEditText] = useState('');

  // 씬 펼침 상태
  const [expandedScenes, setExpandedScenes] = useState<Set<number>>(new Set([0]));

  // 시간 포맷
  const formatTime = useCallback((seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toFixed(2).padStart(5, '0')}`;
  }, []);

  // 씬 재계산 (자막 편집 시)
  const recalculatedScenes = useMemo((): GroupedScene[] => {
    // 간단한 재그룹화: 기존 씬 구조 유지하면서 자막만 업데이트
    let subtitleIndex = 0;
    return initialScenes.map(scene => {
      const sceneSubtitles: SplitSubtitle[] = [];
      for (let i = 0; i < scene.subtitles.length && subtitleIndex < editedSubtitles.length; i++) {
        sceneSubtitles.push(editedSubtitles[subtitleIndex]);
        subtitleIndex++;
      }

      if (sceneSubtitles.length === 0) return scene;

      return {
        subtitles: sceneSubtitles,
        startTime: sceneSubtitles[0].startTime,
        endTime: sceneSubtitles[sceneSubtitles.length - 1].endTime,
        duration: sceneSubtitles[sceneSubtitles.length - 1].endTime - sceneSubtitles[0].startTime
      };
    });
  }, [editedSubtitles, initialScenes]);

  // 편집 시작
  const startEditing = useCallback((index: number) => {
    setEditingIndex(index);
    setEditText(editedSubtitles[index].text);
  }, [editedSubtitles]);

  // 편집 저장
  const saveEdit = useCallback(() => {
    if (editingIndex === null) return;

    setEditedSubtitles(prev => {
      const updated = [...prev];
      updated[editingIndex] = {
        ...updated[editingIndex],
        text: editText.trim()
      };
      return updated;
    });
    setEditingIndex(null);
    setEditText('');
  }, [editingIndex, editText]);

  // 편집 취소
  const cancelEdit = useCallback(() => {
    setEditingIndex(null);
    setEditText('');
  }, []);

  // 씬 펼침/접기
  const toggleScene = useCallback((sceneIndex: number) => {
    setExpandedScenes(prev => {
      const next = new Set(prev);
      if (next.has(sceneIndex)) {
        next.delete(sceneIndex);
      } else {
        next.add(sceneIndex);
      }
      return next;
    });
  }, []);

  // 적용
  const handleApply = useCallback(() => {
    onApply(editedSubtitles, recalculatedScenes);
  }, [editedSubtitles, recalculatedScenes, onApply]);

  // 초기화
  const handleReset = useCallback(() => {
    setEditedSubtitles(initialSubtitles);
    setEditingIndex(null);
    setEditText('');
  }, [initialSubtitles]);

  if (!isOpen) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content large" onClick={e => e.stopPropagation()}>
        {/* 헤더 */}
        <div className="modal-header">
          <h2>음성 인식 결과</h2>
          <button className="btn-icon" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        {/* 요약 정보 */}
        <div className="transcribe-summary">
          <div className="summary-item">
            <Clock size={16} />
            <span>
              {audioInfo?.name || '오디오 파일'}
              {audioInfo?.duration && ` (${formatTime(audioInfo.duration)})`}
            </span>
          </div>
          <div className="summary-item">
            <Film size={16} />
            <span>{recalculatedScenes.length}개 씬, {editedSubtitles.length}개 자막</span>
          </div>
        </div>

        {/* 씬/자막 목록 */}
        <div className="transcribe-result-list">
          {recalculatedScenes.map((scene, sceneIndex) => (
            <div key={sceneIndex} className="scene-group">
              {/* 씬 헤더 */}
              <div
                className="scene-header"
                onClick={() => toggleScene(sceneIndex)}
              >
                <div className="scene-info">
                  <span className="scene-number">씬 {sceneIndex + 1}</span>
                  <span className="scene-time">
                    {formatTime(scene.startTime)} - {formatTime(scene.endTime)}
                  </span>
                  <span className="scene-duration">
                    ({scene.duration.toFixed(1)}초)
                  </span>
                </div>
                {expandedScenes.has(sceneIndex) ? (
                  <ChevronUp size={16} />
                ) : (
                  <ChevronDown size={16} />
                )}
              </div>

              {/* 자막 목록 */}
              {expandedScenes.has(sceneIndex) && (
                <div className="subtitle-list">
                  {scene.subtitles.map((subtitle, subIndex) => {
                    // 전체 자막 인덱스 계산
                    const globalIndex = recalculatedScenes
                      .slice(0, sceneIndex)
                      .reduce((sum, s) => sum + s.subtitles.length, 0) + subIndex;

                    return (
                      <div key={subIndex} className="subtitle-item">
                        <div className="subtitle-time">
                          {formatTime(subtitle.startTime)}
                        </div>

                        {editingIndex === globalIndex ? (
                          <div className="subtitle-edit">
                            <textarea
                              value={editText}
                              onChange={e => setEditText(e.target.value)}
                              autoFocus
                              rows={2}
                            />
                            <div className="edit-actions">
                              <button
                                className="btn-icon sm primary"
                                onClick={saveEdit}
                                title="저장"
                              >
                                <Check size={14} />
                              </button>
                              <button
                                className="btn-icon sm"
                                onClick={cancelEdit}
                                title="취소"
                              >
                                <X size={14} />
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="subtitle-content">
                            <span className="subtitle-text">{subtitle.text}</span>
                            <button
                              className="btn-icon sm"
                              onClick={() => startEditing(globalIndex)}
                              title="편집"
                            >
                              <Edit2 size={14} />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* 푸터 액션 */}
        <div className="modal-footer">
          <div className="footer-left">
            <button className="btn secondary" onClick={handleReset}>
              <RotateCcw size={16} />
              초기화
            </button>
            {onReanalyze && (
              <button className="btn secondary" onClick={onReanalyze}>
                다시 분석
              </button>
            )}
          </div>
          <div className="footer-right">
            <button className="btn secondary" onClick={onClose}>
              취소
            </button>
            <button className="btn primary" onClick={handleApply}>
              <Check size={16} />
              적용하기
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TranscribeResultModal;
