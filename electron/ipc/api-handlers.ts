/**
 * API Handlers
 *
 * Gemini 및 ElevenLabs API 호출을 위한 IPC 핸들러
 * 원본 yt-studio-lite 서비스 로직 완전 통합
 */

import { IpcMain } from 'electron';
import Store from 'electron-store';
import { GoogleGenAI, Type, Modality } from '@google/genai';

// ==================== 타입 정의 ====================

export type ScriptMode = 'preserve' | 'regenerate';

export interface ScriptAnalysisOptions {
  targetSceneCount?: number;  // 목표 씬 개수 (0이면 자동)
  targetDuration?: number;    // 목표 영상 길이 (분, 0이면 자동)
  subtitlesPerScene?: string; // 씬당 자막 개수 범위 (예: "3-20")
  scriptMode?: ScriptMode;    // 원문 보존 또는 재생성
  stylePrompt?: string;       // 스타일 프롬프트
}

export interface ScriptAnalysisResult {
  success: boolean;
  scenes?: Array<{
    texts: string[];
    visualPrompt: string;
    motionType: string;
    transitionType: string;
  }>;
  globalContext?: string;      // 전체 스토리 요약 (이미지 프롬프트에 활용)
  mainCharacters?: string[];   // 주요 캐릭터 목록
  totalTextLength?: number;    // 출력된 총 텍스트 길이
  error?: string;
}

interface ImageGenOptions {
  style?: string;
  characterRef?: string;
  characterDescription?: string;
  aspectRatio?: string;
  maxRetries?: number;
  referenceImages?: string[];  // 다중 참조 이미지 지원 (base64 data URLs)
}

interface ImageGenResult {
  success: boolean;
  imageData?: string;
  error?: string;
}

interface TTSOptions {
  stability?: number;
  similarity?: number;
  modelId?: string;
}

interface TTSResult {
  success: boolean;
  audioData?: ArrayBuffer;
  duration?: number;
  error?: string;
}

interface ElevenLabsVoice {
  voice_id: string;
  name: string;
  preview_url: string;
}

// ==================== Gemini Client ====================

let geminiClient: GoogleGenAI | null = null;
let cachedApiKey: string = '';

function getGeminiClient(apiKey: string): GoogleGenAI {
  if (!geminiClient || cachedApiKey !== apiKey) {
    geminiClient = new GoogleGenAI({ apiKey });
    cachedApiKey = apiKey;
  }
  return geminiClient;
}

// ==================== 한국어 숫자 변환 (완전판) ====================

/**
 * 숫자를 한글로 변환 (TTS 자연스러운 읽기)
 *
 * 한국어 숫자 체계:
 * 1. 한자어 수사: 일, 이, 삼... → 년, 월, 일, 층, 원, 분(minute), 초, 점, 위, 회, 호, 차, 번지 등
 * 2. 고유어 수사: 한, 두, 세... → 개, 명, 살, 번, 마리, 잔, 병, 시, 시간, 달, 벌, 켤레 등
 */
function convertNumbersToKorean(text: string): string {
  // ═══════════════════════════════════════════════════════════════
  // 한자어 (Sino-Korean) 변환
  // ═══════════════════════════════════════════════════════════════
  const sinoUnits = ['', '만', '억', '조', '경'];
  const sinoNums = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];
  const sinoPositions = ['', '십', '백', '천'];

  const convertToSinoKorean = (numStr: string): string => {
    const num = parseInt(numStr, 10);
    if (num === 0) return '영';
    if (num < 10) return sinoNums[num];

    let result = '';
    const digits = numStr.split('').map(Number);
    const len = digits.length;

    for (let i = 0; i < len; i++) {
      const digit = digits[i];
      const pos = len - 1 - i;

      if (digit === 0) continue;

      // 1인 경우 '일'을 생략 (십, 백, 천 앞에서) - 단, 만/억/조 단위 바로 앞에서는 생략
      if (digit === 1 && pos > 0 && pos % 4 !== 0) {
        result += sinoPositions[pos % 4];
      } else {
        result += sinoNums[digit] + sinoPositions[pos % 4];
      }

      // 만, 억, 조 단위
      if (pos >= 4 && pos % 4 === 0) {
        result += sinoUnits[Math.floor(pos / 4)];
      }
    }

    return result || '영';
  };

  // ═══════════════════════════════════════════════════════════════
  // 고유어 (Native Korean) 변환
  // ═══════════════════════════════════════════════════════════════
  // 관형형 (앞에 명사가 오는 경우): 한, 두, 세, 네...
  const nativeAdj = ['영', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉'];
  // 십 단위 관형형: 열, 스무, 서른, 마흔, 쉰, 예순, 일흔, 여든, 아흔
  const nativeTensAdj = ['', '열', '스무', '서른', '마흔', '쉰', '예순', '일흔', '여든', '아흔'];
  // 독립형 (혼자 쓸 때): 하나, 둘, 셋, 넷...
  const nativeStandalone = ['영', '하나', '둘', '셋', '넷', '다섯', '여섯', '일곱', '여덟', '아홉'];
  // 십 단위 독립형: 열, 스물, 서른, 마흔, 쉰, 예순, 일흔, 여든, 아흔
  const nativeTensStandalone = ['', '열', '스물', '서른', '마흔', '쉰', '예순', '일흔', '여든', '아흔'];

  /**
   * 고유어 수사로 변환 (1-99까지만 지원, 100 이상은 한자어)
   * @param num 숫자
   * @param useAdjectival true면 관형형(한, 두...), false면 독립형(하나, 둘...)
   */
  const convertToNativeKorean = (num: number, useAdjectival: boolean = true): string => {
    if (num === 0) return '영';
    if (num >= 100) return convertToSinoKorean(num.toString()); // 100 이상은 한자어

    const tens = Math.floor(num / 10);
    const ones = num % 10;
    const tensArr = useAdjectival ? nativeTensAdj : nativeTensStandalone;
    const onesArr = useAdjectival ? nativeAdj : nativeStandalone;

    // 스무/스물 특별 처리: 20은 "스무" 또는 "스물"
    if (num === 20) return useAdjectival ? '스무' : '스물';

    let result = '';
    if (tens > 0) {
      result += tensArr[tens];
    }
    if (ones > 0) {
      result += onesArr[ones];
    }

    return result || '영';
  };

  // ═══════════════════════════════════════════════════════════════
  // 고유어 단위 (Native Korean counters) - 관형형 사용
  // ═══════════════════════════════════════════════════════════════
  const nativeCounters = [
    '개', '명', '마리', '번', '잔', '병', '통', '켤레', '벌', '채', '대', '척',
    '그루', '송이', '자루', '장', '권', '편', '곡', '쪽', '줄', '가지', '군데',
    '바퀴', '방울', '모금', '점', '조각', '덩이', '묶음', '다발', '봉지', '상자'
  ];
  const nativeCounterRegex = new RegExp(`(\\d+)(${nativeCounters.join('|')})`, 'g');

  // 고유어 단위: 3개 → 세 개, 25명 → 스물다섯 명
  text = text.replace(nativeCounterRegex, (_, numStr, unit) => {
    const num = parseInt(numStr, 10);
    if (num >= 100) return `${convertToSinoKorean(numStr)}${unit}`; // 100 이상은 한자어
    return `${convertToNativeKorean(num, true)} ${unit}`;
  });

  // ═══════════════════════════════════════════════════════════════
  // 시간 관련 (Time) - 고유어 + 한자어 혼합
  // ═══════════════════════════════════════════════════════════════

  // 시각: 2시 → 두 시, 13시 → 열세 시 (고유어, 1-12/24시간제)
  text = text.replace(/(\d{1,2})시(?!간)/g, (_, numStr) => {
    const n = parseInt(numStr, 10);
    if (n === 0) return '영 시';
    if (n <= 12) return `${convertToNativeKorean(n, true)} 시`;
    if (n < 24) return `${convertToNativeKorean(n, true)} 시`; // 13시 → 열세 시
    return `${convertToSinoKorean(numStr)}시`;
  });

  // 시간 (duration): 2시간 → 두 시간 (고유어)
  text = text.replace(/(\d+)시간/g, (_, numStr) => {
    const n = parseInt(numStr, 10);
    if (n >= 100) return `${convertToSinoKorean(numStr)}시간`;
    return `${convertToNativeKorean(n, true)} 시간`;
  });

  // 분 (minute): 30분 → 삼십 분 (한자어)
  text = text.replace(/(\d{1,2})분(?!간)/g, (_, num) => `${convertToSinoKorean(num)} 분`);

  // 분간: 30분간 → 삼십 분간 (한자어)
  text = text.replace(/(\d+)분간/g, (_, num) => `${convertToSinoKorean(num)} 분간`);

  // 초: 10초 → 십 초 (한자어)
  text = text.replace(/(\d{1,2})초/g, (_, num) => `${convertToSinoKorean(num)} 초`);

  // ═══════════════════════════════════════════════════════════════
  // 나이 (Age) - 고유어 (99세까지)
  // ═══════════════════════════════════════════════════════════════
  // 25살 → 스물다섯 살, 100세 → 백 세
  text = text.replace(/(\d+)(살|세)/g, (_, numStr, suffix) => {
    const num = parseInt(numStr, 10);
    if (num >= 100) return `${convertToSinoKorean(numStr)} ${suffix}`;
    return `${convertToNativeKorean(num, true)} ${suffix}`;
  });

  // 달 (months duration): 3달 → 세 달 (고유어)
  text = text.replace(/(\d+)달(?!러)/g, (_, numStr) => {
    const num = parseInt(numStr, 10);
    if (num >= 100) return `${convertToSinoKorean(numStr)}달`;
    return `${convertToNativeKorean(num, true)} 달`;
  });

  // ═══════════════════════════════════════════════════════════════
  // 한자어 단위 (Sino-Korean counters)
  // ═══════════════════════════════════════════════════════════════

  // 서수: 제1대 → 제일대, 제15대 → 제십오대
  text = text.replace(/제(\d+)/g, (_, num) => `제${convertToSinoKorean(num)}`);

  // N번째: 1번째 → 첫 번째, 2번째 → 두 번째 (고유어 예외)
  text = text.replace(/(\d+)번째/g, (_, numStr) => {
    const n = parseInt(numStr, 10);
    if (n === 1) return '첫 번째';
    if (n === 2) return '두 번째';
    if (n === 3) return '세 번째';
    if (n >= 100) return `${convertToSinoKorean(numStr)} 번째`;
    return `${convertToNativeKorean(n, true)} 번째`;
  });

  // 연도: 1392년 → 천삼백구십이 년
  text = text.replace(/(\d{1,4})년/g, (_, num) => `${convertToSinoKorean(num)} 년`);

  // 세기: 15세기 → 십오 세기
  text = text.replace(/(\d+)세기/g, (_, num) => `${convertToSinoKorean(num)} 세기`);

  // 월: 3월 → 삼 월
  text = text.replace(/(\d{1,2})월/g, (_, num) => `${convertToSinoKorean(num)} 월`);

  // 일 (date): 15일 → 십오 일
  text = text.replace(/(\d{1,2})일(?![a-zA-Z])/g, (_, num) => `${convertToSinoKorean(num)} 일`);

  // 주 (weeks): 2주 → 이 주 (한자어)
  text = text.replace(/(\d+)주(?!년|간|소)/g, (_, num) => `${convertToSinoKorean(num)} 주`);

  // 개월: 3개월 → 삼 개월
  text = text.replace(/(\d+)개월/g, (_, num) => `${convertToSinoKorean(num)} 개월`);

  // 층: 5층 → 오 층
  text = text.replace(/(\d+)층/g, (_, num) => `${convertToSinoKorean(num)} 층`);

  // 호: 101호 → 백일 호
  text = text.replace(/(\d+)호(?!선)/g, (_, num) => `${convertToSinoKorean(num)} 호`);

  // 번지: 25번지 → 이십오 번지
  text = text.replace(/(\d+)번지/g, (_, num) => `${convertToSinoKorean(num)} 번지`);

  // 회: 3회 → 삼 회
  text = text.replace(/(\d+)회/g, (_, num) => `${convertToSinoKorean(num)} 회`);

  // 차 (ordinal): 1차 → 일 차, 2차 → 이 차
  text = text.replace(/(\d+)차(?!량|이)/g, (_, num) => `${convertToSinoKorean(num)} 차`);

  // 위 (rank): 1위 → 일 위
  text = text.replace(/(\d+)위/g, (_, num) => `${convertToSinoKorean(num)} 위`);

  // 점 (score): 100점 → 백 점
  text = text.replace(/(\d+)점/g, (_, num) => `${convertToSinoKorean(num)} 점`);

  // ═══════════════════════════════════════════════════════════════
  // 금액 (Currency)
  // ═══════════════════════════════════════════════════════════════

  // 원: 1000원 → 천 원, 50000원 → 오만 원
  text = text.replace(/(\d+)원/g, (_, num) => `${convertToSinoKorean(num)} 원`);

  // 달러: 100달러 → 백 달러
  text = text.replace(/(\d+)달러/g, (_, num) => `${convertToSinoKorean(num)} 달러`);

  // 엔: 1000엔 → 천 엔
  text = text.replace(/(\d+)엔/g, (_, num) => `${convertToSinoKorean(num)} 엔`);

  // ═══════════════════════════════════════════════════════════════
  // 단위 (Units of measurement)
  // ═══════════════════════════════════════════════════════════════

  // 퍼센트/프로: 50% → 오십 퍼센트
  text = text.replace(/(\d+)%/g, (_, num) => `${convertToSinoKorean(num)} 퍼센트`);
  text = text.replace(/(\d+)(퍼센트|프로)/g, (_, num, unit) => `${convertToSinoKorean(num)} ${unit}`);

  // 도 (degrees): 30도 → 삼십 도
  text = text.replace(/(\d+)도(?!시)/g, (_, num) => `${convertToSinoKorean(num)} 도`);

  // 킬로미터/미터/센티미터
  text = text.replace(/(\d+)(킬로미터|킬로|km)/gi, (_, num) => `${convertToSinoKorean(num)} 킬로미터`);
  text = text.replace(/(\d+)(미터|m)(?!l)/gi, (_, num) => `${convertToSinoKorean(num)} 미터`);
  text = text.replace(/(\d+)(센티미터|cm)/gi, (_, num) => `${convertToSinoKorean(num)} 센티미터`);
  text = text.replace(/(\d+)(밀리미터|mm)/gi, (_, num) => `${convertToSinoKorean(num)} 밀리미터`);

  // 킬로그램/그램
  text = text.replace(/(\d+)(킬로그램|kg)/gi, (_, num) => `${convertToSinoKorean(num)} 킬로그램`);
  text = text.replace(/(\d+)(그램|g)(?!b)/gi, (_, num) => `${convertToSinoKorean(num)} 그램`);

  // 리터/밀리리터
  text = text.replace(/(\d+)(리터|L)(?!a)/gi, (_, num) => `${convertToSinoKorean(num)} 리터`);
  text = text.replace(/(\d+)(밀리리터|ml)/gi, (_, num) => `${convertToSinoKorean(num)} 밀리리터`);

  // 배 (times/fold): 2배 → 두 배 (고유어)
  text = text.replace(/(\d+)배(?!달|우)/g, (_, numStr) => {
    const num = parseInt(numStr, 10);
    if (num >= 100) return `${convertToSinoKorean(numStr)} 배`;
    return `${convertToNativeKorean(num, true)} 배`;
  });

  // ═══════════════════════════════════════════════════════════════
  // 소수점/분수
  // ═══════════════════════════════════════════════════════════════

  // 소수점: 3.14 → 삼 점 일사
  text = text.replace(/(\d+)\.(\d+)/g, (_, integer, decimal) => {
    const intPart = convertToSinoKorean(integer);
    const decPart = decimal.split('').map((d: string) => sinoNums[parseInt(d, 10)] || '영').join('');
    return `${intPart} 점 ${decPart}`;
  });

  // 분수: 1/2 → 이 분의 일
  text = text.replace(/(\d+)\/(\d+)/g, (_, numerator, denominator) => {
    return `${convertToSinoKorean(denominator)} 분의 ${convertToSinoKorean(numerator)}`;
  });

  // ═══════════════════════════════════════════════════════════════
  // 남은 일반 숫자 (한자어로 변환)
  // ═══════════════════════════════════════════════════════════════

  // 4자리 이상 숫자: 1234 → 천이백삼십사
  text = text.replace(/\b(\d{4,})\b/g, (match) => {
    if (match.length > 16) return match; // 너무 긴 숫자는 그대로
    return convertToSinoKorean(match);
  });

  // 1-3자리 숫자 (맥락 없는 경우): 그대로 두거나 한자어로
  // 문장 내 독립적인 숫자만 변환 (이미 변환된 것 제외)
  text = text.replace(/(?<![가-힣])(\d{1,3})(?![가-힣%\d])/g, (match) => {
    return convertToSinoKorean(match);
  });

  return text;
}

// ==================== API Handlers 등록 ====================

export function registerApiHandlers(ipcMain: IpcMain, store: Store): void {

  /**
   * 스크립트 분석 (Gemini) - 완전판
   */
  ipcMain.handle('analyze-script', async (_, script: string, options: ScriptAnalysisOptions = {}): Promise<ScriptAnalysisResult> => {
    try {
      const apiKey = store.get('geminiApiKey') as string;
      if (!apiKey) {
        return { success: false, error: 'Gemini API key not configured' };
      }

      const client = getGeminiClient(apiKey);

      // 기본값: 자막 개수 범위 확장 (3-8 → 3-20)
      const {
        targetSceneCount = 0,
        targetDuration = 0,
        subtitlesPerScene = '3-20',
        scriptMode = 'preserve',
        stylePrompt = ''
      } = options;

      // 입력 대본 글자수 계산
      const scriptLength = script.replace(/\s+/g, '').length; // 공백 제외 글자수
      const minOutput = Math.round(scriptLength * 0.9);
      const maxOutput = Math.round(scriptLength * 1.1);

      // 스크립트 모드별 지침 - 더욱 강화
      const scriptModeGuide = scriptMode === 'preserve'
        ? `
╔══════════════════════════════════════════════════════════════════════╗
║  ★★★★★ 원문 100% 보존 모드 - 최우선 규칙 (위반 시 실패) ★★★★★  ║
╚══════════════════════════════════════════════════════════════════════╝

[절대 금지 사항]
❌ 요약 금지: 어떤 내용도 요약하지 마세요
❌ 생략 금지: 어떤 문장, 단어, 표현도 빼지 마세요
❌ 압축 금지: 여러 문장을 하나로 합치지 마세요
❌ 대체 금지: 원문 표현을 다른 말로 바꾸지 마세요

[필수 준수 사항]
✅ 입력 대본의 모든 문장을 100% 그대로 출력
✅ 원문의 순서를 유지
✅ 긴 문장은 자연스러운 위치에서 분할만 허용 (내용 변경 금지)
✅ 모든 숫자, 고유명사, 세부사항 그대로 보존

[분량 검증]
📊 입력 글자수: ${scriptLength}자
📊 최소 출력: ${minOutput}자 이상 (입력의 90%)
📊 권장 출력: ${scriptLength}자 이상 (입력과 동일 또는 그 이상)

⚠️ 출력이 ${minOutput}자 미만이면 작업 실패입니다!
⚠️ 이 규칙은 다른 모든 지침보다 우선합니다!`
        : `
╔══════════════════════════════════════════════════════════════════════╗
║  ★★★★★ 재생성 모드 - 분량 엄수 필수 ★★★★★                      ║
╚══════════════════════════════════════════════════════════════════════╝

[입력 대본 정보]
📊 원본 글자수: ${scriptLength}자
📊 출력 목표: ${minOutput}자 ~ ${maxOutput}자 (90%~110%)

[필수 규칙]
1. 절대로 요약하거나 분량을 줄이지 마세요!
2. 모든 정보를 빠짐없이 포함하세요.
3. 원문보다 짧게 쓰면 실패입니다!
4. 같은 분량으로 더 좋은 문장을 만드세요.

[개선 방향]
- 더 자연스럽고 이해하기 쉬운 문장으로 다듬기
- 영상 나레이션에 적합한 구어체로 변환
- 핵심 정보와 의미는 100% 보존
- 반복되는 표현을 다양하게 변형

⚠️ 출력이 ${minOutput}자 미만이면 작업 실패입니다!`;

      // 동적 지침 생성
      let sceneCountGuide = '30분 영상 기준 40~60개 Scene이 적절';
      if (targetSceneCount > 0) {
        sceneCountGuide = `정확히 약 ${targetSceneCount}개의 Scene으로 나누세요`;
      } else if (targetDuration > 0) {
        const estimatedScenes = Math.round(targetDuration * 2); // 분당 약 2개 씬
        sceneCountGuide = `${targetDuration}분 영상이므로 약 ${estimatedScenes}개의 Scene으로 나누세요`;
      }

      // 재생성 모드일 때 contents에 직접 분량 요구사항 포함
      const contentWithInstructions = scriptMode === 'regenerate'
        ? `[최우선 규칙 - 분량 엄수]
원본 대본: ${scriptLength}자
출력 목표: 최소 ${minOutput}자 이상 (${scriptLength}자의 90% 이상)
※ 절대로 요약하거나 줄이지 마세요! 원문의 모든 내용을 포함해야 합니다.

---대본 시작---
${script}
---대본 끝---

위 대본을 ${minOutput}~${maxOutput}자 범위로 재작성하세요. 분량을 줄이면 실패입니다!`
        : script;

      const systemInstruction = `${scriptMode === 'regenerate' ? `
⚠️ 최우선 규칙: 출력 분량 ${minOutput}~${maxOutput}자 엄수!
- 원본 ${scriptLength}자를 절대 줄이지 마세요
- 모든 정보를 빠짐없이 재작성하세요
- 분량 미달 시 작업 실패로 간주됩니다
` : ''}
당신은 애니메이션 제작 감독입니다.
사용자가 제공하는 대본을 분석하여 지식 영상을 위한 장면(Scene)으로 나누세요.

[사용자 지정 스타일]
${stylePrompt || '일반적인 애니메이션 스타일'}

${scriptModeGuide}

핵심 규칙:
1. 자막 분할: 각 Scene의 texts 배열에 자막들을 넣으세요.
   - 한 자막당 15~35자 (자연스러운 끊어읽기 단위)
   - Scene당 ${subtitlesPerScene}개 자막 권장
   - 문장 중간에서 끊을 때는 자연스러운 위치에서

2. 시각적 그룹핑: 같은 시각적 상황은 하나의 Scene으로
   - ${sceneCountGuide}
   - 시각적 맥락이 바뀔 때만 새 Scene 생성

3. 캐릭터/스타일: [사용자 지정 스타일]을 따르세요.

4. 복장: 모든 캐릭터는 단정하고 적절한 복장 착용.

5. visualPrompt: 영어로 작성, 'full 16:9 edge-to-edge background' 형식.
   - 반드시 globalContext의 내용을 참고하여 일관된 스토리 흐름 유지

6. 출력: JSON 객체 형식으로 응답 (scenes 배열 + globalContext + mainCharacters).

7. globalContext 작성법:
   - 전체 대본의 핵심 주제, 배경, 분위기를 2-3문장으로 영어 요약
   - 각 씬의 visualPrompt에 활용할 일관된 스토리 컨텍스트 제공
   - 예: "A historical documentary about ancient Korean kingdoms, focusing on the Joseon dynasty, featuring traditional architecture and royal court settings."

8. mainCharacters 작성법:
   - 대본에 등장하는 주요 인물/캐릭터 목록 (영어)
   - 각 캐릭터의 특징적 외모/역할 간략 설명
   - 예: ["King Sejong - wise elderly Korean king with royal robes", "Scholar - young Korean man in traditional hanbok"]

9. 모션 타입 선택 가이드 (다이나믹하게!):
   - zoomIn/zoomOut: 일반적인 강조, 설명 장면
   - zoomInSlow/zoomOutSlow: 감성적, 서정적 장면
   - panLeft/panRight: 공간 이동, 장소 소개
   - kenBurnsLeftUp/kenBurnsRightDown: 웅장한 풍경, 시네마틱
   - shake: 충격, 놀라움, 위기 상황
   - pulse: 심장 박동, 긴장감, 중요 포인트
   - rotate: 혼란, 회상, 전환점
   - breathe: 평화로운, 명상적 장면
   - float: 꿈결같은, 판타지 장면
   - tiltShift: 미니어처 효과, 도시/군중 장면

10. 전환 효과 선택 가이드:
   - cut: 빠른 장면 전환 (액션, 대화)
   - fade: 시간 경과, 장소 변경
   - crossfade: 부드러운 연결
   - slideLeft/Right: 연속적인 스토리 진행
   - zoomFade: 회상, 꿈 진입
   - blur: 감정 변화, 집중
   - wipeLeft/Right: 비교, 전후 대비`;

      const response = await client.models.generateContent({
        model: 'gemini-2.5-flash-preview-05-20',
        contents: contentWithInstructions,
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              scenes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    texts: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                      description: "이 장면에서 순차적으로 표시될 자막들. 각 15~35자로 자연스럽게 끊어서 배열"
                    },
                    visualPrompt: {
                      type: Type.STRING,
                      description: "장면의 시각적 묘사 (영어). globalContext를 참고하여 일관된 스토리 유지."
                    },
                    motionType: {
                      type: Type.STRING,
                      enum: ['zoomIn', 'zoomOut', 'panLeft', 'panRight', 'zoomInSlow', 'zoomOutSlow', 'shake', 'pulse', 'kenBurnsLeftUp', 'kenBurnsRightDown', 'rotate', 'tiltShift', 'breathe', 'float'],
                      description: "이미지 연출 효과. 장면의 감정과 맥락에 맞게 다양하게 선택!"
                    },
                    transitionType: {
                      type: Type.STRING,
                      enum: ['cut', 'fade', 'crossfade', 'slideLeft', 'slideRight', 'slideUp', 'slideDown', 'zoomFade', 'blur', 'wipeLeft', 'wipeRight'],
                      description: "다음 장면으로의 전환 효과"
                    }
                  },
                  required: ['texts', 'visualPrompt', 'motionType', 'transitionType']
                }
              },
              globalContext: {
                type: Type.STRING,
                description: "전체 대본의 핵심 주제/배경/분위기 요약 (영어, 2-3문장). 이미지 생성 시 일관된 스토리 컨텍스트 제공용."
              },
              mainCharacters: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "주요 캐릭터 목록 (영어). 각 캐릭터의 외모/역할 간략 설명 포함."
              }
            },
            required: ['scenes', 'globalContext', 'mainCharacters']
          }
        }
      });

      const text = response.text;
      if (!text) {
        return { success: false, error: '대본 분석 실패: 응답 없음' };
      }

      const result = JSON.parse(text);

      // 출력 검증: 분량 손실 감지
      const outputLength = result.scenes.reduce((sum: number, scene: any) =>
        sum + scene.texts.join('').replace(/\s+/g, '').length, 0
      );

      // preserve 모드에서 90% 미만이면 경고 (완전 실패 대신 경고만)
      if (scriptMode === 'preserve' && outputLength < scriptLength * 0.9) {
        console.warn(`⚠️ 분량 손실 감지: 입력 ${scriptLength}자 → 출력 ${outputLength}자 (${Math.round(outputLength / scriptLength * 100)}%)`);
      }

      return {
        success: true,
        scenes: result.scenes,
        globalContext: result.globalContext || '',
        mainCharacters: result.mainCharacters || [],
        totalTextLength: outputLength
      };

    } catch (error: any) {
      console.error('Script analysis failed:', error);
      return {
        success: false,
        error: error.message || 'Unknown error'
      };
    }
  });

  /**
   * 이미지 생성 (Gemini) - 재시도 로직 포함
   */
  ipcMain.handle('generate-image', async (_, prompt: string, options: ImageGenOptions = {}): Promise<ImageGenResult> => {
    try {
      const apiKey = store.get('geminiApiKey') as string;
      if (!apiKey) {
        return { success: false, error: 'Gemini API key not configured' };
      }

      const client = getGeminiClient(apiKey);
      const maxRetries = options.maxRetries ?? 5;
      let lastError: Error | null = null;

      // 프롬프트 구성
      let fullPrompt = prompt;

      // 스타일 적용
      if (options.style) {
        fullPrompt = `[Style: ${options.style}] ${fullPrompt}`;
      }

      // 참조 이미지 처리 (다중 이미지 지원)
      const characterInfo = options.characterDescription ? ` (Character: ${options.characterDescription})` : '';
      let contents: any;

      // 새로운 다중 참조 이미지 시스템 (referenceImages 배열)
      if (options.referenceImages && options.referenceImages.length > 0) {
        const imageContents = options.referenceImages.map(imgData => {
          // data:image/png;base64,xxx 형식에서 base64 데이터 추출
          const matches = imgData.match(/^data:([^;]+);base64,(.+)$/);
          if (matches) {
            return { inlineData: { mimeType: matches[1], data: matches[2] } };
          }
          // 이미 base64만 있는 경우
          return { inlineData: { mimeType: "image/png", data: imgData } };
        });

        contents = [
          ...imageContents,
          { text: `Using these reference images for style and character consistency, generate: ${fullPrompt}` }
        ];
      }
      // 기존 단일 characterRef 지원 (하위 호환성)
      else if (options.characterRef) {
        contents = [
          { inlineData: { mimeType: "image/png", data: options.characterRef } },
          { text: `Using this character as reference${characterInfo}, generate: ${fullPrompt}` }
        ];
      }
      // 참조 이미지 없는 경우
      else {
        contents = fullPrompt;
      }

      for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
          const response = await client.models.generateContent({
            model: 'gemini-2.0-flash-preview-image-generation',
            contents,
            config: {
              responseModalities: [Modality.TEXT, Modality.IMAGE],
            }
          });

          // 응답 구조 확인
          const candidates = response.candidates;
          if (!candidates || candidates.length === 0) {
            console.warn(`[Attempt ${attempt}/${maxRetries}] Empty candidates array`);
            lastError = new Error("API 응답에 candidates가 없습니다. 잠시 후 다시 시도해주세요.");
            if (attempt < maxRetries) {
              await new Promise(resolve => setTimeout(resolve, 2000 * attempt));
              continue;
            }
            throw lastError;
          }

          const parts = candidates[0]?.content?.parts;
          if (!parts || parts.length === 0) {
            console.warn(`[Attempt ${attempt}/${maxRetries}] Empty parts array`);
            lastError = new Error("API 응답에 parts가 없습니다.");
            if (attempt < maxRetries) {
              await new Promise(resolve => setTimeout(resolve, 2000 * attempt));
              continue;
            }
            throw lastError;
          }

          // 이미지 데이터 찾기
          const imagePart = parts.find(p => p.inlineData);
          if (imagePart?.inlineData?.data) {
            const mimeType = imagePart.inlineData.mimeType || 'image/png';
            return {
              success: true,
              imageData: `data:${mimeType};base64,${imagePart.inlineData.data}`
            };
          }

          // 이미지가 없으면 텍스트 응답 확인 (거부 메시지일 수 있음)
          const textPart = parts.find(p => p.text);
          if (textPart?.text) {
            console.warn(`[Attempt ${attempt}/${maxRetries}] Text response instead of image:`, textPart.text);
            // 컨텐츠 정책 거부인 경우 재시도 불필요
            if (textPart.text.includes('safety') || textPart.text.includes('policy') || textPart.text.includes('cannot')) {
              return { success: false, error: `이미지 생성 거부: ${textPart.text.substring(0, 100)}` };
            }
            lastError = new Error(`이미지 대신 텍스트 응답: ${textPart.text.substring(0, 50)}...`);
            if (attempt < maxRetries) {
              await new Promise(resolve => setTimeout(resolve, 2000 * attempt));
              continue;
            }
          }

          lastError = new Error("이미지 생성 결과 없음 (inlineData 없음)");
          if (attempt < maxRetries) {
            await new Promise(resolve => setTimeout(resolve, 2000 * attempt));
            continue;
          }
          throw lastError;

        } catch (error: any) {
          console.error(`[Attempt ${attempt}/${maxRetries}] Image generation error:`, error.message);
          lastError = error;

          // 인증 오류나 API 키 오류는 재시도 불필요
          if (error.message?.includes('API key') || error.message?.includes('authentication') || error.message?.includes('401')) {
            return { success: false, error: `API 키 오류: ${error.message}` };
          }

          // Rate limit 오류는 지수 백오프로 더 오래 대기
          if (error.message?.includes('rate') || error.message?.includes('quota') || error.message?.includes('429') || error.message?.includes('Resource has been exhausted')) {
            if (attempt < maxRetries) {
              // 지수 백오프: 10초, 20초, 40초, 80초 (최대 60초)
              const waitTime = Math.min(10000 * Math.pow(2, attempt - 1), 60000);
              console.log(`Rate limit detected, waiting ${waitTime / 1000} seconds... (attempt ${attempt}/${maxRetries})`);
              await new Promise(resolve => setTimeout(resolve, waitTime));
              continue;
            }
          }

          if (attempt < maxRetries) {
            await new Promise(resolve => setTimeout(resolve, 2000 * attempt));
            continue;
          }
        }
      }

      return {
        success: false,
        error: `이미지 생성 실패 (${maxRetries}회 시도): ${lastError?.message || '알 수 없는 오류'}`
      };

    } catch (error: any) {
      console.error('Image generation failed:', error);
      return {
        success: false,
        error: error.message || 'Unknown error'
      };
    }
  });

  /**
   * TTS 생성 (ElevenLabs) - 완전한 한글 숫자 변환 포함
   */
  ipcMain.handle('generate-tts', async (_, text: string, voiceId: string, options?: TTSOptions): Promise<TTSResult> => {
    try {
      const apiKey = store.get('elevenLabsApiKey') as string;
      if (!apiKey) {
        return { success: false, error: 'ElevenLabs API key not configured' };
      }

      if (!voiceId) {
        return { success: false, error: '선택된 목소리가 없습니다.' };
      }

      // 한국어 숫자 변환 (TTS 정확도 향상) - 완전한 변환 함수 사용
      const processedText = convertNumbersToKorean(text);

      // ElevenLabs API 호출
      const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
        method: 'POST',
        headers: {
          'xi-api-key': apiKey,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          text: processedText,
          model_id: options?.modelId ?? 'eleven_multilingual_v2',
          voice_settings: {
            stability: options?.stability ?? 0.5,
            similarity_boost: options?.similarity ?? 0.75,
            style: 0.0,
            use_speaker_boost: true
          }
        })
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        const detail = errorData.detail?.message || `HTTP ${response.status}`;
        // 만약 목소리가 없다는 에러면 구체적으로 안내
        if (response.status === 404) {
          return { success: false, error: `선택하신 목소리(ID: ${voiceId})를 찾을 수 없습니다. 목록에서 다시 선택해주세요.` };
        }
        return { success: false, error: `ElevenLabs 오류: ${detail}` };
      }

      const audioBuffer = await response.arrayBuffer();

      // 오디오 길이 추정 (MP3 기준, 대략적인 값)
      const estimatedDuration = audioBuffer.byteLength / (128 * 1000 / 8);

      return {
        success: true,
        audioData: audioBuffer,
        duration: estimatedDuration
      };

    } catch (error: any) {
      console.error('TTS generation failed:', error);
      return {
        success: false,
        error: error.message || 'Unknown error'
      };
    }
  });

  /**
   * ElevenLabs 목소리 목록 가져오기
   */
  ipcMain.handle('get-voices', async (): Promise<{ success: boolean; voices?: ElevenLabsVoice[]; error?: string }> => {
    try {
      const apiKey = store.get('elevenLabsApiKey') as string;
      if (!apiKey) {
        return { success: false, error: 'ElevenLabs API key not configured', voices: [] };
      }

      const response = await fetch('https://api.elevenlabs.io/v1/voices', {
        method: 'GET',
        headers: { 'xi-api-key': apiKey }
      });

      if (!response.ok) {
        return { success: false, error: '목소리 목록을 불러올 수 없습니다.' };
      }

      const data = await response.json();
      const voices = data.voices.map((v: any) => ({
        voice_id: v.voice_id,
        name: v.name,
        preview_url: v.preview_url
      }));

      return { success: true, voices };

    } catch (error: any) {
      console.error('Get voices failed:', error);
      return { success: false, error: error.message || 'Unknown error' };
    }
  });

  /**
   * ElevenLabs 연동 테스트
   */
  ipcMain.handle('test-elevenlabs', async (_, voiceId?: string): Promise<{ success: boolean; message: string }> => {
    try {
      const apiKey = store.get('elevenLabsApiKey') as string;
      if (!apiKey) {
        return { success: false, message: 'ElevenLabs API key not configured' };
      }

      // voiceId가 있으면 해당 목소리 테스트, 없으면 user 정보로 테스트
      const url = voiceId
        ? `https://api.elevenlabs.io/v1/voices/${voiceId}`
        : 'https://api.elevenlabs.io/v1/user';

      const response = await fetch(url, {
        method: 'GET',
        headers: { 'xi-api-key': apiKey }
      });

      if (response.ok) {
        return { success: true, message: '연동 성공!' };
      } else {
        const err = await response.json().catch(() => ({}));
        return { success: false, message: err.detail?.message || '잘못된 설정' };
      }
    } catch (e: any) {
      return { success: false, message: e.message || '연결 실패' };
    }
  });

  /**
   * API 키 검증
   */
  ipcMain.handle('validate-api-key', async (_, type: 'gemini' | 'elevenlabs', apiKey: string): Promise<boolean> => {
    try {
      if (type === 'gemini') {
        const client = new GoogleGenAI({ apiKey });
        await client.models.list();
        return true;
      } else {
        const response = await fetch('https://api.elevenlabs.io/v1/user', {
          headers: { 'xi-api-key': apiKey }
        });
        return response.ok;
      }
    } catch {
      return false;
    }
  });
}
