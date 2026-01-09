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

  constructor() {
    super();
    this.tempDir = join(tmpdir(), 'ganasu-studio');

    if (!existsSync(this.tempDir)) {
      mkdirSync(this.tempDir, { recursive: true });
    }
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

      // 2. 무음 비디오 생성
      currentStage = 'video_encoding';
      this.emit('progress', { percent: 10, frames: 0, fps: 0, stage: '비디오 인코딩 중...' });
      const tempVideo = join(this.tempDir, `video_${Date.now()}.mp4`);
      await this.createVideoFromImages(concatFile, tempVideo, { fps, resolution, codec, bitrate });

      // 3. 오디오 믹싱
      let videoWithAudio = tempVideo;
      if (audioSegments.length > 0) {
        currentStage = 'audio_mixing';
        this.emit('progress', { percent: 70, frames: 0, fps: 0, stage: '오디오 믹싱 중...' });
        const tempAudio = await this.createMixedAudio(audioSegments);
        videoWithAudio = join(this.tempDir, `video_audio_${Date.now()}.mp4`);
        await this.muxVideoAudio(tempVideo, tempAudio, videoWithAudio);

        // 임시 파일 정리
        this.safeUnlink(tempVideo);
        this.safeUnlink(tempAudio);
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
   */
  private async createImageConcatFile(images: ImageInput[], fps: number): Promise<string> {
    const concatFile = join(this.tempDir, `concat_${Date.now()}.txt`);

    // FFmpeg concat demuxer 형식
    const lines = images.map(img => {
      const frameDuration = img.duration;
      return `file '${img.path.replace(/\\/g, '/')}'\nduration ${frameDuration}`;
    });

    // 마지막 이미지는 duration 없이 한 번 더 추가 (FFmpeg 요구사항)
    if (images.length > 0) {
      lines.push(`file '${images[images.length - 1].path.replace(/\\/g, '/')}'`);
    }

    writeFileSync(concatFile, lines.join('\n'), 'utf-8');

    return concatFile;
  }

  /**
   * 이미지 시퀀스에서 비디오 생성
   */
  private createVideoFromImages(
    concatFile: string,
    output: string,
    options: { fps: number; resolution: { width: number; height: number }; codec: string; bitrate: string }
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.isCancelled) {
        reject(new Error('Cancelled'));
        return;
      }

      const codecLib = options.codec === 'h265' ? 'libx265' : 'libx264';

      this.currentProcess = ffmpeg()
        .input(concatFile)
        .inputOptions(['-f', 'concat', '-safe', '0'])
        .videoCodec(codecLib)
        .size(`${options.resolution.width}x${options.resolution.height}`)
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
   * 오디오 세그먼트 믹싱
   */
  private async createMixedAudio(segments: AudioSegment[]): Promise<string> {
    const outputAudio = join(this.tempDir, `audio_${Date.now()}.aac`);

    // 총 길이 계산
    const totalDuration = segments.reduce((max, seg) => Math.max(max, seg.startTime + seg.duration), 0);

    return new Promise((resolve, reject) => {
      if (this.isCancelled) {
        reject(new Error('Cancelled'));
        return;
      }

      // 복합 필터 생성
      const inputs: string[] = [];
      const filterParts: string[] = [];

      segments.forEach((seg, i) => {
        inputs.push('-i', seg.path);
        filterParts.push(`[${i}]adelay=${Math.floor(seg.startTime * 1000)}|${Math.floor(seg.startTime * 1000)}[a${i}]`);
      });

      const mixInputs = segments.map((_, i) => `[a${i}]`).join('');
      const filterComplex = filterParts.join(';') + `;${mixInputs}amix=inputs=${segments.length}:duration=longest[out]`;

      this.currentProcess = ffmpeg()
        .input('anullsrc=r=44100:cl=stereo')
        .inputOptions(['-f', 'lavfi', '-t', String(totalDuration)]);

      segments.forEach(seg => {
        this.currentProcess!.input(seg.path);
      });

      this.currentProcess
        .complexFilter(filterComplex, 'out')
        .audioCodec('aac')
        .audioBitrate('128k')
        .output(outputAudio)
        .on('end', () => {
          this.currentProcess = null;
          resolve(outputAudio);
        })
        .on('error', (err) => {
          this.currentProcess = null;
          // 오디오 믹싱 실패 시 무음 오디오 생성 (경고 로깅)
          logWarn('FFmpegService', 'Audio mixing failed, falling back to silent audio', {
            error: err.message || String(err),
            segmentCount: segments.length,
            duration: totalDuration
          });
          this.createSilentAudio(totalDuration, outputAudio)
            .then(() => resolve(outputAudio))
            .catch(reject);
        });

      this.currentProcess.run();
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
        .audioBitrate('128k')
        .output(output)
        .on('end', () => resolve())
        .on('error', reject)
        .run();
    });
  }

  /**
   * 비디오 + 오디오 Muxing
   */
  private muxVideoAudio(video: string, audio: string, output: string): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.isCancelled) {
        reject(new Error('Cancelled'));
        return;
      }

      this.currentProcess = ffmpeg()
        .input(video)
        .input(audio)
        .outputOptions([
          '-c:v', 'copy',
          '-c:a', 'aac',
          '-map', '0:v:0',
          '-map', '1:a:0',
          '-shortest'
        ])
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
   * ASS 자막 파일 생성
   */
  private async createAssSubtitle(
    subtitles: SubtitleInput[],
    resolution: { width: number; height: number }
  ): Promise<string> {
    const assFile = join(this.tempDir, `subtitle_${Date.now()}.ass`);

    const header = `[Script Info]
ScriptType: v4.00+
PlayResX: ${resolution.width}
PlayResY: ${resolution.height}
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,38,&H00FFFFFF,&H000000FF,&H00000000,&HCC0F172A,-1,0,0,0,100,100,0,0,3,2,0,2,10,10,50,1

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

    const events = subtitles.map(sub => {
      const start = formatTime(sub.startTime);
      const end = formatTime(sub.endTime);
      const text = sub.text.replace(/\n/g, '\\N');
      return `Dialogue: 0,${start},${end},Default,,0,0,0,,${text}`;
    });

    writeFileSync(assFile, header + events.join('\n'), 'utf-8');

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

      // Windows 경로 이스케이프
      const escapedAssPath = assFile.replace(/\\/g, '/').replace(/:/g, '\\:');

      this.currentProcess = ffmpeg()
        .input(video)
        .videoFilters(`ass='${escapedAssPath}'`)
        .outputOptions(['-c:a', 'copy'])
        .output(output)
        .on('progress', (progress) => {
          this.emit('progress', {
            percent: 85 + (progress.percent || 0) * 0.1,
            frames: progress.frames || 0,
            fps: progress.currentFps || 0,
            stage: '자막 렌더링 중...'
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
