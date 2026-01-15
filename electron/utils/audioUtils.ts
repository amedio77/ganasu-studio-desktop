/**
 * Audio Utilities
 *
 * 오디오 파일 관련 유틸리티 함수
 * - FFprobe를 사용한 정확한 오디오 길이 측정
 * - TTS 싱크 문제 해결을 위한 핵심 모듈
 */

import { execSync } from 'child_process';
import { join, dirname } from 'path';
import { tmpdir } from 'os';
import { writeFileSync, unlinkSync, existsSync } from 'fs';
import ffmpegInstaller from '@ffmpeg-installer/ffmpeg';
import { logDebug, logWarn } from './logger';

// FFprobe 경로 캐시
let ffprobePath: string | null = null;

/**
 * FFprobe 경로 가져오기
 * FFmpeg과 같은 디렉토리에 있는 ffprobe 실행 파일 경로 반환
 */
function getFFprobePath(): string | null {
  if (ffprobePath !== null) {
    return ffprobePath;
  }

  const ffmpegDir = dirname(ffmpegInstaller.path);

  // Windows: ffprobe.exe, Unix: ffprobe
  const probeName = process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe';
  const probePath = join(ffmpegDir, probeName);

  if (existsSync(probePath)) {
    ffprobePath = probePath;
    logDebug('AudioUtils', 'FFprobe found', { path: probePath });
    return probePath;
  }

  // @ffprobe-installer/ffprobe 패키지 시도
  try {
    const ffprobeInstaller = require('@ffprobe-installer/ffprobe');
    if (existsSync(ffprobeInstaller.path)) {
      ffprobePath = ffprobeInstaller.path;
      logDebug('AudioUtils', 'FFprobe found via installer', { path: ffprobePath });
      return ffprobePath;
    }
  } catch {
    // 패키지 없음
  }

  logWarn('AudioUtils', 'FFprobe not found, using estimation fallback');
  ffprobePath = '';  // 빈 문자열 = 없음 (null은 미확인)
  return null;
}

/**
 * 오디오 버퍼의 실제 길이를 FFprobe로 측정
 *
 * @param audioBuffer - 오디오 데이터 (ArrayBuffer)
 * @returns 초 단위 길이 (소수점 2자리), 실패 시 추정값 반환
 */
export function getAudioDuration(audioBuffer: ArrayBuffer): number {
  const tempPath = join(tmpdir(), `ganasu_tts_${Date.now()}_${Math.random().toString(36).slice(2)}.mp3`);

  try {
    // 1. 임시 파일 저장
    writeFileSync(tempPath, Buffer.from(audioBuffer));

    // 2. FFprobe로 측정 시도
    const duration = getAudioDurationFromFile(tempPath);

    if (duration > 0) {
      return duration;
    }

    // 3. FFprobe 실패 시 파일 크기 기반 추정 (폴백)
    return estimateDurationFromSize(audioBuffer.byteLength);

  } catch (error) {
    logWarn('AudioUtils', 'Duration measurement failed, using estimation', {
      error: error instanceof Error ? error.message : String(error)
    });
    return estimateDurationFromSize(audioBuffer.byteLength);

  } finally {
    // 4. 임시 파일 삭제
    safeUnlink(tempPath);
  }
}

/**
 * 오디오 파일의 실제 길이를 FFprobe로 측정
 *
 * @param filePath - 오디오 파일 경로
 * @returns 초 단위 길이 (소수점 2자리), 실패 시 0 반환
 */
export function getAudioDurationFromFile(filePath: string): number {
  const probePath = getFFprobePath();

  if (!probePath) {
    return 0;
  }

  try {
    // FFprobe 실행: duration만 추출
    const result = execSync(
      `"${probePath}" -v quiet -show_entries format=duration -of csv=p=0 "${filePath}"`,
      {
        encoding: 'utf-8',
        timeout: 10000,  // 10초 타임아웃
        windowsHide: true
      }
    ).trim();

    const duration = parseFloat(result);

    // 유효성 검사
    if (isNaN(duration) || duration <= 0 || duration > 3600) {
      logWarn('AudioUtils', 'Invalid duration from ffprobe', { result, filePath });
      return 0;
    }

    // 소수점 2자리로 반올림
    const roundedDuration = Math.round(duration * 100) / 100;

    logDebug('AudioUtils', 'Duration measured', {
      filePath: filePath.split(/[/\\]/).pop(),
      duration: roundedDuration
    });

    return roundedDuration;

  } catch (error) {
    logWarn('AudioUtils', 'FFprobe execution failed', {
      filePath: filePath.split(/[/\\]/).pop(),
      error: error instanceof Error ? error.message : String(error)
    });
    return 0;
  }
}

/**
 * 파일 크기 기반 duration 추정 (폴백용)
 *
 * ElevenLabs MP3 기준:
 * - 평균 비트레이트: 약 96-128 kbps (VBR)
 * - 안전하게 112 kbps로 추정
 *
 * @param byteLength - 파일 크기 (bytes)
 * @returns 초 단위 추정 길이
 */
export function estimateDurationFromSize(byteLength: number): number {
  // 112 kbps = 112 * 1000 / 8 = 14000 bytes/sec
  const estimatedBitrate = 112 * 1000 / 8;
  const duration = byteLength / estimatedBitrate;

  // 소수점 2자리로 반올림
  return Math.round(duration * 100) / 100;
}

/**
 * 안전한 파일 삭제
 */
function safeUnlink(filePath: string): void {
  try {
    if (existsSync(filePath)) {
      unlinkSync(filePath);
    }
  } catch {
    // 무시
  }
}

/**
 * Duration 차이가 허용 범위 내인지 확인
 *
 * @param expected - 예상 duration
 * @param actual - 실제 duration
 * @param tolerance - 허용 오차 (초), 기본값 0.5초
 * @returns 허용 범위 내면 true
 */
export function isDurationWithinTolerance(
  expected: number,
  actual: number,
  tolerance: number = 0.5
): boolean {
  return Math.abs(expected - actual) <= tolerance;
}

/**
 * 인코딩 상수
 */
export const AUDIO_CONSTANTS = {
  DEFAULT_SUBTITLE_DURATION: 3,     // 자막 기본 표시 시간 (초)
  MIN_SUBTITLE_DURATION: 0.5,       // 최소 자막 시간
  MAX_SUBTITLE_DURATION: 30,        // 최대 자막 시간
  DEFAULT_SCENE_DURATION: 5,        // 씬 기본 길이 (초)
  SYNC_TOLERANCE_SEC: 0.5,          // 경고 표시 기준 (초)
  SYNC_CRITICAL_SEC: 1.0,           // 에러 표시 기준 (초)
};
