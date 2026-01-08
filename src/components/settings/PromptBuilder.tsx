/**
 * 프롬프트 빌더 컴포넌트
 *
 * - 드래그앤드롭 모듈 순서 변경
 * - 실시간 프롬프트 미리보기
 * - 토큰 카운터
 * - 커스텀 모듈 추가
 */

import React, { useState, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  GripVertical, Check, X, Plus, Copy, RotateCcw,
  ChevronDown, ChevronUp, Eye, EyeOff, Pencil, Trash2,
  Sparkles, AlertCircle
} from 'lucide-react';
import { useImageGenerationSettings } from '../../contexts/SettingsContext';
import { PromptModule, PromptModuleCategory, DEFAULT_PROMPT_MODULES } from '../../types/settings';

// 카테고리별 정보
const CATEGORY_INFO: Record<PromptModuleCategory, { icon: string; name: string; color: string }> = {
  style: { icon: '🎨', name: '스타일', color: '#8b5cf6' },
  constraint: { icon: '🚫', name: '제약조건', color: '#ef4444' },
  quality: { icon: '✨', name: '품질', color: '#f59e0b' },
  character: { icon: '👤', name: '캐릭터', color: '#3b82f6' },
  scene: { icon: '🌄', name: '장면', color: '#10b981' }
};

// 토큰 추정 함수 (간단한 추정)
const estimateTokens = (text: string): number => {
  // 대략 4글자당 1토큰 (영어 기준)
  // 한글은 더 많은 토큰을 사용하지만 간단히 추정
  return Math.ceil(text.length / 4);
};

interface PromptBuilderProps {
  isOpen?: boolean;
  onClose?: () => void;
  standalone?: boolean; // 독립 컴포넌트로 사용 시
}

export const PromptBuilder: React.FC<PromptBuilderProps> = ({
  isOpen = true,
  onClose,
  standalone = false
}) => {
  const { t } = useTranslation();
  const { imageGeneration, updateImageGeneration } = useImageGenerationSettings();

  const [showPreview, setShowPreview] = useState(true);
  const [editingModuleId, setEditingModuleId] = useState<string | null>(null);
  const [editingTemplate, setEditingTemplate] = useState('');
  const [showAddModule, setShowAddModule] = useState(false);
  const [newModule, setNewModule] = useState({
    name: '',
    category: 'style' as PromptModuleCategory,
    template: ''
  });

  // 드래그 상태
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const modules = imageGeneration.promptModules;
  const sortedModules = useMemo(() =>
    [...modules].sort((a, b) => a.order - b.order),
    [modules]
  );

  // 프롬프트 미리보기 생성
  const promptPreview = useMemo(() => {
    const parts: string[] = [];

    // 스타일
    if (imageGeneration.style.baseStyle) {
      parts.push(`[Style]\n${imageGeneration.style.baseStyle}`);
    }

    // 활성화된 모듈들
    const enabledModules = sortedModules.filter(m => m.enabled);
    for (const module of enabledModules) {
      parts.push(`[${module.name}]\n${module.template}`);
    }

    // 추가 프롬프트
    if (imageGeneration.additionalPrompt) {
      parts.push(`[Additional]\n${imageGeneration.additionalPrompt}`);
    }

    // 네거티브 프롬프트
    if (imageGeneration.negativePrompt) {
      parts.push(`[Negative]\n${imageGeneration.negativePrompt}`);
    }

    return parts.join('\n\n');
  }, [imageGeneration, sortedModules]);

  // 토큰 수 계산
  const tokenCount = useMemo(() => estimateTokens(promptPreview), [promptPreview]);

  // 모듈 토글
  const handleModuleToggle = useCallback((moduleId: string) => {
    const updatedModules = modules.map(m =>
      m.id === moduleId ? { ...m, enabled: !m.enabled } : m
    );
    updateImageGeneration({ promptModules: updatedModules });
  }, [modules, updateImageGeneration]);

  // 모듈 삭제
  const handleModuleDelete = useCallback((moduleId: string) => {
    const updatedModules = modules.filter(m => m.id !== moduleId);
    // 순서 재정렬
    updatedModules.forEach((m, i) => m.order = i + 1);
    updateImageGeneration({ promptModules: updatedModules });
  }, [modules, updateImageGeneration]);

  // 모듈 편집 시작
  const handleEditStart = useCallback((module: PromptModule) => {
    setEditingModuleId(module.id);
    setEditingTemplate(module.template);
  }, []);

  // 모듈 편집 저장
  const handleEditSave = useCallback(() => {
    if (!editingModuleId) return;

    const updatedModules = modules.map(m =>
      m.id === editingModuleId ? { ...m, template: editingTemplate } : m
    );
    updateImageGeneration({ promptModules: updatedModules });
    setEditingModuleId(null);
    setEditingTemplate('');
  }, [editingModuleId, editingTemplate, modules, updateImageGeneration]);

  // 모듈 편집 취소
  const handleEditCancel = useCallback(() => {
    setEditingModuleId(null);
    setEditingTemplate('');
  }, []);

  // 새 모듈 추가
  const handleAddModule = useCallback(() => {
    if (!newModule.name.trim() || !newModule.template.trim()) return;

    const newId = `custom-${Date.now()}`;
    const maxOrder = Math.max(...modules.map(m => m.order), 0);

    const moduleToAdd: PromptModule = {
      id: newId,
      name: newModule.name.trim(),
      category: newModule.category,
      enabled: true,
      order: maxOrder + 1,
      template: newModule.template.trim()
    };

    updateImageGeneration({
      promptModules: [...modules, moduleToAdd]
    });

    setNewModule({ name: '', category: 'style', template: '' });
    setShowAddModule(false);
  }, [newModule, modules, updateImageGeneration]);

  // 모듈 초기화
  const handleResetModules = useCallback(() => {
    updateImageGeneration({ promptModules: DEFAULT_PROMPT_MODULES });
  }, [updateImageGeneration]);

  // 드래그 시작
  const handleDragStart = useCallback((index: number) => {
    setDraggedIndex(index);
  }, []);

  // 드래그 오버
  const handleDragOver = useCallback((e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (draggedIndex !== null && draggedIndex !== index) {
      setDragOverIndex(index);
    }
  }, [draggedIndex]);

  // 드래그 종료
  const handleDragEnd = useCallback(() => {
    if (draggedIndex !== null && dragOverIndex !== null && draggedIndex !== dragOverIndex) {
      const newModules = [...modules];
      const draggedModule = sortedModules[draggedIndex];
      const targetModule = sortedModules[dragOverIndex];

      // 순서 교환
      const updatedModules = newModules.map(m => {
        if (m.id === draggedModule.id) {
          return { ...m, order: targetModule.order };
        }
        if (m.id === targetModule.id) {
          return { ...m, order: draggedModule.order };
        }
        return m;
      });

      updateImageGeneration({ promptModules: updatedModules });
    }

    setDraggedIndex(null);
    setDragOverIndex(null);
  }, [draggedIndex, dragOverIndex, modules, sortedModules, updateImageGeneration]);

  // 프롬프트 복사
  const handleCopyPrompt = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(promptPreview);
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  }, [promptPreview]);

  // 활성화된 모듈 수
  const activeModulesCount = modules.filter(m => m.enabled).length;

  if (!isOpen) return null;

  const content = (
    <div className="prompt-builder">
      {/* 헤더 */}
      <div className="pb-header">
        <div className="pb-header-left">
          <Sparkles size={20} />
          <h3>{t('promptBuilder.title', '프롬프트 빌더')}</h3>
          <span className="pb-module-count">
            {activeModulesCount}개 활성
          </span>
        </div>
        <div className="pb-header-actions">
          <button
            className="btn-icon"
            onClick={() => setShowPreview(!showPreview)}
            title={showPreview ? '미리보기 숨기기' : '미리보기 보기'}
          >
            {showPreview ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
          <button
            className="btn-icon"
            onClick={handleResetModules}
            title="기본값으로 리셋"
          >
            <RotateCcw size={16} />
          </button>
          {onClose && (
            <button className="btn-icon" onClick={onClose}>
              <X size={16} />
            </button>
          )}
        </div>
      </div>

      <div className={`pb-content ${showPreview ? 'with-preview' : ''}`}>
        {/* 모듈 목록 */}
        <div className="pb-modules-section">
          <div className="pb-modules-header">
            <span>드래그하여 순서 변경</span>
            <button
              className="btn-text"
              onClick={() => setShowAddModule(true)}
            >
              <Plus size={14} />
              커스텀 모듈 추가
            </button>
          </div>

          <div className="pb-modules-list">
            {sortedModules.map((module, index) => {
              const categoryInfo = CATEGORY_INFO[module.category];
              const isEditing = editingModuleId === module.id;
              const isDragging = draggedIndex === index;
              const isDragOver = dragOverIndex === index;

              return (
                <div
                  key={module.id}
                  className={`pb-module-item ${module.enabled ? 'enabled' : 'disabled'} ${isDragging ? 'dragging' : ''} ${isDragOver ? 'drag-over' : ''}`}
                  draggable={!isEditing}
                  onDragStart={() => handleDragStart(index)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDragEnd={handleDragEnd}
                >
                  <div className="pb-module-drag">
                    <GripVertical size={14} />
                  </div>

                  <button
                    className="pb-module-toggle"
                    onClick={() => handleModuleToggle(module.id)}
                  >
                    {module.enabled ? <Check size={14} /> : <X size={14} />}
                  </button>

                  <span
                    className="pb-module-category"
                    style={{ backgroundColor: `${categoryInfo.color}20`, color: categoryInfo.color }}
                  >
                    {categoryInfo.icon}
                  </span>

                  <div className="pb-module-content">
                    <div className="pb-module-header">
                      <span className="pb-module-name">{module.name}</span>
                      <div className="pb-module-actions">
                        {!isEditing && (
                          <>
                            <button
                              className="btn-icon sm"
                              onClick={() => handleEditStart(module)}
                              title="편집"
                            >
                              <Pencil size={12} />
                            </button>
                            {module.id.startsWith('custom-') && (
                              <button
                                className="btn-icon sm danger"
                                onClick={() => handleModuleDelete(module.id)}
                                title="삭제"
                              >
                                <Trash2 size={12} />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>

                    {isEditing ? (
                      <div className="pb-module-edit">
                        <textarea
                          value={editingTemplate}
                          onChange={(e) => setEditingTemplate(e.target.value)}
                          rows={3}
                          autoFocus
                        />
                        <div className="pb-module-edit-actions">
                          <button className="btn-sm primary" onClick={handleEditSave}>
                            저장
                          </button>
                          <button className="btn-sm" onClick={handleEditCancel}>
                            취소
                          </button>
                        </div>
                      </div>
                    ) : (
                      <span className="pb-module-template">
                        {module.template.length > 80
                          ? module.template.substring(0, 80) + '...'
                          : module.template}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* 새 모듈 추가 폼 */}
          {showAddModule && (
            <div className="pb-add-module">
              <h4>새 커스텀 모듈</h4>
              <div className="form-group">
                <label>모듈 이름</label>
                <input
                  type="text"
                  value={newModule.name}
                  onChange={(e) => setNewModule({ ...newModule, name: e.target.value })}
                  placeholder="예: 판타지 분위기"
                />
              </div>
              <div className="form-group">
                <label>카테고리</label>
                <select
                  value={newModule.category}
                  onChange={(e) => setNewModule({ ...newModule, category: e.target.value as PromptModuleCategory })}
                >
                  {Object.entries(CATEGORY_INFO).map(([key, info]) => (
                    <option key={key} value={key}>
                      {info.icon} {info.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>프롬프트 템플릿</label>
                <textarea
                  value={newModule.template}
                  onChange={(e) => setNewModule({ ...newModule, template: e.target.value })}
                  placeholder="예: 판타지 분위기, 마법 조명, 신비로운 빛..."
                  rows={3}
                />
              </div>
              <div className="pb-add-module-actions">
                <button
                  className="btn-primary"
                  onClick={handleAddModule}
                  disabled={!newModule.name.trim() || !newModule.template.trim()}
                >
                  추가
                </button>
                <button className="btn-secondary" onClick={() => setShowAddModule(false)}>
                  취소
                </button>
              </div>
            </div>
          )}

          {/* 추가/네거티브 프롬프트 */}
          <div className="pb-extra-prompts">
            <div className="form-group">
              <label>
                추가 지시사항
                <span className="hint">모든 이미지에 추가됩니다</span>
              </label>
              <textarea
                value={imageGeneration.additionalPrompt}
                onChange={(e) => updateImageGeneration({ additionalPrompt: e.target.value })}
                placeholder="따뜻한 조명, 골든 아워 분위기..."
                rows={2}
              />
            </div>

            <div className="form-group">
              <label>
                제외 지시사항 (Negative)
                <span className="hint">피해야 할 요소들</span>
              </label>
              <textarea
                value={imageGeneration.negativePrompt}
                onChange={(e) => updateImageGeneration({ negativePrompt: e.target.value })}
                placeholder="흐릿한, 저품질, 왜곡된 얼굴, 추가 팔다리..."
                rows={2}
              />
            </div>
          </div>
        </div>

        {/* 미리보기 */}
        {showPreview && (
          <div className="pb-preview-section">
            <div className="pb-preview-header">
              <span>최종 프롬프트 미리보기</span>
              <div className="pb-preview-actions">
                <span className="pb-token-count">
                  약 {tokenCount.toLocaleString()} 토큰
                </span>
                <button className="btn-icon" onClick={handleCopyPrompt} title="복사">
                  <Copy size={14} />
                </button>
              </div>
            </div>
            <div className="pb-preview-content">
              <pre>{promptPreview || '(프롬프트가 비어있습니다)'}</pre>
            </div>
            {tokenCount > 2000 && (
              <div className="pb-token-warning">
                <AlertCircle size={14} />
                토큰 수가 많습니다. 일부 AI 모델에서 잘릴 수 있습니다.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );

  if (standalone) {
    return content;
  }

  return (
    <div className="prompt-builder-modal">
      {content}
    </div>
  );
};

export default PromptBuilder;
