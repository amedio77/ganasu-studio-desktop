/**
 * 참조 이미지 디버그 유틸리티
 *
 * 전체 흐름 추적:
 * 1. UI에서 이미지 선택/활성화 상태
 * 2. SettingsContext의 imageGeneration 상태
 * 3. buildPromptForScene 반환 값
 * 4. generateImage API 호출 파라미터
 * 5. API 응답
 */

import { ImageGenerationSettings, ReferenceImage } from '../types/settings';

// 전역 디버그 로그 저장소
interface DebugLogEntry {
  timestamp: string;
  stage: string;
  data: any;
}

const DEBUG_LOGS: DebugLogEntry[] = [];
const MAX_LOGS = 100;

// 콘솔 스타일
const STYLES = {
  header: 'background: #6366f1; color: white; padding: 4px 8px; border-radius: 4px; font-weight: bold;',
  success: 'background: #22c55e; color: white; padding: 2px 6px; border-radius: 3px;',
  warning: 'background: #f59e0b; color: white; padding: 2px 6px; border-radius: 3px;',
  error: 'background: #ef4444; color: white; padding: 2px 6px; border-radius: 3px;',
  info: 'background: #3b82f6; color: white; padding: 2px 6px; border-radius: 3px;',
  data: 'color: #8b5cf6; font-weight: bold;',
};

function addLog(stage: string, data: any) {
  const entry: DebugLogEntry = {
    timestamp: new Date().toISOString(),
    stage,
    data,
  };
  DEBUG_LOGS.push(entry);
  if (DEBUG_LOGS.length > MAX_LOGS) {
    DEBUG_LOGS.shift();
  }
}

/**
 * 1단계: SettingsContext의 imageGeneration 상태 디버그
 */
export function debugImageGenerationState(imageGeneration: ImageGenerationSettings) {
  console.group('%c🔍 [1단계] ImageGeneration 상태', STYLES.header);

  const refs = imageGeneration.referenceImages;

  // 각 카테고리별 상태
  const categories = [
    { name: 'characters', items: refs.characters },
    { name: 'backgrounds', items: refs.backgrounds },
    { name: 'styles', items: refs.styles },
    { name: 'objects', items: refs.objects },
  ];

  let totalCount = 0;
  let enabledCount = 0;

  categories.forEach(cat => {
    const enabled = cat.items.filter(i => i.enabled !== false);
    totalCount += cat.items.length;
    enabledCount += enabled.length;

    if (cat.items.length > 0) {
      console.log(
        `%c${cat.name}%c: ${cat.items.length}개 (활성: ${enabled.length}개)`,
        STYLES.data, ''
      );
      cat.items.forEach((item, idx) => {
        const status = item.enabled !== false ? '✅' : '❌';
        const hasData = item.imageData ? '📷' : '⚠️없음';
        console.log(`  ${status} [${idx}] ${item.name} - ${hasData} (strength: ${item.strength})`);
        if (item.imageData) {
          console.log(`      imageData: ${item.imageData.substring(0, 50)}...`);
        }
      });
    }
  });

  console.log(`%c전역 강도: ${refs.globalStrength}`, STYLES.info);
  console.log(`%c총 ${totalCount}개 이미지, ${enabledCount}개 활성화`,
    enabledCount > 0 ? STYLES.success : STYLES.warning
  );

  addLog('imageGenerationState', {
    totalCount,
    enabledCount,
    globalStrength: refs.globalStrength,
    categories: categories.map(c => ({
      name: c.name,
      total: c.items.length,
      enabled: c.items.filter(i => i.enabled !== false).length,
    })),
  });

  console.groupEnd();

  return { totalCount, enabledCount };
}

/**
 * 2단계: buildPromptForScene 결과 디버그
 */
export function debugBuildPromptResult(result: { prompt: string; images: string[] }) {
  console.group('%c🔧 [2단계] buildPromptForScene 결과', STYLES.header);

  console.log('%c프롬프트:', STYLES.info);
  console.log(result.prompt.substring(0, 500) + (result.prompt.length > 500 ? '...' : ''));

  console.log(`%c참조 이미지 배열: ${result.images.length}개`,
    result.images.length > 0 ? STYLES.success : STYLES.warning
  );

  result.images.forEach((img, idx) => {
    const preview = img.substring(0, 80);
    const isBase64 = img.startsWith('data:image');
    const isPath = img.startsWith('/') || img.includes('\\');
    console.log(`  [${idx}] ${isBase64 ? '📷 Base64' : isPath ? '📁 Path' : '❓ Unknown'}: ${preview}...`);
  });

  addLog('buildPromptResult', {
    promptLength: result.prompt.length,
    imageCount: result.images.length,
    imagePreviews: result.images.map(img => img.substring(0, 50)),
  });

  console.groupEnd();

  return result.images.length;
}

/**
 * 3단계: generateImage API 호출 파라미터 디버그
 */
export function debugGenerateImageCall(prompt: string, options: any) {
  console.group('%c📤 [3단계] generateImage API 호출', STYLES.header);

  console.log('%c프롬프트:', STYLES.info);
  console.log(prompt.substring(0, 300) + (prompt.length > 300 ? '...' : ''));

  console.log('%c옵션:', STYLES.info);
  console.log('  style:', options.style || '(없음)');
  console.log('  referenceImages:', options.referenceImages ? `${options.referenceImages.length}개` : '❌ undefined');

  if (options.referenceImages && options.referenceImages.length > 0) {
    console.log('%c참조 이미지 상세:', STYLES.success);
    options.referenceImages.forEach((img: string, idx: number) => {
      const isBase64 = img.startsWith('data:image');
      const size = img.length;
      console.log(`  [${idx}] ${isBase64 ? '✅ Base64' : '❓ Other'} - ${size} bytes`);
    });
  } else {
    console.log('%c⚠️ 참조 이미지가 전달되지 않음!', STYLES.error);
  }

  addLog('generateImageCall', {
    promptLength: prompt.length,
    hasReferenceImages: !!options.referenceImages,
    referenceImageCount: options.referenceImages?.length || 0,
  });

  console.groupEnd();
}

/**
 * 4단계: API 응답 디버그
 */
export function debugGenerateImageResponse(result: { success: boolean; imageData?: string; error?: string }) {
  console.group('%c📥 [4단계] generateImage 응답', STYLES.header);

  if (result.success) {
    console.log('%c성공!', STYLES.success);
    console.log('imageData:', result.imageData?.substring(0, 50) + '...');
  } else {
    console.log('%c실패!', STYLES.error);
    console.log('error:', result.error);
  }

  addLog('generateImageResponse', {
    success: result.success,
    hasImageData: !!result.imageData,
    error: result.error,
  });

  console.groupEnd();
}

/**
 * 전체 흐름 요약 출력
 */
export function printDebugSummary() {
  console.group('%c📊 [요약] 참조 이미지 흐름 디버그', STYLES.header);

  const lastLogs = DEBUG_LOGS.slice(-10);

  lastLogs.forEach(log => {
    console.log(`[${log.stage}]`, log.data);
  });

  console.groupEnd();
}

/**
 * 디버그 로그 내보내기 (파일 저장용)
 */
export function exportDebugLogs(): string {
  return JSON.stringify(DEBUG_LOGS, null, 2);
}

/**
 * 디버그 로그 초기화
 */
export function clearDebugLogs() {
  DEBUG_LOGS.length = 0;
  console.log('%c디버그 로그 초기화됨', STYLES.info);
}

// 전역 디버그 함수 등록 (개발자 도구에서 사용)
if (typeof window !== 'undefined') {
  (window as any).__debugRefImages = {
    printSummary: printDebugSummary,
    exportLogs: exportDebugLogs,
    clearLogs: clearDebugLogs,
    getLogs: () => DEBUG_LOGS,
  };
  console.log('%c🔧 디버그 함수 등록됨: window.__debugRefImages', STYLES.info);
}
