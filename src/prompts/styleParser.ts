/**
 * Ganasu Studio Desktop - 스타일 파서 LLM 프롬프트 템플릿
 * Phase 7: 스마트 스타일 입력
 *
 * Gemini API를 사용하여 자연어/이미지를 구조화된 스타일로 변환
 */

import {
  GLOBAL_STYLE_PRESETS,
  CHARACTER_STYLE_PRESETS,
  GlobalStyleId,
  CharacterStyleId
} from '../types/settings';

// 프리셋 목록을 동적으로 생성
const globalStyleList = Object.entries(GLOBAL_STYLE_PRESETS)
  .map(([id, preset]) => `- ${id}: ${preset.label} (${preset.prompt.slice(0, 50)}...)`)
  .join('\n');

const characterStyleList = Object.entries(CHARACTER_STYLE_PRESETS)
  .map(([id, preset]) => `- ${id}: ${preset.label} (${preset.prompt.slice(0, 50)}...)`)
  .join('\n');

/**
 * 자연어 스타일 파싱 프롬프트
 */
export const STYLE_PARSER_PROMPT = `당신은 이미지 생성 스타일 분석 전문가입니다.
사용자의 스타일 설명을 분석하여 구조화된 JSON으로 변환하세요.

## 사용 가능한 전체 스타일 (화풍)
${globalStyleList}

## 사용 가능한 캐릭터 스타일
${characterStyleList}

---

## 입력
"{userInput}"

---

## 출력 형식 (JSON)
\`\`\`json
{
  "name": "스타일 이름 (한글, 간결하게 2-6글자)",
  "globalStyle": {
    "base": "가장 가까운 프리셋 ID 또는 null",
    "additionalPrompt": "추가 프롬프트 (영어, 상세하게, 분위기/조명/색감 포함)"
  },
  "characterStyle": {
    "base": "가장 가까운 프리셋 ID 또는 'none'",
    "additionalPrompt": "추가 프롬프트 (영어, 캐릭터 특징)"
  },
  "constraints": {
    "noText": true,
    "singleCut": true,
    "fullFrame": true
  },
  "confidence": 0.0-1.0,
  "reasoning": "판단 근거 (한글, 1-2문장)"
}
\`\`\`

## 규칙
1. globalStyle.base는 가장 가까운 프리셋 ID를 선택하거나, 완전히 새로운 스타일이면 null
2. characterStyle.base는 캐릭터 언급이 없으면 "none"
3. additionalPrompt는 반드시 영어로 작성하고, 프리셋에서 다루지 않는 추가 요소 포함
4. confidence는 입력의 명확성과 매칭 정확도를 기반으로 산정
5. JSON만 출력하세요. 다른 텍스트는 포함하지 마세요.
`;

/**
 * 이미지 분석 프롬프트 (Vision API)
 */
export const VISION_STYLE_PROMPT = `이 이미지의 시각적 스타일을 분석하세요.

사용자 설명: "{description}"

## 분석 항목
1. 화풍/아트 스타일 (애니메이션, 실사, 수채화, 3D 렌더링 등)
2. 색감 (밝음, 어두움, 따뜻함, 차가움, 채도)
3. 조명 (자연광, 인공광, 드라마틱, 소프트)
4. 캐릭터 스타일 (있다면 - 애니메이션, 만화, 실사 등)
5. 분위기/무드 (편안함, 긴장감, 신비로움 등)

## 사용 가능한 전체 스타일 (화풍)
${globalStyleList}

## 사용 가능한 캐릭터 스타일
${characterStyleList}

## 출력 형식 (JSON)
\`\`\`json
{
  "name": "스타일 이름 (한글, 간결하게 2-6글자)",
  "globalStyle": {
    "base": "가장 가까운 프리셋 ID 또는 null",
    "additionalPrompt": "이미지 분석 기반 상세 프롬프트 (영어)"
  },
  "characterStyle": {
    "base": "가장 가까운 프리셋 ID 또는 'none'",
    "additionalPrompt": "캐릭터 특징 프롬프트 (영어)"
  },
  "constraints": {
    "noText": true,
    "singleCut": true,
    "fullFrame": true
  },
  "confidence": 0.0-1.0,
  "reasoning": "이미지 분석 결과 요약 (한글, 1-2문장)"
}
\`\`\`

JSON만 출력하세요. 다른 텍스트는 포함하지 마세요.
`;

/**
 * 파싱된 스타일 결과 타입
 */
export interface ParsedStyleResult {
  name: string;
  globalStyle: {
    base: GlobalStyleId | null;
    additionalPrompt: string;
  };
  characterStyle: {
    base: CharacterStyleId | 'none';
    additionalPrompt: string;
  };
  constraints: {
    noText: boolean;
    singleCut: boolean;
    fullFrame: boolean;
  };
  confidence: number;
  reasoning: string;
}

/**
 * 기본 파싱 결과 (실패 시 사용)
 */
export const DEFAULT_PARSED_STYLE: ParsedStyleResult = {
  name: '커스텀 스타일',
  globalStyle: {
    base: null,
    additionalPrompt: ''
  },
  characterStyle: {
    base: 'none',
    additionalPrompt: ''
  },
  constraints: {
    noText: true,
    singleCut: true,
    fullFrame: true
  },
  confidence: 0,
  reasoning: '파싱 실패'
};

/**
 * Gemini 응답에서 JSON 추출
 */
export function extractJsonFromResponse(response: string): ParsedStyleResult | null {
  try {
    // 코드 블록 내 JSON 추출
    const jsonMatch = response.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[1].trim());
    }

    // 코드 블록 없이 직접 JSON인 경우
    const directJson = response.trim();
    if (directJson.startsWith('{')) {
      return JSON.parse(directJson);
    }

    return null;
  } catch (e) {
    console.error('JSON 파싱 오류:', e);
    return null;
  }
}

/**
 * 프리셋 ID 유효성 검증
 */
export function validatePresetId(
  id: string | null,
  type: 'global' | 'character'
): string | null {
  if (!id || id === 'null' || id === 'none') {
    return type === 'character' ? 'none' : null;
  }

  if (type === 'global') {
    return Object.keys(GLOBAL_STYLE_PRESETS).includes(id) ? id : null;
  } else {
    return Object.keys(CHARACTER_STYLE_PRESETS).includes(id) ? id : 'none';
  }
}

/**
 * 파싱 결과 정규화
 */
export function normalizeParsedStyle(raw: Partial<ParsedStyleResult>): ParsedStyleResult {
  return {
    name: raw.name || '커스텀 스타일',
    globalStyle: {
      base: validatePresetId(raw.globalStyle?.base || null, 'global') as GlobalStyleId | null,
      additionalPrompt: raw.globalStyle?.additionalPrompt || ''
    },
    characterStyle: {
      base: validatePresetId(raw.characterStyle?.base || null, 'character') as CharacterStyleId | 'none',
      additionalPrompt: raw.characterStyle?.additionalPrompt || ''
    },
    constraints: {
      noText: raw.constraints?.noText ?? true,
      singleCut: raw.constraints?.singleCut ?? true,
      fullFrame: raw.constraints?.fullFrame ?? true
    },
    confidence: Math.max(0, Math.min(1, raw.confidence || 0)),
    reasoning: raw.reasoning || ''
  };
}

/**
 * 프롬프트 빌더 - 사용자 입력으로 프롬프트 생성
 */
export function buildStyleParserPrompt(userInput: string): string {
  return STYLE_PARSER_PROMPT.replace('{userInput}', userInput);
}

/**
 * 비전 프롬프트 빌더 - 이미지 분석용
 */
export function buildVisionStylePrompt(description: string): string {
  return VISION_STYLE_PROMPT.replace('{description}', description || '이 이미지의 스타일을 분석해주세요');
}
