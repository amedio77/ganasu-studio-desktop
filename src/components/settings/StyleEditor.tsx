/**
 * 스타일 편집 모달 컴포넌트
 * Phase 6: 스타일 관리 강화
 *
 * - 커스텀 전체 스타일/캐릭터 스타일 편집
 * - 아이콘, 이름, 프롬프트, 태그 관리
 */

import React, { useState, useEffect } from 'react';
import { X, Save, Trash2, Tag, Plus } from 'lucide-react';
import {
  CustomGlobalStyle,
  CustomCharacter,
  GLOBAL_STYLE_PRESETS,
  CHARACTER_STYLE_PRESETS,
  GlobalStyleId,
  CharacterStyleId
} from '../../types/settings';

// 이모지 아이콘 목록
const EMOJI_ICONS = [
  '🎨', '🎬', '🍃', '💧', '📷', '📼', '📱', '◻️',
  '🌸', '🌙', '⭐', '🔥', '❄️', '🌊', '🌿', '🌺',
  '🎭', '👤', '🦊', '🐱', '🐼', '🦁', '🐺', '🦉',
  '💫', '✨', '🌟', '💎', '🎪', '🎠', '🎡', '🏰'
];

interface StyleEditorProps {
  type: 'global' | 'character';
  style: CustomGlobalStyle | CustomCharacter | null;  // null이면 새로 생성
  onSave: (style: CustomGlobalStyle | CustomCharacter) => void;
  onCancel: () => void;
  onDelete?: () => void;  // 편집 모드일 때만
}

export const StyleEditor: React.FC<StyleEditorProps> = ({
  type,
  style,
  onSave,
  onCancel,
  onDelete
}) => {
  const isEditMode = style !== null;
  const isCharacter = type === 'character';

  // 폼 상태
  const [icon, setIcon] = useState(style?.icon || (isCharacter ? '👤' : '🎨'));
  const [name, setName] = useState(style?.name || '');
  const [prompt, setPrompt] = useState(style?.prompt || '');
  const [basePreset, setBasePreset] = useState<string | null>(
    style?.basePreset || null
  );
  const [tags, setTags] = useState<string[]>(style?.tags || []);
  const [newTag, setNewTag] = useState('');
  const [showIconPicker, setShowIconPicker] = useState(false);

  // 캐릭터 전용 상태
  const [imageData, setImageData] = useState<string | undefined>(
    isCharacter && style ? (style as CustomCharacter).imageData : undefined
  );

  // 프리셋 목록
  const presets = isCharacter ? CHARACTER_STYLE_PRESETS : GLOBAL_STYLE_PRESETS;
  const presetEntries = Object.entries(presets) as [string, { label: string; prompt: string; icon: string }][];

  // 태그 추가
  const handleAddTag = () => {
    const trimmedTag = newTag.trim();
    if (trimmedTag && !tags.includes(trimmedTag)) {
      setTags([...tags, trimmedTag]);
      setNewTag('');
    }
  };

  // 태그 삭제
  const handleRemoveTag = (tagToRemove: string) => {
    setTags(tags.filter(t => t !== tagToRemove));
  };

  // 저장
  const handleSave = () => {
    if (!name.trim() || !prompt.trim()) {
      return;
    }

    const now = new Date().toISOString();

    if (isCharacter) {
      const characterStyle: CustomCharacter = {
        id: style?.id || `custom-char-${Date.now()}`,
        name: name.trim(),
        prompt: prompt.trim(),
        icon,
        basePreset: basePreset as CharacterStyleId | null,
        imageData,
        tags,
        createdAt: style?.createdAt || now,
        updatedAt: now,
        source: style ? (style as CustomCharacter).source : 'manual'
      };
      onSave(characterStyle);
    } else {
      const globalStyle: CustomGlobalStyle = {
        id: style?.id || `custom-global-${Date.now()}`,
        name: name.trim(),
        prompt: prompt.trim(),
        icon,
        basePreset: basePreset as GlobalStyleId | null,
        tags,
        createdAt: style?.createdAt || now,
        updatedAt: now,
        source: style ? (style as CustomGlobalStyle).source : 'manual'
      };
      onSave(globalStyle);
    }
  };

  // 프리셋 선택 시 프롬프트 자동 채우기
  const handlePresetChange = (presetId: string) => {
    setBasePreset(presetId || null);
    if (presetId) {
      const presetEntry = presetEntries.find(([id]) => id === presetId);
      if (presetEntry) {
        const [, preset] = presetEntry;
        if (!prompt.trim()) {
          setPrompt(preset.prompt);
        }
        if (!icon || icon === '🎨' || icon === '👤') {
          setIcon(preset.icon);
        }
      }
    }
  };

  // 소스 라벨
  const getSourceLabel = (source?: string) => {
    switch (source) {
      case 'manual': return '수동';
      case 'llm': return 'LLM';
      case 'image': return '이미지분석';
      case 'import': return '가져오기';
      default: return '수동';
    }
  };

  return (
    <div className="style-editor-overlay" onClick={onCancel}>
      <div className="style-editor-modal" onClick={e => e.stopPropagation()}>
        {/* 헤더 */}
        <div className="style-editor-header">
          <h3>
            {isEditMode ? '스타일 편집' : '새 스타일 추가'}
            <span className="style-type-badge">
              {isCharacter ? '캐릭터' : '화풍'}
            </span>
          </h3>
          <button className="close-btn" onClick={onCancel}>
            <X size={18} />
          </button>
        </div>

        {/* 폼 */}
        <div className="style-editor-content">
          {/* 아이콘 선택 */}
          <div className="form-group">
            <label>아이콘</label>
            <div className="icon-selector">
              <button
                className="icon-button"
                onClick={() => setShowIconPicker(!showIconPicker)}
              >
                <span className="icon-preview">{icon}</span>
                <span>변경</span>
              </button>
              {showIconPicker && (
                <div className="icon-picker">
                  {EMOJI_ICONS.map(emoji => (
                    <button
                      key={emoji}
                      className={`icon-option ${icon === emoji ? 'selected' : ''}`}
                      onClick={() => {
                        setIcon(emoji);
                        setShowIconPicker(false);
                      }}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 이름 */}
          <div className="form-group">
            <label>이름</label>
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder={isCharacter ? '캐릭터 이름' : '스타일 이름'}
              maxLength={50}
            />
          </div>

          {/* 기반 프리셋 */}
          <div className="form-group">
            <label>기반 프리셋</label>
            <select
              value={basePreset || ''}
              onChange={e => handlePresetChange(e.target.value)}
            >
              <option value="">없음 (커스텀)</option>
              {presetEntries.map(([id, preset]) => (
                <option key={id} value={id}>
                  {preset.icon} {preset.label}
                </option>
              ))}
            </select>
          </div>

          {/* 프롬프트 */}
          <div className="form-group">
            <label>프롬프트</label>
            <textarea
              value={prompt}
              onChange={e => setPrompt(e.target.value)}
              placeholder={isCharacter
                ? '캐릭터 외형 설명 (예: A young girl with blue eyes...)'
                : '화풍/분위기 설명 (예: Studio Ghibli anime style...)'
              }
              rows={4}
            />
          </div>

          {/* 태그 */}
          <div className="form-group">
            <label><Tag size={14} /> 태그</label>
            <div className="tags-container">
              {tags.map(tag => (
                <span key={tag} className="tag">
                  #{tag}
                  <button onClick={() => handleRemoveTag(tag)}>
                    <X size={12} />
                  </button>
                </span>
              ))}
              <div className="tag-input-wrapper">
                <input
                  type="text"
                  value={newTag}
                  onChange={e => setNewTag(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddTag();
                    }
                  }}
                  placeholder="태그 추가"
                  maxLength={20}
                />
                <button
                  className="add-tag-btn"
                  onClick={handleAddTag}
                  disabled={!newTag.trim()}
                >
                  <Plus size={14} />
                </button>
              </div>
            </div>
          </div>

          {/* 메타 정보 */}
          {isEditMode && style && (
            <div className="meta-info">
              <span>생성: {new Date(style.createdAt).toLocaleDateString('ko-KR')}</span>
              <span>수정: {new Date(style.updatedAt).toLocaleDateString('ko-KR')}</span>
              <span>방식: {getSourceLabel(style.source)}</span>
            </div>
          )}
        </div>

        {/* 푸터 */}
        <div className="style-editor-footer">
          {isEditMode && onDelete && (
            <button className="delete-btn" onClick={onDelete}>
              <Trash2 size={16} />
              삭제
            </button>
          )}
          <div className="action-buttons">
            <button className="cancel-btn" onClick={onCancel}>
              취소
            </button>
            <button
              className="save-btn"
              onClick={handleSave}
              disabled={!name.trim() || !prompt.trim()}
            >
              <Save size={16} />
              저장
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default StyleEditor;
