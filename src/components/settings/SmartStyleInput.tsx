/**
 * SmartStyleInput - 스마트 스타일 입력 컴포넌트
 * Phase 7: 스마트 스타일 입력
 *
 * 자연어, JSON, 이미지 분석을 통해 스타일 생성
 */

import React, { useState, useRef, useCallback } from 'react';
import {
  Wand2, FileJson, Image, Upload, Sparkles, Loader2,
  CheckCircle, AlertCircle, Edit2, X, Save
} from 'lucide-react';
import { useStyleSettings } from '../../contexts/SettingsContext';
import {
  GLOBAL_STYLE_PRESETS,
  CHARACTER_STYLE_PRESETS,
  GlobalStyleId,
  CharacterStyleId
} from '../../types/settings';
import { StyleParseResult } from '../../types';

type InputMode = 'smart' | 'json' | 'image';

interface ParsedResult {
  name: string;
  globalStyle: {
    base: string | null;
    additionalPrompt: string;
  };
  characterStyle: {
    base: string;
    additionalPrompt: string;
  };
  constraints: {
    noText: boolean;
    singleCut: boolean;
    fullFrame: boolean;
  };
  confidence: number;
  reasoning: string;
}

interface SmartStyleInputProps {
  className?: string;
  onClose?: () => void;
}

export const SmartStyleInput: React.FC<SmartStyleInputProps> = ({
  className,
  onClose
}) => {
  const { addCustomGlobalStyle, addCustomCharacter } = useStyleSettings();

  // 상태
  const [mode, setMode] = useState<InputMode>('smart');
  const [inputText, setInputText] = useState('');
  const [jsonInput, setJsonInput] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageDescription, setImageDescription] = useState('');

  const [isLoading, setIsLoading] = useState(false);
  const [parsedResult, setParsedResult] = useState<ParsedResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editedResult, setEditedResult] = useState<ParsedResult | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // 이미지 파일 처리
  const handleImageSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImageFile(file);

    const reader = new FileReader();
    reader.onload = (event) => {
      setImagePreview(event.target?.result as string);
    };
    reader.readAsDataURL(file);
  }, []);

  // 이미지 제거
  const handleRemoveImage = useCallback(() => {
    setImageFile(null);
    setImagePreview(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, []);

  // 스마트 분석 실행
  const handleAnalyze = async () => {
    setIsLoading(true);
    setError(null);
    setParsedResult(null);

    try {
      let result: StyleParseResult;

      if (mode === 'smart') {
        if (!inputText.trim()) {
          throw new Error('스타일 설명을 입력해주세요.');
        }

        result = await window.electronAPI.parseStyle({
          type: 'text',
          content: inputText.trim()
        });
      } else if (mode === 'json') {
        // JSON 직접 입력
        try {
          const parsed = JSON.parse(jsonInput);
          setParsedResult({
            name: parsed.name || '커스텀 스타일',
            globalStyle: {
              base: parsed.globalStyle?.base || null,
              additionalPrompt: parsed.globalStyle?.additionalPrompt || ''
            },
            characterStyle: {
              base: parsed.characterStyle?.base || 'none',
              additionalPrompt: parsed.characterStyle?.additionalPrompt || ''
            },
            constraints: {
              noText: parsed.constraints?.noText ?? true,
              singleCut: parsed.constraints?.singleCut ?? true,
              fullFrame: parsed.constraints?.fullFrame ?? true
            },
            confidence: 1.0,
            reasoning: 'JSON 직접 입력'
          });
          setIsLoading(false);
          return;
        } catch (e) {
          throw new Error('JSON 형식이 올바르지 않습니다.');
        }
      } else {
        // 이미지 분석
        if (!imagePreview) {
          throw new Error('이미지를 먼저 선택해주세요.');
        }

        result = await window.electronAPI.parseStyle({
          type: 'image',
          content: imageDescription || '이 이미지의 스타일을 분석해주세요',
          imageData: imagePreview
        });
      }

      if (result.success && result.result) {
        setParsedResult(result.result);
      } else {
        throw new Error(result.error || '분석에 실패했습니다.');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : '알 수 없는 오류');
    } finally {
      setIsLoading(false);
    }
  };

  // 결과 편집 시작
  const handleStartEdit = () => {
    if (parsedResult) {
      setEditedResult({ ...parsedResult });
      setIsEditing(true);
    }
  };

  // 결과 저장
  const handleSave = () => {
    const resultToSave = editedResult || parsedResult;
    if (!resultToSave) return;

    // 전체 스타일 저장
    if (resultToSave.globalStyle.base || resultToSave.globalStyle.additionalPrompt) {
      addCustomGlobalStyle({
        name: resultToSave.name,
        prompt: resultToSave.globalStyle.additionalPrompt,
        basePreset: resultToSave.globalStyle.base as GlobalStyleId | null,
        icon: getPresetIcon('global', resultToSave.globalStyle.base),
        tags: ['AI생성'],
        source: 'llm'  // GlobalStyle은 'image' 소스 지원하지 않음
      });
    }

    // 캐릭터 스타일 저장 (none이 아닌 경우)
    if (resultToSave.characterStyle.base && resultToSave.characterStyle.base !== 'none') {
      addCustomCharacter({
        name: `${resultToSave.name} 캐릭터`,
        prompt: resultToSave.characterStyle.additionalPrompt,
        basePreset: resultToSave.characterStyle.base as CharacterStyleId,
        icon: getPresetIcon('character', resultToSave.characterStyle.base),
        tags: ['AI생성'],
        source: mode === 'image' ? 'image' : 'llm'
      });
    }

    // 초기화
    setParsedResult(null);
    setEditedResult(null);
    setIsEditing(false);
    setInputText('');
    setJsonInput('');
    setImageFile(null);
    setImagePreview(null);

    if (onClose) {
      onClose();
    }
  };

  // 프리셋 아이콘 가져오기
  const getPresetIcon = (type: 'global' | 'character', presetId: string | null): string => {
    if (!presetId) return type === 'global' ? '🎨' : '👤';

    if (type === 'global') {
      const preset = GLOBAL_STYLE_PRESETS[presetId as GlobalStyleId];
      return preset?.icon || '🎨';
    } else {
      const preset = CHARACTER_STYLE_PRESETS[presetId as CharacterStyleId];
      return preset?.icon || '👤';
    }
  };

  // 프리셋 라벨 가져오기
  const getPresetLabel = (type: 'global' | 'character', presetId: string | null): string => {
    if (!presetId || presetId === 'none') return '없음';

    if (type === 'global') {
      const preset = GLOBAL_STYLE_PRESETS[presetId as GlobalStyleId];
      return preset ? `${preset.icon} ${preset.label}` : presetId;
    } else {
      const preset = CHARACTER_STYLE_PRESETS[presetId as CharacterStyleId];
      return preset ? `${preset.icon} ${preset.label}` : presetId;
    }
  };

  // 편집 중인 값 또는 원본 값
  const displayResult = isEditing ? editedResult : parsedResult;

  return (
    <div className={`smart-style-input ${className || ''}`}>
      {/* 탭 선택 */}
      <div className="input-tabs">
        <button
          className={`tab ${mode === 'smart' ? 'active' : ''}`}
          onClick={() => setMode('smart')}
        >
          <Wand2 size={16} />
          스마트 입력
        </button>
        <button
          className={`tab ${mode === 'json' ? 'active' : ''}`}
          onClick={() => setMode('json')}
        >
          <FileJson size={16} />
          JSON 입력
        </button>
        <button
          className={`tab ${mode === 'image' ? 'active' : ''}`}
          onClick={() => setMode('image')}
        >
          <Image size={16} />
          이미지 분석
        </button>
      </div>

      {/* 입력 영역 */}
      <div className="input-area">
        {mode === 'smart' && (
          <div className="smart-input">
            <textarea
              placeholder="원하는 스타일을 자유롭게 설명해주세요...&#10;&#10;예: &quot;지브리 느낌인데 밤 분위기로, 캐릭터는 여우가면 소녀가 좋겠어&quot;&#10;&#10;또는 &quot;어두운 사이버펑크 도시, 네온 조명, 홀로그램 광고판&quot;"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              rows={5}
            />
          </div>
        )}

        {mode === 'json' && (
          <div className="json-input">
            <textarea
              placeholder={`JSON 형식으로 스타일을 입력하세요...

{
  "name": "스타일 이름",
  "globalStyle": {
    "base": "cinematic",
    "additionalPrompt": "추가 프롬프트"
  },
  "characterStyle": {
    "base": "none",
    "additionalPrompt": ""
  },
  "constraints": {
    "noText": true,
    "singleCut": true,
    "fullFrame": true
  }
}`}
              value={jsonInput}
              onChange={(e) => setJsonInput(e.target.value)}
              rows={10}
              className="mono"
            />
          </div>
        )}

        {mode === 'image' && (
          <div className="image-input">
            {imagePreview ? (
              <div className="image-preview-container">
                <img src={imagePreview} alt="Preview" className="image-preview" />
                <button className="remove-image" onClick={handleRemoveImage}>
                  <X size={16} />
                </button>
              </div>
            ) : (
              <div
                className="image-dropzone"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={32} />
                <p>이미지를 클릭하여 업로드</p>
                <span>PNG, JPG, WEBP 지원</span>
              </div>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleImageSelect}
              style={{ display: 'none' }}
            />
            <input
              type="text"
              placeholder="이미지에 대한 추가 설명 (선택사항)"
              value={imageDescription}
              onChange={(e) => setImageDescription(e.target.value)}
              className="image-description"
            />
          </div>
        )}

        {/* 분석 버튼 */}
        <button
          className="analyze-btn"
          onClick={handleAnalyze}
          disabled={isLoading}
        >
          {isLoading ? (
            <>
              <Loader2 size={16} className="spinning" />
              분석 중...
            </>
          ) : (
            <>
              <Sparkles size={16} />
              {mode === 'json' ? '파싱하기' : '분석하기'}
            </>
          )}
        </button>
      </div>

      {/* 에러 표시 */}
      {error && (
        <div className="parse-error">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* 결과 미리보기 */}
      {displayResult && (
        <div className="parse-result">
          <div className="result-header">
            <span className="result-title">미리보기</span>
            <span className="confidence">
              <CheckCircle size={14} />
              신뢰도: {Math.round(displayResult.confidence * 100)}%
            </span>
          </div>

          <div className="result-content">
            {isEditing ? (
              // 편집 모드
              <div className="edit-form">
                <div className="form-group">
                  <label>이름</label>
                  <input
                    type="text"
                    value={editedResult?.name || ''}
                    onChange={(e) => setEditedResult(prev =>
                      prev ? { ...prev, name: e.target.value } : null
                    )}
                  />
                </div>

                <div className="form-group">
                  <label>전체 스타일</label>
                  <select
                    value={editedResult?.globalStyle.base || ''}
                    onChange={(e) => setEditedResult(prev =>
                      prev ? {
                        ...prev,
                        globalStyle: { ...prev.globalStyle, base: e.target.value || null }
                      } : null
                    )}
                  >
                    <option value="">없음</option>
                    {Object.entries(GLOBAL_STYLE_PRESETS).map(([id, preset]) => (
                      <option key={id} value={id}>{preset.icon} {preset.label}</option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>전체 스타일 프롬프트</label>
                  <textarea
                    value={editedResult?.globalStyle.additionalPrompt || ''}
                    onChange={(e) => setEditedResult(prev =>
                      prev ? {
                        ...prev,
                        globalStyle: { ...prev.globalStyle, additionalPrompt: e.target.value }
                      } : null
                    )}
                    rows={3}
                  />
                </div>

                <div className="form-group">
                  <label>캐릭터 스타일</label>
                  <select
                    value={editedResult?.characterStyle.base || 'none'}
                    onChange={(e) => setEditedResult(prev =>
                      prev ? {
                        ...prev,
                        characterStyle: { ...prev.characterStyle, base: e.target.value }
                      } : null
                    )}
                  >
                    <option value="none">없음</option>
                    {Object.entries(CHARACTER_STYLE_PRESETS).map(([id, preset]) => (
                      <option key={id} value={id}>{preset.icon} {preset.label}</option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>캐릭터 프롬프트</label>
                  <textarea
                    value={editedResult?.characterStyle.additionalPrompt || ''}
                    onChange={(e) => setEditedResult(prev =>
                      prev ? {
                        ...prev,
                        characterStyle: { ...prev.characterStyle, additionalPrompt: e.target.value }
                      } : null
                    )}
                    rows={2}
                  />
                </div>

                <div className="form-group">
                  <label>제약조건</label>
                  <div className="constraints-edit">
                    <label>
                      <input
                        type="checkbox"
                        checked={editedResult?.constraints.noText}
                        onChange={(e) => setEditedResult(prev =>
                          prev ? {
                            ...prev,
                            constraints: { ...prev.constraints, noText: e.target.checked }
                          } : null
                        )}
                      />
                      텍스트 없음
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={editedResult?.constraints.singleCut}
                        onChange={(e) => setEditedResult(prev =>
                          prev ? {
                            ...prev,
                            constraints: { ...prev.constraints, singleCut: e.target.checked }
                          } : null
                        )}
                      />
                      단일 컷
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={editedResult?.constraints.fullFrame}
                        onChange={(e) => setEditedResult(prev =>
                          prev ? {
                            ...prev,
                            constraints: { ...prev.constraints, fullFrame: e.target.checked }
                          } : null
                        )}
                      />
                      전체 프레임
                    </label>
                  </div>
                </div>
              </div>
            ) : (
              // 읽기 모드
              <>
                <div className="result-row">
                  <span className="label">이름:</span>
                  <span className="value">{displayResult.name}</span>
                </div>

                <div className="result-row">
                  <span className="label">전체 스타일:</span>
                  <span className="value">{getPresetLabel('global', displayResult.globalStyle.base)}</span>
                </div>

                {displayResult.globalStyle.additionalPrompt && (
                  <div className="result-row">
                    <span className="label">추가 프롬프트:</span>
                    <span className="value prompt">{displayResult.globalStyle.additionalPrompt}</span>
                  </div>
                )}

                <div className="result-row">
                  <span className="label">캐릭터:</span>
                  <span className="value">{getPresetLabel('character', displayResult.characterStyle.base)}</span>
                </div>

                {displayResult.characterStyle.additionalPrompt && (
                  <div className="result-row">
                    <span className="label">캐릭터 프롬프트:</span>
                    <span className="value prompt">{displayResult.characterStyle.additionalPrompt}</span>
                  </div>
                )}

                <div className="result-row">
                  <span className="label">제약조건:</span>
                  <span className="value constraints">
                    {displayResult.constraints.noText && <span className="constraint">텍스트 없음</span>}
                    {displayResult.constraints.singleCut && <span className="constraint">단일 컷</span>}
                    {displayResult.constraints.fullFrame && <span className="constraint">전체 프레임</span>}
                  </span>
                </div>

                <div className="result-row reasoning">
                  <span className="label">판단 근거:</span>
                  <span className="value">{displayResult.reasoning}</span>
                </div>
              </>
            )}
          </div>

          <div className="result-actions">
            {isEditing ? (
              <>
                <button className="cancel-btn" onClick={() => setIsEditing(false)}>
                  <X size={14} />
                  취소
                </button>
                <button className="save-btn" onClick={handleSave}>
                  <Save size={14} />
                  저장
                </button>
              </>
            ) : (
              <>
                <button className="edit-btn" onClick={handleStartEdit}>
                  <Edit2 size={14} />
                  수정하기
                </button>
                <button className="save-btn" onClick={handleSave}>
                  <Save size={14} />
                  저장
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default SmartStyleInput;
