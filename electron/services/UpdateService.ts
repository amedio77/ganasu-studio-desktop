/**
 * UpdateService - 자동 업데이트 관리
 *
 * GitHub Releases를 통한 자동 업데이트 지원
 */

import { autoUpdater, UpdateCheckResult, UpdateInfo, ProgressInfo, Logger } from 'electron-updater';
import { BrowserWindow, ipcMain, dialog } from 'electron';

// 로깅 설정 (console 사용)
const updateLogger: Logger = {
  info: (...args: unknown[]) => console.log('[Update]', ...args),
  warn: (...args: unknown[]) => console.warn('[Update]', ...args),
  error: (...args: unknown[]) => console.error('[Update]', ...args),
  debug: (...args: unknown[]) => console.debug('[Update]', ...args)
};
autoUpdater.logger = updateLogger;

export interface UpdateStatus {
  status: 'checking' | 'available' | 'not-available' | 'downloading' | 'downloaded' | 'error';
  info?: UpdateInfo;
  progress?: ProgressInfo;
  error?: string;
}

export class UpdateService {
  private mainWindow: BrowserWindow | null = null;
  private isDevMode: boolean;

  constructor(isDev: boolean = false) {
    this.isDevMode = isDev;
    this.setupAutoUpdater();
    this.setupIpcHandlers();
  }

  setMainWindow(window: BrowserWindow) {
    this.mainWindow = window;
  }

  private setupAutoUpdater() {
    // 개발 모드에서는 업데이트 비활성화
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = true;

    autoUpdater.on('checking-for-update', () => {
      console.log('[Update] Checking for updates...');
      this.sendStatusToWindow({ status: 'checking' });
    });

    autoUpdater.on('update-available', (info: UpdateInfo) => {
      console.log('[Update] Update available:', info.version);
      this.sendStatusToWindow({ status: 'available', info });

      // 사용자에게 업데이트 알림
      if (this.mainWindow) {
        dialog.showMessageBox(this.mainWindow, {
          type: 'info',
          title: '업데이트 가능',
          message: `새 버전이 있습니다: v${info.version}`,
          detail: `현재 버전에서 새 버전으로 업데이트할 수 있습니다.\n\n변경사항:\n${info.releaseNotes || '자세한 내용은 GitHub를 확인하세요.'}`,
          buttons: ['지금 다운로드', '나중에'],
          defaultId: 0,
          cancelId: 1
        }).then(({ response }) => {
          if (response === 0) {
            autoUpdater.downloadUpdate();
          }
        });
      }
    });

    autoUpdater.on('update-not-available', (info: UpdateInfo) => {
      console.log('[Update] No updates available');
      this.sendStatusToWindow({ status: 'not-available', info });

      // 사용자에게 최신 버전임을 알림
      if (this.mainWindow) {
        dialog.showMessageBox(this.mainWindow, {
          type: 'info',
          title: '업데이트 확인',
          message: '최신 버전입니다',
          detail: `현재 v${info.version}은(는) 최신 버전입니다.`,
          buttons: ['확인']
        });
      }
    });

    autoUpdater.on('download-progress', (progress: ProgressInfo) => {
      const logMessage = `Download speed: ${Math.round(progress.bytesPerSecond / 1024)} KB/s - ${Math.round(progress.percent)}%`;
      console.log('[Update]', logMessage);
      this.sendStatusToWindow({ status: 'downloading', progress });
    });

    autoUpdater.on('update-downloaded', (info: UpdateInfo) => {
      console.log('[Update] Update downloaded:', info.version);
      this.sendStatusToWindow({ status: 'downloaded', info });

      // 사용자에게 재시작 요청
      if (this.mainWindow) {
        dialog.showMessageBox(this.mainWindow, {
          type: 'info',
          title: '업데이트 준비 완료',
          message: '업데이트가 다운로드되었습니다.',
          detail: '앱을 재시작하면 업데이트가 적용됩니다.',
          buttons: ['지금 재시작', '나중에'],
          defaultId: 0,
          cancelId: 1
        }).then(({ response }) => {
          if (response === 0) {
            autoUpdater.quitAndInstall();
          }
        });
      }
    });

    autoUpdater.on('error', (error: Error) => {
      console.error('[Update] Error:', error.message);
      this.sendStatusToWindow({ status: 'error', error: error.message });
    });
  }

  private setupIpcHandlers() {
    // 업데이트 확인 요청
    ipcMain.handle('update:check', async (): Promise<UpdateCheckResult | null> => {
      if (this.isDevMode) {
        console.log('[Update] Skipping update check in dev mode');
        return null;
      }

      try {
        return await autoUpdater.checkForUpdates();
      } catch (error) {
        console.error('[Update] Check failed:', error);
        return null;
      }
    });

    // 업데이트 다운로드 요청
    ipcMain.handle('update:download', async (): Promise<boolean> => {
      try {
        await autoUpdater.downloadUpdate();
        return true;
      } catch (error) {
        console.error('[Update] Download failed:', error);
        return false;
      }
    });

    // 업데이트 설치 및 재시작
    ipcMain.handle('update:install', async (): Promise<void> => {
      autoUpdater.quitAndInstall();
    });

    // 현재 버전 조회
    ipcMain.handle('update:version', async (): Promise<string> => {
      return autoUpdater.currentVersion.version;
    });
  }

  private sendStatusToWindow(status: UpdateStatus) {
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send('update:status', status);
    }
  }

  async checkForUpdates(): Promise<UpdateCheckResult | null> {
    if (this.isDevMode) {
      console.log('[Update] Skipping update check in dev mode');
      // 개발 모드에서도 사용자에게 알림
      if (this.mainWindow) {
        dialog.showMessageBox(this.mainWindow, {
          type: 'info',
          title: '업데이트 확인',
          message: '개발 모드',
          detail: '개발 모드에서는 업데이트 확인이 비활성화됩니다.\n배포 버전에서 업데이트를 확인할 수 있습니다.',
          buttons: ['확인']
        });
      }
      return null;
    }

    try {
      return await autoUpdater.checkForUpdates();
    } catch (error) {
      console.error('[Update] Check failed:', error);
      // 에러 발생 시 사용자에게 알림
      if (this.mainWindow) {
        dialog.showMessageBox(this.mainWindow, {
          type: 'error',
          title: '업데이트 확인 실패',
          message: '업데이트를 확인할 수 없습니다',
          detail: `오류: ${error instanceof Error ? error.message : '알 수 없는 오류'}\n\n인터넷 연결을 확인하거나 나중에 다시 시도하세요.`,
          buttons: ['확인']
        });
      }
      return null;
    }
  }
}

export default UpdateService;
