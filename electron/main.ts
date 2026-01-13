/**
 * Electron Main Process
 *
 * 메인 프로세스 - 앱 생명주기, 창 관리, Native API 접근
 */

import { app, BrowserWindow, ipcMain, dialog, shell, Menu } from 'electron';
import { join } from 'path';
import { existsSync, mkdirSync } from 'fs';
import Store from 'electron-store';
import * as dotenv from 'dotenv';

// .env.local 로드 (개발 모드에서 API 키 기본값 설정용)
dotenv.config({ path: join(__dirname, '../.env.local') });
dotenv.config({ path: join(process.cwd(), '.env.local') });

// Services
import { FFmpegService } from './services/FFmpegService';
import { ProjectService } from './services/ProjectService';
import { QueueService } from './services/QueueService';
import { UpdateService } from './services/UpdateService';
import { AuthService } from './services/AuthService';

// IPC Handlers
import { registerApiHandlers } from './ipc/api-handlers';
import { registerFileHandlers } from './ipc/file-handlers';
import { registerFFmpegHandlers } from './ipc/ffmpeg-handlers';
import { registerPythonHandlers } from './ipc/python-handlers';

// Logger
import { mainLogger, logInfo, logError, logWarn, logDebug } from './utils/logger';

// ==================== 전역 변수 ====================

let mainWindow: BrowserWindow | null = null;
const store = new Store();

// Services
const ffmpegService = new FFmpegService();
const projectService = new ProjectService();
const queueService = new QueueService();
let updateService: UpdateService;
const authService = new AuthService();

// ==================== 개발/프로덕션 경로 ====================

const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;

// vite-plugin-electron이 설정하는 환경변수 또는 개발 서버 기본 포트
const RENDERER_URL = process.env.VITE_DEV_SERVER_URL
  || (isDev ? 'http://localhost:5173' : `file://${join(__dirname, '../dist/index.html')}`);

// ==================== 기본 설정 초기화 ====================

function initializeDefaultSettings(): void {
  // 개발 모드에서만 환경변수에서 API 키 로드
  // 배포 버전에서는 사용자가 직접 입력해야 함
  if (isDev) {
    const devDefaults = {
      'geminiApiKey': process.env.VITE_GEMINI_API_KEY || '',
      'elevenLabsApiKey': process.env.VITE_ELEVENLABS_API_KEY || '',
      'elevenLabsVoiceId': process.env.VITE_ELEVENLABS_VOICE_ID || 'uyVNoMrnUku1dZyVEXwD'
    };

    // 각 키에 대해, 저장된 값이 없으면 환경변수 값으로 설정
    for (const [key, defaultValue] of Object.entries(devDefaults)) {
      if (!store.get(key) && defaultValue) {
        store.set(key, defaultValue);
        logDebug('Settings', `[DEV] Initialized ${key} from environment variable`);
      }
    }
  }

  // 기본 음성 ID는 배포 버전에서도 설정
  if (!store.get('elevenLabsVoiceId')) {
    store.set('elevenLabsVoiceId', 'uyVNoMrnUku1dZyVEXwD');
  }
}

// ==================== 앱 경로 설정 ====================

function setupAppPaths(): void {
  const userDataPath = app.getPath('userData');

  // 필수 디렉토리 생성
  const dirs = [
    join(userDataPath, 'projects'),
    join(userDataPath, 'temp'),
    join(userDataPath, 'cache')
  ];

  dirs.forEach(dir => {
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
  });
}

// ==================== 메인 윈도우 생성 ====================

function createMainWindow(): void {
  // 이전 윈도우 상태 복원
  const windowState = store.get('windowState', {
    width: 1600,
    height: 900,
    x: undefined,
    y: undefined
  }) as { width: number; height: number; x?: number; y?: number };

  mainWindow = new BrowserWindow({
    width: windowState.width,
    height: windowState.height,
    x: windowState.x,
    y: windowState.y,
    minWidth: 1200,
    minHeight: 700,
    title: 'Ganasu Studio',
    icon: join(__dirname, '../resources/icon.png'),
    webPreferences: {
      preload: join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false // FFmpeg 접근을 위해 필요
    },
    show: false, // ready-to-show 이벤트에서 표시
    backgroundColor: '#020617' // slate-950
  });

  // 윈도우 준비되면 표시
  mainWindow.once('ready-to-show', () => {
    logInfo('Main', 'Window ready to show');
    mainWindow?.show();
    logInfo('Main', 'Window shown');
  });

  // 윈도우가 닫힐 때 로깅
  mainWindow.on('close', () => {
    logInfo('Main', 'Window closing...');
  });

  // 렌더러 프로세스 크래시 감지
  mainWindow.webContents.on('render-process-gone', (event, details) => {
    logError('Main', 'Renderer process gone', { reason: details.reason, exitCode: details.exitCode });
  });

  mainWindow.webContents.on('unresponsive', () => {
    logWarn('Main', 'Window unresponsive');
  });

  // URL 로드 (개발 모드에서 재시도 로직 포함)
  const loadWithRetry = async (retries = 5, delay = 1000) => {
    for (let i = 0; i < retries; i++) {
      try {
        logInfo('Main', `Loading URL (attempt ${i + 1}/${retries})`, { url: RENDERER_URL });
        await mainWindow!.loadURL(RENDERER_URL);
        logInfo('Main', 'URL loaded successfully');
        return;
      } catch (err) {
        logError('Main', `Failed to load URL (attempt ${i + 1})`, { error: String(err) });
        if (i < retries - 1) {
          logDebug('Main', `Retrying in ${delay}ms...`);
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      }
    }
    logError('Main', 'All load attempts failed');
  };

  loadWithRetry();

  // 로드 에러 처리
  mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription, validatedURL) => {
    logError('Main', 'Page load failed', { errorCode, errorDescription, validatedURL });
    // 개발 모드에서 재시도
    if (isDev && errorCode === -2) {
      logDebug('Main', 'Retrying load after failure...');
      setTimeout(() => loadWithRetry(3, 2000), 2000);
    }
  });

  // 윈도우 상태 저장
  mainWindow.on('close', () => {
    if (mainWindow) {
      const bounds = mainWindow.getBounds();
      store.set('windowState', {
        width: bounds.width,
        height: bounds.height,
        x: bounds.x,
        y: bounds.y
      });
    }
  });

  // 윈도우 닫힘 처리
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // 외부 링크는 기본 브라우저에서 열기
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
}

// ==================== 애플리케이션 메뉴 (한글) ====================

function createApplicationMenu(): void {
  const template: Electron.MenuItemConstructorOptions[] = [
    {
      label: '파일',
      submenu: [
        {
          label: '새 프로젝트',
          accelerator: 'CmdOrCtrl+N',
          click: () => {
            mainWindow?.webContents.send('menu-new-project');
          }
        },
        {
          label: '프로젝트 열기...',
          accelerator: 'CmdOrCtrl+O',
          click: async () => {
            const result = await dialog.showOpenDialog(mainWindow!, {
              properties: ['openDirectory'],
              title: '프로젝트 폴더 선택'
            });
            if (!result.canceled && result.filePaths.length > 0) {
              mainWindow?.webContents.send('menu-open-project', result.filePaths[0]);
            }
          }
        },
        {
          label: '프로젝트 저장',
          accelerator: 'CmdOrCtrl+S',
          click: () => {
            mainWindow?.webContents.send('menu-save-project');
          }
        },
        { type: 'separator' },
        {
          label: '영상 내보내기...',
          accelerator: 'CmdOrCtrl+E',
          click: () => {
            mainWindow?.webContents.send('menu-export-video');
          }
        },
        { type: 'separator' },
        {
          label: '설정',
          accelerator: 'CmdOrCtrl+,',
          click: () => {
            mainWindow?.webContents.send('menu-open-settings');
          }
        },
        { type: 'separator' },
        {
          label: '종료',
          accelerator: process.platform === 'darwin' ? 'Cmd+Q' : 'Alt+F4',
          click: () => {
            app.quit();
          }
        }
      ]
    },
    {
      label: '편집',
      submenu: [
        { label: '실행 취소', accelerator: 'CmdOrCtrl+Z', role: 'undo' },
        { label: '다시 실행', accelerator: 'CmdOrCtrl+Shift+Z', role: 'redo' },
        { type: 'separator' },
        { label: '잘라내기', accelerator: 'CmdOrCtrl+X', role: 'cut' },
        { label: '복사', accelerator: 'CmdOrCtrl+C', role: 'copy' },
        { label: '붙여넣기', accelerator: 'CmdOrCtrl+V', role: 'paste' },
        { label: '전체 선택', accelerator: 'CmdOrCtrl+A', role: 'selectAll' }
      ]
    },
    {
      label: '보기',
      submenu: [
        {
          label: '새로고침',
          accelerator: 'CmdOrCtrl+R',
          click: () => {
            mainWindow?.webContents.reload();
          }
        },
        {
          label: '강제 새로고침',
          accelerator: 'CmdOrCtrl+Shift+R',
          click: () => {
            mainWindow?.webContents.reloadIgnoringCache();
          }
        },
        { type: 'separator' },
        {
          label: '개발자 도구',
          accelerator: 'F12',
          click: () => {
            mainWindow?.webContents.toggleDevTools();
          }
        },
        { type: 'separator' },
        { label: '확대', accelerator: 'CmdOrCtrl+Plus', role: 'zoomIn' },
        { label: '축소', accelerator: 'CmdOrCtrl+-', role: 'zoomOut' },
        { label: '원래 크기', accelerator: 'CmdOrCtrl+0', role: 'resetZoom' },
        { type: 'separator' },
        { label: '전체 화면', accelerator: 'F11', role: 'togglefullscreen' }
      ]
    },
    {
      label: `도움말 (v${app.getVersion()})`,
      submenu: [
        {
          label: '기본 사용법',
          accelerator: 'F1',
          click: () => {
            dialog.showMessageBox(mainWindow!, {
              type: 'info',
              title: '기본 사용법',
              message: 'Ganasu Studio 기본 사용법',
              detail: `1. 프로젝트 생성
   - 파일 > 새 프로젝트 (Ctrl+N)
   - 프로젝트 이름 입력

2. 스크립트 입력
   - 좌측 스크립트 패널에 장면별 나레이션 입력
   - 각 줄이 하나의 씬이 됨

3. 이미지 생성
   - 장면 선택 후 이미지 생성 버튼 클릭
   - AI가 자동으로 이미지 생성

4. 음성 생성
   - TTS 버튼으로 나레이션 음성 생성
   - ElevenLabs API 키 필요

5. 영상 내보내기
   - 파일 > 영상 내보내기 (Ctrl+E)
   - MP4 형식으로 저장

* 설정에서 API 키 입력 필요
  - Gemini API 키 (이미지 생성)
  - ElevenLabs API 키 (음성 합성)`
            });
          }
        },
        {
          label: '사용자 스타일 만들기',
          click: () => {
            dialog.showMessageBox(mainWindow!, {
              type: 'info',
              title: '사용자 스타일 만들기',
              message: '사용자 스타일 생성 가이드',
              detail: `[설정 > 스타일 관리]에서 나만의 스타일을 만들 수 있습니다.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━
1. 전체 스타일 (화풍) 만들기
━━━━━━━━━━━━━━━━━━━━━━━━━━━━

[+ 추가] 버튼 클릭 후 입력:

• 이름: 스타일 이름 (예: 지브리풍)
• 프롬프트: AI에게 전달할 스타일 지시
• 기반 프리셋: 참고할 기본 스타일 (선택)
• 태그: 검색용 키워드 (#애니메이션, #따뜻한)

[예시 1] 지브리 스타일
  이름: 지브리풍 배경
  프롬프트: Studio Ghibli style, soft watercolor backgrounds, warm natural lighting, detailed nature scenery, peaceful atmosphere, hand-painted aesthetic

[예시 2] 느와르 영화 스타일
  이름: 느와르 시네마
  프롬프트: Film noir style, high contrast black and white, dramatic shadows, 1940s atmosphere, venetian blind lighting, moody urban scenes

[예시 3] 판타지 일러스트
  이름: 에픽 판타지
  프롬프트: Epic fantasy art, dramatic lighting, magical atmosphere, detailed medieval architecture, vibrant colors, digital painting style

━━━━━━━━━━━━━━━━━━━━━━━━━━━━
2. 캐릭터 스타일 만들기
━━━━━━━━━━━━━━━━━━━━━━━━━━━━

특정 캐릭터의 외모를 일관되게 유지:

[예시 1] 주인공 캐릭터
  이름: 민수 (주인공)
  프롬프트: Korean male in his 30s, short black hair, gentle eyes, wearing casual blue shirt, warm friendly expression

[예시 2] 역사 인물
  이름: 세종대왕
  프롬프트: King Sejong the Great, wise elderly Korean king, traditional royal hanbok, dignified posture, scholarly appearance, Joseon dynasty style

[예시 3] 만화 캐릭터
  이름: 히어로 주인공
  프롬프트: Anime hero character, spiky black hair, determined expression, red cape, athletic build, dynamic pose

━━━━━━━━━━━━━━━━━━━━━━━━━━━━
3. 스마트 생성 (AI 추천)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━

[스마트 생성] 버튼 클릭 후:
자연어로 원하는 스타일 설명 입력

예: "90년대 일본 애니메이션 느낌으로,
    선이 굵고 색감이 진한 스타일"

→ AI가 적절한 프롬프트를 자동 생성

━━━━━━━━━━━━━━━━━━━━━━━━━━━━
4. 스타일 활용 팁
━━━━━━━━━━━━━━━━━━━━━━━━━━━━

• 프롬프트는 영어로 작성하면 더 정확함
• 구체적인 설명이 좋은 결과를 냄
• 여러 스타일을 만들어두고 전환하며 사용
• JSON으로 내보내기/가져오기 가능`
            });
          }
        },
        { type: 'separator' },
        {
          label: 'Ganasu Studio 정보',
          click: () => {
            dialog.showMessageBox(mainWindow!, {
              type: 'info',
              title: 'Ganasu Studio 정보',
              message: 'Ganasu Studio',
              detail: `버전: ${app.getVersion()}\n\nAI 기반 영상 생성 도구\n\n© 2024 Ganasu Studio`
            });
          }
        },
        { type: 'separator' },
        {
          label: '업데이트 확인',
          click: () => {
            if (updateService) {
              updateService.checkForUpdates();
            }
          }
        },
        { type: 'separator' },
        {
          label: 'GitHub 페이지',
          click: () => {
            shell.openExternal('https://github.com/amedio77/ganasu-studio-desktop');
          }
        }
      ]
    }
  ];

  // macOS 전용 앱 메뉴 추가
  if (process.platform === 'darwin') {
    template.unshift({
      label: app.getName(),
      submenu: [
        { label: 'Ganasu Studio 정보', role: 'about' },
        { type: 'separator' },
        { label: '서비스', role: 'services' },
        { type: 'separator' },
        { label: 'Ganasu Studio 숨기기', role: 'hide' },
        { label: '다른 앱 숨기기', role: 'hideOthers' },
        { label: '모두 보기', role: 'unhide' },
        { type: 'separator' },
        { label: '종료', role: 'quit' }
      ]
    });
  }

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

// ==================== IPC 핸들러 등록 ====================

function registerIpcHandlers(): void {
  // API 핸들러 (Gemini, ElevenLabs)
  registerApiHandlers(ipcMain, store);

  // 파일 시스템 핸들러
  registerFileHandlers(ipcMain, projectService);

  // FFmpeg 핸들러 (getter 함수 사용 - 초기화 순서 문제 해결)
  registerFFmpegHandlers(ipcMain, ffmpegService, () => mainWindow);

  // Python/MoviePy 핸들러 (부드러운 Ken Burns 효과용)
  registerPythonHandlers(ipcMain, () => mainWindow);

  // 기본 핸들러들

  // 다이얼로그
  ipcMain.handle('show-save-dialog', async (_, options) => {
    if (!mainWindow) return { canceled: true };
    return dialog.showSaveDialog(mainWindow, options);
  });

  ipcMain.handle('show-open-dialog', async (_, options) => {
    if (!mainWindow) return { canceled: true };
    return dialog.showOpenDialog(mainWindow, options);
  });

  // 앱 정보
  ipcMain.handle('get-app-info', () => ({
    version: app.getVersion(),
    name: app.getName(),
    userData: app.getPath('userData'),
    temp: app.getPath('temp')
  }));

  // 설정 저장/로드
  ipcMain.handle('store-get', (_, key, defaultValue) => {
    return store.get(key, defaultValue);
  });

  ipcMain.handle('store-set', (_, key, value) => {
    store.set(key, value);
    return true;
  });

  // 큐 상태
  ipcMain.handle('get-queue-status', () => {
    return queueService.getStatus();
  });

  // 작업 취소
  ipcMain.handle('cancel-current-task', () => {
    queueService.cancelCurrent();
    ffmpegService.cancel();
    return true;
  });
}

// ==================== QueueService 이벤트 연결 ====================

function setupQueueServiceEvents(): void {
  // QueueService의 내부 이벤트를 Renderer로 전달
  queueService.on('status-update', (status) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('queue-update', status);
    }
  });
}

// ==================== 앱 이벤트 ====================

// 앱 준비 완료
app.whenReady().then(() => {
  // Logger 초기화 (app ready 후에만 가능)
  mainLogger.initialize();

  logInfo('Main', 'App ready, starting initialization...', { isDev, RENDERER_URL });

  setupAppPaths();
  initializeDefaultSettings(); // 환경변수에서 기본 설정 로드
  registerIpcHandlers();
  setupQueueServiceEvents(); // QueueService 이벤트 연결
  createMainWindow();
  createApplicationMenu();
  logInfo('Main', 'Main window created with Korean menu');

  // 자동 업데이트 서비스 초기화
  updateService = new UpdateService(isDev);
  if (mainWindow) {
    updateService.setMainWindow(mainWindow);
    authService.setMainWindow(mainWindow);
  }

  // 프로덕션 모드에서 자동 업데이트 확인 (앱 시작 10초 후)
  if (!isDev) {
    setTimeout(() => {
      logInfo('Main', 'Checking for updates...');
      updateService.checkForUpdates();
    }, 10000);
  }

  // macOS: dock 아이콘 클릭 시 윈도우 재생성
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

// 모든 윈도우 닫힘 (macOS 제외)
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// 앱 종료 전 정리
app.on('before-quit', async () => {
  // 진행 중인 작업 정리
  ffmpegService.cancel();
  queueService.cancelAll();

  // 임시 파일 정리
  await projectService.cleanupTemp();
});

// 두 번째 인스턴스 방지 (개발/프로덕션 모두)
const gotTheLock = app.requestSingleInstanceLock();
logInfo('Main', 'Single instance lock', { gotTheLock, isDev });

if (!gotTheLock) {
  logWarn('Main', 'Another instance is running, quitting...');
  app.quit();
} else {
  app.on('second-instance', () => {
    // 이미 실행 중이면 기존 윈도우 포커스
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

// 에러 핸들링
process.on('uncaughtException', (error) => {
  logError('Main', 'Uncaught Exception', { error: error.message, stack: error.stack });
});

process.on('unhandledRejection', (reason) => {
  logError('Main', 'Unhandled Rejection', { reason: String(reason) });
});
