/**
 * 문장 분할 유틸리티
 *
 * 대본을 문장 단위로 분할하여 고정 모드(1문장=1씬) 지원
 */

/**
 * 대본을 문장 단위로 분할
 * 한국어/영어 문장 종결 패턴 지원
 *
 * @param script 원본 대본
 * @returns 분할된 문장 배열
 */
export function splitIntoSentences(script: string): string[] {
  if (!script || !script.trim()) {
    return [];
  }

  // 문장 종결 패턴 (한국어/영어/중국어/일본어)
  // - 마침표, 물음표, 느낌표 + 공백 또는 줄바꿈
  // - 빈 줄 (문단 구분)
  const sentenceEndPattern = /([.!?。！？]+)\s+|(\n\s*\n)/g;

  // 먼저 줄바꿈을 공백으로 정규화 (단, 빈 줄은 유지)
  const normalizedScript = script
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')  // 3줄 이상 빈 줄은 2줄로
    .trim();

  // 문장 분할
  const rawSentences: string[] = [];
  let lastIndex = 0;

  normalizedScript.replace(sentenceEndPattern, (match, punct, newlines, offset) => {
    const sentence = normalizedScript.slice(lastIndex, offset + (punct ? punct.length : 0)).trim();
    if (sentence) {
      rawSentences.push(sentence);
    }
    lastIndex = offset + match.length;
    return match;
  });

  // 마지막 문장 처리 (종결 부호 없는 경우)
  const remaining = normalizedScript.slice(lastIndex).trim();
  if (remaining) {
    rawSentences.push(remaining);
  }

  // 빈 문장 필터링
  const sentences = rawSentences
    .map(s => s.trim())
    .filter(s => s.length > 0);

  return sentences;
}

/**
 * 짧은 문장을 다음 문장과 병합
 *
 * @param sentences 문장 배열
 * @param minLength 최소 문장 길이 (기본: 15자)
 * @returns 병합된 문장 배열
 */
export function mergeShortSentences(
  sentences: string[],
  minLength: number = 15
): string[] {
  if (sentences.length === 0) return [];
  if (sentences.length === 1) return sentences;

  const result: string[] = [];
  let buffer = '';

  for (let i = 0; i < sentences.length; i++) {
    const sentence = sentences[i];

    if (buffer) {
      // 버퍼에 이전 짧은 문장이 있음
      buffer = buffer + ' ' + sentence;

      if (buffer.length >= minLength) {
        result.push(buffer);
        buffer = '';
      }
    } else if (sentence.length < minLength && i < sentences.length - 1) {
      // 현재 문장이 짧고, 마지막 문장이 아님
      buffer = sentence;
    } else {
      // 일반적인 경우: 문장 추가
      result.push(sentence);
    }
  }

  // 남은 버퍼 처리
  if (buffer) {
    if (result.length > 0) {
      // 마지막 결과에 병합
      result[result.length - 1] += ' ' + buffer;
    } else {
      result.push(buffer);
    }
  }

  return result;
}

/**
 * 너무 긴 문장을 분할
 *
 * @param sentences 문장 배열
 * @param maxLength 최대 문장 길이 (기본: 80자)
 * @returns 분할된 문장 배열
 */
export function splitLongSentences(
  sentences: string[],
  maxLength: number = 80
): string[] {
  const result: string[] = [];

  for (const sentence of sentences) {
    if (sentence.length <= maxLength) {
      result.push(sentence);
      continue;
    }

    // 긴 문장 분할: 쉼표, 접속사 위치에서 분할 시도
    const splitPatterns = [
      /[,，、]\s*/g,                    // 쉼표
      /\s+(그리고|그러나|하지만|또한|또|그래서|따라서|왜냐하면)\s+/g,  // 접속사 (한국어)
      /\s+(and|but|or|so|because|however|therefore)\s+/gi,  // 접속사 (영어)
    ];

    let parts = [sentence];

    for (const pattern of splitPatterns) {
      const newParts: string[] = [];
      for (const part of parts) {
        if (part.length <= maxLength) {
          newParts.push(part);
        } else {
          // 패턴으로 분할
          const split = part.split(pattern).filter(s => s.trim());
          if (split.length > 1) {
            newParts.push(...split.map(s => s.trim()));
          } else {
            newParts.push(part);
          }
        }
      }
      parts = newParts;
    }

    // 여전히 너무 긴 문장은 강제 분할
    for (const part of parts) {
      if (part.length <= maxLength) {
        result.push(part);
      } else {
        // 중간 지점에서 강제 분할
        const midPoint = Math.floor(part.length / 2);
        // 공백이 있는 가장 가까운 위치 찾기
        let splitPos = midPoint;
        for (let i = 0; i <= 20; i++) {
          if (part[midPoint + i] === ' ') {
            splitPos = midPoint + i;
            break;
          }
          if (midPoint - i >= 0 && part[midPoint - i] === ' ') {
            splitPos = midPoint - i;
            break;
          }
        }
        result.push(part.slice(0, splitPos).trim());
        result.push(part.slice(splitPos).trim());
      }
    }
  }

  return result.filter(s => s.length > 0);
}

/**
 * 대본을 최적화된 문장으로 분할 (전체 파이프라인)
 *
 * @param script 원본 대본
 * @param options 분할 옵션
 * @returns 최적화된 문장 배열
 */
export function optimizeSentences(
  script: string,
  options: {
    minLength?: number;
    maxLength?: number;
  } = {}
): string[] {
  const { minLength = 15, maxLength = 80 } = options;

  // 1. 기본 문장 분할
  let sentences = splitIntoSentences(script);

  // 2. 짧은 문장 병합
  sentences = mergeShortSentences(sentences, minLength);

  // 3. 긴 문장 분할
  sentences = splitLongSentences(sentences, maxLength);

  return sentences;
}

/**
 * 문장 개수 추정 (미리보기용)
 *
 * @param script 원본 대본
 * @returns 예상 문장 개수
 */
export function estimateSentenceCount(script: string): number {
  const sentences = optimizeSentences(script);
  return sentences.length;
}
