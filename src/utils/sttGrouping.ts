/**
 * STT 결과 그룹화 유틸리티
 *
 * 전사된 단어를 자막과 씬으로 그룹화하는 로직
 * (electron/utils/sttUtils.ts의 renderer 버전)
 */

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

const SENTENCE_END_PUNCTUATION = /[.!?。！？]/;
const CLAUSE_PUNCTUATION = /[,;:，、；：]/;

// ===== 단어 그룹화 함수 =====

/**
 * 전사된 단어를 자막으로 그룹화
 */
export function groupWordsIntoSubtitles(
  words: TranscribedWord[],
  options: Partial<SubtitleSplitOptions> = {}
): SplitSubtitle[] {
  const opts = { ...DEFAULT_SPLIT_OPTIONS, ...options };

  if (words.length === 0) {
    return [];
  }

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

    if (word.type === 'punctuation' && SENTENCE_END_PUNCTUATION.test(word.text)) {
      const subtitle = createSubtitleFromWords(currentWords);
      if (subtitle) {
        subtitles.push(subtitle);
      }
      currentWords = [];
    }
  }

  if (currentWords.length > 0) {
    const subtitle = createSubtitleFromWords(currentWords);
    if (subtitle) {
      subtitles.push(subtitle);
    }
  }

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

    const isSentenceEnd = word.type === 'punctuation' && SENTENCE_END_PUNCTUATION.test(word.text);
    const isClauseEnd = word.type === 'punctuation' && CLAUSE_PUNCTUATION.test(word.text);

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
 */
export function groupSubtitlesIntoScenes(
  subtitles: SplitSubtitle[],
  options: Partial<SceneGroupOptions> = {}
): GroupedScene[] {
  const opts = { ...DEFAULT_SCENE_OPTIONS, ...options };

  if (subtitles.length === 0) {
    return [];
  }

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

/**
 * 간단한 자막 형식으로 변환 (words 제외)
 */
export function simplifySubtitles(subtitles: SplitSubtitle[]): Array<{
  text: string;
  startTime: number;
  endTime: number;
}> {
  return subtitles.map(sub => ({
    text: sub.text,
    startTime: sub.startTime,
    endTime: sub.endTime
  }));
}

/**
 * 간단한 씬 형식으로 변환
 */
export function simplifyScenes(scenes: GroupedScene[]): Array<{
  subtitles: Array<{ text: string; startTime: number; endTime: number }>;
  startTime: number;
  endTime: number;
  duration: number;
}> {
  return scenes.map(scene => ({
    subtitles: simplifySubtitles(scene.subtitles),
    startTime: scene.startTime,
    endTime: scene.endTime,
    duration: scene.duration
  }));
}
