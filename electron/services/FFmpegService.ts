/**
 * FFmpeg Service
 *
 * fluent-ffmpeg를 사용한 네이티브 비디오 인코딩
 * - 스트리밍 방식으로 메모리 효율적
 * - 하드웨어 가속 지원
 * - 진행률 실시간 보고
 */

import ffmpeg from 'fluent-ffmpeg';
import ffmpegInstaller from '@ffmpeg-installer/ffmpeg';
import { EventEmitter } from 'events';
import { join, dirname, basename } from 'path';
import { existsSync, mkdirSync, writeFileSync, unlinkSync, readFileSync } from 'fs';
import { tmpdir } from 'os';
import { logInfo, logError, logWarn, logDebug } from '../utils/logger';

// ==================== 커스텀 에러 클래스 ====================

/**
 * FFmpeg 인코딩 에러 - 상세 컨텍스트 포함
 */
class FFmpegEncodeError extends Error {
  public readonly stage: string;
  public readonly inputFiles?: string[];
  public readonly outputFile?: string;
  public readonly ffmpegError?: string;

  constructor(
    message: string,
    options: {
      stage: string;
      inputFiles?: string[];
      outputFile?: string;
      cause?: Error;
    }
  ) {
    super(message);
    this.name = 'FFmpegEncodeError';
    this.stage = options.stage;
    this.inputFiles = options.inputFiles;
    this.outputFile = options.outputFile;
    this.ffmpegError = options.cause?.message;

    // Error cause (ES2022+)
    if (options.cause) {
      this.cause = options.cause;
    }
  }
}

// FFmpeg 경로 설정
ffmpeg.setFfmpegPath(ffmpegInstaller.path);

// ==================== 타입 정의 ====================

export interface EncodeOptions {
  images: ImageInput[];          // 이미지 파일 경로 배열
  audioSegments: AudioSegment[]; // 오디오 세그먼트
  output: string;                // 출력 파일 경로
  fps: number;
  resolution: { width: number; height: number };
  codec: 'h264' | 'h265';
  bitrate: string;
  enableSubtitle: boolean;
  subtitles?: SubtitleInput[];
}

export interface ImageInput {
  path: string;
  duration: number; // 초
  motionType?: string; // 모션 효과: zoomIn, zoomOut, panLeft, panRight 등
}

export interface AudioSegment {
  path: string;
  startTime: number;  // 시작 시간 (초)
  duration: number;   // 길이 (초)
}

export interface SubtitleInput {
  text: string;
  startTime: number;
  endTime: number;
}

export interface EncodeProgress {
  percent: number;
  frames: number;
  fps: number;
  stage: string;
}

// ==================== FFmpeg Service ====================

export class FFmpegService extends EventEmitter {
  private currentProcess: ffmpeg.FfmpegCommand | null = null;
  private isCancelled = false;
  private tempDir: string;
  private debugDir: string;
  private debugMode = true; // 검증용 디버그 모드

  // GPU 가속 관련
  private gpuEncoder: string | null = null;
  private gpuDetected = false;

  constructor() {
    super();
    this.tempDir = join(tmpdir(), 'ganasu-studio');
    // 검증용 디버그 디렉토리 (사용자가 확인 가능한 위치)
    this.debugDir = join(process.env.APPDATA || tmpdir(), 'ganasu-studio-desktop', 'debug');

    if (!existsSync(this.tempDir)) {
      mkdirSync(this.tempDir, { recursive: true });
    }
    if (!existsSync(this.debugDir)) {
      mkdirSync(this.debugDir, { recursive: true });
    }

    // 시작 시 GPU 감지
    this.detectGPUEncoder();
  }

  /**
   * GPU 인코더 감지
   *
   * 주의: @ffmpeg-installer/ffmpeg는 NVENC 미지원
   * 시스템 FFmpeg 설치 시에만 GPU 가속 가능
   */
  private async detectGPUEncoder(): Promise<string> {
    // @ffmpeg-installer/ffmpeg는 GPU 인코더 미지원
    // 시스템 FFmpeg를 사용하려면 별도 설정 필요
    this.gpuEncoder = null;
    this.gpuDetected = true;
    logInfo('FFmpegService', 'Using CPU encoder (libx264) - @ffmpeg-installer does not support GPU');
    return 'libx264';
  }

  /**
   * 인코더에 맞는 출력 옵션 반환
   */
  private getEncoderOptions(encoder: string, isClip: boolean = false): string[] {
    const baseOptions = ['-pix_fmt', 'yuv420p'];

    // CPU 인코더 (libx264, libx265)
    // ultrafast for clips (속도 우선), fast for final (품질 균형)
    return [...baseOptions, '-preset', isClip ? 'ultrafast' : 'fast'];
  }

  /**
   * 현재 사용 중인 인코더 반환
   */
  private getVideoEncoder(requestedCodec: string): string {
    // CPU 인코더만 지원 (@ffmpeg-installer 제한)
    return requestedCodec === 'h265' ? 'libx265' : 'libx264';
  }

  /**
   * 비디오 인코딩 (메인 함수)
   *
   * 1. 이미지 시퀀스 → 무음 비디오
   * 2. 오디오 믹싱
   * 3. 자막 추가 (선택)
   * 4. 최종 출력
   */
  async encode(options: EncodeOptions): Promise<string> {
    this.isCancelled = false;
    const { images, audioSegments, output, fps, resolution, codec, bitrate, enableSubtitle, subtitles } = options;

    let currentStage = 'initialization';
    const inputPaths = images.map(img => img.path);

    // ========== 디버그 추적 시작 ==========
    const debugLog: string[] = [];
    const addDebug = (msg: string) => {
      const timestamp = new Date().toISOString();
      const logLine = `[${timestamp}] ${msg}`;
      debugLog.push(logLine);
      logInfo('FFmpegService', `[DEBUG] ${msg}`);
    };

    addDebug('========== ENCODE START ==========');
    addDebug(`Image count: ${images.length}`);
    addDebug(`Audio segments: ${audioSegments.length}`);
    addDebug(`Output: ${output}`);
    addDebug(`Resolution: ${resolution.width}x${resolution.height}`);
    addDebug(`FPS: ${fps}, Codec: ${codec}, Bitrate: ${bitrate}`);

    // 각 이미지의 motionType 상세 로깅
    images.forEach((img, idx) => {
      addDebug(`  Image[${idx}]: path=${img.path}, duration=${img.duration}s, motionType="${img.motionType || 'undefined'}"`);
    });

    logInfo('FFmpegService', 'Starting video encoding', {
      imageCount: images.length,
      audioSegmentCount: audioSegments.length,
      output,
      fps,
      resolution,
      codec
    });

    try {
      // 1. 이미지 시퀀스 파일 생성
      currentStage = 'image_sequence';
      this.emit('progress', { percent: 0, frames: 0, fps: 0, stage: '이미지 시퀀스 준비 중...' });
      const concatFile = await this.createImageConcatFile(images, fps);

      // 2. 비디오 생성 (모션 효과 포함 여부에 따라 분기)
      currentStage = 'video_encoding';
      this.emit('progress', { percent: 10, frames: 0, fps: 0, stage: '비디오 인코딩 중...' });
      const tempVideo = join(this.tempDir, `video_${Date.now()}.mp4`);

      // 모든 이미지에 모션 클립 방식 사용 (Ken Burns 효과가 기본)
      // motionType이 비어있으면 'zoomInSlow'가 기본 적용됨
      const hasMotion = images.length > 0;

      addDebug(`hasMotion check: images.length=${images.length}, hasMotion=${hasMotion}`);
      addDebug(`Branch decision: ${hasMotion ? 'MOTION CLIP PATH' : 'CONCAT DEMUXER PATH'}`);

      if (hasMotion) {
        // 개별 모션 클립 생성 후 연결 (병렬 처리로 속도 향상)
        addDebug('>>> ENTERING MOTION CLIP PATH <<<');
        logInfo('FFmpegService', '===== 모션 효과 인코딩 시작 =====');
        logInfo('FFmpegService', `총 ${images.length}개 씬에 모션 효과 적용 (병렬 처리)`);

        // 병렬 처리로 속도 향상 (동시 4개 클립)
        const CONCURRENCY = 4;
        const motionClips: string[] = new Array(images.length);
        let completedCount = 0;

        // 배치 처리 함수
        const processBatch = async (startIdx: number) => {
          const batch: Promise<void>[] = [];

          for (let i = startIdx; i < Math.min(startIdx + CONCURRENCY, images.length); i++) {
            const idx = i;
            batch.push(
              this.createMotionClip(images[idx], idx, { fps, resolution, codec, bitrate })
                .then(clipPath => {
                  motionClips[idx] = clipPath;
                  completedCount++;

                  // 진행률 업데이트 (10% ~ 55%)
                  const percent = 10 + (completedCount / images.length) * 45;
                  this.emit('progress', {
                    percent,
                    frames: completedCount,
                    fps: CONCURRENCY,
                    stage: `클립 생성: ${completedCount}/${images.length} (${Math.round(percent)}%)`
                  });
                })
            );
          }

          await Promise.all(batch);
        };

        // 배치 단위로 순차 실행 (전체 병렬은 메모리 문제 발생 가능)
        for (let i = 0; i < images.length; i += CONCURRENCY) {
          await processBatch(i);
        }

        // 클립 연결
        this.emit('progress', { percent: 55, frames: 0, fps: 0, stage: '클립 연결 중...' });
        await this.concatMotionClips(motionClips, tempVideo, { fps, codec, bitrate });

        // 임시 클립 정리
        for (const clip of motionClips) {
          this.safeUnlink(clip);
        }

        logInfo('FFmpegService', '===== 모션 효과 인코딩 완료 =====');
      } else {
        // 기존 방식: concat demuxer 사용
        await this.createVideoFromImages(concatFile, tempVideo, { fps, resolution, codec, bitrate }, images);
      }

      // 3. 오디오 믹싱
      // 총 영상 길이 계산 (이미지 duration 합계)
      const totalDuration = images.reduce((sum, img) => sum + img.duration, 0);

      let videoWithAudio = tempVideo;
      if (audioSegments.length > 0) {
        currentStage = 'audio_mixing';
        this.emit('progress', { percent: 70, frames: 0, fps: 0, stage: `오디오 믹싱 중... (${audioSegments.length}개 세그먼트)` });
        const tempAudio = await this.createMixedAudio(audioSegments);

        this.emit('progress', { percent: 78, frames: 0, fps: 0, stage: '비디오-오디오 합성 중...' });
        videoWithAudio = join(this.tempDir, `video_audio_${Date.now()}.mp4`);
        await this.muxVideoAudio(tempVideo, tempAudio, videoWithAudio, totalDuration);

        // 임시 파일 정리
        this.safeUnlink(tempVideo);
        this.safeUnlink(tempAudio);
        this.emit('progress', { percent: 82, frames: 0, fps: 0, stage: '오디오 믹싱 완료' });
      }

      // 4. 자막 추가 (선택)
      let finalOutput = videoWithAudio;
      if (enableSubtitle && subtitles && subtitles.length > 0) {
        currentStage = 'subtitle_burn';
        this.emit('progress', { percent: 85, frames: 0, fps: 0, stage: '자막 추가 중...' });
        const assFile = await this.createAssSubtitle(subtitles, resolution);
        finalOutput = join(this.tempDir, `final_${Date.now()}.mp4`);
        await this.burnSubtitles(videoWithAudio, assFile, finalOutput);

        this.safeUnlink(videoWithAudio);
        this.safeUnlink(assFile);
      }

      // 5. 최종 파일 이동
      currentStage = 'finalization';
      this.emit('progress', { percent: 95, frames: 0, fps: 0, stage: '파일 저장 중...' });

      // 출력 디렉토리 생성
      const outputDir = dirname(output);
      if (!existsSync(outputDir)) {
        mkdirSync(outputDir, { recursive: true });
      }

      // 파일 복사 (rename은 다른 파티션간 작동 안 함)
      const { copyFileSync } = require('fs');
      copyFileSync(finalOutput, output);
      this.safeUnlink(finalOutput);

      // concat 파일 정리
      this.safeUnlink(concatFile);

      this.emit('progress', { percent: 100, frames: 0, fps: 0, stage: '완료!' });

      logInfo('FFmpegService', 'Video encoding completed successfully', { output });

      return output;

    } catch (error) {
      if (this.isCancelled) {
        logInfo('FFmpegService', 'Encoding cancelled by user');
        throw new FFmpegEncodeError('Encoding cancelled by user', {
          stage: currentStage,
          outputFile: output
        });
      }

      // 상세 에러 로깅
      const errorMessage = error instanceof Error ? error.message : String(error);
      logError('FFmpegService', 'Encoding failed', {
        stage: currentStage,
        inputCount: inputPaths.length,
        output,
        error: errorMessage
      });

      // 상세 컨텍스트가 포함된 에러 던지기
      throw new FFmpegEncodeError(`Encoding failed at stage: ${currentStage}`, {
        stage: currentStage,
        inputFiles: inputPaths,
        outputFile: output,
        cause: error instanceof Error ? error : new Error(String(error))
      });
    }
  }

  /**
   * 이미지 concat 파일 생성
   *
   * FFmpeg concat demuxer 형식:
   * - 마지막 이미지에도 duration 명시 (깜빡임 방지)
   * - 마지막 파일 재추가는 duration 적용을 위해 필요
   */
  private async createImageConcatFile(images: ImageInput[], fps: number): Promise<string> {
    const concatFile = join(this.tempDir, `concat_${Date.now()}.txt`);

    // FFmpeg concat demuxer 형식
    const lines = images.map(img => {
      const frameDuration = img.duration;
      return `file '${img.path.replace(/\\/g, '/')}'\nduration ${frameDuration}`;
    });

    // 마지막 이미지를 한 번 더 추가 (FFmpeg concat demuxer 요구사항)
    // 중요: duration도 명시해야 마지막 씬이 정상 표시됨
    if (images.length > 0) {
      const lastImg = images[images.length - 1];
      lines.push(`file '${lastImg.path.replace(/\\/g, '/')}'`);
      lines.push(`duration ${lastImg.duration}`);
    }

    writeFileSync(concatFile, lines.join('\n'), 'utf-8');

    logDebug('FFmpegService', 'Created concat file', {
      imageCount: images.length,
      totalDuration: images.reduce((sum, img) => sum + img.duration, 0)
    });

    return concatFile;
  }

  /**
   * 모션 타입별 crop 기반 필터 생성 (서브픽셀 보간 지원)
   *
   * ============================================================
   * 핵심 해결책: zoompan → scale(고정) + crop(동적)
   * ============================================================
   *
   * zoompan의 문제:
   * - FFmpeg zoompan 필터는 정수 픽셀 좌표만 지원
   * - 작은 움직임에서 7프레임마다 1픽셀 점프 → 끊김
   *
   * 해결책:
   * - scale: 이미지를 고정 크기로 확대 (lanczos 보간)
   * - crop: 동적 크기/위치로 줌 효과 구현
   * - 결과: 부드러운 Ken Burns 효과
   *
   * 중요: scale 출력 크기가 변하면 "Error reinitializing filters" 발생
   *       따라서 scale은 고정, crop만 동적으로 사용
   * ============================================================
   */
  private getScaleMotionFilter(
    motionType: string,
    duration: number,
    fps: number,
    resolution: { width: number; height: number }
  ): string {
    const { width, height } = resolution;
    const frames = Math.ceil(duration * fps);

    // 줌 효과를 위한 여유 공간 (최대 줌의 1.3배)
    const SCALE_FACTOR = 1.3;

    // 모션 강도 (crop 크기 변화율) - 눈에 띄게 증가
    const SLOW_MOTION = 0.12;      // 12% (기존 8%)
    const STRONG_MOTION = 0.20;    // 20% (기존 15%)
    const PAN_MOTION = 0.10;       // 10% (기존 6%)
    const BREATH_MOTION = 0.05;    // 5% (기존 3%)
    const FLOAT_MOTION = 0.04;     // 4% (기존 2%)

    // 기본 crop 크기 (출력 해상도보다 약간 작게 시작 = 줌인 효과)
    const baseCropW = Math.round(width / 1.1);
    const baseCropH = Math.round(height / 1.1);

    // 고정 scale + 동적 crop 필터 생성 헬퍼
    // cropWExpr, cropHExpr: crop 크기 표현식
    // xExpr, yExpr: crop 위치 표현식 (중앙 기준)
    const makeCropFilter = (
      cropWExpr: string,
      cropHExpr: string,
      xExpr: string = '(iw-out_w)/2',
      yExpr: string = '(ih-out_h)/2'
    ): string => {
      // 1. scale: 이미지를 고정 크기로 확대 (lanczos 보간, 고정 크기라 reinit 없음)
      // 2. crop: 동적 크기로 줌 효과 구현
      // 3. scale: 최종 출력 해상도로 조정
      const scaledW = Math.round(width * SCALE_FACTOR);
      const scaledH = Math.round(height * SCALE_FACTOR);

      return `scale=${scaledW}:${scaledH}:flags=lanczos,` +
             `crop=w=${cropWExpr}:h=${cropHExpr}:x=${xExpr}:y=${yExpr}:exact=1,` +
             `scale=${width}:${height}:flags=lanczos`;
    };

    switch (motionType) {
      case 'static':
        // 완전 정지: 고정 크기 crop
        return makeCropFilter(`${baseCropW}`, `${baseCropH}`);

      case 'zoomIn':
        // 강한 줌인: crop 크기 감소 (15%)
        return makeCropFilter(
          `${baseCropW}-n/${frames}*${Math.round(baseCropW * STRONG_MOTION)}`,
          `${baseCropH}-n/${frames}*${Math.round(baseCropH * STRONG_MOTION)}`
        );

      case 'zoomOut':
        // 강한 줌아웃: crop 크기 증가 (15%)
        return makeCropFilter(
          `${Math.round(baseCropW * (1 - STRONG_MOTION))}+n/${frames}*${Math.round(baseCropW * STRONG_MOTION)}`,
          `${Math.round(baseCropH * (1 - STRONG_MOTION))}+n/${frames}*${Math.round(baseCropH * STRONG_MOTION)}`
        );

      case 'zoomInSlow':
        // 부드러운 줌인: crop 크기 감소 (8%)
        return makeCropFilter(
          `${baseCropW}-n/${frames}*${Math.round(baseCropW * SLOW_MOTION)}`,
          `${baseCropH}-n/${frames}*${Math.round(baseCropH * SLOW_MOTION)}`
        );

      case 'zoomOutSlow':
        // 부드러운 줌아웃: crop 크기 증가 (8%)
        return makeCropFilter(
          `${Math.round(baseCropW * (1 - SLOW_MOTION))}+n/${frames}*${Math.round(baseCropW * SLOW_MOTION)}`,
          `${Math.round(baseCropH * (1 - SLOW_MOTION))}+n/${frames}*${Math.round(baseCropH * SLOW_MOTION)}`
        );

      case 'panLeft':
        // 좌측 패닝: x 위치 이동
        return makeCropFilter(
          `${baseCropW}`,
          `${baseCropH}`,
          `(iw-out_w)/2+n/${frames}*${Math.round(width * PAN_MOTION)}`,
          `(ih-out_h)/2`
        );

      case 'panRight':
        // 우측 패닝: x 위치 이동
        return makeCropFilter(
          `${baseCropW}`,
          `${baseCropH}`,
          `(iw-out_w)/2-n/${frames}*${Math.round(width * PAN_MOTION)}`,
          `(ih-out_h)/2`
        );

      case 'kenBurnsLeftUp':
        // 켄번스 좌상: 대각선 + 줌인 (강화된 효과)
        return makeCropFilter(
          `${baseCropW}-n/${frames}*${Math.round(baseCropW * SLOW_MOTION)}`,
          `${baseCropH}-n/${frames}*${Math.round(baseCropH * SLOW_MOTION)}`,
          `(iw-out_w)/2+n/${frames}*${Math.round(width * 0.06)}`,
          `(ih-out_h)/2+n/${frames}*${Math.round(height * 0.06)}`
        );

      case 'kenBurnsRightDown':
        // 켄번스 우하: 대각선 + 줌아웃 (강화된 효과)
        return makeCropFilter(
          `${Math.round(baseCropW * (1 - SLOW_MOTION))}+n/${frames}*${Math.round(baseCropW * SLOW_MOTION)}`,
          `${Math.round(baseCropH * (1 - SLOW_MOTION))}+n/${frames}*${Math.round(baseCropH * SLOW_MOTION)}`,
          `(iw-out_w)/2-n/${frames}*${Math.round(width * 0.06)}`,
          `(ih-out_h)/2-n/${frames}*${Math.round(height * 0.06)}`
        );

      case 'breathe':
        // 호흡: sin 파동으로 crop 크기 변화
        return makeCropFilter(
          `${baseCropW}-sin(n/${frames}*3.14159)*${Math.round(baseCropW * BREATH_MOTION)}`,
          `${baseCropH}-sin(n/${frames}*3.14159)*${Math.round(baseCropH * BREATH_MOTION)}`
        );

      case 'float':
        // 부유: 줌 + 상하 움직임 (강화된 효과)
        return makeCropFilter(
          `${baseCropW}-sin(n/${frames}*3.14159)*${Math.round(baseCropW * FLOAT_MOTION)}`,
          `${baseCropH}-sin(n/${frames}*3.14159)*${Math.round(baseCropH * FLOAT_MOTION)}`,
          `(iw-out_w)/2`,
          `(ih-out_h)/2+sin(n/${frames}*3.14159*2)*${Math.round(height * 0.025)}`
        );

      default:
        // 기본: static
        return makeCropFilter(`${baseCropW}`, `${baseCropH}`);
    }
  }

  /**
   * [최종 해결책] 초고해상도 Ken Burns 효과
   *
   * 문제: FFmpeg는 정수 픽셀만 지원 → 느린 움직임에서 "뚝뚝/지글지글" 발생
   *
   * 해결: "해상도로 속이기"
   * 1. 3배 해상도(5760x3240)에서 zoompan 실행
   * 2. 3픽셀 점프 = 최종 1080p에서 1픽셀로 보간됨
   * 3. lanczos 다운스케일이 자연스러운 안티앨리어싱 제공
   *
   * 결과: 부드럽고 확실하게 보이는 Ken Burns 효과
   */
  private getSmoothMotionFilter(
    motionType: string,
    duration: number,
    fps: number,
    resolution: { width: number; height: number }
  ): string {
    const { width, height } = resolution;
    const d = Math.ceil(duration * fps);

    // 2배 중간 해상도 (4K) - 정수 픽셀 점프를 다운스케일로 보간
    const SCALE_MULT = 2;
    const hiResW = width * SCALE_MULT;   // 3840
    const hiResH = height * SCALE_MULT;  // 2160

    // 기본 줌 (가장자리 보호)
    const BASE = 1.25;

    // 강한 모션 (50% - 확실히 눈에 보임)
    const ZOOM_STRONG = 0.50;
    const ZOOM_MEDIUM = 0.35;
    const PAN_RANGE = 0.20;

    // ease-in-out (부드러운 시작과 끝)
    const ease = `(1-cos(PI*on/${d}))/2`;

    // 중앙 좌표
    const cx = 'iw/2-(iw/zoom/2)';
    const cy = 'ih/2-(ih/zoom/2)';

    // zoompan 부분 생성 (고해상도)
    const makeZoompan = (zExpr: string, xExpr: string = cx, yExpr: string = cy): string => {
      return `zoompan=z='${zExpr}':x='${xExpr}':y='${yExpr}':d=${d}:s=${hiResW}x${hiResH}:fps=${fps}`;
    };

    // 고해상도 zoompan 선택
    let zoompanFilter: string;

    switch (motionType) {
      case 'static':
        zoompanFilter = makeZoompan(`${BASE}`);
        break;

      case 'zoomIn':
        zoompanFilter = makeZoompan(`${BASE}+${ease}*${ZOOM_STRONG}`);
        break;

      case 'zoomOut':
        zoompanFilter = makeZoompan(`${BASE + ZOOM_STRONG}-${ease}*${ZOOM_STRONG}`);
        break;

      case 'zoomInSlow':
        zoompanFilter = makeZoompan(`${BASE}+${ease}*${ZOOM_MEDIUM}`);
        break;

      case 'zoomOutSlow':
        zoompanFilter = makeZoompan(`${BASE + ZOOM_MEDIUM}-${ease}*${ZOOM_MEDIUM}`);
        break;

      case 'panLeft':
        zoompanFilter = makeZoompan(
          `${BASE + 0.20}`,
          `iw*${PAN_RANGE}*(1-${ease})`,
          cy
        );
        break;

      case 'panRight':
        zoompanFilter = makeZoompan(
          `${BASE + 0.20}`,
          `iw*${PAN_RANGE}*${ease}`,
          cy
        );
        break;

      case 'kenBurnsLeftUp':
        zoompanFilter = makeZoompan(
          `${BASE}+${ease}*${ZOOM_STRONG}`,
          `iw*0.10*(1-${ease})`,
          `ih*0.10*(1-${ease})`
        );
        break;

      case 'kenBurnsRightDown':
        zoompanFilter = makeZoompan(
          `${BASE + ZOOM_STRONG}-${ease}*${ZOOM_STRONG}`,
          `iw*0.10*${ease}`,
          `ih*0.10*${ease}`
        );
        break;

      case 'breathe':
        zoompanFilter = makeZoompan(`${BASE}+sin(PI*on/${d})*0.20`);
        break;

      case 'float':
        zoompanFilter = makeZoompan(
          `${BASE}+sin(PI*on/${d})*0.20`,
          cx,
          `ih/2-(ih/zoom/2)+sin(PI*2*on/${d})*ih*0.08`
        );
        break;

      default:
        zoompanFilter = makeZoompan(`${BASE}`);
    }

    // 최종 필터 체인: 업스케일 → zoompan(고해상도) → 다운스케일
    return `scale=${hiResW}:${hiResH}:flags=lanczos,${zoompanFilter},scale=${width}:${height}:flags=lanczos`;
  }

  /**
   * [레거시] zoompan 직접 사용 - 끊김 문제 있음
   * getSmoothMotionFilter() 사용 권장
   */
  private getMotionFilter(
    motionType: string,
    duration: number,
    fps: number,
    resolution: { width: number; height: number }
  ): string {
    const { width, height } = resolution;
    const d = Math.ceil(duration * fps);

    // 기본 줌 (가장자리 보호)
    const BASE = 1.15;

    // === 모션 강도 (대폭 증가: 확실히 눈에 보이게) ===
    const ZOOM_STRONG = 0.40;   // 40% 줌 (기존 15%)
    const ZOOM_MEDIUM = 0.30;   // 30% 줌 (기존 8%)
    const PAN_RANGE = 0.15;     // 15% 패닝 (기존 6%)

    // === 이징 함수 (ease-in-out: 부드러운 시작과 끝) ===
    // t = on/d (0~1 진행률)
    // ease = (1 - cos(PI * t)) / 2 (0~1 부드럽게)
    const ease = `(1-cos(PI*on/${d}))/2`;

    // 중앙 고정 좌표 헬퍼
    const centerX = 'iw/2-(iw/zoom/2)';
    const centerY = 'ih/2-(ih/zoom/2)';

    switch (motionType) {
      case 'static':
        // 완전 정지 (눈 휴식)
        return `zoompan=z='${BASE}':x='${centerX}':y='${centerY}':d=${d}:s=${width}x${height}:fps=${fps}`;

      case 'zoomIn':
        // 강한 줌인: 40% 확대 + ease-in-out
        return `zoompan=z='${BASE}+${ease}*${ZOOM_STRONG}':x='${centerX}':y='${centerY}':d=${d}:s=${width}x${height}:fps=${fps}`;

      case 'zoomOut':
        // 강한 줌아웃: 40% 축소 + ease-in-out
        return `zoompan=z='${BASE + ZOOM_STRONG}-${ease}*${ZOOM_STRONG}':x='${centerX}':y='${centerY}':d=${d}:s=${width}x${height}:fps=${fps}`;

      case 'zoomInSlow':
        // 중간 줌인: 30% 확대 + ease-in-out
        return `zoompan=z='${BASE}+${ease}*${ZOOM_MEDIUM}':x='${centerX}':y='${centerY}':d=${d}:s=${width}x${height}:fps=${fps}`;

      case 'zoomOutSlow':
        // 중간 줌아웃: 30% 축소 + ease-in-out
        return `zoompan=z='${BASE + ZOOM_MEDIUM}-${ease}*${ZOOM_MEDIUM}':x='${centerX}':y='${centerY}':d=${d}:s=${width}x${height}:fps=${fps}`;

      case 'panLeft':
        // 좌측 패닝: 15% 이동 + ease-in-out + 줌 고정
        return `zoompan=z='${BASE + 0.15}':x='iw*${PAN_RANGE}*(1-${ease})':y='${centerY}':d=${d}:s=${width}x${height}:fps=${fps}`;

      case 'panRight':
        // 우측 패닝: 15% 이동 + ease-in-out + 줌 고정
        return `zoompan=z='${BASE + 0.15}':x='iw*${PAN_RANGE}*${ease}':y='${centerY}':d=${d}:s=${width}x${height}:fps=${fps}`;

      case 'kenBurnsLeftUp':
        // 켄번스 좌상: 대각선 + 줌인 (40%)
        return `zoompan=z='${BASE}+${ease}*${ZOOM_STRONG}':x='iw*0.08*(1-${ease})':y='ih*0.08*(1-${ease})':d=${d}:s=${width}x${height}:fps=${fps}`;

      case 'kenBurnsRightDown':
        // 켄번스 우하: 대각선 + 줌아웃 (40%)
        return `zoompan=z='${BASE + ZOOM_STRONG}-${ease}*${ZOOM_STRONG}':x='iw*0.08*${ease}':y='ih*0.08*${ease}':d=${d}:s=${width}x${height}:fps=${fps}`;

      case 'breathe':
        // 호흡: 부드러운 줌 사이클 (15%)
        return `zoompan=z='${BASE}+sin(PI*on/${d})*0.15':x='${centerX}':y='${centerY}':d=${d}:s=${width}x${height}:fps=${fps}`;

      case 'float':
        // 부유: 줌 + 상하 물결 (15% 줌 + 5% Y이동)
        return `zoompan=z='${BASE}+sin(PI*on/${d})*0.15':x='${centerX}':y='ih/2-(ih/zoom/2)+sin(PI*2*on/${d})*ih*0.05':d=${d}:s=${width}x${height}:fps=${fps}`;

      // === 미지원 모션 타입 → static으로 폴백 ===
      default:
        // 기본: 완전 정지 (static과 동일)
        return `zoompan=z='${BASE}':x='${centerX}':y='${centerY}':d=${d}:s=${width}x${height}:fps=${fps}`;
    }
  }

  /**
   * 이미지 시퀀스에서 비디오 생성 (모션 효과 포함)
   */
  private createVideoFromImages(
    concatFile: string,
    output: string,
    options: { fps: number; resolution: { width: number; height: number }; codec: string; bitrate: string },
    images?: ImageInput[]
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.isCancelled) {
        reject(new Error('Cancelled'));
        return;
      }

      const codecLib = options.codec === 'h265' ? 'libx265' : 'libx264';
      const { width, height } = options.resolution;

      // 종횡비 보존 + letterbox (검은 여백) 필터
      const videoFilter = [
        `scale=${width}:${height}:force_original_aspect_ratio=decrease`,
        `pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:black`
      ].join(',');

      logInfo('FFmpegService', 'Encoding with aspect ratio preservation', {
        resolution: `${width}x${height}`,
        filter: videoFilter,
        hasMotionData: !!images && images.some(img => img.motionType)
      });

      this.currentProcess = ffmpeg()
        .input(concatFile)
        .inputOptions(['-f', 'concat', '-safe', '0'])
        .videoCodec(codecLib)
        .videoFilters(videoFilter)
        .videoBitrate(options.bitrate)
        .outputOptions([
          '-pix_fmt', 'yuv420p',
          '-preset', 'medium',
          '-movflags', '+faststart',
          '-r', String(options.fps)
        ])
        .output(output)
        .on('progress', (progress) => {
          this.emit('progress', {
            percent: 10 + (progress.percent || 0) * 0.6,
            frames: progress.frames || 0,
            fps: progress.currentFps || 0,
            stage: `비디오 인코딩: ${progress.frames || 0} 프레임`
          });
        })
        .on('end', () => {
          this.currentProcess = null;
          resolve();
        })
        .on('error', (err) => {
          this.currentProcess = null;
          reject(err);
        });

      this.currentProcess.run();
    });
  }

  /**
   * 개별 이미지에 모션 효과 적용하여 비디오 클립 생성
   *
   * ============================================================
   * 부드러운 Ken Burns 효과 - scale 기반 서브픽셀 보간
   * ============================================================
   *
   * 핵심 변경: zoompan → scale + crop
   * - zoompan: 정수 픽셀만 지원 → 끊김 발생
   * - scale: lanczos 보간으로 서브픽셀 지원 → 부드러움
   *
   * 추가 최적화:
   * - fps 필터로 정확한 프레임 레이트 설정
   * - 입력 시간 제한 (-t)으로 프레임 수 정확히 제어
   */
  private async createMotionClip(
    image: ImageInput,
    clipIndex: number,
    options: { fps: number; resolution: { width: number; height: number }; codec: string; bitrate: string }
  ): Promise<string> {
    const clipOutput = join(this.tempDir, `clip_${clipIndex}_${Date.now()}.mp4`);
    const { width, height } = options.resolution;
    const outputFps = options.fps;

    // GPU 가속 인코더 사용 (있으면 GPU, 없으면 CPU)
    const encoder = this.getVideoEncoder(options.codec);
    const encoderOptions = this.getEncoderOptions(encoder, true);  // isClip=true

    // 정확한 프레임 수 계산
    const exactFrames = Math.ceil(image.duration * outputFps);

    // [최종 해결책] 초고해상도 zoompan (3배 해상도 → 다운스케일)
    // 3배 해상도에서 zoompan 실행 후 다운스케일 → 정수 픽셀 점프가 보간됨
    const motionFilter = this.getSmoothMotionFilter(
      image.motionType || 'zoomInSlow',
      image.duration,
      outputFps,
      { width, height }
    );

    // 필터 체인 (업스케일 → zoompan → 다운스케일)
    const filterChain = motionFilter;

    // 검증 로그 (항상 출력)
    logInfo('FFmpegService', `===== 모션 클립 ${clipIndex} 생성 (4K 고해상도 + ${encoder}) =====`);
    logInfo('FFmpegService', `[ENCODER] ${encoder} (${this.gpuEncoder ? 'GPU' : 'CPU'})`);
    logInfo('FFmpegService', `[MOTION] ${image.motionType || 'zoomInSlow'}`);
    logInfo('FFmpegService', `[OUTPUT] ${width}x${height} @ ${outputFps}fps, ${exactFrames} frames`);
    logInfo('FFmpegService', `[FILTER] ${filterChain.substring(0, 100)}...`);

    // 디버그 파일에 필터 정보 저장
    const debugFilterFile = join(this.debugDir, `filter_clip_${clipIndex}_${Date.now()}.txt`);
    try {
      writeFileSync(debugFilterFile, `motionType: ${image.motionType}\nfilter: ${filterChain}\npath: ${image.path}\nduration: ${image.duration}\nframes: ${exactFrames}`);
    } catch (e) {
      // 무시
    }

    return new Promise((resolve, reject) => {
      if (this.isCancelled) {
        reject(new Error('Cancelled'));
        return;
      }

      ffmpeg()
        .input(image.path)
        .loop()  // 이미지 무한 반복
        .inputOptions(['-t', String(image.duration)])  // 입력 시간 제한
        .videoFilters(filterChain)
        .videoCodec(encoder)  // GPU 가속 인코더 사용
        .videoBitrate(options.bitrate)
        .outputOptions([
          ...encoderOptions,  // GPU/CPU별 최적 옵션
          '-r', String(outputFps),
          '-g', String(outputFps),  // GOP = 1초 (클립 연결 시 일관성)
          '-frames:v', String(exactFrames)
        ])
        .output(clipOutput)
        .on('end', () => {
          logDebug('FFmpegService', `Motion clip created (scale): ${clipOutput} (${exactFrames} frames @ ${outputFps}fps)`);
          resolve(clipOutput);
        })
        .on('error', (err) => {
          logError('FFmpegService', `Motion clip error: ${err.message}`);
          reject(err);
        })
        .run();
    });
  }

  /**
   * 모션 클립들을 연결하여 최종 비디오 생성
   *
   * 최적화: 개별 클립이 동일한 코덱/GOP로 생성되었으므로 copy 사용
   * - 재인코딩 없이 빠른 연결
   * - 품질 손실 없음
   */
  private async concatMotionClips(
    clips: string[],
    output: string,
    options: { fps: number; codec: string; bitrate: string }
  ): Promise<void> {
    const concatListFile = join(this.tempDir, `clips_${Date.now()}.txt`);
    const content = clips.map(clip => `file '${clip.replace(/\\/g, '/')}'`).join('\n');
    writeFileSync(concatListFile, content, 'utf-8');

    logInfo('FFmpegService', `클립 연결 시작: ${clips.length}개 클립 → copy 모드 (재인코딩 없음)`);

    return new Promise((resolve, reject) => {
      if (this.isCancelled) {
        this.safeUnlink(concatListFile);
        reject(new Error('Cancelled'));
        return;
      }

      ffmpeg()
        .input(concatListFile)
        .inputOptions(['-f', 'concat', '-safe', '0'])
        .videoCodec('copy')  // 재인코딩 없이 빠른 연결
        .outputOptions([
          '-movflags', '+faststart'
        ])
        .output(output)
        .on('progress', (progress) => {
          // 55% ~ 70% 구간
          const percent = 55 + Math.min((progress.percent || 0) * 0.15, 15);
          this.emit('progress', {
            percent,
            frames: progress.frames || 0,
            fps: progress.currentFps || 0,
            stage: `클립 연결: ${progress.frames || 0} 프레임 (${Math.round(percent)}%)`
          });
        })
        .on('end', () => {
          this.safeUnlink(concatListFile);
          logInfo('FFmpegService', `클립 연결 완료: ${output}`);
          resolve();
        })
        .on('error', (err) => {
          this.safeUnlink(concatListFile);
          reject(err);
        })
        .run();
    });
  }

  /**
   * 오디오 세그먼트 믹싱
   *
   * Windows 명령줄 길이 제한(8191자) 대응:
   * - filter_complex를 파일로 저장하고 -filter_complex_script 사용
   * - 세그먼트 수가 많아도 ENAMETOOLONG 오류 방지
   */
  private async createMixedAudio(segments: AudioSegment[]): Promise<string> {
    const outputAudio = join(this.tempDir, `audio_${Date.now()}.aac`);
    const filterScriptFile = join(this.tempDir, `filter_${Date.now()}.txt`);

    // 총 길이 계산
    const totalDuration = segments.reduce((max, seg) => Math.max(max, seg.startTime + seg.duration), 0);

    // 복합 필터 생성 (볼륨 정규화 포함)
    const filterParts: string[] = [];

    segments.forEach((seg, i) => {
      const delayMs = Math.round(seg.startTime * 1000);

      // 페이드 인/아웃으로 자연스러운 오디오 전환 (연결부 부자연스러움 해결)
      // - 페이드 인: 50ms (첫 세그먼트 제외)
      // - 페이드 아웃: 100ms (모든 세그먼트)
      const fadeIn = i > 0 ? 'afade=t=in:d=0.05,' : '';
      const fadeOutStart = Math.max(0, seg.duration - 0.1);
      const fadeOut = `afade=t=out:st=${fadeOutStart}:d=0.1`;

      // 필터 체인: [fade_in →] volume → fade_out → delay
      // 인덱스 0은 anullsrc이므로 오디오 입력은 1부터 시작
      filterParts.push(`[${i + 1}]${fadeIn}volume=1.5,${fadeOut},adelay=${delayMs}|${delayMs}[a${i}]`);
    });

    const mixInputs = segments.map((_, i) => `[a${i}]`).join('');
    // amix 후 loudnorm으로 정규화 (YouTube 표준 -14 LUFS)
    const filterComplex = filterParts.join(';\n') +
      `;\n${mixInputs}amix=inputs=${segments.length}:duration=longest,loudnorm=I=-14:LRA=11:TP=-1.5[out]`;

    // 필터를 파일로 저장 (Windows 명령줄 길이 제한 회피)
    writeFileSync(filterScriptFile, filterComplex, 'utf-8');

    logDebug('FFmpegService', 'Audio filter complex saved to file', {
      segmentCount: segments.length,
      filterFile: filterScriptFile,
      filterLength: filterComplex.length
    });

    return new Promise((resolve, reject) => {
      if (this.isCancelled) {
        this.safeUnlink(filterScriptFile);
        reject(new Error('Cancelled'));
        return;
      }

      // 입력 파일 목록 구성
      const inputArgs: string[] = [
        '-f', 'lavfi', '-t', String(totalDuration), '-i', 'anullsrc=r=44100:cl=stereo'
      ];
      segments.forEach(seg => {
        inputArgs.push('-i', seg.path);
      });

      // FFmpeg 직접 실행 (fluent-ffmpeg의 명령줄 길이 문제 회피)
      const { spawn } = require('child_process');
      const ffmpegArgs = [
        ...inputArgs,
        '-filter_complex_script', filterScriptFile,
        '-map', '[out]',
        '-c:a', 'aac',
        '-b:a', '192k',
        '-y',
        outputAudio
      ];

      logDebug('FFmpegService', 'Spawning FFmpeg for audio mixing', {
        argCount: ffmpegArgs.length
      });

      const proc = spawn(ffmpegInstaller.path, ffmpegArgs, {
        stdio: ['ignore', 'pipe', 'pipe']
      });

      let stderr = '';
      proc.stderr.on('data', (data: Buffer) => {
        stderr += data.toString();
      });

      proc.on('close', (code: number) => {
        this.safeUnlink(filterScriptFile);

        if (code === 0) {
          resolve(outputAudio);
        } else {
          logWarn('FFmpegService', 'Audio mixing failed, falling back to silent audio', {
            exitCode: code,
            stderr: stderr.slice(-500),
            segmentCount: segments.length
          });
          this.createSilentAudio(totalDuration, outputAudio)
            .then(() => resolve(outputAudio))
            .catch(reject);
        }
      });

      proc.on('error', (err: Error) => {
        this.safeUnlink(filterScriptFile);
        logWarn('FFmpegService', 'Audio mixing spawn failed', {
          error: err.message,
          segmentCount: segments.length
        });
        this.createSilentAudio(totalDuration, outputAudio)
          .then(() => resolve(outputAudio))
          .catch(reject);
      });
    });
  }

  /**
   * 무음 오디오 생성
   */
  private createSilentAudio(duration: number, output: string): Promise<void> {
    return new Promise((resolve, reject) => {
      ffmpeg()
        .input('anullsrc=r=44100:cl=stereo')
        .inputOptions(['-f', 'lavfi', '-t', String(duration)])
        .audioCodec('aac')
        .audioBitrate('192k')  // 128k → 192k 일관성 유지
        .output(output)
        .on('end', () => resolve())
        .on('error', reject)
        .run();
    });
  }

  /**
   * 비디오 + 오디오 Muxing
   * @param totalDuration 명시적 영상 길이 (초) - -shortest 대신 사용하여 동기화 보장
   */
  private muxVideoAudio(video: string, audio: string, output: string, totalDuration?: number): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.isCancelled) {
        reject(new Error('Cancelled'));
        return;
      }

      // -shortest 대신 -t로 명시적 길이 지정 (동기화 문제 해결)
      const outputOpts = [
        '-c:v', 'copy',
        '-c:a', 'aac',
        '-map', '0:v:0',
        '-map', '1:a:0'
      ];

      // totalDuration이 있으면 명시적 길이 사용, 없으면 shortest 폴백
      if (totalDuration && totalDuration > 0) {
        outputOpts.push('-t', String(totalDuration));
        logInfo('FFmpegService', 'Muxing with explicit duration', { totalDuration });
      } else {
        outputOpts.push('-shortest');
        logWarn('FFmpegService', 'Muxing with -shortest (fallback)');
      }

      this.currentProcess = ffmpeg()
        .input(video)
        .input(audio)
        .outputOptions(outputOpts)
        .output(output)
        .on('end', () => {
          this.currentProcess = null;
          resolve();
        })
        .on('error', (err) => {
          this.currentProcess = null;
          reject(err);
        });

      this.currentProcess.run();
    });
  }

  /**
   * ASS 자막 파일 생성 (검증 가능한 스타일)
   *
   * 스타일 특징:
   * - 폰트: Malgun Gothic 76px (1080p 기준, 0.07 * 1080)
   * - 배경: 흰색 불투명 박스 (BorderStyle=3)
   * - 텍스트: 검정색
   * - 애니메이션: Fade In/Out
   *
   * 검증: 디버그 디렉토리에 ASS 파일 복사 저장
   */
  private async createAssSubtitle(
    subtitles: SubtitleInput[],
    resolution: { width: number; height: number }
  ): Promise<string> {
    const timestamp = Date.now();
    const assFile = join(this.tempDir, `subtitle_${timestamp}.ass`);

    // 해상도에 따른 폰트 크기 조정 (기본 1080p 기준)
    // 크게 증가: 0.07 * 1080 = 76px for 1080p
    const baseFontSize = Math.round(resolution.height * 0.07);
    // 하단 여백: 해상도 대비 5%
    const marginV = Math.round(resolution.height * 0.05);
    // 박스 패딩을 위한 Outline 값 (글자 주변 여백)
    const boxPadding = Math.round(baseFontSize * 0.3);

    // ============================================================
    // ASS 스타일 설명 (검증용)
    // ============================================================
    // BorderStyle=1: 외곽선 모드 (더 호환성 높음)
    // - PrimaryColour: 텍스트 색상 (검정 &H00000000)
    // - OutlineColour: 외곽선 색상 (흰색 &H00FFFFFF)
    // - BackColour: 그림자 색상 (흰색 &H00FFFFFF)
    // - Outline: 두꺼운 외곽선으로 박스 효과
    // - Shadow: 그림자로 추가 배경 효과
    // ============================================================

    // 외곽선 두께 (박스 효과를 위해 더 두껍게)
    const outlineSize = Math.round(baseFontSize * 0.25);
    const shadowSize = Math.round(baseFontSize * 0.1);

    const header = `[Script Info]
ScriptType: v4.00+
Title: Ganasu Studio Subtitles
PlayResX: ${resolution.width}
PlayResY: ${resolution.height}
WrapStyle: 0
ScaledBorderAndShadow: yes
YCbCr Matrix: TV.709

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Malgun Gothic,${baseFontSize},&H00000000,&H00000000,&H00FFFFFF,&H00FFFFFF,-1,0,0,0,100,100,0,0,3,4,0,2,50,50,${marginV},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

    const formatTime = (seconds: number): string => {
      const h = Math.floor(seconds / 3600);
      const m = Math.floor((seconds % 3600) / 60);
      const s = Math.floor(seconds % 60);
      const cs = Math.floor((seconds % 1) * 100);
      return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
    };

    // Fade 애니메이션 생성
    const getAnimationTags = (duration: number): string => {
      // 페이드 시간: 자막 길이의 10% 또는 최대 200ms
      const fadeMs = Math.min(200, Math.round(duration * 1000 * 0.1));
      return `{\\fad(${fadeMs},${fadeMs})}`;
    };

    const events: string[] = [];

    subtitles.forEach(sub => {
      const start = formatTime(sub.startTime);
      const end = formatTime(sub.endTime);
      const duration = sub.endTime - sub.startTime;
      const text = sub.text.replace(/\n/g, '\\N');
      const animTags = getAnimationTags(duration);

      // 흰색 배경 박스 + 검정 텍스트 + Fade 애니메이션
      events.push(`Dialogue: 0,${start},${end},Default,,0,0,0,,${animTags}${text}`);
    });

    const assContent = header + events.join('\n');
    writeFileSync(assFile, assContent, 'utf-8');

    // ============================================================
    // 검증용: 디버그 디렉토리에 ASS 파일 복사
    // ============================================================
    if (this.debugMode) {
      const debugAssFile = join(this.debugDir, `subtitle_${timestamp}.ass`);
      writeFileSync(debugAssFile, assContent, 'utf-8');

      // 검증 로그 출력
      logInfo('FFmpegService', '===== ASS 자막 파일 검증 =====');
      logInfo('FFmpegService', `디버그 파일 위치: ${debugAssFile}`);
      logInfo('FFmpegService', `폰트 크기: ${baseFontSize}px`);
      logInfo('FFmpegService', `외곽선 두께: ${outlineSize}px`);
      logInfo('FFmpegService', `그림자 크기: ${shadowSize}px`);
      logInfo('FFmpegService', `하단 여백: ${marginV}px`);
      logInfo('FFmpegService', '스타일 설정:', {
        PrimaryColour: '&H00000000 (검정 텍스트)',
        OutlineColour: '&H00FFFFFF (흰색 외곽선)',
        BackColour: '&H00FFFFFF (불투명 흰색 배경)',
        BorderStyle: '1 (외곽선+그림자 모드)',
        Outline: `${outlineSize}px`,
        Shadow: `${shadowSize}px`
      });
      logInfo('FFmpegService', `자막 수: ${subtitles.length}개`);
      if (subtitles.length > 0) {
        logInfo('FFmpegService', `첫 번째 자막 미리보기: "${subtitles[0].text.substring(0, 30)}..."`);
      }
      logInfo('FFmpegService', '================================');
    }

    logDebug('FFmpegService', 'Created ASS subtitle with outline style', {
      subtitleCount: subtitles.length,
      fontSize: baseFontSize,
      outlineSize,
      shadowSize,
      marginV,
      debugFile: this.debugMode ? join(this.debugDir, `subtitle_${timestamp}.ass`) : 'disabled'
    });

    return assFile;
  }

  /**
   * 자막 번인
   */
  private burnSubtitles(video: string, assFile: string, output: string): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.isCancelled) {
        reject(new Error('Cancelled'));
        return;
      }

      // Windows 경로 이스케이프 (FFmpeg filter 문법용)
      // 순서 중요: 1) 백슬래시→슬래시, 2) 콜론 이스케이프, 3) 특수문자 이스케이프
      const escapedAssPath = this.escapePathForFFmpegFilter(assFile);

      // Windows 폰트 디렉토리 (libass가 폰트를 찾을 수 있도록)
      const windowsFontsDir = 'C\\:/Windows/Fonts';
      const filterStr = `ass='${escapedAssPath}':fontsdir='${windowsFontsDir}'`;

      logInfo('FFmpegService', '===== 자막 번인 시작 =====');
      logInfo('FFmpegService', `ASS 파일: ${assFile}`);
      logInfo('FFmpegService', `필터: ${filterStr}`);

      this.currentProcess = ffmpeg()
        .input(video)
        .videoFilters(filterStr)
        .videoCodec('libx264')
        .outputOptions([
          '-preset', 'fast',     // 속도-품질 균형
          '-crf', '18',          // 품질 유지
          '-c:a', 'copy'
        ])
        .output(output)
        .on('progress', (progress) => {
          // 85% ~ 95% 구간
          const percent = 85 + Math.min((progress.percent || 0) * 0.1, 10);
          this.emit('progress', {
            percent,
            frames: progress.frames || 0,
            fps: progress.currentFps || 0,
            stage: `자막 렌더링: ${progress.frames || 0} 프레임 (${Math.round(percent)}%)`
          });
        })
        .on('end', () => {
          this.currentProcess = null;
          resolve();
        })
        .on('error', (err) => {
          this.currentProcess = null;
          reject(err);
        });

      this.currentProcess.run();
    });
  }

  /**
   * FFmpeg 필터용 경로 이스케이프
   *
   * FFmpeg의 subtitle/ass 필터는 특수한 경로 이스케이프가 필요:
   * - 백슬래시(\) → 슬래시(/)
   * - 콜론(:) → 이스케이프 콜론(\:) (Windows 드라이브 문자)
   * - 작은따옴표(') → 이스케이프('\\\'')
   * - 특수문자([, ], ;, ,) → 이스케이프
   */
  private escapePathForFFmpegFilter(path: string): string {
    return path
      .replace(/\\/g, '/')           // 백슬래시 → 슬래시
      .replace(/:/g, '\\:')          // 콜론 이스케이프 (드라이브 문자)
      .replace(/'/g, "'\\''")        // 작은따옴표 이스케이프
      .replace(/\[/g, '\\[')         // 대괄호 이스케이프
      .replace(/\]/g, '\\]')
      .replace(/;/g, '\\;')          // 세미콜론 이스케이프
      .replace(/,/g, '\\,');         // 콤마 이스케이프
  }

  /**
   * 안전한 파일 삭제
   */
  private safeUnlink(filePath: string): void {
    try {
      if (existsSync(filePath)) {
        unlinkSync(filePath);
      }
    } catch (e) {
      console.warn('Failed to delete temp file:', filePath, e);
    }
  }

  /**
   * 인코딩 취소
   */
  cancel(): void {
    this.isCancelled = true;
    if (this.currentProcess) {
      try {
        this.currentProcess.kill('SIGKILL');
      } catch (e) {
        console.warn('Failed to kill FFmpeg process:', e);
      }
      this.currentProcess = null;
    }
  }

  /**
   * 임시 디렉토리 정리
   */
  async cleanup(): Promise<void> {
    const { readdirSync } = require('fs');
    try {
      const files = readdirSync(this.tempDir);
      for (const file of files) {
        this.safeUnlink(join(this.tempDir, file));
      }
    } catch (e) {
      console.warn('Failed to cleanup temp directory:', e);
    }
  }
}
