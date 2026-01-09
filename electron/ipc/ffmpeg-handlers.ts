/**
 * FFmpeg Handlers
 *
 * 비디오 인코딩 관련 IPC 핸들러
 */

import { IpcMain, BrowserWindow } from 'electron';
import { join, resolve, relative } from 'path';
import { existsSync, readFileSync, writeFileSync, mkdirSync, unlinkSync } from 'fs';
import { tmpdir } from 'os';
import { FFmpegService, EncodeOptions as FFmpegEncodeOptions, ImageInput, AudioSegment, SubtitleInput } from '../services/FFmpegService';
import { logInfo, logError, logWarn, logDebug } from '../utils/logger';

// ==================== 보안 유틸리티 ====================

/**
 * 경로가 기준 디렉토리 내에 있는지 검증 (디렉토리 트래버설 방지)
 */
function isPathSafe(basePath: string, targetPath: string): boolean {
  const resolvedBase = resolve(basePath);
  const resolvedTarget = resolve(basePath, targetPath);
  const relativePath = relative(resolvedBase, resolvedTarget);

  // 상위 디렉토리로 이동하는 경로 차단
  return !relativePath.startsWith('..') && !relativePath.startsWith('/');
}

// ==================== 타입 정의 ====================

// FFmpeg 진행률 이벤트 타입
interface FFmpegProgress {
  frames?: number;
  percent?: number;
  stage?: string;
  fps?: number;
  timemark?: string;
}

interface EncodeRequest {
  projectId: string;
  projectPath: string;
  sceneIds: string[];
  outputPath: string;
  enableSubtitle: boolean;
  resolution: { width: number; height: number };
  fps: number;
  bitrate: string;
  codec: 'h264' | 'h265';
}

interface SceneData {
  id: string;
  imagePath?: string;
  subtitles: SubtitleData[];
  totalDuration: number;
}

interface SubtitleData {
  id: string;
  text: string;
  duration: number;
  audioPath?: string;
}

// 메모리 기반 인코딩 요청 (프로젝트 없이 직접 인코딩)
interface DirectEncodeRequest {
  scenes: DirectSceneData[];
  outputPath: string;
  enableSubtitle: boolean;
  resolution: { width: number; height: number };
  fps: number;
  bitrate: string;
  codec: 'h264' | 'h265';
}

interface DirectSceneData {
  id: string;
  imageData: string;        // base64 data URL
  subtitles: DirectSubtitleData[];
}

interface DirectSubtitleData {
  text: string;
  audioData?: string;       // base64 data URL
  duration: number;
}

// ==================== FFmpeg Handlers 등록 ====================

export function registerFFmpegHandlers(
  ipcMain: IpcMain,
  ffmpegService: FFmpegService,
  mainWindow: BrowserWindow | null
): void {

  /**
   * 비디오 인코딩
   */
  ipcMain.handle('encode-video', async (_, request: EncodeRequest): Promise<string> => {
    try {
      // 프로젝트 메타데이터 로드
      const projectMetaPath = join(request.projectPath, 'project.json');
      if (!existsSync(projectMetaPath)) {
        throw new Error('Project not found');
      }

      const projectData = JSON.parse(readFileSync(projectMetaPath, 'utf-8'));

      // 선택된 씬 필터링
      const scenes: SceneData[] = request.sceneIds.length > 0
        ? projectData.scenes.filter((s: SceneData) => request.sceneIds.includes(s.id))
        : projectData.scenes;

      if (scenes.length === 0) {
        throw new Error('No scenes to encode');
      }

      // 이미지 입력 구성
      const images: ImageInput[] = [];
      const audioSegments: AudioSegment[] = [];
      const subtitles: SubtitleInput[] = [];

      let currentTime = 0;

      for (const scene of scenes) {
        // 이미지 경로 보안 검증 및 확인
        if (!scene.imagePath) {
          logWarn('FFmpeg', 'Scene has no image path', { sceneId: scene.id });
          continue;
        }

        // 디렉토리 트래버설 방지
        if (!isPathSafe(request.projectPath, scene.imagePath)) {
          logError('FFmpeg', 'Invalid path traversal attempt blocked', {
            sceneId: scene.id,
            imagePath: scene.imagePath
          });
          continue;
        }

        const imagePath = join(request.projectPath, scene.imagePath);

        if (!existsSync(imagePath)) {
          logWarn('FFmpeg', 'Image not found for scene, skipping', { sceneId: scene.id, imagePath });
          continue;
        }

        // 씬 총 길이
        const sceneDuration = scene.totalDuration || 5;

        images.push({
          path: imagePath,
          duration: sceneDuration
        });

        // 자막 및 오디오 처리
        let subtitleStartTime = currentTime;

        for (const subtitle of scene.subtitles) {
          const subtitleDuration = subtitle.duration || 3;

          // 자막 추가
          if (request.enableSubtitle) {
            subtitles.push({
              text: subtitle.text,
              startTime: subtitleStartTime,
              endTime: subtitleStartTime + subtitleDuration
            });
          }

          // 오디오 세그먼트 추가
          if (subtitle.audioPath) {
            const audioPath = join(request.projectPath, subtitle.audioPath);
            if (existsSync(audioPath)) {
              audioSegments.push({
                path: audioPath,
                startTime: subtitleStartTime,
                duration: subtitleDuration
              });
            }
          }

          subtitleStartTime += subtitleDuration;
        }

        currentTime += sceneDuration;
      }

      if (images.length === 0) {
        throw new Error('No valid images found');
      }

      // 진행률 리스너 설정
      const progressHandler = (progress: FFmpegProgress) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('progress', {
            type: 'encode',
            current: progress.frames || 0,
            total: 100,
            percent: progress.percent || 0,
            stage: progress.stage || 'Encoding...',
            fps: progress.fps || 0
          });
        }
      };

      ffmpegService.on('progress', progressHandler);

      try {
        // 인코딩 실행
        const encodeOptions: FFmpegEncodeOptions = {
          images,
          audioSegments,
          output: request.outputPath,
          fps: request.fps,
          resolution: request.resolution,
          codec: request.codec,
          bitrate: request.bitrate,
          enableSubtitle: request.enableSubtitle,
          subtitles: request.enableSubtitle ? subtitles : undefined
        };

        const outputPath = await ffmpegService.encode(encodeOptions);

        return outputPath;

      } finally {
        ffmpegService.off('progress', progressHandler);
      }

    } catch (error: unknown) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      const errorStack = error instanceof Error ? error.stack : undefined;

      logError('FFmpeg', 'Video encoding failed', {
        error: errorMsg,
        stack: errorStack
      });

      // 에러 전송
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('error', {
          type: 'encode',
          message: errorMsg || 'Encoding failed',
          details: { message: errorMsg, stack: errorStack }
        });
      }

      throw error;
    }
  });

  /**
   * 직접 비디오 인코딩 (메모리 데이터에서)
   * 프로젝트 없이 base64 이미지/오디오 데이터로 직접 인코딩
   */
  ipcMain.handle('encode-video-direct', async (_, request: DirectEncodeRequest): Promise<{ success: boolean; outputPath?: string; error?: string }> => {
    const tempDir = join(tmpdir(), 'ganasu-studio-encode');

    try {
      // 임시 디렉토리 생성
      if (!existsSync(tempDir)) {
        mkdirSync(tempDir, { recursive: true });
      }

      const { scenes, outputPath, enableSubtitle, resolution, fps, bitrate, codec } = request;

      if (scenes.length === 0) {
        return { success: false, error: '인코딩할 씬이 없습니다.' };
      }

      // Base64 데이터를 파일로 저장
      const images: ImageInput[] = [];
      const audioSegments: AudioSegment[] = [];
      const subtitles: SubtitleInput[] = [];
      const tempFiles: string[] = [];

      let currentTime = 0;

      for (let i = 0; i < scenes.length; i++) {
        const scene = scenes[i];

        // 이미지 저장
        if (!scene.imageData) {
          logWarn('FFmpeg', 'Scene has no image data, skipping', { sceneId: scene.id });
          continue;
        }

        const imageBuffer = Buffer.from(
          scene.imageData.replace(/^data:image\/\w+;base64,/, ''),
          'base64'
        );
        const imagePath = join(tempDir, `scene_${i}.png`);
        writeFileSync(imagePath, imageBuffer);
        tempFiles.push(imagePath);

        // 씬 길이 계산 (모든 자막 duration 합)
        const sceneDuration = scene.subtitles.reduce((sum, sub) => sum + (sub.duration || 3), 0) || 5;

        images.push({
          path: imagePath,
          duration: sceneDuration
        });

        // 자막 및 오디오 처리
        let subtitleStartTime = currentTime;

        for (let j = 0; j < scene.subtitles.length; j++) {
          const subtitle = scene.subtitles[j];
          const subtitleDuration = subtitle.duration || 3;

          // 자막 추가
          if (enableSubtitle && subtitle.text) {
            subtitles.push({
              text: subtitle.text,
              startTime: subtitleStartTime,
              endTime: subtitleStartTime + subtitleDuration
            });
          }

          // 오디오 저장 및 추가
          if (subtitle.audioData) {
            const audioBuffer = Buffer.from(
              subtitle.audioData.replace(/^data:audio\/\w+;base64,/, ''),
              'base64'
            );
            const audioPath = join(tempDir, `audio_${i}_${j}.mp3`);
            writeFileSync(audioPath, audioBuffer);
            tempFiles.push(audioPath);

            audioSegments.push({
              path: audioPath,
              startTime: subtitleStartTime,
              duration: subtitleDuration
            });
          }

          subtitleStartTime += subtitleDuration;
        }

        currentTime += sceneDuration;
      }

      if (images.length === 0) {
        return { success: false, error: '유효한 이미지가 없습니다.' };
      }

      // 진행률 리스너 설정
      const progressHandler = (progress: FFmpegProgress) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('progress', {
            type: 'encode',
            current: progress.frames || 0,
            total: 100,
            percent: progress.percent || 0,
            stage: progress.stage || 'Encoding...',
            fps: progress.fps || 0
          });
        }
      };

      ffmpegService.on('progress', progressHandler);

      try {
        // 인코딩 실행
        const encodeOptions: FFmpegEncodeOptions = {
          images,
          audioSegments,
          output: outputPath,
          fps,
          resolution,
          codec,
          bitrate,
          enableSubtitle,
          subtitles: enableSubtitle ? subtitles : undefined
        };

        const result = await ffmpegService.encode(encodeOptions);

        return { success: true, outputPath: result };

      } finally {
        ffmpegService.off('progress', progressHandler);

        // 임시 파일 정리
        for (const file of tempFiles) {
          try {
            if (existsSync(file)) {
              unlinkSync(file);
            }
          } catch (e) {
            logWarn('FFmpeg', 'Failed to delete temp file', {
              file,
              error: e instanceof Error ? e.message : String(e)
            });
          }
        }
      }

    } catch (error: unknown) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      const errorStack = error instanceof Error ? error.stack : undefined;

      logError('FFmpeg', 'Direct video encoding failed', {
        error: errorMsg,
        stack: errorStack
      });

      // 에러 전송
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('error', {
          type: 'encode',
          message: errorMsg || 'Encoding failed',
          details: { message: errorMsg, stack: errorStack }
        });
      }

      return { success: false, error: errorMsg || 'Encoding failed' };
    }
  });

  /**
   * 인코딩 취소
   */
  ipcMain.handle('cancel-encode', async (): Promise<boolean> => {
    try {
      ffmpegService.cancel();
      return true;
    } catch {
      return false;
    }
  });

  /**
   * FFmpeg 상태 확인
   */
  ipcMain.handle('check-ffmpeg', async (): Promise<{ available: boolean; version?: string }> => {
    try {
      // fluent-ffmpeg의 경로가 설정되어 있으면 사용 가능
      const ffmpegInstaller = require('@ffmpeg-installer/ffmpeg');
      return {
        available: true,
        version: ffmpegInstaller.version
      };
    } catch (error) {
      return { available: false };
    }
  });
}
