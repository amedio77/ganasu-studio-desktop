/**
 * Script Panel Component
 *
 * 대본 입력 패널
 * - 대본 텍스트 입력
 * - 스크립트 모드 선택
 * - 음성/자막 토글
 */

import React from 'react';
import { X, FileText, Volume2, MessageSquare } from 'lucide-react';
import { ScriptMode } from '../../../types';

interface ScriptPanelProps {
  script: string;
  onScriptChange: (script: string) => void;
  scriptMode: ScriptMode;
  onScriptModeChange: (mode: ScriptMode) => void;
  enableAudio: boolean;
  onEnableAudioChange: (enabled: boolean) => void;
  enableSubtitle: boolean;
  onEnableSubtitleChange: (enabled: boolean) => void;
  onClose: () => void;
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
  onClose
}) => {
  const charCount = script.length;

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
      </div>
    </div>
  );
};

export default ScriptPanel;
