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
import { getAudioDurationFromFile, AUDIO_CONSTANTS } from '../utils/audioUtils';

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
 * 우선순위:
 * 1. 사용자가 UI에서 직접 설정한 motionType 사용
 * 2. 설정 없으면 씬 인덱스 기반 패턴 자동 할당
 */
function getDynamicMotionType(sceneIndex: number, explicitMotionType?: string): string {
  // 사용자가 명시적으로 설정한 모션 타입이 있으면 그대로 사용
  if (explicitMotionType && explicitMotionType !== 'auto') {
    return explicitMotionType;
  }

  // 설정 없으면 패턴 기반 자동 할당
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
  motionIntensity?: number; // 모션 강도: 0.01 ~ 0.5 (기본값: 모션 타입별 기본값)
  motionFrequency?: number; // 모션 주파수: 0.1 ~ 15 Hz (shake, pulse 등에 사용)
  subtitles: DirectSubtitleData[];
  // 업로드 오디오용 필드 (선택적)
  audioSourcePath?: string;   // 업로드된 오디오 파일 경로
  audioSourceType?: 'tts' | 'uploaded';  // 오디오 소스 타입
}

interface DirectSubtitleData {
  text: string;
  audioData?: string;       // base64 data URL (TTS용)
  duration: number;
  // 업로드 오디오용 절대 타임스탬프 (선택적)
  startTime?: number;       // 절대 시작 시간 (초)
  endTime?: number;         // 절대 종료 시간 (초)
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
          motionType: dynamicMotion,  // 다이나믹 패턴 기반 모션
          motionIntensity: scene.motionIntensity,  // 사용자 정의 강도
          motionFrequency: scene.motionFrequency   // 사용자 정의 주파수
        });

        // 자막 및 오디오 처리
        let subtitleStartTime = currentTime;
        let actualSceneDuration = 0;  // 실제 씬 길이 (조정된 값 합계)

        // ========== 업로드 오디오 모드 vs TTS 모드 분기 ==========
        if (scene.audioSourceType === 'uploaded' && scene.audioSourcePath) {
          // ========== 업로드 오디오 모드 ==========
          // 전체 오디오 파일 1개, 절대 타임스탬프 사용

          // 오디오 파일 존재 확인
          if (!existsSync(scene.audioSourcePath)) {
            logWarn('FFmpeg', 'Uploaded audio file not found', {
              sceneIndex: i,
              path: scene.audioSourcePath
            });
          } else {
            // 씬의 첫 자막 시작 ~ 마지막 자막 끝 구간
            const firstSubtitle = scene.subtitles[0];
            const lastSubtitle = scene.subtitles[scene.subtitles.length - 1];
            const sceneStartInAudio = firstSubtitle?.startTime ?? 0;
            const sceneEndInAudio = lastSubtitle?.endTime ?? (lastSubtitle?.startTime ?? 0) + (lastSubtitle?.duration ?? 0);
            const sceneDurationFromAudio = sceneEndInAudio - sceneStartInAudio;

            logInfo('FFmpeg', 'Processing uploaded audio scene', {
              sceneIndex: i,
              audioPath: scene.audioSourcePath,
              audioStart: sceneStartInAudio.toFixed(2),
              audioEnd: sceneEndInAudio.toFixed(2),
              duration: sceneDurationFromAudio.toFixed(2)
            });

            // 오디오 세그먼트 추가 (씬 단위, sourceOffset으로 원본 위치 지정)
            audioSegments.push({
              path: scene.audioSourcePath,
              startTime: currentTime,  // 비디오 타임라인 상 위치
              duration: sceneDurationFromAudio,
              sourceOffset: sceneStartInAudio  // 원본 오디오 내 시작 지점
            });

            // 자막 추가 (절대 타임스탬프 → 비디오 타임라인으로 변환)
            for (const subtitle of scene.subtitles) {
              if (enableSubtitle && subtitle.text) {
                const subStartInAudio = subtitle.startTime ?? 0;
                const subEndInAudio = subtitle.endTime ?? (subStartInAudio + (subtitle.duration ?? 3));

                // 오디오 내 위치를 비디오 타임라인으로 변환
                const videoStartTime = currentTime + (subStartInAudio - sceneStartInAudio);
                const videoEndTime = currentTime + (subEndInAudio - sceneStartInAudio);

                subtitles.push({
                  text: subtitle.text,
                  startTime: videoStartTime,
                  endTime: videoEndTime
                });
              }
            }

            actualSceneDuration = sceneDurationFromAudio;
          }
        } else {
          // ========== TTS 오디오 모드 (기존) ==========
          // 자막별 개별 오디오 파일, 누적 duration 사용

          for (let j = 0; j < scene.subtitles.length; j++) {
            const subtitle = scene.subtitles[j];
            const originalDuration = subtitle.duration || AUDIO_CONSTANTS.DEFAULT_SUBTITLE_DURATION;
            let finalDuration = originalDuration;

            // 1. 오디오 먼저 처리하여 실제 길이 측정
            if (subtitle.audioData) {
              const audioBuffer = Buffer.from(
                subtitle.audioData.replace(/^data:audio\/\w+;base64,/, ''),
                'base64'
              );
              const audioPath = join(tempDir, `audio_${i}_${j}.mp3`);
              writeFileSync(audioPath, audioBuffer);
              tempFiles.push(audioPath);

              // FFprobe로 실제 오디오 길이 측정
              const actualAudioDuration = getAudioDurationFromFile(audioPath);

              if (actualAudioDuration > 0) {
                const diff = Math.abs(originalDuration - actualAudioDuration);

                if (diff > AUDIO_CONSTANTS.SYNC_TOLERANCE_SEC) {
                  logWarn('FFmpeg', 'Audio duration mismatch - adjusting', {
                    sceneIndex: i,
                    subtitleIndex: j,
                    original: originalDuration.toFixed(2),
                    actual: actualAudioDuration.toFixed(2),
                    diff: diff.toFixed(2)
                  });
                }

                // 오디오가 잘리지 않도록 실제 길이 사용
                finalDuration = Math.max(originalDuration, actualAudioDuration);
              }

              audioSegments.push({
                path: audioPath,
                startTime: subtitleStartTime,
                duration: finalDuration
              });
            }

            // 2. 자막 추가 (조정된 duration 사용)
            if (enableSubtitle && subtitle.text) {
              subtitles.push({
                text: subtitle.text,
                startTime: subtitleStartTime,
                endTime: subtitleStartTime + finalDuration
              });
            }

            subtitleStartTime += finalDuration;
            actualSceneDuration += finalDuration;
          }
        }

        // 씬 duration 업데이트 (실제 오디오 길이 반영)
        if (actualSceneDuration > 0 && actualSceneDuration !== sceneDuration) {
          logDebug('FFmpeg', 'Scene duration adjusted', {
            sceneIndex: i,
            original: sceneDuration.toFixed(2),
            adjusted: actualSceneDuration.toFixed(2)
          });
          // 이미지 duration도 업데이트
          images[images.length - 1].duration = actualSceneDuration;
        }

        currentTime += actualSceneDuration > 0 ? actualSceneDuration : sceneDuration;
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

  // ==================== Ken Burns 렌더러 관리 ====================

  /**
   * 사용 가능한 Ken Burns 렌더러 목록 조회
   */
  ipcMain.handle('kenburns:get-available-renderers', async () => {
    try {
      const renderers = await ffmpegService.getAvailableRenderers();
      logInfo('FFmpeg', 'Ken Burns renderers queried', {
        count: renderers.length,
        available: renderers.filter(r => r.available).map(r => r.type)
      });
      return { success: true, renderers };
    } catch (error: unknown) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      logError('FFmpeg', 'Failed to get Ken Burns renderers', { error: errorMsg });
      return { success: false, error: errorMsg };
    }
  });

  /**
   * Ken Burns 렌더러 타입 설정
   */
  ipcMain.handle('kenburns:set-renderer', async (_, type: 'auto' | 'sharp' | 'webgpu') => {
    try {
      ffmpegService.setKenBurnsRenderer(type);
      logInfo('FFmpeg', 'Ken Burns renderer set', { type });
      return { success: true, type };
    } catch (error: unknown) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      logError('FFmpeg', 'Failed to set Ken Burns renderer', { error: errorMsg });
      return { success: false, error: errorMsg };
    }
  });

  /**
   * 현재 Ken Burns 렌더러 타입 조회
   */
  ipcMain.handle('kenburns:get-renderer', async () => {
    try {
      const type = ffmpegService.getKenBurnsRenderer();
      return { success: true, type };
    } catch (error: unknown) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      logError('FFmpeg', 'Failed to get Ken Burns renderer', { error: errorMsg });
      return { success: false, error: errorMsg };
    }
  });
}
