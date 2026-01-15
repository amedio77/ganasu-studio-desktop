/**
 * Audio Upload Panel Component
 *
 * 오디오 파일 업로드 및 음성 인식 (STT) UI
 * - 드래그 앤 드롭 파일 업로드
 * - 언어 선택 (자동 감지 / 수동)
 * - 자막 분할 옵션
 * - 음성 인식 실행
 */

import React, { useState, useRef, useCallback } from 'react';
import { Upload, Music, Trash2, Loader2, AlertCircle, Globe, Clock } from 'lucide-react';
import {
  SUPPORTED_LANGUAGES,
  SUPPORTED_AUDIO_FORMATS,
  AUDIO_LIMITS,
  TranscribeOptions,
  SubtitleSplitOptions,
  DEFAULT_SUBTITLE_SPLIT_OPTIONS
} from '../types/stt';

interface AudioUploadPanelProps {
  /** 업로드된 오디오 파일 경로 */
  uploadedAudioPath: string | null;
  /** 오디오 파일 정보 */
  audioInfo: AudioFileInfo | null;
  /** 전사 중 여부 */
  isTranscribing: boolean;
  /** 파일 업로드 핸들러 */
  onFileUpload: (file: File) => Promise<void>;
  /** 파일 제거 핸들러 */
  onFileRemove: () => void;
  /** 음성 인식 시작 핸들러 */
  onTranscribe: (options: TranscribeOptions, splitOptions: SubtitleSplitOptions) => Promise<void>;
  /** 오류 메시지 */
  error?: string;
}

interface AudioFileInfo {
  name: string;
  size: number;
  duration?: number;
}

export const AudioUploadPanel: React.FC<AudioUploadPanelProps> = ({
  uploadedAudioPath,
  audioInfo,
  isTranscribing,
  onFileUpload,
  onFileRemove,
  onTranscribe,
  error
}) => {
  // 언어 선택
  const [languageCode, setLanguageCode] = useState<string>('auto');

  // 자막 분할 옵션
  const [splitMode, setSplitMode] = useState<'sentence' | 'duration' | 'hybrid'>('hybrid');
  const [maxDuration, setMaxDuration] = useState<number>(5);

  // 씬당 자막 수
  const [subtitlesPerScene, setSubtitlesPerScene] = useState<number>(3);

  // 드래그 상태
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 파일 선택 핸들러
  const handleFileSelect = useCallback(async (files: FileList | null) => {
    if (!files || files.length === 0) return;

    const file = files[0];
    const ext = '.' + file.name.split('.').pop()?.toLowerCase();

    // 형식 검증
    if (!SUPPORTED_AUDIO_FORMATS.includes(ext as typeof SUPPORTED_AUDIO_FORMATS[number])) {
      alert(`지원하지 않는 형식입니다.\n지원 형식: ${SUPPORTED_AUDIO_FORMATS.join(', ')}`);
      return;
    }

    // 크기 검증
    if (file.size > AUDIO_LIMITS.maxFileSize) {
      alert(`파일이 너무 큽니다.\n최대 크기: 500MB`);
      return;
    }

    await onFileUpload(file);
  }, [onFileUpload]);

  // 드래그 앤 드롭 핸들러
  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    handleFileSelect(e.dataTransfer.files);
  }, [handleFileSelect]);

  // 음성 인식 실행
  const handleTranscribe = useCallback(async () => {
    const transcribeOptions: TranscribeOptions = {
      languageCode: languageCode === 'auto' ? undefined : languageCode,
      timestampGranularity: 'word'
    };

    const splitOptions: SubtitleSplitOptions = {
      mode: splitMode,
      maxDuration,
      maxChars: splitMode === 'hybrid' ? 50 : undefined,
      minDuration: 1
    };

    await onTranscribe(transcribeOptions, splitOptions);
  }, [languageCode, splitMode, maxDuration, onTranscribe]);

  // 파일 크기 포맷
  const formatSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  // 시간 포맷
  const formatDuration = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="audio-upload-panel">
      {/* 파일 업로드 영역 */}
      {!uploadedAudioPath ? (
        <div
          className={`upload-dropzone ${isDragging ? 'dragging' : ''}`}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept={SUPPORTED_AUDIO_FORMATS.join(',')}
            onChange={(e) => handleFileSelect(e.target.files)}
            style={{ display: 'none' }}
          />

          <Upload size={32} className="upload-icon" />
          <p className="upload-text">오디오 파일을 드래그하거나 클릭하여 선택</p>
          <p className="upload-hint">
            지원 형식: {SUPPORTED_AUDIO_FORMATS.join(', ')}<br />
            최대 크기: 500MB (권장: 30분 이하)
          </p>
        </div>
      ) : (
        /* 업로드된 파일 정보 */
        <div className="uploaded-file-info">
          <div className="file-icon">
            <Music size={24} />
          </div>
          <div className="file-details">
            <p className="file-name">{audioInfo?.name || '오디오 파일'}</p>
            <p className="file-meta">
              {audioInfo?.duration && formatDuration(audioInfo.duration)}
              {audioInfo?.duration && ' • '}
              {audioInfo?.size && formatSize(audioInfo.size)}
            </p>
          </div>
          <button
            className="btn-icon sm danger"
            onClick={onFileRemove}
            disabled={isTranscribing}
          >
            <Trash2 size={16} />
          </button>
        </div>
      )}

      {/* 오류 표시 */}
      {error && (
        <div className="error-message">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* 옵션 (파일 업로드 후) */}
      {uploadedAudioPath && (
        <>
          {/* 언어 선택 */}
          <div className="panel-section">
            <label className="section-label">
              <Globe size={14} />
              언어
            </label>
            <div className="toggle-group compact">
              {SUPPORTED_LANGUAGES.map((lang) => (
                <button
                  key={lang.code}
                  className={`toggle-btn ${languageCode === lang.code ? 'active' : ''}`}
                  onClick={() => setLanguageCode(lang.code)}
                  disabled={isTranscribing}
                >
                  {lang.label}
                </button>
              ))}
            </div>
          </div>

          {/* 자막 분할 방식 */}
          <div className="panel-section">
            <label className="section-label">
              <Clock size={14} />
              자막 분할 방식
            </label>
            <div className="toggle-group compact">
              <button
                className={`toggle-btn ${splitMode === 'sentence' ? 'active' : ''}`}
                onClick={() => setSplitMode('sentence')}
                disabled={isTranscribing}
                title="문장 부호 기준으로 분할"
              >
                문장 기준
              </button>
              <button
                className={`toggle-btn ${splitMode === 'duration' ? 'active' : ''}`}
                onClick={() => setSplitMode('duration')}
                disabled={isTranscribing}
                title="지정된 시간 간격으로 분할"
              >
                시간 기준
              </button>
              <button
                className={`toggle-btn ${splitMode === 'hybrid' ? 'active' : ''}`}
                onClick={() => setSplitMode('hybrid')}
                disabled={isTranscribing}
                title="문장 우선, 시간/글자 수 제한 적용"
              >
                혼합
              </button>
            </div>

            {/* 시간 기준 옵션 */}
            {(splitMode === 'duration' || splitMode === 'hybrid') && (
              <div className="option-row" style={{ marginTop: '8px' }}>
                <label>최대 자막 길이:</label>
                <input
                  type="number"
                  min={2}
                  max={10}
                  value={maxDuration}
                  onChange={(e) => setMaxDuration(Number(e.target.value))}
                  disabled={isTranscribing}
                  className="input-small"
                />
                <span>초</span>
              </div>
            )}
          </div>

          {/* 씬당 자막 수 */}
          <div className="panel-section">
            <label className="section-label">씬당 자막 수</label>
            <div className="option-row">
              <input
                type="range"
                min={1}
                max={6}
                value={subtitlesPerScene}
                onChange={(e) => setSubtitlesPerScene(Number(e.target.value))}
                disabled={isTranscribing}
                className="slider"
              />
              <span className="slider-value">{subtitlesPerScene}개</span>
            </div>
          </div>

          {/* 음성 인식 버튼 */}
          <div className="panel-section">
            <button
              className="btn primary full-width"
              onClick={handleTranscribe}
              disabled={isTranscribing}
            >
              {isTranscribing ? (
                <>
                  <Loader2 size={16} className="spin" />
                  음성 인식 중...
                </>
              ) : (
                <>
                  <Music size={16} />
                  음성 인식 시작
                </>
              )}
            </button>
          </div>
        </>
      )}
    </div>
  );
};

export default AudioUploadPanel;
