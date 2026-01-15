/**
 * STT (Speech-to-Text) 유틸리티
 *
 * 전사된 단어를 자막과 씬으로 그룹화하는 로직
 */

import { logDebug, logInfo } from './logger';

// ===== 타입 정의 =====

export interface TranscribedWord {
  text: string;
  start: number;
  end: number;
  type: 'word' | 'punctuation' | 'spacing';
  speakerId?: string;
  confidence?: number;
}

export interface SplitSubtitle {
  text: string;
  startTime: number;
  endTime: number;
  words: TranscribedWord[];
}

export interface GroupedScene {
  subtitles: SplitSubtitle[];
  startTime: number;
  endTime: number;
  duration: number;
}

export interface SubtitleSplitOptions {
  mode: 'sentence' | 'duration' | 'hybrid';
  maxDuration?: number;
  maxChars?: number;
  minDuration?: number;
}

export interface SceneGroupOptions {
  subtitlesPerScene: number | { min: number; max: number };
  maxSceneDuration?: number;
  minSceneDuration?: number;
}

// ===== 기본 설정 =====

const DEFAULT_SPLIT_OPTIONS: SubtitleSplitOptions = {
  mode: 'hybrid',
  maxDuration: 5,
  maxChars: 50,
  minDuration: 1
};

const DEFAULT_SCENE_OPTIONS: SceneGroupOptions = {
  subtitlesPerScene: { min: 2, max: 4 },
  maxSceneDuration: 20,
  minSceneDuration: 3
};

// ===== 문장 종결 패턴 =====

/**
 * 문장 종결 구두점 (한국어/영어/일본어/중국어)
 */
const SENTENCE_END_PUNCTUATION = /[.!?。！？]/;

/**
 * 주요 구분 구두점 (쉼표, 세미콜론 등)
 */
const CLAUSE_PUNCTUATION = /[,;:，、；：]/;

// ===== 단어 그룹화 함수 =====

/**
 * 전사된 단어를 자막으로 그룹화
 *
 * @param words - 전사된 단어 배열
 * @param options - 분할 옵션
 * @returns 자막 배열
 */
export function groupWordsIntoSubtitles(
  words: TranscribedWord[],
  options: Partial<SubtitleSplitOptions> = {}
): SplitSubtitle[] {
  const opts = { ...DEFAULT_SPLIT_OPTIONS, ...options };

  if (words.length === 0) {
    return [];
  }

  logDebug('STT', 'Grouping words into subtitles', {
    wordCount: words.length,
    mode: opts.mode
  });

  switch (opts.mode) {
    case 'sentence':
      return groupBySentence(words, opts);
    case 'duration':
      return groupByDuration(words, opts);
    case 'hybrid':
    default:
      return groupHybrid(words, opts);
  }
}

/**
 * 문장 기준 그룹화
 */
function groupBySentence(
  words: TranscribedWord[],
  opts: SubtitleSplitOptions
): SplitSubtitle[] {
  const subtitles: SplitSubtitle[] = [];
  let currentWords: TranscribedWord[] = [];

  for (const word of words) {
    currentWords.push(word);

    // 문장 종결 구두점 확인
    if (word.type === 'punctuation' && SENTENCE_END_PUNCTUATION.test(word.text)) {
      const subtitle = createSubtitleFromWords(currentWords);
      if (subtitle) {
        subtitles.push(subtitle);
      }
      currentWords = [];
    }
  }

  // 남은 단어 처리
  if (currentWords.length > 0) {
    const subtitle = createSubtitleFromWords(currentWords);
    if (subtitle) {
      subtitles.push(subtitle);
    }
  }

  // 최소/최대 길이 후처리
  return postProcessSubtitles(subtitles, opts);
}

/**
 * 시간 기준 그룹화
 */
function groupByDuration(
  words: TranscribedWord[],
  opts: SubtitleSplitOptions
): SplitSubtitle[] {
  const maxDuration = opts.maxDuration || 5;
  const subtitles: SplitSubtitle[] = [];
  let currentWords: TranscribedWord[] = [];
  let segmentStart = words[0]?.start || 0;

  for (const word of words) {
    const duration = word.end - segmentStart;

    // 최대 시간 초과 시 자르기
    if (duration > maxDuration && currentWords.length > 0) {
      const subtitle = createSubtitleFromWords(currentWords);
      if (subtitle) {
        subtitles.push(subtitle);
      }
      currentWords = [];
      segmentStart = word.start;
    }

    currentWords.push(word);
  }

  // 남은 단어 처리
  if (currentWords.length > 0) {
    const subtitle = createSubtitleFromWords(currentWords);
    if (subtitle) {
      subtitles.push(subtitle);
    }
  }

  return subtitles;
}

/**
 * 하이브리드 그룹화 (문장 우선 + 시간/글자 수 제한)
 */
function groupHybrid(
  words: TranscribedWord[],
  opts: SubtitleSplitOptions
): SplitSubtitle[] {
  const maxDuration = opts.maxDuration || 5;
  const maxChars = opts.maxChars || 50;
  const subtitles: SplitSubtitle[] = [];
  let currentWords: TranscribedWord[] = [];
  let currentText = '';
  let segmentStart = words[0]?.start || 0;

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const isLastWord = i === words.length - 1;

    currentWords.push(word);
    currentText += word.text;

    const duration = word.end - segmentStart;
    const textLength = currentText.replace(/\s+/g, '').length;

    // 문장 종결 확인
    const isSentenceEnd = word.type === 'punctuation' && SENTENCE_END_PUNCTUATION.test(word.text);

    // 절 구분 확인 (쉼표 등)
    const isClauseEnd = word.type === 'punctuation' && CLAUSE_PUNCTUATION.test(word.text);

    // 분할 조건
    const shouldSplit = isSentenceEnd ||
      (duration > maxDuration && currentWords.length > 1) ||
      (textLength > maxChars && currentWords.length > 1) ||
      (isClauseEnd && (duration > maxDuration * 0.7 || textLength > maxChars * 0.7)) ||
      isLastWord;

    if (shouldSplit && currentWords.length > 0) {
      const subtitle = createSubtitleFromWords(currentWords);
      if (subtitle) {
        subtitles.push(subtitle);
      }
      currentWords = [];
      currentText = '';
      segmentStart = words[i + 1]?.start || word.end;
    }
  }

  return postProcessSubtitles(subtitles, opts);
}

/**
 * 단어 배열에서 자막 생성
 */
function createSubtitleFromWords(words: TranscribedWord[]): SplitSubtitle | null {
  if (words.length === 0) return null;

  // 텍스트 조합 (spacing 타입은 공백으로)
  let text = '';
  for (const word of words) {
    if (word.type === 'spacing') {
      text += ' ';
    } else {
      text += word.text;
    }
  }

  text = text.trim();
  if (!text) return null;

  return {
    text,
    startTime: words[0].start,
    endTime: words[words.length - 1].end,
    words: [...words]
  };
}

/**
 * 자막 후처리 (너무 짧은 자막 병합)
 */
function postProcessSubtitles(
  subtitles: SplitSubtitle[],
  opts: SubtitleSplitOptions
): SplitSubtitle[] {
  const minDuration = opts.minDuration || 1;
  const result: SplitSubtitle[] = [];

  for (let i = 0; i < subtitles.length; i++) {
    const current = subtitles[i];
    const duration = current.endTime - current.startTime;

    // 너무 짧은 자막은 이전 자막에 병합
    if (duration < minDuration && result.length > 0) {
      const prev = result[result.length - 1];
      prev.text = prev.text + ' ' + current.text;
      prev.endTime = current.endTime;
      prev.words = [...prev.words, ...current.words];
    } else {
      result.push(current);
    }
  }

  return result;
}

// ===== 씬 그룹화 함수 =====

/**
 * 자막을 씬으로 그룹화
 *
 * @param subtitles - 자막 배열
 * @param options - 그룹화 옵션
 * @returns 씬 배열
 */
export function groupSubtitlesIntoScenes(
  subtitles: SplitSubtitle[],
  options: Partial<SceneGroupOptions> = {}
): GroupedScene[] {
  const opts = { ...DEFAULT_SCENE_OPTIONS, ...options };

  if (subtitles.length === 0) {
    return [];
  }

  logDebug('STT', 'Grouping subtitles into scenes', {
    subtitleCount: subtitles.length,
    perScene: opts.subtitlesPerScene
  });

  const { min, max } = typeof opts.subtitlesPerScene === 'number'
    ? { min: opts.subtitlesPerScene, max: opts.subtitlesPerScene }
    : opts.subtitlesPerScene;

  const maxSceneDuration = opts.maxSceneDuration || 20;
  const minSceneDuration = opts.minSceneDuration || 3;

  const scenes: GroupedScene[] = [];
  let currentSubtitles: SplitSubtitle[] = [];
  let sceneStart = subtitles[0]?.startTime || 0;

  for (let i = 0; i < subtitles.length; i++) {
    const subtitle = subtitles[i];
    const isLast = i === subtitles.length - 1;

    currentSubtitles.push(subtitle);

    const sceneDuration = subtitle.endTime - sceneStart;
    const subtitleCount = currentSubtitles.length;

    // 씬 분할 조건
    const shouldCreateScene =
      (subtitleCount >= max) ||
      (sceneDuration >= maxSceneDuration && subtitleCount >= min) ||
      isLast;

    if (shouldCreateScene && currentSubtitles.length > 0) {
      const scene = createSceneFromSubtitles(currentSubtitles);
      scenes.push(scene);
      currentSubtitles = [];
      sceneStart = subtitles[i + 1]?.startTime || subtitle.endTime;
    }
  }

  // 후처리: 너무 짧은 마지막 씬 병합
  if (scenes.length > 1) {
    const lastScene = scenes[scenes.length - 1];
    if (lastScene.duration < minSceneDuration && lastScene.subtitles.length < min) {
      const prevScene = scenes[scenes.length - 2];
      prevScene.subtitles.push(...lastScene.subtitles);
      prevScene.endTime = lastScene.endTime;
      prevScene.duration = prevScene.endTime - prevScene.startTime;
      scenes.pop();
    }
  }

  logInfo('STT', 'Scene grouping complete', {
    sceneCount: scenes.length,
    totalDuration: scenes.reduce((sum, s) => sum + s.duration, 0).toFixed(2)
  });

  return scenes;
}

/**
 * 자막 배열에서 씬 생성
 */
function createSceneFromSubtitles(subtitles: SplitSubtitle[]): GroupedScene {
  const startTime = subtitles[0].startTime;
  const endTime = subtitles[subtitles.length - 1].endTime;

  return {
    subtitles: [...subtitles],
    startTime,
    endTime,
    duration: endTime - startTime
  };
}

// ===== 유틸리티 함수 =====

/**
 * 시간 포맷팅 (초 → MM:SS.ms)
 */
export function formatTimestamp(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toFixed(2).padStart(5, '0')}`;
}

/**
 * 자막 미리보기 텍스트 생성
 */
export function createSubtitlePreview(
  subtitles: SplitSubtitle[],
  maxLength: number = 100
): string {
  const text = subtitles.map(s => s.text).join(' ');
  if (text.length <= maxLength) return text;
  return text.substring(0, maxLength - 3) + '...';
}

/**
 * 전체 전사 결과 요약
 */
export function summarizeTranscription(
  subtitles: SplitSubtitle[],
  scenes: GroupedScene[]
): {
  totalDuration: number;
  subtitleCount: number;
  sceneCount: number;
  avgSubtitleDuration: number;
  avgSceneDuration: number;
} {
  const totalDuration = scenes.length > 0
    ? scenes[scenes.length - 1].endTime - scenes[0].startTime
    : 0;

  return {
    totalDuration,
    subtitleCount: subtitles.length,
    sceneCount: scenes.length,
    avgSubtitleDuration: subtitles.length > 0
      ? subtitles.reduce((sum, s) => sum + (s.endTime - s.startTime), 0) / subtitles.length
      : 0,
    avgSceneDuration: scenes.length > 0
      ? scenes.reduce((sum, s) => sum + s.duration, 0) / scenes.length
      : 0
  };
}
