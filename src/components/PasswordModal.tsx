/**
 * PasswordModal - 비밀번호 입력 모달
 *
 * 앱 실행 시 비밀번호 인증을 처리합니다.
 */

import React, { useState, useEffect, useRef } from 'react';
import { Lock, AlertCircle, Loader2, WifiOff, AlertTriangle } from 'lucide-react';

interface PasswordModalProps {
  onSuccess: () => void;
}

type AuthState = 'initializing' | 'ready' | 'verifying' | 'error';
type ErrorType = 'no_internet' | 'fetch_failed' | 'version_mismatch' | 'wrong_password' | 'max_attempts';

interface ErrorInfo {
  type: ErrorType;
  message: string;
  detail?: string;
}

// 인라인 스타일 정의
const styles = {
  overlay: {
    position: 'fixed' as const,
    inset: 0,
    backgroundColor: '#020617', // slate-950
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 50,
  },
  modal: {
    backgroundColor: '#0f172a', // slate-900
    borderRadius: '12px',
    padding: '32px',
    width: '100%',
    maxWidth: '400px',
    boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
    border: '1px solid #334155', // slate-700
  },
  header: {
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    marginBottom: '24px',
  },
  iconContainer: {
    width: '64px',
    height: '64px',
    backgroundColor: '#2563eb', // blue-600
    borderRadius: '50%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: '16px',
  },
  title: {
    fontSize: '24px',
    fontWeight: 'bold',
    color: '#ffffff',
    margin: 0,
  },
  subtitle: {
    color: '#94a3b8', // slate-400
    fontSize: '14px',
    marginTop: '4px',
  },
  loadingContainer: {
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    padding: '32px 0',
  },
  spinner: {
    color: '#3b82f6', // blue-500
    animation: 'spin 1s linear infinite',
    marginBottom: '16px',
  },
  errorContainer: {
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    padding: '24px 0',
  },
  errorTitle: {
    fontSize: '20px',
    fontWeight: 600,
    color: '#ffffff',
    marginTop: '16px',
    textAlign: 'center' as const,
  },
  errorDetail: {
    color: '#94a3b8', // slate-400
    fontSize: '14px',
    marginTop: '8px',
    textAlign: 'center' as const,
    whiteSpace: 'pre-line' as const,
  },
  exitButton: {
    marginTop: '24px',
    padding: '8px 24px',
    backgroundColor: '#334155', // slate-700
    color: '#ffffff',
    border: 'none',
    borderRadius: '8px',
    cursor: 'pointer',
    fontSize: '14px',
    transition: 'background-color 0.2s',
  },
  errorBox: {
    marginBottom: '16px',
    padding: '12px',
    backgroundColor: 'rgba(127, 29, 29, 0.3)', // red-900/30
    border: '1px solid #b91c1c', // red-700
    borderRadius: '8px',
    display: 'flex',
    alignItems: 'flex-start',
    gap: '8px',
  },
  errorBoxIcon: {
    color: '#f87171', // red-400
    flexShrink: 0,
    marginTop: '2px',
  },
  errorBoxMessage: {
    color: '#f87171', // red-400
    fontSize: '14px',
    fontWeight: 500,
    margin: 0,
  },
  errorBoxDetail: {
    color: 'rgba(248, 113, 113, 0.7)', // red-400/70
    fontSize: '12px',
    margin: '4px 0 0 0',
  },
  inputContainer: {
    marginBottom: '24px',
  },
  input: {
    width: '100%',
    padding: '12px 16px',
    backgroundColor: '#1e293b', // slate-800
    border: '1px solid #475569', // slate-600
    borderRadius: '8px',
    color: '#ffffff',
    textAlign: 'center' as const,
    fontSize: '18px',
    letterSpacing: '0.1em',
    outline: 'none',
    boxSizing: 'border-box' as const,
  },
  attemptsText: {
    textAlign: 'center' as const,
    color: '#64748b', // slate-500
    fontSize: '14px',
    marginBottom: '16px',
  },
  buttonContainer: {
    display: 'flex',
    gap: '12px',
  },
  button: {
    flex: 1,
    padding: '12px 16px',
    border: 'none',
    borderRadius: '8px',
    cursor: 'pointer',
    fontSize: '14px',
    fontWeight: 500,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    transition: 'background-color 0.2s',
  },
  secondaryButton: {
    backgroundColor: '#334155', // slate-700
    color: '#ffffff',
  },
  primaryButton: {
    backgroundColor: '#2563eb', // blue-600
    color: '#ffffff',
  },
  disabledButton: {
    opacity: 0.5,
    cursor: 'not-allowed',
  },
};

// 스핀 애니메이션을 위한 CSS keyframes 주입
const injectStyles = () => {
  if (typeof document !== 'undefined' && !document.getElementById('password-modal-styles')) {
    const styleSheet = document.createElement('style');
    styleSheet.id = 'password-modal-styles';
    styleSheet.textContent = `
      @keyframes spin {
        from { transform: rotate(0deg); }
        to { transform: rotate(360deg); }
      }
      .password-input:focus {
        border-color: #3b82f6 !important;
        box-shadow: 0 0 0 1px #3b82f6;
      }
      .password-btn:hover:not(:disabled) {
        filter: brightness(1.1);
      }
    `;
    document.head.appendChild(styleSheet);
  }
};

export const PasswordModal: React.FC<PasswordModalProps> = ({ onSuccess }) => {
  const [password, setPassword] = useState('');
  const [authState, setAuthState] = useState<AuthState>('initializing');
  const [error, setError] = useState<ErrorInfo | null>(null);
  const [attemptsLeft, setAttemptsLeft] = useState(3);
  const inputRef = useRef<HTMLInputElement>(null);

  // 스타일 주입
  useEffect(() => {
    injectStyles();
  }, []);

  // 초기화: 인터넷 연결 및 비밀번호 설정 확인
  useEffect(() => {
    const initAuth = async () => {
      try {
        const result = await window.electronAPI.authInit();

        if (!result.success) {
          switch (result.error) {
            case 'no_internet':
              setError({
                type: 'no_internet',
                message: '인터넷 연결이 필요합니다',
                detail: '이 앱을 사용하려면 인터넷에 연결되어 있어야 합니다.'
              });
              break;
            case 'fetch_failed':
              setError({
                type: 'fetch_failed',
                message: '인증 서버에 연결할 수 없습니다',
                detail: '잠시 후 다시 시도하거나, 인터넷 연결을 확인하세요.'
              });
              break;
            case 'version_mismatch':
              setError({
                type: 'version_mismatch',
                message: '앱 업데이트가 필요합니다',
                detail: `최소 버전 ${result.minVersion} 이상이 필요합니다.\n현재 버전: ${result.currentVersion}`
              });
              break;
          }
          setAuthState('error');
          return;
        }

        setAuthState('ready');
        // 입력 필드에 포커스
        setTimeout(() => inputRef.current?.focus(), 100);
      } catch (e) {
        setError({
          type: 'fetch_failed',
          message: '초기화 오류',
          detail: e instanceof Error ? e.message : '알 수 없는 오류'
        });
        setAuthState('error');
      }
    };

    initAuth();
  }, []);

  // 비밀번호 검증
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!password.trim() || authState !== 'ready') return;

    setAuthState('verifying');
    setError(null);

    try {
      const result = await window.electronAPI.authVerify(password);

      if (result.success) {
        onSuccess();
      } else {
        setAttemptsLeft(result.attemptsLeft || 0);

        if (result.attemptsLeft === 0) {
          setError({
            type: 'max_attempts',
            message: '비밀번호 입력 횟수 초과',
            detail: '앱이 종료됩니다.'
          });
          setAuthState('error');
          // 2초 후 앱 종료
          setTimeout(() => {
            window.electronAPI.authExit();
          }, 2000);
        } else {
          setError({
            type: 'wrong_password',
            message: '비밀번호가 올바르지 않습니다',
            detail: `남은 시도 횟수: ${result.attemptsLeft}회`
          });
          setAuthState('ready');
          setPassword('');
          inputRef.current?.focus();
        }
      }
    } catch (e) {
      setError({
        type: 'fetch_failed',
        message: '검증 오류',
        detail: e instanceof Error ? e.message : '알 수 없는 오류'
      });
      setAuthState('ready');
    }
  };

  // 앱 종료
  const handleExit = () => {
    window.electronAPI.authExit();
  };

  // 에러 아이콘 선택
  const getErrorIcon = () => {
    switch (error?.type) {
      case 'no_internet':
        return <WifiOff size={48} style={{ color: '#f87171' }} />;
      case 'version_mismatch':
        return <AlertTriangle size={48} style={{ color: '#fbbf24' }} />;
      default:
        return <AlertCircle size={48} style={{ color: '#f87171' }} />;
    }
  };

  return (
    <div style={styles.overlay}>
      <div style={styles.modal}>
        {/* 헤더 */}
        <div style={styles.header}>
          <div style={styles.iconContainer}>
            <Lock size={32} color="#ffffff" />
          </div>
          <h1 style={styles.title}>Ganasu Studio</h1>
          <p style={styles.subtitle}>비밀번호를 입력하세요</p>
        </div>

        {/* 초기화 중 */}
        {authState === 'initializing' && (
          <div style={styles.loadingContainer}>
            <Loader2 size={32} style={styles.spinner} />
            <p style={{ color: '#94a3b8' }}>연결 확인 중...</p>
          </div>
        )}

        {/* 에러 상태 */}
        {authState === 'error' && error && (
          <div style={styles.errorContainer}>
            {getErrorIcon()}
            <h2 style={styles.errorTitle}>{error.message}</h2>
            {error.detail && (
              <p style={styles.errorDetail}>{error.detail}</p>
            )}
            <button
              onClick={handleExit}
              style={styles.exitButton}
              className="password-btn"
            >
              종료
            </button>
          </div>
        )}

        {/* 비밀번호 입력 폼 */}
        {(authState === 'ready' || authState === 'verifying') && (
          <form onSubmit={handleSubmit}>
            {/* 에러 메시지 */}
            {error && error.type === 'wrong_password' && (
              <div style={styles.errorBox}>
                <AlertCircle size={18} style={styles.errorBoxIcon} />
                <div>
                  <p style={styles.errorBoxMessage}>{error.message}</p>
                  <p style={styles.errorBoxDetail}>{error.detail}</p>
                </div>
              </div>
            )}

            {/* 입력 필드 */}
            <div style={styles.inputContainer}>
              <input
                ref={inputRef}
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="비밀번호"
                disabled={authState === 'verifying'}
                style={{
                  ...styles.input,
                  ...(authState === 'verifying' ? styles.disabledButton : {}),
                }}
                className="password-input"
                autoFocus
              />
            </div>

            {/* 남은 시도 횟수 */}
            {attemptsLeft < 3 && (
              <p style={styles.attemptsText}>
                남은 시도 횟수: {attemptsLeft}회
              </p>
            )}

            {/* 버튼 */}
            <div style={styles.buttonContainer}>
              <button
                type="button"
                onClick={handleExit}
                disabled={authState === 'verifying'}
                style={{
                  ...styles.button,
                  ...styles.secondaryButton,
                  ...(authState === 'verifying' ? styles.disabledButton : {}),
                }}
                className="password-btn"
              >
                종료
              </button>
              <button
                type="submit"
                disabled={!password.trim() || authState === 'verifying'}
                style={{
                  ...styles.button,
                  ...styles.primaryButton,
                  ...(!password.trim() || authState === 'verifying' ? styles.disabledButton : {}),
                }}
                className="password-btn"
              >
                {authState === 'verifying' ? (
                  <>
                    <Loader2 size={18} style={{ animation: 'spin 1s linear infinite' }} />
                    확인 중...
                  </>
                ) : (
                  '확인'
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default PasswordModal;
