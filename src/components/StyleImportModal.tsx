/**
 * StyleImportModal - JSON 스타일 가져오기/내보내기 모달
 *
 * 자유 형식 JSON을 입력받아 이미지 스타일 프롬프트로 변환
 */

import { useState, useEffect, useCallback } from 'react';
import {
  X, Upload, Download, Copy, Check, FileJson,
  AlertCircle, CheckCircle2, Clipboard, ChevronDown
} from 'lucide-react';
import {
  convertStyleJsonToPrompt,
  promptToJson,
  SAMPLE_STYLE_TEMPLATES,
  type SampleTemplateKey,
  type StyleJsonImportResult
} from '../utils/styleJsonConverter';

interface StyleImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApply: (stylePrompt: string) => void;
  currentStylePrompt: string;
}

type TabMode = 'import' | 'export';

export const StyleImportModal: React.FC<StyleImportModalProps> = ({
  isOpen,
  onClose,
  onApply,
  currentStylePrompt
}) => {
  const [tabMode, setTabMode] = useState<TabMode>('import');
  const [jsonInput, setJsonInput] = useState('');
  const [validationResult, setValidationResult] = useState<StyleJsonImportResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);

  // 모달 열릴 때 초기화
  useEffect(() => {
    if (isOpen) {
      setJsonInput('');
      setValidationResult(null);
      setCopied(false);
      setShowTemplates(false);
    }
  }, [isOpen]);

  // JSON 입력 시 실시간 검증
  useEffect(() => {
    if (jsonInput.trim()) {
      const result = convertStyleJsonToPrompt(jsonInput);
      setValidationResult(result);
    } else {
      setValidationResult(null);
    }
  }, [jsonInput]);

  // 파일 업로드 핸들러
  const handleFileUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      setJsonInput(content);
    };
    reader.readAsText(file);

    // 파일 input 초기화
    e.target.value = '';
  }, []);

  // 클립보드에서 붙여넣기
  const handlePaste = useCallback(async () => {
    try {
      const text = await navigator.clipboard.readText();
      setJsonInput(text);
    } catch (error) {
      console.error('Failed to read clipboard:', error);
    }
  }, []);

  // 템플릿 선택
  const handleSelectTemplate = useCallback((key: SampleTemplateKey) => {
    const template = SAMPLE_STYLE_TEMPLATES[key];
    setJsonInput(JSON.stringify(template.json, null, 2));
    setShowTemplates(false);
  }, []);

  // 적용하기
  const handleApply = useCallback(() => {
    if (validationResult?.success && validationResult.prompt) {
      onApply(validationResult.prompt);
      onClose();
    }
  }, [validationResult, onApply, onClose]);

  // 내보내기 - 현재 스타일을 JSON으로 변환
  const getExportJson = useCallback(() => {
    const json = promptToJson(currentStylePrompt);
    return JSON.stringify(json, null, 2);
  }, [currentStylePrompt]);

  // 클립보드로 복사
  const handleCopy = useCallback(async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      console.error('Failed to copy:', error);
    }
  }, []);

  // JSON 파일로 다운로드
  const handleDownload = useCallback(() => {
    const json = getExportJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ganasu-style-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [getExportJson]);

  if (!isOpen) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal style-import-modal" onClick={e => e.stopPropagation()}>
        {/* 헤더 */}
        <div className="modal-header">
          <div className="modal-title">
            <FileJson size={20} />
            <span>JSON 스타일 관리</span>
          </div>
          <button className="btn-icon" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        {/* 탭 */}
        <div className="style-import-tabs">
          <button
            className={`style-import-tab ${tabMode === 'import' ? 'active' : ''}`}
            onClick={() => setTabMode('import')}
          >
            <Upload size={16} />
            가져오기
          </button>
          <button
            className={`style-import-tab ${tabMode === 'export' ? 'active' : ''}`}
            onClick={() => setTabMode('export')}
          >
            <Download size={16} />
            내보내기
          </button>
        </div>

        {/* 콘텐츠 */}
        <div className="modal-content style-import-content">
          {tabMode === 'import' ? (
            <>
              {/* 입력 옵션 */}
              <div className="style-import-actions">
                <label className="btn btn-secondary">
                  <Upload size={16} />
                  파일 선택
                  <input
                    type="file"
                    accept=".json"
                    onChange={handleFileUpload}
                    style={{ display: 'none' }}
                  />
                </label>

                <button className="btn btn-secondary" onClick={handlePaste}>
                  <Clipboard size={16} />
                  붙여넣기
                </button>

                <div className="style-template-dropdown">
                  <button
                    className="btn btn-secondary"
                    onClick={() => setShowTemplates(!showTemplates)}
                  >
                    샘플 템플릿
                    <ChevronDown size={16} />
                  </button>
                  {showTemplates && (
                    <div className="style-template-menu">
                      {(Object.keys(SAMPLE_STYLE_TEMPLATES) as SampleTemplateKey[]).map(key => (
                        <button
                          key={key}
                          className="style-template-item"
                          onClick={() => handleSelectTemplate(key)}
                        >
                          {SAMPLE_STYLE_TEMPLATES[key].name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* JSON 입력 */}
              <div className="style-import-input-wrapper">
                <label>JSON 입력</label>
                <textarea
                  className="style-import-textarea"
                  value={jsonInput}
                  onChange={e => setJsonInput(e.target.value)}
                  placeholder={`{
  "화풍": "시네마틱 다큐멘터리 스타일",
  "배경": "고대 한국 궁궐",
  "인물": "한복 의상의 한국인",
  "분위기": "장엄하고 역사적인",
  "금지": "현대적 요소, 텍스트"
}`}
                  spellCheck={false}
                />
              </div>

              {/* 검증 결과 */}
              {validationResult && (
                <div className={`style-import-result ${validationResult.success ? 'success' : 'error'}`}>
                  {validationResult.success ? (
                    <>
                      <CheckCircle2 size={16} />
                      <span>유효한 JSON ({validationResult.keyCount}개 항목)</span>
                    </>
                  ) : (
                    <>
                      <AlertCircle size={16} />
                      <span>{validationResult.error}</span>
                    </>
                  )}
                </div>
              )}

              {/* 프롬프트 미리보기 */}
              {validationResult?.success && validationResult.prompt && (
                <div className="style-import-preview">
                  <label>변환된 프롬프트 미리보기</label>
                  <pre className="style-import-preview-text">
                    {validationResult.prompt}
                  </pre>
                </div>
              )}
            </>
          ) : (
            /* 내보내기 탭 */
            <>
              <div className="style-export-info">
                <p>현재 설정된 스타일을 JSON 형식으로 내보냅니다.</p>
              </div>

              <div className="style-import-preview">
                <label>현재 스타일 JSON</label>
                <pre className="style-import-preview-text">
                  {getExportJson()}
                </pre>
              </div>

              <div className="style-export-actions">
                <button
                  className="btn btn-secondary"
                  onClick={() => handleCopy(getExportJson())}
                >
                  {copied ? <Check size={16} /> : <Copy size={16} />}
                  {copied ? '복사됨!' : '클립보드 복사'}
                </button>

                <button
                  className="btn btn-secondary"
                  onClick={handleDownload}
                >
                  <Download size={16} />
                  JSON 파일 저장
                </button>
              </div>
            </>
          )}
        </div>

        {/* 푸터 */}
        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={onClose}>
            취소
          </button>
          {tabMode === 'import' && (
            <button
              className="btn btn-primary"
              onClick={handleApply}
              disabled={!validationResult?.success}
            >
              <Check size={16} />
              스타일 적용
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default StyleImportModal;
