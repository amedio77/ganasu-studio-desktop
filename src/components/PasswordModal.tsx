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

export const PasswordModal: React.FC<PasswordModalProps> = ({ onSuccess }) => {
  const [password, setPassword] = useState('');
  const [authState, setAuthState] = useState<AuthState>('initializing');
  const [error, setError] = useState<ErrorInfo | null>(null);
  const [attemptsLeft, setAttemptsLeft] = useState(3);
  const inputRef = useRef<HTMLInputElement>(null);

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
        return <WifiOff size={48} className="text-red-400" />;
      case 'version_mismatch':
        return <AlertTriangle size={48} className="text-yellow-400" />;
      default:
        return <AlertCircle size={48} className="text-red-400" />;
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950 flex items-center justify-center z-50">
      <div className="bg-slate-900 rounded-xl p-8 w-full max-w-md shadow-2xl border border-slate-700">
        {/* 헤더 */}
        <div className="flex flex-col items-center mb-6">
          <div className="w-16 h-16 bg-blue-600 rounded-full flex items-center justify-center mb-4">
            <Lock size={32} className="text-white" />
          </div>
          <h1 className="text-2xl font-bold text-white">Ganasu Studio</h1>
          <p className="text-slate-400 text-sm mt-1">비밀번호를 입력하세요</p>
        </div>

        {/* 초기화 중 */}
        {authState === 'initializing' && (
          <div className="flex flex-col items-center py-8">
            <Loader2 size={32} className="text-blue-500 animate-spin mb-4" />
            <p className="text-slate-400">연결 확인 중...</p>
          </div>
        )}

        {/* 에러 상태 */}
        {authState === 'error' && error && (
          <div className="flex flex-col items-center py-6">
            {getErrorIcon()}
            <h2 className="text-xl font-semibold text-white mt-4">{error.message}</h2>
            {error.detail && (
              <p className="text-slate-400 text-sm mt-2 text-center whitespace-pre-line">
                {error.detail}
              </p>
            )}
            <button
              onClick={handleExit}
              className="mt-6 px-6 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition-colors"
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
              <div className="mb-4 p-3 bg-red-900/30 border border-red-700 rounded-lg flex items-start gap-2">
                <AlertCircle size={18} className="text-red-400 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-red-400 text-sm font-medium">{error.message}</p>
                  <p className="text-red-400/70 text-xs">{error.detail}</p>
                </div>
              </div>
            )}

            {/* 입력 필드 */}
            <div className="mb-6">
              <input
                ref={inputRef}
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="비밀번호"
                disabled={authState === 'verifying'}
                className="w-full px-4 py-3 bg-slate-800 border border-slate-600 rounded-lg text-white text-center text-lg tracking-widest placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 disabled:opacity-50"
                autoFocus
              />
            </div>

            {/* 남은 시도 횟수 */}
            {attemptsLeft < 3 && (
              <p className="text-center text-slate-500 text-sm mb-4">
                남은 시도 횟수: {attemptsLeft}회
              </p>
            )}

            {/* 버튼 */}
            <div className="flex gap-3">
              <button
                type="button"
                onClick={handleExit}
                disabled={authState === 'verifying'}
                className="flex-1 px-4 py-3 bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition-colors disabled:opacity-50"
              >
                종료
              </button>
              <button
                type="submit"
                disabled={!password.trim() || authState === 'verifying'}
                className="flex-1 px-4 py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {authState === 'verifying' ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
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
