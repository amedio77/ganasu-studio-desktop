/**
 * Style JSON Converter
 *
 * 자유 형식 JSON을 이미지 생성 프롬프트로 변환
 *
 * 예시 입력:
 * {
 *   "화풍": "지브리 애니메이션",
 *   "배경": "고대 한국 궁궐",
 *   "분위기": "새벽녘 안개"
 * }
 *
 * 출력:
 * [화풍] 지브리 애니메이션
 * [배경] 고대 한국 궁궐
 * [분위기] 새벽녘 안개
 */

export interface StyleJsonImportResult {
  success: boolean;
  prompt?: string;
  error?: string;
  keyCount: number;
}

/**
 * JSON 문자열을 파싱하고 검증
 */
export function parseStyleJson(jsonString: string): { success: boolean; data?: Record<string, unknown>; error?: string } {
  const trimmed = jsonString.trim();

  if (!trimmed) {
    return { success: false, error: 'JSON을 입력해주세요' };
  }

  try {
    const parsed = JSON.parse(trimmed);

    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return { success: false, error: 'JSON 객체 형식이어야 합니다 (배열 불가)' };
    }

    if (Object.keys(parsed).length === 0) {
      return { success: false, error: '최소 하나의 키-값이 필요합니다' };
    }

    return { success: true, data: parsed };
  } catch (e) {
    const errorMsg = e instanceof Error ? e.message : '알 수 없는 오류';
    return { success: false, error: `JSON 파싱 오류: ${errorMsg}` };
  }
}

/**
 * JSON 객체를 프롬프트 문자열로 변환
 *
 * 특수 키 처리:
 * - "금지", "avoid", "negative" → [Avoid] 섹션으로 변환
 * - 중첩 객체 → 들여쓰기하여 표시
 */
export function jsonToPrompt(json: Record<string, unknown>, indent: number = 0): string {
  const lines: string[] = [];
  const prefix = '  '.repeat(indent);

  // 특수 키 (negative prompt)
  const negativeKeys = ['금지', 'avoid', 'negative', '제외', 'exclude', 'not'];

  for (const [key, value] of Object.entries(json)) {
    const lowerKey = key.toLowerCase();

    if (value === null || value === undefined) {
      continue;
    }

    if (typeof value === 'object' && !Array.isArray(value)) {
      // 중첩 객체
      lines.push(`${prefix}[${key}]`);
      lines.push(jsonToPrompt(value as Record<string, unknown>, indent + 1));
    } else if (Array.isArray(value)) {
      // 배열 → 쉼표로 연결
      const arrayContent = value.filter(v => v != null).join(', ');
      if (negativeKeys.includes(lowerKey)) {
        lines.push(`${prefix}[Avoid] ${arrayContent}`);
      } else {
        lines.push(`${prefix}[${key}] ${arrayContent}`);
      }
    } else if (typeof value === 'boolean') {
      // boolean → 활성화 여부
      if (value) {
        lines.push(`${prefix}[${key}] enabled`);
      }
    } else {
      // 문자열, 숫자 등
      const strValue = String(value).trim();
      if (strValue) {
        if (negativeKeys.includes(lowerKey)) {
          lines.push(`${prefix}[Avoid] ${strValue}`);
        } else {
          lines.push(`${prefix}[${key}] ${strValue}`);
        }
      }
    }
  }

  return lines.join('\n');
}

/**
 * JSON 문자열을 프롬프트로 변환 (메인 함수)
 */
export function convertStyleJsonToPrompt(jsonString: string): StyleJsonImportResult {
  const parseResult = parseStyleJson(jsonString);

  if (!parseResult.success || !parseResult.data) {
    return {
      success: false,
      error: parseResult.error,
      keyCount: 0
    };
  }

  const prompt = jsonToPrompt(parseResult.data);
  const keyCount = countKeys(parseResult.data);

  return {
    success: true,
    prompt,
    keyCount
  };
}

/**
 * JSON 객체의 키 개수 (중첩 포함)
 */
function countKeys(obj: Record<string, unknown>): number {
  let count = 0;

  for (const value of Object.values(obj)) {
    count++;
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      count += countKeys(value as Record<string, unknown>);
    }
  }

  return count;
}

/**
 * 프롬프트를 JSON으로 역변환 (내보내기용)
 * 현재 스타일 프롬프트를 JSON 형태로 변환
 */
export function promptToJson(prompt: string): Record<string, string> {
  const result: Record<string, string> = {};

  // [키] 값 형태 파싱
  const regex = /\[([^\]]+)\]\s*([^\[]*)/g;
  let match;

  while ((match = regex.exec(prompt)) !== null) {
    const key = match[1].trim();
    const value = match[2].trim();
    if (key && value) {
      result[key] = value;
    }
  }

  // 파싱된 것이 없으면 전체를 하나의 스타일로
  if (Object.keys(result).length === 0 && prompt.trim()) {
    result['스타일'] = prompt.trim();
  }

  return result;
}

/**
 * 샘플 JSON 템플릿들
 */
export const SAMPLE_STYLE_TEMPLATES = {
  역사다큐: {
    name: '역사 다큐멘터리',
    json: {
      "화풍": "시네마틱 역사 다큐멘터리, 영화적 구도, 드라마틱한 조명",
      "배경": "고대 한국, 조선시대 궁궐과 전통 건축",
      "인물": "한복을 입은 한국인, 역사적 의상",
      "분위기": "장엄하고 서사적인 느낌, 역사의 무게감",
      "색감": "따뜻한 골든톤, 자연스러운 색상",
      "금지": "현대적 요소, 서양 건축, 애니메이션 스타일, 텍스트, 워터마크"
    }
  },

  지브리: {
    name: '지브리 애니메이션',
    json: {
      "화풍": "스튜디오 지브리 애니메이션 스타일, 부드러운 수채화 배경",
      "분위기": "따뜻하고 포근한, 동화 같은 세계관",
      "색감": "파스텔톤, 자연스러운 녹색과 하늘색",
      "디테일": "섬세한 배경 묘사, 구름과 바람의 움직임",
      "금지": "실사, 어두운 분위기, 폭력적 요소"
    }
  },

  웹툰: {
    name: '한국 웹툰',
    json: {
      "화풍": "한국 웹툰 스타일, 깔끔한 선, 부드러운 셀 셰이딩",
      "인물": "매력적인 한국인 캐릭터, 현대적 패션",
      "배경": "현대 한국 도시, 깔끔한 배경",
      "색감": "선명하고 깨끗한 색상",
      "금지": "복잡한 배경, 지저분한 선, 텍스트"
    }
  },

  미니멀: {
    name: '미니멀 일러스트',
    json: {
      "화풍": "미니멀 플랫 디자인, 단순한 도형, 깔끔한 벡터",
      "색감": "제한된 색상 팔레트, 3-4가지 색상만 사용",
      "구도": "심플한 구도, 여백 활용",
      "금지": "복잡한 디테일, 그라데이션, 사실적 묘사"
    }
  }
};

export type SampleTemplateKey = keyof typeof SAMPLE_STYLE_TEMPLATES;
