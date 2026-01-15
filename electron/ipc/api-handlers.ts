/**
 * API Handlers
 *
 * Gemini 및 ElevenLabs API 호출을 위한 IPC 핸들러
 * 원본 yt-studio-lite 서비스 로직 완전 통합
 */

import { IpcMain, app } from 'electron';
import Store from 'electron-store';
import { GoogleGenAI, Type, Modality } from '@google/genai';
import { ProjectService, ScriptAnalysisResult as ProjectScriptAnalysisResult } from '../services/ProjectService';
import * as path from 'path';
import * as fs from 'fs';
import { logInfo, logError, logWarn, logDebug } from '../utils/logger';
import { getAudioDuration, getAudioDurationFromFile, estimateDurationFromSize } from '../utils/audioUtils';
import { createMultipartBody, generateBoundary, getFileSize, formatFileSize } from '../utils/multipartUtils';

// ==================== 타입 정의 ====================

export type ScriptMode = 'preserve' | 'regenerate';

/**
 * 씬 생성 모드
 * - 'auto': AI가 시각적 맥락에 따라 씬 분할 (기존 방식, 씬당 여러 자막)
 * - 'fixed': 문장당 1씬 = 1이미지 (신규, 빠른 장면 전환)
 */
export type SceneMode = 'auto' | 'fixed';

export interface ScriptAnalysisOptions {
  projectId?: string;         // 프로젝트 ID (결과 저장용)
  targetSceneCount?: number;  // 목표 씬 개수 (0이면 자동)
  targetDuration?: number;    // 목표 영상 길이 (분, 0이면 자동)
  subtitlesPerScene?: string; // 씬당 자막 개수 범위 (예: "3-20") - auto 모드에서만 사용
  scriptMode?: ScriptMode;    // 원문 보존 또는 재생성
  stylePrompt?: string;       // 스타일 프롬프트
  sceneMode?: SceneMode;      // 씬 생성 모드 ('auto' | 'fixed')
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
  aspectRatio?: string;  // 지원 모델: gemini-2.5-flash-image, gemini-3-pro-image-preview
  imageSize?: '1K' | '2K' | '4K';  // gemini-3-pro-image-preview 전용
  maxRetries?: number;
  referenceImages?: string[];  // 다중 참조 이미지 지원 (base64 data URLs)
  seed?: number;  // 배치 이미지 일관성을 위한 시드값
  model?: string;  // 이미지 생성 모델 (Gemini 모델 ID)
}

interface ImageGenResult {
  success: boolean;
  imageData?: string;
  error?: string;
  warnings?: string[];  // 참조 이미지 로드 실패 등의 경고 메시지
}

interface TTSOptions {
  stability?: number;
  similarity?: number;
  style?: number;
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

// ElevenLabs API 원본 응답 타입
interface ElevenLabsVoiceRaw {
  voice_id: string;
  name: string;
  preview_url: string;
  category?: string;
  labels?: Record<string, string>;
}

// Gemini API 응답 타입
interface GeminiSceneResponse {
  texts: string[];
  visualPrompt: string;
  motionType: string;
  transitionType: string;
}

interface GeminiScriptAnalysisResponse {
  scenes: GeminiSceneResponse[];
  globalContext?: string;
  mainCharacters?: string[];
}

// Gemini 이미지 컨텐츠 타입
interface GeminiInlineData {
  inlineData: {
    mimeType: string;
    data: string;
  };
}

interface GeminiTextContent {
  text: string;
}

type GeminiContentPart = GeminiInlineData | GeminiTextContent;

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
      // === 입력 검증 ===
      if (typeof script !== 'string') {
        logWarn('API', 'Invalid script type received', { type: typeof script });
        return { success: false, error: 'Invalid script: must be a string' };
      }

      // 최대 크기 제한 (500KB)
      const MAX_SCRIPT_SIZE = 500 * 1024;
      if (script.length > MAX_SCRIPT_SIZE) {
        logWarn('API', 'Script too large', { size: script.length, max: MAX_SCRIPT_SIZE });
        return { success: false, error: `Script too large: ${script.length} bytes (max: ${MAX_SCRIPT_SIZE})` };
      }

      // 빈 스크립트 검증
      const trimmedScript = script.trim();
      if (!trimmedScript) {
        return { success: false, error: 'Script cannot be empty' };
      }

      logDebug('API', 'Script analysis started', { scriptLength: script.length });

      const apiKey = store.get('geminiApiKey') as string;
      if (!apiKey) {
        return { success: false, error: 'Gemini API key not configured' };
      }

      const client = getGeminiClient(apiKey);

      // 기본값: 자막 개수 범위 확장 (3-8 → 3-20)
      const {
        projectId,
        targetSceneCount = 0,
        targetDuration = 0,
        subtitlesPerScene = '3-20',
        scriptMode = 'preserve',
        stylePrompt = '',
        sceneMode = 'auto'  // 씬 생성 모드 ('auto' | 'fixed')
      } = options;

      // 고정 모드일 경우 별도 처리
      if (sceneMode === 'fixed') {
        logInfo('API', 'Fixed scene mode: processing sentence-by-sentence', { scriptLength: script.length });
        return await handleFixedModeAnalysis(script, options, store, projectId);
      }

      // ProjectService 인스턴스 (결과 저장용)
      const projectService = projectId ? new ProjectService() : null;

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
1. 자막 분할 (매우 중요!):
   - 각 Scene의 texts 배열에 자막 문장들을 넣으세요
   - 한 자막당 반드시 20~50자 사이로 작성 (너무 짧으면 안됨!)
   - Scene당 ${subtitlesPerScene}개 자막
   - 자연스러운 문장 단위로 끊기 (조사, 어미 포함)

   ⚠️ 균등 분배 필수 규칙 (위반 시 실패):
   - 모든 Scene에 비슷한 개수의 자막을 배분하세요
   - 특정 Scene(특히 마지막)에 자막이 몰리면 안 됩니다
   - 각 Scene의 자막 개수 편차는 ±50% 이내로 유지하세요
   - 마지막 Scene에 자막이 집중되면 실패로 간주합니다

   ✅ 좋은 예시 (10개 씬, 총 50개 자막):
   각 씬에 4-6개 자막 균등 배분

   ❌ 나쁜 예시 (절대 금지):
   씬 1-9: 각 2개 자막, 씬 10: 32개 자막 (마지막 집중 = 실패!)

   ✅ 좋은 예시:
   texts: [
     "인공지능의 역사는 1950년대로 거슬러 올라갑니다.",
     "앨런 튜링이 '기계가 생각할 수 있는가'라는 질문을 던졌죠.",
     "이후 수십 년간 AI 연구는 부침을 겪었습니다."
   ]

   ❌ 나쁜 예시 (너무 짧음):
   texts: ["인공지능", "역사", "1950년대"]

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
        model: 'gemini-2.5-flash',
        contents: contentWithInstructions,
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          maxOutputTokens: 65536,  // JSON 잘림 방지: 최대 출력 토큰 설정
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
                      description: "이 장면의 자막 문장들. 각 자막은 반드시 20~50자의 완전한 문장으로 작성. 예: '인공지능의 역사는 1950년대로 거슬러 올라갑니다.'"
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

      const rawText = response.text;
      if (!rawText) {
        return { success: false, error: '대본 분석 실패: 응답 없음' };
      }

      // 🔍 디버그: 원본 응답 저장
      const debugDir = path.join(app.getPath('userData'), 'debug');
      if (!fs.existsSync(debugDir)) {
        fs.mkdirSync(debugDir, { recursive: true });
      }
      const debugFile = path.join(debugDir, `script-analysis-${Date.now()}.json`);
      fs.writeFileSync(debugFile, rawText, 'utf-8');
      logDebug('API', 'Debug file saved', { file: debugFile });

      // JSON 응답 정제 (마크다운 코드 블록 제거, 공백 정리)
      let text = rawText.trim();

      // 마크다운 코드 블록 제거 (```json ... ``` 또는 ``` ... ```)
      if (text.startsWith('```')) {
        text = text.replace(/^```(?:json)?\s*\n?/, '').replace(/\n?```\s*$/, '');
      }

      // JSON 시작/끝 위치 찾기
      const jsonStart = text.indexOf('{');
      const jsonEnd = text.lastIndexOf('}');

      if (jsonStart === -1 || jsonEnd === -1 || jsonStart > jsonEnd) {
        logError('API', 'Invalid JSON response', { preview: text.substring(0, 500) });
        return { success: false, error: '대본 분석 실패: 잘못된 JSON 형식' };
      }

      text = text.substring(jsonStart, jsonEnd + 1);

      let result;
      try {
        result = JSON.parse(text);
      } catch (parseError: unknown) {
        // JSON 파싱 실패 시 상세 로그
        const parseErrorMsg = parseError instanceof Error ? parseError.message : String(parseError);
        logError('API', 'JSON Parse Error', {
          error: parseErrorMsg,
          responseLength: text.length,
          preview: text.substring(0, 500),
          ending: text.substring(Math.max(0, text.length - 300))
        });

        // 잘린 JSON 복구 시도: 마지막 완전한 객체까지만 파싱
        try {
          // scenes 배열이 잘렸을 가능성 - 마지막 유효한 위치 찾기
          const lastValidEnd = text.lastIndexOf('},');
          if (lastValidEnd > 0) {
            const truncated = text.substring(0, lastValidEnd + 1) + '],"globalContext":"","mainCharacters":[]}';
            result = JSON.parse(truncated);
            logWarn('API', 'JSON truncated, partial parse');
          } else {
            throw parseError;
          }
        } catch {
          return {
            success: false,
            error: `JSON 파싱 오류: ${parseErrorMsg}. 대본을 짧게 나누어 다시 시도해주세요.`
          };
        }
      }

      // 결과 유효성 검사
      if (!result.scenes || !Array.isArray(result.scenes) || result.scenes.length === 0) {
        logError('API', 'Invalid result structure', { preview: JSON.stringify(result).substring(0, 500) });
        return { success: false, error: '대본 분석 실패: 씬이 생성되지 않았습니다.' };
      }

      // ★ 초과 자막 씬 자동 분할 (2026-01-15)
      // subtitlesPerScene 범위에서 max 값 추출 (예: "3-20" → 20)
      const subtitleRange = subtitlesPerScene.split('-').map(s => parseInt(s.trim(), 10));
      const minSubtitles = subtitleRange[0] || 3;
      const maxSubtitles = subtitleRange[1] || subtitleRange[0] || 20;

      // 초과 자막 씬 분할 처리
      const splitScenes: typeof result.scenes = [];
      for (const scene of result.scenes) {
        const texts = scene.texts || [];

        if (texts.length <= maxSubtitles) {
          // 자막 수가 적정하면 그대로 추가
          splitScenes.push(scene);
        } else {
          // 자막이 초과하면 씬 분할
          const targetPerScene = Math.ceil(texts.length / Math.ceil(texts.length / maxSubtitles));
          let startIdx = 0;
          let splitIdx = 1;

          while (startIdx < texts.length) {
            const endIdx = Math.min(startIdx + targetPerScene, texts.length);
            const splitTexts = texts.slice(startIdx, endIdx);

            // 새 씬 생성 (visualPrompt 복사, motionType/transitionType 유지)
            splitScenes.push({
              ...scene,
              texts: splitTexts,
              visualPrompt: scene.visualPrompt + (splitIdx > 1 ? ` (${splitIdx}/${Math.ceil(texts.length / targetPerScene)})` : '')
            });

            startIdx = endIdx;
            splitIdx++;
          }

          logInfo('API', 'Scene split due to excess subtitles', {
            originalTexts: texts.length,
            splitCount: splitIdx - 1,
            maxSubtitles
          });
        }
      }

      // 분할된 씬으로 교체
      result.scenes = splitScenes;
      logInfo('API', 'Scene split completed', {
        originalCount: result.scenes.length,
        finalCount: splitScenes.length
      });

      // 출력 검증: 분량 계산
      const outputLength = result.scenes.reduce((sum: number, scene: GeminiSceneResponse) => {
        if (scene.texts && Array.isArray(scene.texts)) {
          return sum + scene.texts.join('').replace(/\s+/g, '').length;
        }
        return sum;
      }, 0);

      // 분석 결과 구조화
      const analysisResult: ProjectScriptAnalysisResult = {
        timestamp: new Date().toISOString(),
        input: {
          script: script,
          scriptMode,
          targetSceneCount,
          targetDuration,
          subtitlesPerScene
        },
        output: {
          sceneCount: result.scenes.length,
          totalChars: outputLength,
          globalContext: result.globalContext || '',
          mainCharacters: result.mainCharacters || []
        },
        scenes: result.scenes.map((scene: GeminiSceneResponse, idx: number) => {
          const texts = scene.texts || [];
          return {
            index: idx + 1,
            textCount: texts.length,
            totalChars: texts.join('').length,
            avgCharsPerText: texts.length > 0 ? Math.round(texts.join('').length / texts.length) : 0,
            texts: texts.map((t: string, i: number) => ({ index: i + 1, chars: t.length, text: t })),
            visualPrompt: scene.visualPrompt,
            motionType: scene.motionType,
            transitionType: scene.transitionType
          };
        }),
        rawResponse: rawText
      };

      // 프로젝트에 결과 저장 (projectId가 있는 경우)
      if (projectService && projectId) {
        const savedPath = projectService.saveScriptAnalysis(projectId, analysisResult);
        logInfo('API', 'Script analysis saved to project', { path: savedPath });
      }

      // 디버그 폴더에도 저장 (백업용)
      const parsedDebugFile = path.join(debugDir, `script-result-${Date.now()}.json`);
      fs.writeFileSync(parsedDebugFile, JSON.stringify(analysisResult, null, 2), 'utf-8');
      logDebug('API', 'Debug result saved', { file: parsedDebugFile });

      logInfo('API', 'Script analysis completed', { sceneCount: result.scenes.length, totalChars: outputLength });

      return {
        success: true,
        scenes: result.scenes,
        globalContext: result.globalContext || '',
        mainCharacters: result.mainCharacters || [],
        totalTextLength: outputLength
      };

    } catch (error: unknown) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      logError('API', 'Script analysis failed', { error: errorMsg });
      return {
        success: false,
        error: errorMsg || 'Unknown error'
      };
    }
  });

  /**
   * 이미지 생성 (Gemini) - 재시도 로직 포함
   */
  ipcMain.handle('generate-image', async (_, prompt: string, options: ImageGenOptions = {}): Promise<ImageGenResult> => {
    try {
      // === 입력 검증 ===
      if (typeof prompt !== 'string') {
        logWarn('API', 'Invalid prompt type for image generation', { type: typeof prompt });
        return { success: false, error: 'Invalid prompt: must be a string' };
      }

      // 최대 프롬프트 크기 (10KB)
      const MAX_PROMPT_SIZE = 10 * 1024;
      if (prompt.length > MAX_PROMPT_SIZE) {
        logWarn('API', 'Image prompt too large', { size: prompt.length, max: MAX_PROMPT_SIZE });
        return { success: false, error: `Prompt too large: ${prompt.length} bytes (max: ${MAX_PROMPT_SIZE})` };
      }

      const trimmedPrompt = prompt.trim();
      if (!trimmedPrompt) {
        return { success: false, error: 'Prompt cannot be empty' };
      }

      const apiKey = store.get('geminiApiKey') as string;
      if (!apiKey) {
        return { success: false, error: 'Gemini API key not configured' };
      }

      const client = getGeminiClient(apiKey);
      const maxRetries = options.maxRetries ?? 5;
      let lastError: Error | null = null;

      // 프롬프트 구성
      // NOTE: 스타일은 이미 buildImagePromptWithSettings()에서 프롬프트에 포함됨
      // options.style은 로깅/디버깅 목적으로만 전달받음 (중복 적용 방지)
      const fullPrompt = prompt;

      // 참조 이미지 처리 (다중 이미지 지원)
      const characterInfo = options.characterDescription ? ` (Character: ${options.characterDescription})` : '';
      let contents: string | GeminiContentPart[];

      // 참조 이미지 입력 확인 및 사전 검증
      if (options.referenceImages) {
        logDebug('API', 'Reference images received', {
          count: options.referenceImages.length,
          previews: options.referenceImages.map((img, idx) => ({ idx, preview: img.substring(0, 50) }))
        });

        // 파일 경로 형식 이미지 감지 (마이그레이션 필요)
        const legacyPathImages = options.referenceImages.filter(
          img => img.startsWith('/') && !img.startsWith('data:')
        );
        if (legacyPathImages.length > 0) {
          logWarn('API', 'Legacy file path format detected in reference images', {
            count: legacyPathImages.length,
            paths: legacyPathImages
          });
        }
      }

      // 새로운 다중 참조 이미지 시스템 (referenceImages 배열)
      const imageWarnings: string[] = [];  // 참조 이미지 처리 중 발생한 경고 수집
      if (options.referenceImages && options.referenceImages.length > 0) {
        const imageContents: GeminiInlineData[] = [];

        for (const imgData of options.referenceImages) {
          // 1. data:image/xxx;base64,xxx 형식
          const base64Match = imgData.match(/^data:([^;]+);base64,(.+)$/);
          if (base64Match) {
            const mimeType = base64Match[1];

            // SVG는 Gemini API에서 지원하지 않음 - 스킵
            if (mimeType === 'image/svg+xml') {
              logWarn('API', 'SVG image skipped (not supported by Gemini)', { mimeType });
              imageWarnings.push('SVG 이미지는 지원되지 않아 건너뛰었습니다.');
              continue;
            }

            logDebug('API', 'Base64 image detected', { mimeType });
            imageContents.push({ inlineData: { mimeType, data: base64Match[2] } });
            continue;
          }

          // 2. 파일 경로 처리 (예: /image/paperbag-stickman.png)
          // NOTE: 새로운 샘플 이미지는 base64로 저장됨. 이 코드는 이전 데이터 호환성용
          if (imgData.startsWith('/')) {
            logDebug('API', 'File path detected (legacy format)', { path: imgData });
            try {
              // 여러 경로 후보를 시도
              const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;
              const pathCandidates: string[] = [];

              if (isDev) {
                // 개발 모드: 여러 경로 후보 시도
                pathCandidates.push(
                  path.join(app.getAppPath(), 'public', imgData),
                  path.join(process.cwd(), 'public', imgData),
                  path.join(__dirname, '../../public', imgData)
                );
              } else {
                // 프로덕션: resources 폴더
                pathCandidates.push(
                  path.join(process.resourcesPath, 'public', imgData),
                  path.join(app.getAppPath(), 'public', imgData)
                );
              }

              logDebug('API', 'Trying path candidates', { candidates: pathCandidates });

              let imagePath: string | null = null;
              for (const candidate of pathCandidates) {
                if (fs.existsSync(candidate)) {
                  imagePath = candidate;
                  break;
                }
              }

              if (imagePath) {
                const imageBuffer = fs.readFileSync(imagePath);
                const ext = path.extname(imgData).toLowerCase();
                const mimeType = ext === '.png' ? 'image/png'
                  : ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg'
                  : ext === '.webp' ? 'image/webp'
                  : 'image/png';
                const base64Data = imageBuffer.toString('base64');

                logDebug('API', 'File loaded successfully', { imagePath, mimeType, size: base64Data.length });
                imageContents.push({ inlineData: { mimeType, data: base64Data } });
              } else {
                // 파일을 찾을 수 없음 - 사용자에게 재추가 안내
                logError('API', 'Reference image file not found - needs re-migration', {
                  originalPath: imgData,
                  triedPaths: pathCandidates,
                  suggestion: '설정 > 참조 이미지에서 해당 캐릭터를 삭제하고 다시 추가해주세요.'
                });
                imageWarnings.push(`참조 이미지를 찾을 수 없습니다: ${imgData}. 설정에서 다시 추가해주세요.`);
              }
            } catch (err) {
              logError('API', 'File read failed', { path: imgData, error: String(err) });
              imageWarnings.push(`파일 읽기 실패: ${imgData}`);
            }
            continue;
          }

          // 3. 순수 base64만 있는 경우 (폴백)
          logWarn('API', 'Unknown format, trying as base64');
          imageContents.push({ inlineData: { mimeType: "image/png", data: imgData } });
        }

        if (imageContents.length > 0) {
          logInfo('API', 'Sending images to Gemini', { count: imageContents.length });
          contents = [
            ...imageContents,
            { text: `Using these reference images for style and character consistency, generate: ${fullPrompt}` }
          ];
        } else {
          // 참조 이미지가 제공되었지만 모두 로드 실패한 경우 - 경고만 표시하고 계속 진행
          const providedCount = options.referenceImages?.length || 0;
          logWarn('API', 'All reference images failed to load, continuing without references', {
            providedCount,
            message: '참조 이미지 로드 실패. 참조 없이 이미지를 생성합니다.'
          });
          imageWarnings.push(`${providedCount}개의 참조 이미지가 모두 로드 실패했습니다. 참조 없이 이미지를 생성합니다.`);
          // 참조 이미지 없이 텍스트 프롬프트만으로 진행
          contents = fullPrompt;
        }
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

      const seed = options.seed;  // 배치 일관성을 위한 시드값

      // 모델 필수 검증 (폴백 없음)
      const modelId = options.model;
      if (!modelId) {
        logError('API', 'Image model not specified');
        return { success: false, error: '이미지 생성 모델이 지정되지 않았습니다. 설정에서 모델을 선택해주세요.' };
      }

      // 새로운 이미지 생성 모델 (gemini-2.5-flash-image, gemini-3-pro-image-preview)은
      // aspectRatio와 imageSize를 지원함
      // Reference: https://ai.google.dev/gemini-api/docs/image-generation
      const MODELS_WITH_IMAGE_CONFIG = ['gemini-2.5-flash-image', 'gemini-3-pro-image-preview'];
      const supportsImageConfig = MODELS_WITH_IMAGE_CONFIG.includes(modelId);

      // imageConfig 구성 (지원 모델에만 적용)
      // aspectRatio: "1:1|2:3|3:2|3:4|4:3|4:5|5:4|9:16|16:9|21:9"
      // imageSize: "1K|2K|4K" (gemini-3-pro-image-preview 전용)
      const imageConfig: Record<string, string> = {};
      if (supportsImageConfig) {
        // 기본 aspectRatio 설정 (16:9 - 영상용)
        imageConfig.aspectRatio = options.aspectRatio || '16:9';

        // imageSize는 gemini-3-pro-image-preview 전용
        if (modelId === 'gemini-3-pro-image-preview' && options.imageSize) {
          imageConfig.imageSize = options.imageSize;
        }
      }

      logDebug('API', 'Image generation config', {
        model: modelId,
        seed,
        supportsImageConfig,
        imageConfig: supportsImageConfig ? imageConfig : 'not supported',
        hasReferenceImages: !!options.referenceImages?.length
      });

      for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
          const response = await client.models.generateContent({
            model: modelId,
            contents,
            config: {
              responseModalities: [Modality.TEXT, Modality.IMAGE],
              ...(seed !== undefined && { seed }),
              // 새 모델(gemini-2.5-flash-image, gemini-3-pro-image-preview)에만 imageConfig 적용
              ...(supportsImageConfig && Object.keys(imageConfig).length > 0 && { imageConfig })
            }
          });

          // 응답 구조 확인
          const candidates = response.candidates;
          if (!candidates || candidates.length === 0) {
            logWarn('API', 'Empty candidates array', { attempt, maxRetries });
            lastError = new Error("API 응답에 candidates가 없습니다. 잠시 후 다시 시도해주세요.");
            if (attempt < maxRetries) {
              await new Promise(resolve => setTimeout(resolve, 2000 * attempt));
              continue;
            }
            throw lastError;
          }

          const parts = candidates[0]?.content?.parts;
          if (!parts || parts.length === 0) {
            logWarn('API', 'Empty parts array', { attempt, maxRetries });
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
              imageData: `data:${mimeType};base64,${imagePart.inlineData.data}`,
              ...(imageWarnings.length > 0 && { warnings: imageWarnings })
            };
          }

          // 이미지가 없으면 텍스트 응답 확인 (거부 메시지일 수 있음)
          const textPart = parts.find(p => p.text);
          if (textPart?.text) {
            logWarn('API', 'Text response instead of image', { attempt, maxRetries, text: textPart.text.substring(0, 100) });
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

        } catch (error: unknown) {
          const errorMsg = error instanceof Error ? error.message : String(error);
          logError('API', 'Image generation error', { attempt, maxRetries, error: errorMsg });
          lastError = error instanceof Error ? error : new Error(errorMsg);

          // 인증 오류나 API 키 오류는 재시도 불필요
          if (errorMsg?.includes('API key') || errorMsg?.includes('authentication') || errorMsg?.includes('401')) {
            return { success: false, error: `API 키 오류: ${errorMsg}` };
          }

          // Rate limit 오류는 지수 백오프로 더 오래 대기
          if (errorMsg?.includes('rate') || errorMsg?.includes('quota') || errorMsg?.includes('429') || errorMsg?.includes('Resource has been exhausted')) {
            if (attempt < maxRetries) {
              // 지수 백오프: 10초, 20초, 40초, 80초 (최대 60초)
              const waitTime = Math.min(10000 * Math.pow(2, attempt - 1), 60000);
              logInfo('API', 'Rate limit detected, waiting', { waitSeconds: waitTime / 1000, attempt, maxRetries });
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

    } catch (error: unknown) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      logError('API', 'Image generation failed', { error: errorMsg });
      return {
        success: false,
        error: errorMsg || 'Unknown error'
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

      // voiceId 유효성 검사 - ElevenLabs voice ID는 20자 이상의 영숫자
      // 이름("Anna Kim" 등)이 잘못 저장된 경우 기본 음성으로 대체
      const DEFAULT_VOICE_ID = 'uyVNoMrnUku1dZyVEXwD'; // 김서연 (여성)
      const isValidVoiceId = /^[a-zA-Z0-9]{15,}$/.test(voiceId);
      const actualVoiceId = isValidVoiceId ? voiceId : DEFAULT_VOICE_ID;

      if (!isValidVoiceId) {
        logWarn('TTS', 'Invalid voiceId detected, using default', {
          invalidId: voiceId,
          usingDefault: DEFAULT_VOICE_ID
        });
      }

      // 한국어 숫자 변환 (TTS 정확도 향상) - 완전한 변환 함수 사용
      const processedText = convertNumbersToKorean(text);

      // ElevenLabs API 호출
      const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${actualVoiceId}`, {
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
            similarity_boost: options?.similarity ?? 0.85,  // 0.75 → 0.85 음성 명확도 향상
            style: options?.style ?? 0.2,                   // 0.0 → 0.2 자연스러운 억양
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

      // 오디오 길이 측정 (FFprobe 사용, 실패 시 추정값 폴백)
      const actualDuration = getAudioDuration(audioBuffer);
      const estimatedDuration = estimateDurationFromSize(audioBuffer.byteLength);

      // 측정값과 추정값 비교 로깅 (디버그용)
      const diff = Math.abs(actualDuration - estimatedDuration);
      if (diff > 0.3) {
        logDebug('TTS', 'Duration difference detected', {
          textLength: processedText.length,
          fileSize: audioBuffer.byteLength,
          measured: actualDuration,
          estimated: estimatedDuration,
          diff: diff.toFixed(2)
        });
      }

      logDebug('TTS', 'Audio generated', {
        textLength: processedText.length,
        duration: actualDuration,
        fileSize: audioBuffer.byteLength
      });

      return {
        success: true,
        audioData: audioBuffer,
        duration: actualDuration  // FFprobe 측정값 사용
      };

    } catch (error: unknown) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      logError('API', 'TTS generation failed', { error: errorMsg });
      return {
        success: false,
        error: errorMsg || 'Unknown error'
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
      const voices = data.voices.map((v: ElevenLabsVoiceRaw) => ({
        voice_id: v.voice_id,
        name: v.name,
        preview_url: v.preview_url
      }));

      return { success: true, voices };

    } catch (error: unknown) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      logError('API', 'Get voices failed', { error: errorMsg });
      return { success: false, error: errorMsg || 'Unknown error' };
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
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : '연결 실패';
      return { success: false, message: msg };
    }
  });

  /**
   * API 키 검증
   */
  ipcMain.handle('validate-api-key', async (_, type: 'gemini' | 'elevenlabs', apiKey: string): Promise<boolean> => {
    // 키 정제: 앞뒤 공백 제거
    const cleanKey = (apiKey || '').trim();

    logInfo('API', `Validating ${type} API key`, {
      keyLength: cleanKey.length,
      keyPrefix: cleanKey.substring(0, 10),
      keySuffix: cleanKey.substring(cleanKey.length - 5),
      // 전체 키 확인 (디버그용 - 나중에 제거)
      fullKey: cleanKey
    });

    if (!cleanKey) {
      logWarn('API', 'Empty API key provided');
      return false;
    }

    try {
      if (type === 'gemini') {
        // REST API로 직접 검증 (SDK 대신 - Electron 환경 호환성)
        const url = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent';

        logDebug('API', 'Sending Gemini validation request', { url, keyUsed: cleanKey });

        const response = await fetch(`${url}?key=${encodeURIComponent(cleanKey)}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            contents: [{
              parts: [{ text: 'test' }]
            }]
          })
        });

        const responseText = await response.text();
        logDebug('API', 'Gemini validation response', {
          status: response.status,
          ok: response.ok,
          responsePreview: responseText.substring(0, 200)
        });

        if (response.ok) {
          logInfo('API', 'Gemini API key is valid');
          return true;
        } else {
          // 상세 오류 분석
          try {
            const errorData = JSON.parse(responseText);
            const errorMessage = errorData?.error?.message || 'Unknown error';
            logError('API', 'Gemini API validation failed', {
              status: response.status,
              errorMessage,
              fullError: errorData
            });
          } catch {
            logError('API', 'Gemini API validation failed (non-JSON response)', {
              status: response.status,
              response: responseText.substring(0, 500)
            });
          }
          return false;
        }
      } else {
        const response = await fetch('https://api.elevenlabs.io/v1/user', {
          headers: { 'xi-api-key': apiKey }
        });
        logInfo('API', `ElevenLabs validation result: ${response.ok}`, { status: response.status });
        return response.ok;
      }
    } catch (error) {
      logError('API', 'API key validation failed with exception', {
        type,
        error: error instanceof Error ? error.message : error,
        stack: error instanceof Error ? error.stack : undefined
      });
      return false;
    }
  });

  /**
   * 스타일 파싱 (Phase 7: 스마트 스타일 입력)
   * 자연어 또는 이미지를 분석하여 구조화된 스타일로 변환
   */
  ipcMain.handle('parse-style', async (
    _,
    request: {
      type: 'text' | 'image';
      content: string;
      imageData?: string;
    }
  ): Promise<{
    success: boolean;
    result?: {
      name: string;
      globalStyle: { base: string | null; additionalPrompt: string };
      characterStyle: { base: string; additionalPrompt: string };
      constraints: { noText: boolean; singleCut: boolean; fullFrame: boolean };
      confidence: number;
      reasoning: string;
    };
    error?: string;
  }> => {
    try {
      const apiKey = store.get('geminiApiKey') as string;
      if (!apiKey) {
        return { success: false, error: 'Gemini API key not configured' };
      }

      const client = new GoogleGenAI({ apiKey });
      logInfo('API', 'Parsing style', { type: request.type });

      let prompt: string;
      let parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }>;

      if (request.type === 'text') {
        // 자연어 파싱 프롬프트
        prompt = buildTextParserPrompt(request.content);
        parts = [{ text: prompt }];
      } else {
        // 이미지 분석 프롬프트
        prompt = buildVisionParserPrompt(request.content);

        if (!request.imageData) {
          return { success: false, error: 'Image data is required for image parsing' };
        }

        // Base64 데이터에서 헤더 제거
        const base64Data = request.imageData.replace(/^data:image\/\w+;base64,/, '');

        parts = [
          { text: prompt },
          {
            inlineData: {
              mimeType: 'image/jpeg',
              data: base64Data
            }
          }
        ];
      }

      const response = await client.models.generateContent({
        model: request.type === 'image' ? 'gemini-2.5-flash' : 'gemini-2.5-flash',
        contents: [{ role: 'user', parts }]
      });

      const responseText = response.text || '';
      logDebug('API', 'Style parsing response', { responseText: responseText.slice(0, 500) });

      // JSON 추출 및 파싱
      const parsed = extractStyleJson(responseText);
      if (!parsed) {
        return { success: false, error: 'Failed to parse style from response' };
      }

      // 결과 정규화
      const result = normalizeStyleResult(parsed);

      logInfo('API', 'Style parsed successfully', {
        name: result.name,
        globalBase: result.globalStyle.base,
        characterBase: result.characterStyle.base,
        confidence: result.confidence
      });

      return { success: true, result };

    } catch (error: unknown) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      logError('API', 'Style parsing failed', { error: errorMsg });
      return { success: false, error: errorMsg || 'Unknown error' };
    }
  });

  /**
   * visualPrompt 재생성 (자막 기반)
   * 자막이 수정되었을 때 해당 내용을 반영하여 새로운 visualPrompt 생성
   */
  ipcMain.handle('regenerate-visual-prompt', async (
    _,
    request: {
      subtitles: string[];  // 자막 텍스트 배열
      currentPrompt?: string;  // 현재 visualPrompt (참고용)
      globalContext?: string;  // 전역 컨텍스트 (스토리 배경)
      sceneIndex?: number;  // 씬 번호 (순서 참고)
    }
  ): Promise<{ success: boolean; visualPrompt?: string; error?: string }> => {
    try {
      const apiKey = store.get('geminiApiKey') as string;
      if (!apiKey) {
        return { success: false, error: 'Gemini API key not configured' };
      }

      if (!request.subtitles || request.subtitles.length === 0) {
        return { success: false, error: '자막이 없습니다.' };
      }

      const client = getGeminiClient(apiKey);
      logInfo('API', 'Regenerating visualPrompt from subtitles', {
        subtitleCount: request.subtitles.length,
        hasCurrentPrompt: !!request.currentPrompt,
        hasGlobalContext: !!request.globalContext
      });

      const subtitleText = request.subtitles.join('\n');
      const contextInfo = request.globalContext
        ? `\n\n전체 스토리 컨텍스트: ${request.globalContext}`
        : '';
      const currentPromptInfo = request.currentPrompt
        ? `\n\n현재 visualPrompt (참고용): ${request.currentPrompt}`
        : '';

      const prompt = `당신은 영상 제작을 위한 시각 프롬프트 생성 전문가입니다.

다음 자막 내용을 기반으로 이 씬의 시각적 묘사(visualPrompt)를 생성해주세요.
${contextInfo}
${currentPromptInfo}

## 자막 내용
${subtitleText}

## 규칙
1. 영어로 작성
2. "full 16:9 edge-to-edge background" 형식 사용
3. 자막 내용을 시각적으로 표현할 수 있는 장면 묘사
4. 구체적인 배경, 인물 배치, 조명, 분위기 포함
5. 100-200 단어 이내로 간결하게
6. 텍스트나 자막 자체를 이미지에 포함하지 않음

## 출력
visualPrompt만 출력하세요. 다른 설명이나 마크다운 없이 순수 프롬프트 텍스트만.`;

      const response = await client.models.generateContent({
        model: 'gemini-2.0-flash',
        contents: prompt
      });

      const candidates = response.candidates;
      if (!candidates || candidates.length === 0) {
        return { success: false, error: 'API 응답이 없습니다.' };
      }

      const textPart = candidates[0]?.content?.parts?.find(p => p.text);
      if (!textPart?.text) {
        return { success: false, error: 'visualPrompt 생성 실패' };
      }

      const visualPrompt = textPart.text.trim();
      logInfo('API', 'visualPrompt regenerated successfully', {
        length: visualPrompt.length,
        preview: visualPrompt.substring(0, 100)
      });

      return { success: true, visualPrompt };

    } catch (error: unknown) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      logError('API', 'visualPrompt regeneration failed', { error: errorMsg });
      return { success: false, error: errorMsg || 'Unknown error' };
    }
  });

  // ==================== 음성 인식 (STT) ====================

  /**
   * 오디오 파일 음성 인식 (ElevenLabs Scribe v2)
   *
   * 오디오 파일을 업로드하여 텍스트와 단어별 타임스탬프를 추출
   */
  ipcMain.handle('transcribe-audio', async (
    _,
    audioPath: string,
    options?: {
      languageCode?: string;
      timestampGranularity?: 'word' | 'character';
      numSpeakers?: number;
      tagAudioEvents?: boolean;
    }
  ): Promise<{
    success: boolean;
    text?: string;
    words?: Array<{
      text: string;
      start: number;
      end: number;
      type: 'word' | 'punctuation' | 'spacing';
      speakerId?: string;
      confidence?: number;
    }>;
    languageCode?: string;
    totalDuration?: number;
    error?: string;
  }> => {
    try {
      const apiKey = store.get('elevenLabsApiKey') as string;
      if (!apiKey) {
        return { success: false, error: 'ElevenLabs API key not configured' };
      }

      // 파일 존재 확인
      if (!fs.existsSync(audioPath)) {
        return { success: false, error: `파일을 찾을 수 없습니다: ${audioPath}` };
      }

      // 파일 크기 확인 (500MB 제한)
      const fileSize = getFileSize(audioPath);
      const MAX_FILE_SIZE = 500 * 1024 * 1024;
      if (fileSize > MAX_FILE_SIZE) {
        return {
          success: false,
          error: `파일 크기가 너무 큽니다: ${formatFileSize(fileSize)} (최대 500MB)`
        };
      }

      logInfo('STT', 'Starting transcription', {
        file: path.basename(audioPath),
        size: formatFileSize(fileSize),
        languageCode: options?.languageCode || 'auto'
      });

      // multipart/form-data 구성
      const boundary = generateBoundary();
      const fields: Record<string, string> = {
        model_id: 'scribe_v1',
        timestamps_granularity: options?.timestampGranularity || 'word'
      };

      // 선택적 필드 추가
      if (options?.languageCode && options.languageCode !== 'auto') {
        fields.language_code = options.languageCode;
      }
      if (options?.numSpeakers && options.numSpeakers > 0) {
        fields.num_speakers = String(options.numSpeakers);
      }
      if (options?.tagAudioEvents) {
        fields.tag_audio_events = 'true';
      }

      const body = createMultipartBody(audioPath, 'file', boundary, fields);

      logDebug('STT', 'Sending request', {
        bodySize: formatFileSize(body.length),
        fields: Object.keys(fields)
      });

      // ElevenLabs Scribe API 호출
      const response = await fetch('https://api.elevenlabs.io/v1/speech-to-text', {
        method: 'POST',
        headers: {
          'xi-api-key': apiKey,
          'Content-Type': `multipart/form-data; boundary=${boundary}`
        },
        body
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        const detail = (errorData as { detail?: { message?: string } }).detail?.message
          || (errorData as { detail?: string }).detail
          || response.statusText;
        logError('STT', 'API error', { status: response.status, detail });
        return { success: false, error: `음성 인식 실패: ${detail}` };
      }

      const data = await response.json() as {
        text?: string;
        words?: Array<{
          text: string;
          start: number;
          end: number;
          type: 'word' | 'punctuation' | 'spacing';
          speaker_id?: string;
          confidence?: number;
        }>;
        language_code?: string;
      };

      // 단어 타임스탬프 정리
      const words = data.words?.map(w => ({
        text: w.text,
        start: w.start,
        end: w.end,
        type: w.type,
        speakerId: w.speaker_id,
        confidence: w.confidence
      })) || [];

      // 총 길이 계산 (마지막 단어의 end 시간)
      const totalDuration = words.length > 0
        ? words[words.length - 1].end
        : 0;

      logInfo('STT', 'Transcription complete', {
        wordCount: words.length,
        duration: totalDuration.toFixed(2),
        language: data.language_code
      });

      return {
        success: true,
        text: data.text,
        words,
        languageCode: data.language_code,
        totalDuration
      };

    } catch (error: unknown) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      logError('STT', 'Transcription failed', { error: errorMsg });
      return { success: false, error: errorMsg || 'Unknown error' };
    }
  });

  /**
   * 업로드된 오디오 파일 저장
   *
   * 사용자가 선택한 오디오 파일을 프로젝트 폴더에 저장
   * - 버퍼 데이터를 받아서 저장 (renderer에서 File 객체 처리)
   */
  ipcMain.handle('save-uploaded-audio', async (
    _,
    bufferData: number[],
    fileName: string,
    projectId?: string
  ): Promise<{ success: boolean; savedPath?: string; duration?: number; error?: string }> => {
    try {
      // 버퍼 데이터 검증
      if (!bufferData || bufferData.length === 0) {
        return { success: false, error: '파일 데이터가 없습니다' };
      }

      // 저장 경로 결정
      let destDir: string;
      if (projectId && projectId !== 'temp') {
        const projectService = new ProjectService();
        const projectPath = projectService.getProjectPath(projectId);
        destDir = path.join(projectPath, 'audio');
      } else {
        // 프로젝트 ID가 없으면 임시 폴더 사용
        destDir = path.join(app.getPath('temp'), 'ganasu-studio', 'audio');
      }

      // 디렉토리 생성
      if (!fs.existsSync(destDir)) {
        fs.mkdirSync(destDir, { recursive: true });
      }

      // 파일명: uploaded_audio_timestamp.확장자
      const ext = path.extname(fileName) || '.mp3';
      const destFilename = `uploaded_audio_${Date.now()}${ext}`;
      const destPath = path.join(destDir, destFilename);

      // 버퍼 데이터를 파일로 저장
      const buffer = Buffer.from(bufferData);
      fs.writeFileSync(destPath, buffer);

      // 오디오 길이 추출 시도
      let duration: number | undefined;
      try {
        duration = getAudioDurationFromFile(destPath);
        if (!duration || duration <= 0) {
          duration = estimateDurationFromSize(buffer.length);
        }
      } catch {
        // 길이 추출 실패 시 크기 기반 추정
        duration = estimateDurationFromSize(buffer.length);
      }

      logInfo('STT', 'Audio file saved', {
        originalName: fileName,
        dest: destPath,
        size: formatFileSize(buffer.length),
        duration: duration?.toFixed(2),
        projectId: projectId || 'temp'
      });

      return { success: true, savedPath: destPath, duration };

    } catch (error: unknown) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      logError('STT', 'Failed to save audio file', { error: errorMsg });
      return { success: false, error: errorMsg || 'Unknown error' };
    }
  });
}

// ==================== 스타일 파싱 헬퍼 함수 ====================

/**
 * 자연어 스타일 파싱 프롬프트 생성
 */
function buildTextParserPrompt(userInput: string): string {
  return `당신은 이미지 생성 스타일 분석 전문가입니다.
사용자의 스타일 설명을 분석하여 구조화된 JSON으로 변환하세요.

## 사용 가능한 전체 스타일 (화풍)
- cinematic: 시네마틱 (영화 같은 시네마틱 스타일)
- ghibli: 지브리 (스튜디오 지브리 애니메이션)
- pixar: 픽사 (픽사 3D 애니메이션)
- watercolor: 수채화 (수채화 스타일)
- minimal: 미니멀 (미니멀 플랫 디자인)
- webtoon: 웹툰 (한국 웹툰 스타일)
- retro: 레트로 (레트로/픽셀아트)
- realistic: 실사 (실사/포토리얼리스틱)

## 사용 가능한 캐릭터 스타일
- stickman: 스틱맨 (하얀 스틱맨)
- paperbag: 페이퍼백 (종이봉투 머리 스틱맨)
- cat: 고양이 (폴리곤 고양이)
- tiger: 백호 (王 마크 백호)
- fox: 여우가면 (여우가면 소녀)
- none: 없음 (캐릭터 참조 없음)

---

## 입력
"${userInput}"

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
5. JSON만 출력하세요. 다른 텍스트는 포함하지 마세요.`;
}

/**
 * 이미지 분석 스타일 파싱 프롬프트 생성
 */
function buildVisionParserPrompt(description: string): string {
  const userDesc = description || '이 이미지의 스타일을 분석해주세요';
  return `이 이미지의 시각적 스타일을 분석하세요.

사용자 설명: "${userDesc}"

## 분석 항목
1. 화풍/아트 스타일 (애니메이션, 실사, 수채화, 3D 렌더링 등)
2. 색감 (밝음, 어두움, 따뜻함, 차가움, 채도)
3. 조명 (자연광, 인공광, 드라마틱, 소프트)
4. 캐릭터 스타일 (있다면)
5. 분위기/무드

## 사용 가능한 전체 스타일 (화풍)
- cinematic: 시네마틱
- ghibli: 지브리
- pixar: 픽사
- watercolor: 수채화
- minimal: 미니멀
- webtoon: 웹툰
- retro: 레트로
- realistic: 실사

## 사용 가능한 캐릭터 스타일
- stickman, paperbag, cat, tiger, fox, none

## 출력 형식 (JSON)
\`\`\`json
{
  "name": "스타일 이름 (한글, 2-6글자)",
  "globalStyle": {
    "base": "프리셋 ID 또는 null",
    "additionalPrompt": "이미지 분석 기반 상세 프롬프트 (영어)"
  },
  "characterStyle": {
    "base": "프리셋 ID 또는 'none'",
    "additionalPrompt": "캐릭터 특징 (영어)"
  },
  "constraints": {
    "noText": true,
    "singleCut": true,
    "fullFrame": true
  },
  "confidence": 0.0-1.0,
  "reasoning": "이미지 분석 요약 (한글, 1-2문장)"
}
\`\`\`

JSON만 출력하세요.`;
}

// ==================== 고정 모드 분석 ====================

/**
 * 고정 모드 분석 처리 (1문장 = 1씬 = 1이미지)
 */
async function handleFixedModeAnalysis(
  script: string,
  options: ScriptAnalysisOptions,
  store: Store,
  projectId?: string
): Promise<ScriptAnalysisResult> {
  const apiKey = store.get('geminiApiKey') as string;
  if (!apiKey) {
    return { success: false, error: 'Gemini API key not configured' };
  }

  const client = getGeminiClient(apiKey);
  const { stylePrompt = '' } = options;

  // 1. 문장 분할
  const sentences = splitScriptToSentences(script);
  if (sentences.length === 0) {
    return { success: false, error: '분할할 문장이 없습니다.' };
  }

  logInfo('API', 'Fixed mode: sentences split', { count: sentences.length });

  // 2. 배치로 visualPrompt 생성 (Gemini 호출 최적화)
  const BATCH_SIZE = 10;  // 한 번에 처리할 문장 수
  const allScenes: Array<{
    texts: string[];
    visualPrompt: string;
    motionType: string;
    transitionType: string;
  }> = [];

  // 모션/트랜지션 풀
  const motionPool = ['zoomIn', 'zoomOut', 'panLeft', 'panRight', 'zoomInSlow', 'zoomOutSlow', 'kenBurnsLeftUp', 'kenBurnsRightDown'];
  const transitionPool = ['cut', 'fade', 'crossfade'];

  for (let i = 0; i < sentences.length; i += BATCH_SIZE) {
    const batch = sentences.slice(i, i + BATCH_SIZE);
    const batchPrompts = await generateVisualPromptsForBatch(client, batch, stylePrompt, i);

    batch.forEach((sentence, idx) => {
      const globalIdx = i + idx;
      const isFirst = globalIdx === 0;
      const isLast = globalIdx === sentences.length - 1;

      allScenes.push({
        texts: [sentence],  // 고정 모드: 항상 1개 자막
        visualPrompt: batchPrompts[idx] || sentence,
        motionType: isFirst ? 'zoomInSlow' : isLast ? 'zoomOutSlow' : motionPool[globalIdx % motionPool.length],
        transitionType: transitionPool[globalIdx % transitionPool.length]
      });
    });

    // Rate limit 방지
    if (i + BATCH_SIZE < sentences.length) {
      await new Promise(resolve => setTimeout(resolve, 500));
    }
  }

  // 전체 컨텍스트 생성
  const globalContext = await generateGlobalContext(client, script.substring(0, 2000), stylePrompt);

  const result: ScriptAnalysisResult = {
    success: true,
    scenes: allScenes,
    globalContext: globalContext || '',
    mainCharacters: [],
    totalTextLength: sentences.join('').length
  };

  // 프로젝트에 저장
  if (projectId) {
    const projectService = new ProjectService();
    const analysisResult: ProjectScriptAnalysisResult = {
      timestamp: new Date().toISOString(),
      input: {
        script,
        scriptMode: options.scriptMode || 'preserve',
        targetSceneCount: options.targetSceneCount || 0,
        targetDuration: options.targetDuration || 0,
        subtitlesPerScene: '1'  // 고정 모드
      },
      output: {
        sceneCount: allScenes.length,
        totalChars: sentences.join('').length,
        globalContext: globalContext || '',
        mainCharacters: []
      },
      scenes: allScenes.map((scene, idx) => ({
        index: idx + 1,
        textCount: 1,
        totalChars: scene.texts[0].length,
        avgCharsPerText: scene.texts[0].length,
        texts: [{ index: 1, chars: scene.texts[0].length, text: scene.texts[0] }],
        visualPrompt: scene.visualPrompt,
        motionType: scene.motionType,
        transitionType: scene.transitionType
      })),
      rawResponse: JSON.stringify(result)
    };
    projectService.saveScriptAnalysis(projectId, analysisResult);
  }

  logInfo('API', 'Fixed mode analysis completed', { sceneCount: allScenes.length });

  return result;
}

/**
 * 대본을 문장 단위로 분할 (한국어/영어 지원)
 */
function splitScriptToSentences(script: string): string[] {
  if (!script || !script.trim()) return [];

  // 줄바꿈 정규화
  let normalized = script
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  // 문장 종결 패턴 (한국어/영어/중국어/일본어)
  const sentenceEndPattern = /([.!?。！？]+)\s+|(\n\s*\n)/g;

  const rawSentences: string[] = [];
  let lastIndex = 0;

  normalized.replace(sentenceEndPattern, (match, punct, _newlines, offset) => {
    const sentence = normalized.slice(lastIndex, offset + (punct ? punct.length : 0)).trim();
    if (sentence) rawSentences.push(sentence);
    lastIndex = offset + match.length;
    return match;
  });

  // 마지막 문장
  const remaining = normalized.slice(lastIndex).trim();
  if (remaining) rawSentences.push(remaining);

  // 짧은 문장 병합 (15자 미만)
  const MIN_LENGTH = 15;
  const merged: string[] = [];
  let buffer = '';

  for (let i = 0; i < rawSentences.length; i++) {
    const s = rawSentences[i];
    if (buffer) {
      buffer = buffer + ' ' + s;
      if (buffer.length >= MIN_LENGTH) {
        merged.push(buffer);
        buffer = '';
      }
    } else if (s.length < MIN_LENGTH && i < rawSentences.length - 1) {
      buffer = s;
    } else {
      merged.push(s);
    }
  }
  if (buffer) {
    if (merged.length > 0) {
      merged[merged.length - 1] += ' ' + buffer;
    } else {
      merged.push(buffer);
    }
  }

  // 긴 문장 분할 (80자 초과)
  const MAX_LENGTH = 80;
  const result: string[] = [];

  for (const sentence of merged) {
    if (sentence.length <= MAX_LENGTH) {
      result.push(sentence);
    } else {
      // 쉼표나 접속사에서 분할
      const parts = sentence.split(/[,，、]\s*|(?:\s+(?:그리고|그러나|하지만|또한|그래서|and|but|or|so)\s+)/gi);
      for (const part of parts) {
        const trimmed = part.trim();
        if (trimmed) result.push(trimmed);
      }
    }
  }

  return result.filter(s => s.length > 0);
}

/**
 * 배치 문장에 대한 visualPrompt 생성
 */
async function generateVisualPromptsForBatch(
  client: GoogleGenAI,
  sentences: string[],
  stylePrompt: string,
  startIndex: number
): Promise<string[]> {
  try {
    const sentenceList = sentences.map((s, i) => `${startIndex + i + 1}. "${s}"`).join('\n');

    const prompt = `당신은 영상 제작 감독입니다. 각 문장에 대해 시각적 장면 묘사(visualPrompt)를 생성하세요.

[스타일]
${stylePrompt || '일반적인 애니메이션 스타일'}

[문장 목록]
${sentenceList}

[규칙]
1. 각 문장에 대해 영어로 visualPrompt 작성
2. "full 16:9 edge-to-edge background" 형식 사용
3. 문장 내용을 시각적으로 표현
4. 50-100 단어로 간결하게

[출력 형식]
JSON 배열로만 응답:
["prompt1", "prompt2", ...]`;

    const response = await client.models.generateContent({
      model: 'gemini-2.0-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: { type: Type.STRING }
        }
      }
    });

    const text = response.text?.trim() || '[]';
    const prompts = JSON.parse(text.replace(/```json\n?|\n?```/g, ''));

    // 길이 맞추기
    while (prompts.length < sentences.length) {
      prompts.push(sentences[prompts.length] || 'Scene illustration');
    }

    return prompts;
  } catch (error) {
    logError('API', 'Batch visualPrompt generation failed', { error: String(error) });
    // 폴백: 문장 자체를 프롬프트로 사용
    return sentences.map(s => `Illustration depicting: ${s}`);
  }
}

/**
 * 전체 컨텍스트 생성
 */
async function generateGlobalContext(
  client: GoogleGenAI,
  scriptPreview: string,
  stylePrompt: string
): Promise<string> {
  try {
    const response = await client.models.generateContent({
      model: 'gemini-2.0-flash',
      contents: `Summarize this script's theme, setting, and mood in 2-3 English sentences for consistent image generation:

Style: ${stylePrompt || 'general animation'}

Script preview:
${scriptPreview}

Output only the summary, no other text.`
    });

    return response.text?.trim() || '';
  } catch {
    return '';
  }
}

/**
 * Gemini 응답에서 JSON 추출
 */
function extractStyleJson(response: string): Record<string, unknown> | null {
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
    logError('API', 'Failed to extract JSON from style response', { error: String(e) });
    return null;
  }
}

/**
 * 스타일 결과 정규화
 */
function normalizeStyleResult(raw: Record<string, unknown>): {
  name: string;
  globalStyle: { base: string | null; additionalPrompt: string };
  characterStyle: { base: string; additionalPrompt: string };
  constraints: { noText: boolean; singleCut: boolean; fullFrame: boolean };
  confidence: number;
  reasoning: string;
} {
  const globalPresets = ['cinematic', 'ghibli', 'pixar', 'watercolor', 'minimal', 'webtoon', 'retro', 'realistic'];
  const characterPresets = ['stickman', 'paperbag', 'cat', 'tiger', 'fox', 'none'];

  const rawGlobal = raw.globalStyle as Record<string, unknown> | undefined;
  const rawCharacter = raw.characterStyle as Record<string, unknown> | undefined;
  const rawConstraints = raw.constraints as Record<string, unknown> | undefined;

  const globalBase = rawGlobal?.base as string | null;
  const characterBase = rawCharacter?.base as string | null;

  return {
    name: (raw.name as string) || '커스텀 스타일',
    globalStyle: {
      base: globalBase && globalPresets.includes(globalBase) ? globalBase : null,
      additionalPrompt: (rawGlobal?.additionalPrompt as string) || ''
    },
    characterStyle: {
      base: characterBase && characterPresets.includes(characterBase) ? characterBase : 'none',
      additionalPrompt: (rawCharacter?.additionalPrompt as string) || ''
    },
    constraints: {
      noText: rawConstraints?.noText !== false,
      singleCut: rawConstraints?.singleCut !== false,
      fullFrame: rawConstraints?.fullFrame !== false
    },
    confidence: Math.max(0, Math.min(1, (raw.confidence as number) || 0)),
    reasoning: (raw.reasoning as string) || ''
  };
}
