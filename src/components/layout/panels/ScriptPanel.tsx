/**
 * Script Panel Component
 *
 * 대본 입력 패널
 * - 입력 모드 탭 (텍스트 / 오디오)
 * - 주제 키워드 입력 (v3.2)
 * - 대본 텍스트 입력
 * - 오디오 업로드 및 STT
 * - 스크립트 모드 선택
 * - 음성/자막 토글
 */

import React from 'react';
import { X, FileText, Volume2, MessageSquare, Upload, Type } from 'lucide-react';
import { ScriptMode } from '../../../types';
import { TopicKeywordInput } from '../../settings/TopicKeywordInput';
import { AudioUploadPanel } from '../../AudioUploadPanel';
import { TranscribeOptions, SubtitleSplitOptions } from '../../../types/stt';

/** 입력 모드 타입 */
export type InputMode = 'text' | 'audio';

/** 오디오 파일 정보 */
interface AudioFileInfo {
  name: string;
  size: number;
  duration?: number;
}

interface ScriptPanelProps {
  // 텍스트 모드 props
  script: string;
  onScriptChange: (script: string) => void;
  scriptMode: ScriptMode;
  onScriptModeChange: (mode: ScriptMode) => void;
  enableAudio: boolean;
  onEnableAudioChange: (enabled: boolean) => void;
  enableSubtitle: boolean;
  onEnableSubtitleChange: (enabled: boolean) => void;
  onClose: () => void;
  // v3.2: 주제 키워드
  topicKeyword?: string;
  onTopicKeywordChange?: (keyword: string) => void;

  // 입력 모드 (text | audio)
  inputMode?: InputMode;
  onInputModeChange?: (mode: InputMode) => void;

  // 오디오 모드 props
  uploadedAudioPath?: string | null;
  audioInfo?: AudioFileInfo | null;
  isTranscribing?: boolean;
  onFileUpload?: (file: File) => Promise<void>;
  onFileRemove?: () => void;
  onTranscribe?: (options: TranscribeOptions, splitOptions: SubtitleSplitOptions) => Promise<void>;
  audioError?: string;
}

export const ScriptPanel: React.FC<ScriptPanelProps> = ({
  script,
  onScriptChange,
  scriptMode,
  onScriptModeChange,
  enableAudio,
  onEnableAudioChange,
  enableSubtitle,
  onEnableSubtitleChange,
  onClose,
  topicKeyword = '',
  onTopicKeywordChange,
  // 입력 모드
  inputMode = 'text',
  onInputModeChange,
  // 오디오 모드
  uploadedAudioPath = null,
  audioInfo = null,
  isTranscribing = false,
  onFileUpload,
  onFileRemove,
  onTranscribe,
  audioError
}) => {
  const charCount = script.length;

  // 오디오 모드 지원 여부
  const supportsAudioMode = onInputModeChange && onFileUpload && onFileRemove && onTranscribe;

  return (
    <div className="expand-panel">
      <div className="expand-panel-header">
        <div className="expand-panel-title">
          <FileText size={18} />
          <span>대본 입력</span>
        </div>
        <button className="btn-icon sm" onClick={onClose}>
          <X size={16} />
        </button>
      </div>

      <div className="expand-panel-content">
        {/* 입력 모드 탭 */}
        {supportsAudioMode && (
          <div className="panel-section">
            <div className="toggle-group input-mode-tabs">
              <button
                className={`toggle-btn ${inputMode === 'text' ? 'active' : ''}`}
                onClick={() => onInputModeChange('text')}
              >
                <Type size={14} />
                텍스트 입력
              </button>
              <button
                className={`toggle-btn ${inputMode === 'audio' ? 'active orange' : ''}`}
                onClick={() => onInputModeChange('audio')}
              >
                <Upload size={14} />
                오디오 업로드
              </button>
            </div>
          </div>
        )}

        {/* 텍스트 모드 UI */}
        {inputMode === 'text' && (
          <>
            {/* 주제 키워드 입력 (v3.2) */}
            {onTopicKeywordChange && (
              <div className="panel-section">
                <TopicKeywordInput
                  value={topicKeyword}
                  onChange={onTopicKeywordChange}
                  required={false}
                  showHelp={true}
                  compact={false}
                />
              </div>
            )}

            {/* 대본 입력 */}
            <div className="panel-section">
              <textarea
                className="script-textarea"
                value={script}
                onChange={(e) => onScriptChange(e.target.value)}
                placeholder="영상으로 만들 대본을 입력하세요.&#10;&#10;시각적 맥락별로 자동으로 씬이 분할됩니다."
              />
              <div className="script-meta">
                <span className="char-count">{charCount.toLocaleString()}자</span>
              </div>
            </div>

            {/* 스크립트 모드 */}
            <div className="panel-section">
              <label className="section-label">처리 방식</label>
              <div className="toggle-group compact">
                <button
                  className={`toggle-btn ${scriptMode === 'preserve' ? 'active' : ''}`}
                  onClick={() => onScriptModeChange('preserve')}
                >
                  원문 보존
                </button>
                <button
                  className={`toggle-btn ${scriptMode === 'rewrite' ? 'active purple' : ''}`}
                  onClick={() => onScriptModeChange('rewrite')}
                >
                  재작성
                </button>
                <button
                  className={`toggle-btn ${scriptMode === 'expand' ? 'active green' : ''}`}
                  onClick={() => onScriptModeChange('expand')}
                >
                  확장
                </button>
              </div>
            </div>

            {/* 출력 옵션 */}
            <div className="panel-section">
              <label className="section-label">출력 옵션</label>
              <div className="toggle-group compact">
                <button
                  className={`toggle-btn ${enableAudio ? 'active' : ''}`}
                  onClick={() => onEnableAudioChange(!enableAudio)}
                >
                  <Volume2 size={14} />
                  음성
                </button>
                <button
                  className={`toggle-btn ${enableSubtitle ? 'active' : ''}`}
                  onClick={() => onEnableSubtitleChange(!enableSubtitle)}
                >
                  <MessageSquare size={14} />
                  자막
                </button>
              </div>
            </div>
          </>
        )}

        {/* 오디오 모드 UI */}
        {inputMode === 'audio' && supportsAudioMode && (
          <>
            <AudioUploadPanel
              uploadedAudioPath={uploadedAudioPath}
              audioInfo={audioInfo}
              isTranscribing={isTranscribing}
              onFileUpload={onFileUpload}
              onFileRemove={onFileRemove}
              onTranscribe={onTranscribe}
              error={audioError}
            />

            {/* 오디오 모드 안내 */}
            {!uploadedAudioPath && (
              <div className="panel-section">
                <div className="info-box">
                  <p>
                    오디오 파일을 업로드하면 음성을 자동으로 인식하여
                    자막과 씬을 생성합니다.
                  </p>
                  <p className="info-note">
                    이 모드에서는 업로드된 오디오가 영상에 직접 사용됩니다.
                  </p>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default ScriptPanel;
