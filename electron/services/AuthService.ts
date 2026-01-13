/**
 * AuthService - 앱 인증 서비스
 *
 * GitHub에서 비밀번호 설정을 가져와 사용자 인증을 처리합니다.
 * - 인터넷 연결 확인
 * - GitHub에서 비밀번호 해시 fetch
 * - SHA-256 해시 비교로 비밀번호 검증
 */

import { BrowserWindow, ipcMain, dialog, app } from 'electron';
import * as crypto from 'crypto';
import * as https from 'https';
import * as fs from 'fs';
import * as path from 'path';
import { logInfo, logError, logWarn } from '../utils/logger';

export interface PasswordConfig {
  hash: string;
  version: number;
  updatedAt: string;
  minAppVersion?: string;
}

export interface AuthResult {
  success: boolean;
  error?: string;
  attemptsLeft?: number;
}

export class AuthService {
  private mainWindow: BrowserWindow | null = null;
  private passwordConfig: PasswordConfig | null = null;
  private maxAttempts: number = 3;
  private currentAttempts: number = 0;
  private isAuthenticated: boolean = false;

  // GitHub raw 파일 URL (repository owner/repo/branch 수정 필요)
  private readonly PASSWORD_URL = 'https://raw.githubusercontent.com/amedio77/ganasu-studio-desktop/main/auth/password.json';
  private readonly TIMEOUT_MS = 10000; // 10초 타임아웃

  constructor() {
    this.setupIpcHandlers();
  }

  setMainWindow(window: BrowserWindow) {
    this.mainWindow = window;
  }

  /**
   * 인터넷 연결 확인
   */
  async checkInternetConnection(): Promise<boolean> {
    return new Promise((resolve) => {
      const options = {
        hostname: 'raw.githubusercontent.com',
        port: 443,
        path: '/',
        method: 'HEAD',
        timeout: 5000
      };

      const req = https.request(options, (res) => {
        resolve(res.statusCode !== undefined);
      });

      req.on('error', () => {
        resolve(false);
      });

      req.on('timeout', () => {
        req.destroy();
        resolve(false);
      });

      req.end();
    });
  }

  /**
   * 로컬 password.json 파일 경로 반환
   */
  private getLocalPasswordPath(): string {
    // 개발 환경: 프로젝트 루트의 auth/password.json
    // 프로덕션 환경: resources/auth/password.json
    const isDev = !app.isPackaged;
    if (isDev) {
      return path.join(app.getAppPath(), 'auth', 'password.json');
    }
    return path.join(process.resourcesPath, 'auth', 'password.json');
  }

  /**
   * 로컬 파일에서 비밀번호 설정 로드
   */
  private loadLocalPasswordConfig(): PasswordConfig | null {
    try {
      const localPath = this.getLocalPasswordPath();
      logInfo('Auth', 'Trying local password config', { path: localPath });

      if (fs.existsSync(localPath)) {
        const data = fs.readFileSync(localPath, 'utf-8');
        const config = JSON.parse(data) as PasswordConfig;
        logInfo('Auth', 'Password config loaded from local file', { version: config.version });
        this.passwordConfig = config;
        return config;
      }

      logWarn('Auth', 'Local password config not found', { path: localPath });
      return null;
    } catch (e) {
      logError('Auth', 'Failed to load local password config', { error: String(e) });
      return null;
    }
  }

  /**
   * GitHub에서 비밀번호 설정 fetch (실패 시 로컬 fallback)
   */
  async fetchPasswordConfig(): Promise<PasswordConfig | null> {
    return new Promise((resolve) => {
      const req = https.get(this.PASSWORD_URL, {
        timeout: this.TIMEOUT_MS,
        headers: {
          'Cache-Control': 'no-cache',
          'Pragma': 'no-cache'
        }
      }, (res) => {
        if (res.statusCode !== 200) {
          logWarn('Auth', `GitHub fetch failed: HTTP ${res.statusCode}, trying local fallback`);
          const localConfig = this.loadLocalPasswordConfig();
          resolve(localConfig);
          return;
        }

        let data = '';
        res.on('data', (chunk) => {
          data += chunk;
        });

        res.on('end', () => {
          try {
            const config = JSON.parse(data) as PasswordConfig;
            logInfo('Auth', 'Password config fetched from GitHub', { version: config.version });
            this.passwordConfig = config;
            resolve(config);
          } catch (e) {
            logError('Auth', 'Failed to parse GitHub config, trying local fallback', { error: String(e) });
            const localConfig = this.loadLocalPasswordConfig();
            resolve(localConfig);
          }
        });
      });

      req.on('error', (e) => {
        logWarn('Auth', 'Network error, trying local fallback', { error: e.message });
        const localConfig = this.loadLocalPasswordConfig();
        resolve(localConfig);
      });

      req.on('timeout', () => {
        req.destroy();
        logWarn('Auth', 'GitHub timeout, trying local fallback');
        const localConfig = this.loadLocalPasswordConfig();
        resolve(localConfig);
      });
    });
  }

  /**
   * 비밀번호를 SHA-256 해시로 변환
   */
  private hashPassword(password: string): string {
    return crypto.createHash('sha256').update(password).digest('hex');
  }

  /**
   * 비밀번호 검증
   */
  verifyPassword(inputPassword: string): AuthResult {
    if (!this.passwordConfig) {
      return { success: false, error: '인증 설정을 불러올 수 없습니다.' };
    }

    const inputHash = this.hashPassword(inputPassword);
    const isValid = inputHash === this.passwordConfig.hash;

    if (isValid) {
      this.isAuthenticated = true;
      this.currentAttempts = 0;
      logInfo('Auth', 'Authentication successful');
      return { success: true };
    }

    this.currentAttempts++;
    const attemptsLeft = this.maxAttempts - this.currentAttempts;
    logWarn('Auth', `Authentication failed, attempts left: ${attemptsLeft}`);

    if (attemptsLeft <= 0) {
      return {
        success: false,
        error: '비밀번호 입력 횟수를 초과했습니다. 앱을 종료합니다.',
        attemptsLeft: 0
      };
    }

    return {
      success: false,
      error: '비밀번호가 올바르지 않습니다.',
      attemptsLeft
    };
  }

  /**
   * 앱 버전 체크
   */
  checkMinVersion(): boolean {
    if (!this.passwordConfig?.minAppVersion) {
      return true;
    }

    const currentVersion = app.getVersion();
    const minVersion = this.passwordConfig.minAppVersion;

    // 간단한 버전 비교 (major.minor.patch)
    const current = currentVersion.split('.').map(Number);
    const min = minVersion.split('.').map(Number);

    for (let i = 0; i < 3; i++) {
      if ((current[i] || 0) < (min[i] || 0)) {
        return false;
      }
      if ((current[i] || 0) > (min[i] || 0)) {
        return true;
      }
    }

    return true;
  }

  /**
   * 전체 인증 플로우 실행
   * @returns 인증 성공 여부
   */
  async runAuthFlow(): Promise<boolean> {
    logInfo('Auth', 'Starting authentication flow...');

    // 1. 인터넷 연결 확인
    const isConnected = await this.checkInternetConnection();
    if (!isConnected) {
      logError('Auth', 'No internet connection');
      if (this.mainWindow) {
        await dialog.showMessageBox(this.mainWindow, {
          type: 'error',
          title: '연결 오류',
          message: '인터넷 연결이 필요합니다',
          detail: '이 앱을 사용하려면 인터넷에 연결되어 있어야 합니다.\n연결을 확인한 후 다시 시도하세요.',
          buttons: ['종료']
        });
      }
      return false;
    }

    // 2. 비밀번호 설정 fetch
    const config = await this.fetchPasswordConfig();
    if (!config) {
      logError('Auth', 'Failed to fetch password config');
      if (this.mainWindow) {
        await dialog.showMessageBox(this.mainWindow, {
          type: 'error',
          title: '인증 오류',
          message: '인증 서버에 연결할 수 없습니다',
          detail: '잠시 후 다시 시도하거나, 인터넷 연결을 확인하세요.',
          buttons: ['종료']
        });
      }
      return false;
    }

    // 3. 앱 버전 체크
    if (!this.checkMinVersion()) {
      logError('Auth', 'App version too old', {
        current: app.getVersion(),
        required: config.minAppVersion
      });
      if (this.mainWindow) {
        await dialog.showMessageBox(this.mainWindow, {
          type: 'error',
          title: '버전 오류',
          message: '앱 업데이트가 필요합니다',
          detail: `최소 버전 ${config.minAppVersion} 이상이 필요합니다.\n현재 버전: ${app.getVersion()}\n\n앱을 업데이트하세요.`,
          buttons: ['종료']
        });
      }
      return false;
    }

    logInfo('Auth', 'Pre-auth checks passed, waiting for password input...');

    // 4. 렌더러에서 비밀번호 입력을 받아 검증 (IPC 통해)
    // 이 시점에서 렌더러로 인증 요청을 보내고, IPC handler에서 처리
    return true; // 실제 검증은 IPC를 통해 진행
  }

  /**
   * IPC 핸들러 설정
   */
  private setupIpcHandlers() {
    // 인증 상태 확인
    ipcMain.handle('auth:check', async () => {
      return { isAuthenticated: this.isAuthenticated };
    });

    // 인터넷 연결 및 비밀번호 설정 확인
    ipcMain.handle('auth:init', async () => {
      const isConnected = await this.checkInternetConnection();
      if (!isConnected) {
        return { success: false, error: 'no_internet' };
      }

      const config = await this.fetchPasswordConfig();
      if (!config) {
        return { success: false, error: 'fetch_failed' };
      }

      if (!this.checkMinVersion()) {
        return {
          success: false,
          error: 'version_mismatch',
          minVersion: config.minAppVersion,
          currentVersion: app.getVersion()
        };
      }

      return { success: true };
    });

    // 비밀번호 검증
    ipcMain.handle('auth:verify', async (_, password: string) => {
      return this.verifyPassword(password);
    });

    // 앱 종료
    ipcMain.handle('auth:exit', async () => {
      app.quit();
    });

    // 인증 상태 설정 (내부용)
    ipcMain.handle('auth:setAuthenticated', async (_, value: boolean) => {
      this.isAuthenticated = value;
      return true;
    });
  }

  /**
   * 인증 상태 반환
   */
  getIsAuthenticated(): boolean {
    return this.isAuthenticated;
  }

  /**
   * 남은 시도 횟수
   */
  getAttemptsLeft(): number {
    return this.maxAttempts - this.currentAttempts;
  }
}

export default AuthService;
