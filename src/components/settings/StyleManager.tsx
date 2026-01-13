/**
 * 스타일 관리 컴포넌트
 * Phase 6: 스타일 관리 강화
 *
 * - 커스텀 스타일 목록 표시
 * - 검색, 추가, 편집, 삭제
 * - 내보내기/가져오기
 */

import React, { useState, useRef, useMemo } from 'react';
import {
  Search, Plus, Download, Upload, Edit2, Trash2, Tag,
  Palette, User, AlertCircle, CheckCircle, Info, Wand2
} from 'lucide-react';
import { useStyleSettings } from '../../contexts/SettingsContext';
import {
  CustomGlobalStyle,
  CustomCharacter,
  GLOBAL_STYLE_PRESETS,
  CHARACTER_STYLE_PRESETS,
  GlobalStyleId,
  CharacterStyleId
} from '../../types/settings';
import {
  exportStyles,
  downloadStyleFile,
  readStyleFile,
  parseStyleImport,
  mergeStyles,
  replaceStyles,
  searchStyles
} from '../../utils/styleExport';
import { StyleEditor } from './StyleEditor';
import { SmartStyleInput } from './SmartStyleInput';

interface StyleManagerProps {
  className?: string;
}

export const StyleManager: React.FC<StyleManagerProps> = ({ className }) => {
  const {
    customGlobalStyles,
    customCharacters,
    addCustomGlobalStyle,
    removeCustomGlobalStyle,
    updateCustomGlobalStyle,
    addCustomCharacter,
    removeCustomCharacter,
    updateCustomCharacter
  } = useStyleSettings();

  // 상태
  const [searchQuery, setSearchQuery] = useState('');
  const [editingStyle, setEditingStyle] = useState<{
    type: 'global' | 'character';
    style: CustomGlobalStyle | CustomCharacter | null;
  } | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [notification, setNotification] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);
  const [showSmartInput, setShowSmartInput] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // 검색 결과
  const filteredStyles = useMemo(() => {
    return searchStyles(searchQuery, customGlobalStyles, customCharacters);
  }, [searchQuery, customGlobalStyles, customCharacters]);

  // 알림 표시
  const showNotification = (type: 'success' | 'error' | 'info', message: string) => {
    setNotification({ type, message });
    setTimeout(() => setNotification(null), 3000);
  };

  // 내보내기
  const handleExport = () => {
    if (customGlobalStyles.length === 0 && customCharacters.length === 0) {
      showNotification('info', '내보낼 커스텀 스타일이 없습니다.');
      return;
    }

    const json = exportStyles(customGlobalStyles, customCharacters);
    const timestamp = new Date().toISOString().split('T')[0];
    downloadStyleFile(json, `ganasu-styles-${timestamp}.json`);
    showNotification('success', `${customGlobalStyles.length + customCharacters.length}개 스타일을 내보냈습니다.`);
  };

  // 가져오기
  const handleImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const content = await readStyleFile(file);
      const parseResult = parseStyleImport(content);

      if (!parseResult.success || !parseResult.data) {
        showNotification('error', parseResult.error || '파일 파싱 실패');
        return;
      }

      const { globalStyles, characterStyles } = parseResult.data;

      if (importMode === 'replace') {
        // 기존 스타일 모두 삭제 후 추가
        customGlobalStyles.forEach(s => removeCustomGlobalStyle(s.id));
        customCharacters.forEach(c => removeCustomCharacter(c.id));

        const result = replaceStyles({ globals: globalStyles, characters: characterStyles });
        result.replaced.globals.forEach(s => {
          addCustomGlobalStyle({
            name: s.name,
            prompt: s.prompt,
            icon: s.icon,
            basePreset: s.basePreset,
            tags: s.tags,
            source: 'import'
          });
        });
        result.replaced.characters.forEach(c => {
          addCustomCharacter({
            name: c.name,
            prompt: c.prompt,
            icon: c.icon,
            basePreset: c.basePreset,
            imageData: c.imageData,
            tags: c.tags,
            source: 'import'
          });
        });

        showNotification('success', `${result.stats.replaced}개 스타일을 교체했습니다.`);
      } else {
        // 병합
        const result = mergeStyles(
          { globals: customGlobalStyles, characters: customCharacters },
          { globals: globalStyles, characters: characterStyles }
        );

        // 새로운 스타일만 추가
        const newGlobals = result.merged.globals.filter(
          s => !customGlobalStyles.find(existing => existing.id === s.id)
        );
        const newChars = result.merged.characters.filter(
          c => !customCharacters.find(existing => existing.id === c.id)
        );

        newGlobals.forEach(s => {
          addCustomGlobalStyle({
            name: s.name,
            prompt: s.prompt,
            icon: s.icon,
            basePreset: s.basePreset,
            tags: s.tags,
            source: 'import'
          });
        });
        newChars.forEach(c => {
          addCustomCharacter({
            name: c.name,
            prompt: c.prompt,
            icon: c.icon,
            basePreset: c.basePreset,
            imageData: c.imageData,
            tags: c.tags,
            source: 'import'
          });
        });

        showNotification('success',
          `${result.stats.added}개 추가, ${result.stats.skipped}개 건너뜀`
        );
      }
    } catch (e) {
      showNotification('error', `가져오기 실패: ${e instanceof Error ? e.message : '알 수 없는 오류'}`);
    }

    // 파일 입력 초기화
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // 스타일 저장
  const handleSaveStyle = (style: CustomGlobalStyle | CustomCharacter) => {
    if (!editingStyle) return;

    if (editingStyle.type === 'global') {
      if (editingStyle.style) {
        // 편집
        updateCustomGlobalStyle(style.id, style as CustomGlobalStyle);
      } else {
        // 새로 추가
        addCustomGlobalStyle({
          name: style.name,
          prompt: style.prompt,
          icon: style.icon,
          basePreset: (style as CustomGlobalStyle).basePreset,
          tags: style.tags,
          source: 'manual'
        });
      }
    } else {
      if (editingStyle.style) {
        // 편집
        updateCustomCharacter(style.id, style as CustomCharacter);
      } else {
        // 새로 추가
        const charStyle = style as CustomCharacter;
        addCustomCharacter({
          name: charStyle.name,
          prompt: charStyle.prompt,
          icon: charStyle.icon,
          basePreset: charStyle.basePreset,
          imageData: charStyle.imageData,
          tags: charStyle.tags,
          source: 'manual'
        });
      }
    }

    setEditingStyle(null);
    showNotification('success', editingStyle.style ? '스타일을 수정했습니다.' : '스타일을 추가했습니다.');
  };

  // 스타일 삭제
  const handleDeleteStyle = () => {
    if (!editingStyle?.style) return;

    if (editingStyle.type === 'global') {
      removeCustomGlobalStyle(editingStyle.style.id);
    } else {
      removeCustomCharacter(editingStyle.style.id);
    }

    setEditingStyle(null);
    showNotification('success', '스타일을 삭제했습니다.');
  };

  // 프리셋 라벨 가져오기
  const getPresetLabel = (type: 'global' | 'character', presetId: string | null) => {
    if (!presetId) return '없음';

    if (type === 'global') {
      const preset = GLOBAL_STYLE_PRESETS[presetId as GlobalStyleId];
      return preset ? `${preset.icon} ${preset.label}` : presetId;
    } else {
      const preset = CHARACTER_STYLE_PRESETS[presetId as CharacterStyleId];
      return preset ? `${preset.icon} ${preset.label}` : presetId;
    }
  };

  // 소스 라벨
  const getSourceLabel = (source: string) => {
    switch (source) {
      case 'manual': return '수동';
      case 'llm': return 'LLM';
      case 'image': return '이미지';
      case 'import': return '가져오기';
      default: return source;
    }
  };

  return (
    <div className={`style-manager ${className || ''}`}>
      {/* 헤더 */}
      <div className="style-manager-header">
        <div className="search-box">
          <Search size={16} />
          <input
            type="text"
            placeholder="스타일 검색..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
          />
        </div>
        <div className="header-actions">
          <button
            className="action-btn smart-btn"
            onClick={() => setShowSmartInput(!showSmartInput)}
          >
            <Wand2 size={16} />
            스마트 생성
          </button>
          <select
            value={importMode}
            onChange={e => setImportMode(e.target.value as 'merge' | 'replace')}
            className="import-mode-select"
          >
            <option value="merge">병합</option>
            <option value="replace">교체</option>
          </select>
          <button className="action-btn" onClick={() => fileInputRef.current?.click()}>
            <Upload size={16} />
            가져오기
          </button>
          <button className="action-btn" onClick={handleExport}>
            <Download size={16} />
            내보내기
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            onChange={handleImport}
            style={{ display: 'none' }}
          />
        </div>
      </div>

      {/* 스마트 스타일 입력 패널 */}
      {showSmartInput && (
        <div className="smart-input-panel">
          <SmartStyleInput
            onClose={() => {
              setShowSmartInput(false);
              showNotification('success', '스타일이 저장되었습니다.');
            }}
          />
        </div>
      )}

      {/* 알림 */}
      {notification && (
        <div className={`style-notification ${notification.type}`}>
          {notification.type === 'success' && <CheckCircle size={16} />}
          {notification.type === 'error' && <AlertCircle size={16} />}
          {notification.type === 'info' && <Info size={16} />}
          <span>{notification.message}</span>
        </div>
      )}

      {/* 전체 스타일 (화풍) 섹션 */}
      <div className="style-section">
        <div className="section-header">
          <div className="section-title">
            <Palette size={18} />
            <span>전체 스타일 (화풍)</span>
            <span className="count">{filteredStyles.globals.length}</span>
          </div>
          <button
            className="add-btn"
            onClick={() => setEditingStyle({ type: 'global', style: null })}
          >
            <Plus size={14} />
            추가
          </button>
        </div>

        <div className="style-list">
          {filteredStyles.globals.length === 0 ? (
            <div className="empty-state">
              <p>커스텀 화풍 스타일이 없습니다.</p>
              <button onClick={() => setEditingStyle({ type: 'global', style: null })}>
                <Plus size={14} /> 새 스타일 추가
              </button>
            </div>
          ) : (
            filteredStyles.globals.map(style => (
              <div key={style.id} className="style-item">
                <div className="style-icon">{style.icon || '🎨'}</div>
                <div className="style-info">
                  <div className="style-name">{style.name}</div>
                  <div className="style-preset">
                    기반: {getPresetLabel('global', style.basePreset)}
                  </div>
                  <div className="style-prompt">{style.prompt}</div>
                  <div className="style-meta">
                    {style.tags.length > 0 && (
                      <div className="style-tags">
                        {style.tags.map(tag => (
                          <span key={tag} className="tag">#{tag}</span>
                        ))}
                      </div>
                    )}
                    <span className="source">생성: {getSourceLabel(style.source)}</span>
                  </div>
                </div>
                <div className="style-actions">
                  <button
                    className="edit-btn"
                    onClick={() => setEditingStyle({ type: 'global', style })}
                  >
                    <Edit2 size={14} />
                  </button>
                  <button
                    className="delete-btn"
                    onClick={() => {
                      if (confirm('이 스타일을 삭제하시겠습니까?')) {
                        removeCustomGlobalStyle(style.id);
                        showNotification('success', '스타일을 삭제했습니다.');
                      }
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* 캐릭터 스타일 섹션 */}
      <div className="style-section">
        <div className="section-header">
          <div className="section-title">
            <User size={18} />
            <span>캐릭터 스타일</span>
            <span className="count">{filteredStyles.characters.length}</span>
          </div>
          <button
            className="add-btn"
            onClick={() => setEditingStyle({ type: 'character', style: null })}
          >
            <Plus size={14} />
            추가
          </button>
        </div>

        <div className="style-list">
          {filteredStyles.characters.length === 0 ? (
            <div className="empty-state">
              <p>커스텀 캐릭터 스타일이 없습니다.</p>
              <button onClick={() => setEditingStyle({ type: 'character', style: null })}>
                <Plus size={14} /> 새 캐릭터 추가
              </button>
            </div>
          ) : (
            filteredStyles.characters.map(style => (
              <div key={style.id} className="style-item character">
                {style.thumbnailData || style.imageData ? (
                  <img
                    src={style.thumbnailData || style.imageData}
                    alt={style.name}
                    className="style-thumbnail"
                  />
                ) : (
                  <div className="style-icon">{style.icon || '👤'}</div>
                )}
                <div className="style-info">
                  <div className="style-name">{style.name}</div>
                  <div className="style-preset">
                    기반: {getPresetLabel('character', style.basePreset)}
                  </div>
                  <div className="style-prompt">{style.prompt}</div>
                  <div className="style-meta">
                    {style.tags.length > 0 && (
                      <div className="style-tags">
                        {style.tags.map(tag => (
                          <span key={tag} className="tag">#{tag}</span>
                        ))}
                      </div>
                    )}
                    <span className="source">생성: {getSourceLabel(style.source)}</span>
                  </div>
                </div>
                <div className="style-actions">
                  <button
                    className="edit-btn"
                    onClick={() => setEditingStyle({ type: 'character', style })}
                  >
                    <Edit2 size={14} />
                  </button>
                  <button
                    className="delete-btn"
                    onClick={() => {
                      if (confirm('이 캐릭터 스타일을 삭제하시겠습니까?')) {
                        removeCustomCharacter(style.id);
                        showNotification('success', '캐릭터 스타일을 삭제했습니다.');
                      }
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* 도움말 */}
      <div className="style-help">
        <Info size={14} />
        <span>
          커스텀 스타일을 추가하려면 [+ 추가] 버튼을 클릭하세요.
          스타일을 파일로 내보내고 다른 프로젝트에서 가져올 수 있습니다.
        </span>
      </div>

      {/* 편집 모달 */}
      {editingStyle && (
        <StyleEditor
          type={editingStyle.type}
          style={editingStyle.style}
          onSave={handleSaveStyle}
          onCancel={() => setEditingStyle(null)}
          onDelete={editingStyle.style ? handleDeleteStyle : undefined}
        />
      )}
    </div>
  );
};

export default StyleManager;
