/**
 * STT (Speech-to-Text) 타입 정의
 *
 * 오디오 업로드 기반 자동 자막 생성 기능용
 * ElevenLabs Scribe v2 API 기반
 */

// ===== STT 전사 요청 =====

/**
 * 음성 인식 요청 옵션
 */
export interface TranscribeOptions {
  /** 언어 코드 (ISO 639-1): 'auto' | 'ko' | 'en' | 'ja' 등 */
  languageCode?: string;
  /** 타임스탬프 세밀도: 'word' | 'character' */
  timestampGranularity?: 'word' | 'character';
  /** 화자 수 힌트 (1-32) */
  numSpeakers?: number;
  /** 비음성 이벤트 태깅 (박수, 웃음 등) */
  tagAudioEvents?: boolean;
}

// ===== STT 전사 결과 =====

/**
 * 음성 인식 결과
 */
export interface TranscribeResult {
  success: boolean;
  /** 전체 텍스트 */
  text?: string;
  /** 단어별 타임스탬프 */
  words?: TranscribedWord[];
  /** 감지된 언어 코드 */
  languageCode?: string;
  /** 오디오 총 길이 (초) */
  totalDuration?: number;
  /** 오류 메시지 */
  error?: string;
}

/**
 * 전사된 단어 정보
 */
export interface TranscribedWord {
  /** 단어 텍스트 */
  text: string;
  /** 시작 시간 (초) */
  start: number;
  /** 종료 시간 (초) */
  end: number;
  /** 타입: 단어, 구두점, 공백 */
  type: 'word' | 'punctuation' | 'spacing';
  /** 화자 ID (화자 분리 시) */
  speakerId?: string;
  /** 신뢰도 (0-1) */
  confidence?: number;
}

/**
 * 비음성 오디오 이벤트
 */
export interface AudioEvent {
  /** 이벤트 유형 (예: 'applause', 'laughter') */
  type: string;
  /** 시작 시간 (초) */
  start: number;
  /** 종료 시간 (초) */
  end: number;
}

// ===== 자막 분할 설정 =====

/**
 * 자막 분할 옵션
 */
export interface SubtitleSplitOptions {
  /** 분할 모드 */
  mode: 'sentence' | 'duration' | 'hybrid';
  /** 최대 자막 길이 (초) - duration/hybrid 모드 */
  maxDuration?: number;
  /** 최대 글자 수 - hybrid 모드 */
  maxChars?: number;
  /** 최소 자막 길이 (초) */
  minDuration?: number;
}

/**
 * 자막 분할 결과
 */
export interface SplitSubtitle {
  /** 자막 텍스트 */
  text: string;
  /** 절대 시작 시간 (초) */
  startTime: number;
  /** 절대 종료 시간 (초) */
  endTime: number;
  /** 포함된 단어들 */
  words: TranscribedWord[];
}

// ===== 씬 그룹화 설정 =====

/**
 * 씬 그룹화 옵션
 */
export interface SceneGroupOptions {
  /** 씬당 자막 수 (범위 또는 고정) */
  subtitlesPerScene: number | { min: number; max: number };
  /** 최대 씬 길이 (초) - 자막 병합 시 기준 */
  maxSceneDuration?: number;
  /** 최소 씬 길이 (초) */
  minSceneDuration?: number;
}

/**
 * 그룹화된 씬 결과
 */
export interface GroupedScene {
  /** 씬에 포함된 자막들 */
  subtitles: SplitSubtitle[];
  /** 씬 시작 시간 (초) */
  startTime: number;
  /** 씬 종료 시간 (초) */
  endTime: number;
  /** 씬 총 길이 (초) */
  duration: number;
}

// ===== 오디오 소스 타입 =====

/**
 * 오디오 소스 유형
 */
export type AudioSourceType = 'tts' | 'uploaded';

/**
 * 입력 모드
 */
export type InputMode = 'text' | 'audio';

// ===== 지원 언어 =====

/**
 * 지원되는 언어 옵션
 */
export const SUPPORTED_LANGUAGES = [
  { code: 'auto', label: '자동 감지' },
  { code: 'ko', label: '한국어' },
  { code: 'en', label: '영어' },
  { code: 'ja', label: '일본어' },
  { code: 'zh', label: '중국어' },
] as const;

/**
 * 지원되는 오디오 형식
 */
export const SUPPORTED_AUDIO_FORMATS = [
  '.mp3',
  '.wav',
  '.m4a',
  '.flac',
  '.ogg',
  '.webm',
] as const;

/**
 * 오디오 제한
 */
export const AUDIO_LIMITS = {
  /** 최대 파일 크기 (bytes) - 500MB */
  maxFileSize: 500 * 1024 * 1024,
  /** 권장 최대 길이 (초) - 30분 */
  recommendedMaxDuration: 30 * 60,
  /** 절대 최대 길이 (초) - 3시간 (API 한계) */
  absoluteMaxDuration: 3 * 60 * 60,
} as const;

// ===== 자막 분할 기본값 =====

export const DEFAULT_SUBTITLE_SPLIT_OPTIONS: SubtitleSplitOptions = {
  mode: 'hybrid',
  maxDuration: 5,
  maxChars: 50,
  minDuration: 1,
};

export const DEFAULT_SCENE_GROUP_OPTIONS: SceneGroupOptions = {
  subtitlesPerScene: { min: 2, max: 4 },
  maxSceneDuration: 20,
  minSceneDuration: 3,
};
