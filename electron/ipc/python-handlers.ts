/**
 * Python/MoviePy Handlers
 *
 * MoviePy 기반 모션 비디오 생성 IPC 핸들러
 * - FFmpeg zoompan 정수 픽셀 문제 해결
 * - PIL LANCZOS 서브픽셀 보간 사용
 */

import { IpcMain, BrowserWindow } from 'electron';
import { join } from 'path';
import { existsSync, writeFileSync, mkdirSync, unlinkSync } from 'fs';
import { tmpdir } from 'os';
import { pythonService, SceneInput, PythonEnvironmentStatus } from '../services/PythonService';
import { logInfo, logError, logWarn } from '../utils/logger';

// ==================== 타입 정의 ====================

interface PythonEncodeRequest {
  scenes: PythonSceneData[];
  outputPath: string;
  resolution: { width: number; height: number };
  fps: number;
  gpuAcceleration?: 'auto' | 'gpu' | 'cpu';  // GPU 가속 옵션
}

interface SubtitleData {
  text: string;
  duration: number;
  audioData?: string;  // base64 audio data (optional)
}

interface PythonSceneData {
  id: string;
  imageData: string;        // base64 data URL
  motionType?: string;      // zoomIn, zoomOut, panLeft, panRight, etc.
  motionIntensity?: number; // 사용자 정의 강도 (0.01 ~ 0.5)
  motionFrequency?: number; // 사용자 정의 주파수 (0.1 ~ 15)
  duration: number;
  audioData?: string;       // base64 audio data (optional)
  subtitles?: SubtitleData[];  // 자막 데이터 (optional)
}

interface PythonStatus {
  pythonAvailable: boolean;
  moviepyInstalled: boolean;
  pythonVersion?: string;
  scriptPath: string;
}

// ==================== Python Handlers 등록 ====================

export function registerPythonHandlers(
  ipcMain: IpcMain,
  getMainWindow: () => BrowserWindow | null
): void {

  /**
   * Python 환경 상태 확인 (기본)
   */
  ipcMain.handle('check-python', async (): Promise<PythonStatus> => {
    try {
      const status = await pythonService.getStatus();
      logInfo('Python', 'Python environment check', status);
      return status;
    } catch (error) {
      logError('Python', 'Failed to check Python environment', {
        error: error instanceof Error ? error.message : String(error)
      });
      return {
        pythonAvailable: false,
        moviepyInstalled: false,
        scriptPath: ''
      };
    }
  });

  /**
   * Python 환경 상세 상태 확인 (설정 위저드용)
   * 모든 패키지 버전, FFmpeg, NVENC 지원 여부 포함
   */
  ipcMain.handle('check-python-detailed', async (): Promise<PythonEnvironmentStatus> => {
    try {
      const status = await pythonService.getDetailedStatus();
      logInfo('Python', 'Detailed environment check', {
        pythonAvailable: status.pythonAvailable,
        moviepyInstalled: status.moviepyInstalled,
        pillowInstalled: status.pillowInstalled,
        numpyInstalled: status.numpyInstalled,
        ffmpegAvailable: status.ffmpegAvailable,
        nvencAvailable: status.nvencAvailable,
        allRequirementsMet: status.allRequirementsMet,
        missingPackages: status.missingPackages
      });
      return status;
    } catch (error) {
      logError('Python', 'Failed to check detailed Python environment', {
        error: error instanceof Error ? error.message : String(error)
      });
      return {
        pythonAvailable: false,
        moviepyInstalled: false,
        pillowInstalled: false,
        numpyInstalled: false,
        ffmpegAvailable: false,
        nvencAvailable: false,
        allRequirementsMet: false,
        missingPackages: ['Python 3.x'],
        installCommand: 'Python 3.x를 https://www.python.org/downloads/ 에서 다운로드하세요.',
        scriptPath: '',
        usingEmbeddedPython: false
      };
    }
  });

  /**
   * Python 패키지 설치 (requirements.txt 기반)
   */
  ipcMain.handle('install-python-requirements', async (): Promise<{ success: boolean; output: string; error?: string }> => {
    try {
      logInfo('Python', 'Starting requirements installation');
      const result = await pythonService.installRequirements();

      if (result.success) {
        logInfo('Python', 'Requirements installed successfully');
      } else {
        logError('Python', 'Failed to install requirements', { error: result.error });
      }

      return result;
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      logError('Python', 'Exception during requirements installation', { error: errorMsg });
      return {
        success: false,
        output: '',
        error: errorMsg
      };
    }
  });

  /**
   * MoviePy로 모션 비디오 인코딩
   * FFmpeg 대신 PIL LANCZOS로 부드러운 Ken Burns 효과
   */
  ipcMain.handle('encode-video-moviepy', async (_, request: PythonEncodeRequest): Promise<{ success: boolean; outputPath?: string; error?: string }> => {
    const tempDir = join(tmpdir(), 'ganasu-studio-moviepy');

    try {
      // Python 환경 확인
      const status = await pythonService.getStatus();
      if (!status.pythonAvailable) {
        return { success: false, error: 'Python이 설치되어 있지 않습니다.' };
      }
      if (!status.moviepyInstalled) {
        return { success: false, error: 'MoviePy가 설치되어 있지 않습니다. pip install moviepy 로 설치해주세요.' };
      }

      // 임시 디렉토리 생성
      if (!existsSync(tempDir)) {
        mkdirSync(tempDir, { recursive: true });
      }

      const { scenes, outputPath, resolution, fps, gpuAcceleration = 'auto' } = request;

      if (scenes.length === 0) {
        return { success: false, error: '인코딩할 씬이 없습니다.' };
      }

      // Base64 이미지/오디오를 파일로 저장
      const sceneInputs: SceneInput[] = [];
      const tempFiles: string[] = [];

      for (let i = 0; i < scenes.length; i++) {
        const scene = scenes[i];

        if (!scene.imageData) {
          logWarn('Python', 'Scene has no image data, skipping', { sceneId: scene.id });
          continue;
        }

        // 이미지 Base64 → 파일
        const imageBuffer = Buffer.from(
          scene.imageData.replace(/^data:image\/\w+;base64,/, ''),
          'base64'
        );
        const imagePath = join(tempDir, `scene_${i}.png`);
        writeFileSync(imagePath, imageBuffer);
        tempFiles.push(imagePath);

        // 자막별 오디오 처리 (FFmpeg 경로와 동일하게)
        const subtitlesWithAudio = (scene.subtitles || []).map((sub, j) => {
          let audioPath: string | undefined;
          if (sub.audioData) {
            const audioBuffer = Buffer.from(
              sub.audioData.replace(/^data:audio\/\w+;base64,/, ''),
              'base64'
            );
            audioPath = join(tempDir, `audio_${i}_${j}.mp3`);
            writeFileSync(audioPath, audioBuffer);
            tempFiles.push(audioPath);
          }
          return {
            text: sub.text,
            duration: sub.duration,
            audioPath  // 각 자막의 오디오 경로
          };
        });

        sceneInputs.push({
          imagePath,
          duration: scene.duration || 5,
          motionType: scene.motionType || 'zoomIn',
          motionIntensity: scene.motionIntensity,   // 사용자 정의 강도
          motionFrequency: scene.motionFrequency,   // 사용자 정의 주파수
          subtitles: subtitlesWithAudio  // 오디오 경로 포함된 자막 데이터
        });

        const audioCount = subtitlesWithAudio.filter(s => s.audioPath).length;
        logInfo('Python', 'Scene prepared', {
          sceneIndex: i,
          sceneId: scene.id,
          motionType: scene.motionType || 'zoomIn',
          motionIntensity: scene.motionIntensity,
          motionFrequency: scene.motionFrequency,
          duration: scene.duration,
          subtitleCount: subtitlesWithAudio.length,
          audioCount
        });
      }

      if (sceneInputs.length === 0) {
        return { success: false, error: '유효한 이미지가 없습니다.' };
      }

      // 진행률 전송 (시작)
      const win = getMainWindow();
      if (win && !win.isDestroyed()) {
        win.webContents.send('progress', {
          type: 'encode',
          current: 0,
          total: 100,
          percent: 0,
          stage: 'MoviePy processing...'
        });
      }

      try {
        logInfo('Python', 'Starting MoviePy encoding', {
          scenes: sceneInputs.length,
          output: outputPath,
          resolution,
          fps,
          gpuAcceleration
        });

        // MoviePy로 비디오 생성 (진행률 콜백 포함)
        const result = await pythonService.createBatchMotionVideo(
          sceneInputs,
          outputPath,
          { width: resolution.width, height: resolution.height, fps, gpuAcceleration },
          (progressInfo) => {
            // Python에서 받은 진행률을 렌더러에 전송
            if (win && !win.isDestroyed()) {
              win.webContents.send('progress', {
                type: 'encode',
                current: progressInfo.progress,
                total: 100,
                percent: progressInfo.progress,
                stage: progressInfo.stage
              });
            }
          }
        );

        // 진행률 전송 (완료)
        if (win && !win.isDestroyed()) {
          win.webContents.send('progress', {
            type: 'encode',
            current: 100,
            total: 100,
            percent: 100,
            stage: 'Complete!'
          });
        }

        logInfo('Python', 'MoviePy encoding complete', { output: result });
        return { success: true, outputPath: result };

      } finally {
        // 임시 파일 정리
        for (const file of tempFiles) {
          try {
            if (existsSync(file)) {
              unlinkSync(file);
            }
          } catch (e) {
            logWarn('Python', 'Failed to delete temp file', {
              file,
              error: e instanceof Error ? e.message : String(e)
            });
          }
        }
      }

    } catch (error: unknown) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      const errorStack = error instanceof Error ? error.stack : undefined;

      logError('Python', 'MoviePy encoding failed', {
        error: errorMsg,
        stack: errorStack
      });

      // 에러 전송
      const win = getMainWindow();
      if (win && !win.isDestroyed()) {
        win.webContents.send('error', {
          type: 'encode',
          message: errorMsg || 'MoviePy encoding failed',
          details: { message: errorMsg, stack: errorStack }
        });
      }

      return { success: false, error: errorMsg || 'MoviePy encoding failed' };
    }
  });

  /**
   * 단일 이미지로 모션 클립 생성 (테스트용)
   */
  ipcMain.handle('create-motion-clip-moviepy', async (_, options: {
    imageData: string;
    outputPath: string;
    duration: number;
    motionType: string;
    resolution: { width: number; height: number };
    fps: number;
  }): Promise<{ success: boolean; outputPath?: string; error?: string }> => {
    const tempDir = join(tmpdir(), 'ganasu-studio-moviepy');

    try {
      // Python 환경 확인
      const status = await pythonService.getStatus();
      if (!status.pythonAvailable || !status.moviepyInstalled) {
        return { success: false, error: 'Python/MoviePy가 설치되어 있지 않습니다.' };
      }

      // 임시 디렉토리 생성
      if (!existsSync(tempDir)) {
        mkdirSync(tempDir, { recursive: true });
      }

      // Base64 → 파일
      const imageBuffer = Buffer.from(
        options.imageData.replace(/^data:image\/\w+;base64,/, ''),
        'base64'
      );
      const imagePath = join(tempDir, `test_${Date.now()}.png`);
      writeFileSync(imagePath, imageBuffer);

      try {
        const result = await pythonService.createMotionClip(
          imagePath,
          options.outputPath,
          options.duration,
          options.motionType,
          {
            width: options.resolution.width,
            height: options.resolution.height,
            fps: options.fps
          }
        );

        return { success: true, outputPath: result };

      } finally {
        // 임시 파일 정리
        try {
          if (existsSync(imagePath)) {
            unlinkSync(imagePath);
          }
        } catch {
          // 무시
        }
      }

    } catch (error: unknown) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      logError('Python', 'Single clip creation failed', { error: errorMsg });
      return { success: false, error: errorMsg };
    }
  });
}
