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

// ==================== 다이나믹 모션 패턴 시스템 ====================

/**
 * 씬 인덱스에 따른 다이나믹 모션 타입 결정
 *
 * 패턴 설계 원칙:
 * 1. 줌인/줌아웃 교차 (리듬감)
 * 2. 패닝과 켄번스 삽입 (다양성)
 * 3. 강한 모션과 부드러운 모션 밸런스
 */
/**
 * 모션 패턴 설계 원칙 (눈에 띄는 Ken Burns 효과):
 * - 모션 70% / 정지 30%
 * - 확실히 보이는 줌/패닝 효과
 * - 적절한 휴식을 위한 정지 씬 포함
 */
const DYNAMIC_MOTION_PATTERN = [
  'zoomIn',           // 0: 확실한 줌인 (15%)
  'panRight',         // 1: 우측 패닝
  'zoomOutSlow',      // 2: 부드러운 줌아웃
  'static',           // 3: 정지 (눈 휴식)
  'kenBurnsLeftUp',   // 4: 대각선 + 줌인
  'zoomInSlow',       // 5: 부드러운 줌인
  'panLeft',          // 6: 좌측 패닝
  'static',           // 7: 정지 (눈 휴식)
  'zoomOut',          // 8: 확실한 줌아웃 (15%)
  'kenBurnsRightDown',// 9: 대각선 + 줌아웃
  'breathe',          // 10: 호흡 효과
  'static',           // 11: 정지 (눈 휴식)
  'float',            // 12: 부유 효과
  'zoomInSlow',       // 13: 부드러운 줌인
];

/**
 * 씬 인덱스 기반 다이나믹 모션 타입 반환
 *
 * 중요: AI가 설정한 motionType을 무시하고 항상 패턴 사용
 * (AI가 kenBurns 등 과격한 효과를 남발하는 문제 방지)
 */
function getDynamicMotionType(sceneIndex: number, _explicitMotionType?: string): string {
  // AI 설정 무시 - 항상 패턴 기반 자동 할당
  // 사용자가 UI에서 직접 설정한 경우에만 해당 값 사용하도록 개선 필요
  const patternIndex = sceneIndex % DYNAMIC_MOTION_PATTERN.length;
  return DYNAMIC_MOTION_PATTERN[patternIndex];
}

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
  motionType?: string;      // 모션 효과: zoomIn, zoomOut, panLeft, panRight 등
  transitionType?: string;  // 전환 효과: fade, slide, cut 등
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
  getMainWindow: () => BrowserWindow | null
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
        const win = getMainWindow();
        if (win && !win.isDestroyed()) {
          win.webContents.send('progress', {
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
      const win = getMainWindow();
      if (win && !win.isDestroyed()) {
        win.webContents.send('error', {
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

        // 다이나믹 모션 타입 결정 (명시적 설정 또는 패턴 기반)
        const dynamicMotion = getDynamicMotionType(i, scene.motionType);

        // 모션/전환 효과 로깅
        logInfo('FFmpeg', 'Scene motion config', {
          sceneIndex: i,
          sceneId: scene.id,
          explicitMotion: scene.motionType || 'none',
          appliedMotion: dynamicMotion,
          transitionType: scene.transitionType || 'fade'
        });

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

        // 다이나믹 모션 효과 적용
        images.push({
          path: imagePath,
          duration: sceneDuration,
          motionType: dynamicMotion  // 다이나믹 패턴 기반 모션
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
        const win = getMainWindow();
        if (win && !win.isDestroyed()) {
          win.webContents.send('progress', {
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
        // ========== 디버그: 인코딩 전 상태 확인 ==========
        logInfo('FFmpeg', '========== ENCODE OPTIONS DEBUG ==========');
        logInfo('FFmpeg', `[DEBUG] Total images: ${images.length}`);
        images.forEach((img, idx) => {
          logInfo('FFmpeg', `[DEBUG] Image[${idx}]: motionType="${img.motionType}", duration=${img.duration}s, path=${img.path}`);
        });
        logInfo('FFmpeg', `[DEBUG] Output: ${outputPath}`);
        logInfo('FFmpeg', `[DEBUG] Resolution: ${resolution.width}x${resolution.height}`);
        logInfo('FFmpeg', `[DEBUG] FPS: ${fps}, Codec: ${codec}, Bitrate: ${bitrate}`);
        logInfo('FFmpeg', '==========================================');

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
      const win = getMainWindow();
      if (win && !win.isDestroyed()) {
        win.webContents.send('error', {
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
