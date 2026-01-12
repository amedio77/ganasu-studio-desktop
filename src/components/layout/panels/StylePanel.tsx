/**
 * Style Panel Component
 *
 * 스타일 설정 패널
 * - 프리셋 스타일 선택
 * - 커스텀 스타일 추가
 * - 이미지 제약조건
 * - JSON 스타일 가져오기/내보내기
 */

import React, { useState } from 'react';
import { X, Palette, Plus, FileJson } from 'lucide-react';
import {
  STYLE_PRESETS, CONSTRAINT_OPTIONS,
  ImageConstraints, CustomStyle
} from '../../../types';

interface StylePanelProps {
  stylePrompt: string;
  onStyleChange: (prompt: string) => void;
  customStyles: CustomStyle[];
  onAddCustomStyle: (style: CustomStyle) => void;
  onDeleteCustomStyle: (index: number) => void;
  imageConstraints: ImageConstraints;
  onConstraintToggle: (key: keyof ImageConstraints) => void;
  onClose: () => void;
  onOpenJsonImport?: () => void;  // JSON 가져오기 모달 열기
}

export const StylePanel: React.FC<StylePanelProps> = ({
  stylePrompt,
  onStyleChange,
  customStyles,
  onAddCustomStyle,
  onDeleteCustomStyle,
  imageConstraints,
  onConstraintToggle,
  onClose,
  onOpenJsonImport
}) => {
  const [isAddingStyle, setIsAddingStyle] = useState(false);
  const [newStyleName, setNewStyleName] = useState('');
  const [newStylePrompt, setNewStylePrompt] = useState('');

  const handleAddStyle = () => {
    if (!newStyleName.trim() || !newStylePrompt.trim()) return;

    onAddCustomStyle({
      name: newStyleName.trim(),
      prompt: newStylePrompt.trim()
    });

    setNewStyleName('');
    setNewStylePrompt('');
    setIsAddingStyle(false);
  };

  return (
    <div className="expand-panel">
      <div className="expand-panel-header">
        <div className="expand-panel-title">
          <Palette size={18} />
          <span>스타일 설정</span>
        </div>
        <button className="btn-icon sm" onClick={onClose}>
          <X size={16} />
        </button>
      </div>

      <div className="expand-panel-content">
        {/* 프리셋 스타일 */}
        <div className="panel-section">
          <label className="section-label">프리셋</label>
          <div className="style-grid">
            {Object.entries(STYLE_PRESETS).map(([key, style]) => (
              <button
                key={key}
                className={`style-chip-v2 ${stylePrompt === style.prompt ? 'active' : ''}`}
                onClick={() => onStyleChange(style.prompt)}
              >
                {style.name}
              </button>
            ))}
          </div>
        </div>

        {/* 커스텀 스타일 */}
        {customStyles.length > 0 && (
          <div className="panel-section">
            <label className="section-label">커스텀</label>
            <div className="style-grid">
              {customStyles.map((style, idx) => (
                <div key={`custom-${idx}`} className="style-chip-wrapper-v2">
                  <button
                    className={`style-chip-v2 custom ${stylePrompt === style.prompt ? 'active' : ''}`}
                    onClick={() => onStyleChange(style.prompt)}
                  >
                    {style.name}
                  </button>
                  <button
                    className="style-delete-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteCustomStyle(idx);
                    }}
                  >
                    <X size={10} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 스타일 추가 버튼 / 폼 */}
        <div className="panel-section">
          {isAddingStyle ? (
            <div className="add-style-form-v2">
              <input
                type="text"
                placeholder="스타일 이름"
                value={newStyleName}
                onChange={(e) => setNewStyleName(e.target.value)}
                className="input-sm"
              />
              <textarea
                placeholder="스타일 프롬프트 (영어 권장)"
                value={newStylePrompt}
                onChange={(e) => setNewStylePrompt(e.target.value)}
                className="textarea-sm"
              />
              <div className="form-actions-row">
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => setIsAddingStyle(false)}
                >
                  취소
                </button>
                <button
                  className="btn btn-primary btn-sm"
                  onClick={handleAddStyle}
                >
                  저장
                </button>
              </div>
            </div>
          ) : (
            <div className="style-action-buttons">
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => setIsAddingStyle(true)}
              >
                <Plus size={14} />
                커스텀 추가
              </button>
              {onOpenJsonImport && (
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={onOpenJsonImport}
                >
                  <FileJson size={14} />
                  JSON 스타일
                </button>
              )}
            </div>
          )}
        </div>

        {/* 이미지 제약조건 */}
        <div className="panel-section">
          <label className="section-label">이미지 옵션</label>
          <div className="constraint-grid">
            {CONSTRAINT_OPTIONS.map((option) => (
              <button
                key={option.key}
                className={`constraint-chip ${imageConstraints[option.key] ? 'active' : ''}`}
                onClick={() => onConstraintToggle(option.key)}
                title={option.description}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default StylePanel;
