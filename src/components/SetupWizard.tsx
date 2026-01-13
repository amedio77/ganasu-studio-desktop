/**
 * SetupWizard - Python 환경 설정 위저드
 *
 * 첫 실행 시 Python 환경을 체크하고 설치 안내
 * MoviePy 경로 비디오 인코딩을 위한 필수 환경 검증
 */

import { useState, useEffect, useCallback } from 'react';
import {
  X, CheckCircle2, XCircle, AlertCircle, RefreshCw, Download,
  Terminal, Cpu, Film, Zap, ExternalLink, Copy, Check
} from 'lucide-react';
import type { PythonEnvironmentStatus } from '../types';

interface SetupWizardProps {
  onClose: () => void;
  onComplete?: () => void;
}

export const SetupWizard: React.FC<SetupWizardProps> = ({ onClose, onComplete }) => {
  const [status, setStatus] = useState<PythonEnvironmentStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [installing, setInstalling] = useState(false);
  const [installResult, setInstallResult] = useState<{ success: boolean; message: string } | null>(null);
  const [copied, setCopied] = useState(false);

  // 환경 체크
  const checkEnvironment = useCallback(async () => {
    setLoading(true);
    setInstallResult(null);
    try {
      const result = await window.electronAPI.checkPythonDetailed();
      setStatus(result);
    } catch (error) {
      console.error('Failed to check Python environment:', error);
      setStatus({
        pythonAvailable: false,
        moviepyInstalled: false,
        pillowInstalled: false,
        numpyInstalled: false,
        ffmpegAvailable: false,
        nvencAvailable: false,
        allRequirementsMet: false,
        missingPackages: ['환경 체크 실패'],
        scriptPath: '',
        usingEmbeddedPython: false
      });
    } finally {
      setLoading(false);
    }
  }, []);

  // 패키지 설치
  const installRequirements = async () => {
    setInstalling(true);
    setInstallResult(null);
    try {
      const result = await window.electronAPI.installPythonRequirements();
      if (result.success) {
        setInstallResult({ success: true, message: '패키지 설치 완료! 환경을 다시 확인합니다...' });
        // 설치 후 환경 다시 체크
        setTimeout(() => checkEnvironment(), 1500);
      } else {
        setInstallResult({ success: false, message: result.error || '설치 실패' });
      }
    } catch (error) {
      setInstallResult({ success: false, message: error instanceof Error ? error.message : '알 수 없는 오류' });
    } finally {
      setInstalling(false);
    }
  };

  // 명령어 복사
  const copyCommand = async (command: string) => {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      console.error('Failed to copy:', error);
    }
  };

  // 초기 로딩
  useEffect(() => {
    checkEnvironment();
  }, [checkEnvironment]);

  // 상태 아이콘 렌더링
  const StatusIcon = ({ ok, loading: isLoading }: { ok: boolean; loading?: boolean }) => {
    if (isLoading) return <RefreshCw size={18} className="spin text-blue" />;
    return ok ? (
      <CheckCircle2 size={18} className="text-green" />
    ) : (
      <XCircle size={18} className="text-red" />
    );
  };

  return (
    <div className="modal-overlay setup-wizard-overlay" onClick={onClose}>
      <div className="modal setup-wizard" onClick={e => e.stopPropagation()}>
        {/* 헤더 */}
        <div className="modal-header setup-wizard-header">
          <div className="setup-wizard-title">
            <div className="setup-wizard-icon">
              <Terminal size={24} />
            </div>
            <div>
              <h2>Python 환경 설정</h2>
              <p>MoviePy 비디오 인코딩을 위한 환경 체크</p>
            </div>
          </div>
          <button className="btn-icon" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        {/* 콘텐츠 */}
        <div className="setup-wizard-content">
          {loading ? (
            <div className="setup-loading">
              <RefreshCw size={32} className="spin" />
              <p>Python 환경을 확인하고 있습니다...</p>
            </div>
          ) : status && (
            <>
              {/* 상태 요약 */}
              <div className={`setup-summary ${status.allRequirementsMet ? 'success' : 'warning'}`}>
                {status.allRequirementsMet ? (
                  <>
                    <CheckCircle2 size={24} />
                    <div>
                      <h3>모든 환경이 준비되었습니다!</h3>
                      <p>MoviePy 비디오 인코딩을 사용할 수 있습니다.</p>
                    </div>
                  </>
                ) : (
                  <>
                    <AlertCircle size={24} />
                    <div>
                      <h3>일부 환경이 누락되었습니다</h3>
                      <p>아래 안내에 따라 설치해주세요.</p>
                    </div>
                  </>
                )}
              </div>

              {/* 환경 체크 리스트 */}
              <div className="setup-checklist">
                {/* Python */}
                <div className="setup-check-item">
                  <StatusIcon ok={status.pythonAvailable} />
                  <div className="setup-check-info">
                    <span className="setup-check-label">
                      <Cpu size={14} /> Python
                      {status.usingEmbeddedPython && (
                        <span className="setup-badge">내장</span>
                      )}
                    </span>
                    {status.pythonAvailable ? (
                      <span className="setup-check-version">{status.pythonVersion}</span>
                    ) : (
                      <span className="setup-check-missing">설치 필요</span>
                    )}
                  </div>
                </div>

                {/* MoviePy */}
                <div className="setup-check-item">
                  <StatusIcon ok={status.moviepyInstalled} />
                  <div className="setup-check-info">
                    <span className="setup-check-label">
                      <Film size={14} /> MoviePy
                    </span>
                    {status.moviepyInstalled ? (
                      <span className="setup-check-version">v{status.moviepyVersion}</span>
                    ) : (
                      <span className="setup-check-missing">설치 필요</span>
                    )}
                  </div>
                </div>

                {/* Pillow */}
                <div className="setup-check-item">
                  <StatusIcon ok={status.pillowInstalled} />
                  <div className="setup-check-info">
                    <span className="setup-check-label">
                      <Film size={14} /> Pillow (PIL)
                    </span>
                    {status.pillowInstalled ? (
                      <span className="setup-check-version">v{status.pillowVersion}</span>
                    ) : (
                      <span className="setup-check-missing">설치 필요</span>
                    )}
                  </div>
                </div>

                {/* NumPy */}
                <div className="setup-check-item">
                  <StatusIcon ok={status.numpyInstalled} />
                  <div className="setup-check-info">
                    <span className="setup-check-label">
                      <Film size={14} /> NumPy
                    </span>
                    {status.numpyInstalled ? (
                      <span className="setup-check-version">v{status.numpyVersion}</span>
                    ) : (
                      <span className="setup-check-missing">설치 필요</span>
                    )}
                  </div>
                </div>

                {/* FFmpeg */}
                <div className="setup-check-item">
                  <StatusIcon ok={status.ffmpegAvailable} />
                  <div className="setup-check-info">
                    <span className="setup-check-label">
                      <Film size={14} /> FFmpeg
                    </span>
                    {status.ffmpegAvailable ? (
                      <span className="setup-check-version">사용 가능 (내장)</span>
                    ) : (
                      <span className="setup-check-missing">PATH에 없음</span>
                    )}
                  </div>
                </div>

                {/* NVENC (GPU) */}
                <div className="setup-check-item optional">
                  <StatusIcon ok={status.nvencAvailable} />
                  <div className="setup-check-info">
                    <span className="setup-check-label">
                      <Zap size={14} /> NVIDIA GPU (NVENC)
                    </span>
                    {status.nvencAvailable ? (
                      <span className="setup-check-version">GPU 가속 사용 가능</span>
                    ) : (
                      <span className="setup-check-optional">선택 사항 (CPU로 대체)</span>
                    )}
                  </div>
                </div>
              </div>

              {/* 설치 안내 */}
              {!status.allRequirementsMet && (
                <div className="setup-instructions">
                  {!status.pythonAvailable ? (
                    <>
                      <h4>Python 설치가 필요합니다</h4>
                      <p>Python 3.9 이상을 설치해주세요.</p>
                      <a
                        href="https://www.python.org/downloads/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-primary"
                      >
                        <Download size={16} /> Python 다운로드
                        <ExternalLink size={14} />
                      </a>
                      <div className="setup-tip">
                        <AlertCircle size={14} />
                        <span>설치 시 <strong>"Add Python to PATH"</strong> 옵션을 꼭 체크하세요!</span>
                      </div>
                    </>
                  ) : status.missingPackages.length > 0 && (
                    <>
                      <h4>Python 패키지 설치</h4>
                      <p>아래 명령어로 필요한 패키지를 설치하세요:</p>

                      <div className="setup-command">
                        <code>{status.installCommand}</code>
                        <button
                          className="btn-icon"
                          onClick={() => copyCommand(status.installCommand || '')}
                          title="명령어 복사"
                        >
                          {copied ? <Check size={16} /> : <Copy size={16} />}
                        </button>
                      </div>

                      <div className="setup-actions">
                        <button
                          className="btn btn-primary"
                          onClick={installRequirements}
                          disabled={installing}
                        >
                          {installing ? (
                            <>
                              <RefreshCw size={16} className="spin" />
                              설치 중...
                            </>
                          ) : (
                            <>
                              <Download size={16} />
                              자동 설치
                            </>
                          )}
                        </button>
                      </div>

                      {installResult && (
                        <div className={`setup-result ${installResult.success ? 'success' : 'error'}`}>
                          {installResult.success ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
                          <span>{installResult.message}</span>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* FFmpeg 내장 안내 */}
              {status.pythonAvailable && status.allRequirementsMet && (
                <div className="setup-info-box">
                  <CheckCircle2 size={16} />
                  <span>FFmpeg는 앱에 내장되어 있어 별도 설치가 필요 없습니다.</span>
                </div>
              )}
            </>
          )}
        </div>

        {/* 푸터 */}
        <div className="setup-wizard-footer">
          <button className="btn btn-secondary" onClick={checkEnvironment} disabled={loading}>
            <RefreshCw size={16} className={loading ? 'spin' : ''} />
            다시 확인
          </button>

          {status?.allRequirementsMet && (
            <button
              className="btn btn-primary"
              onClick={() => {
                onComplete?.();
                onClose();
              }}
            >
              <CheckCircle2 size={16} />
              완료
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default SetupWizard;
