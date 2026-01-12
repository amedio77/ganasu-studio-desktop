/**
 * 프롬프트 빌더 유틸리티
 *
 * 새로운 설정 시스템을 사용하여 이미지 생성 프롬프트를 조합합니다.
 * - 프롬프트 모듈 시스템
 * - 참조 이미지 통합
 * - AI 향상 옵션
 */

import {
  ImageGenerationSettings,
  PromptModule,
  ReferenceImage
} from '../types/settings';

// 기존 StyleConfig 타입 (하위 호환성)
import { StyleConfig as LegacyStyleConfig } from '../types';

/**
 * 활성화된 프롬프트 모듈들을 순서대로 조합
 */
export const buildModulePrompts = (modules: PromptModule[]): string => {
  const enabledModules = modules
    .filter(m => m.enabled)
    .sort((a, b) => a.order - b.order);

  if (enabledModules.length === 0) {
    return '';
  }

  return enabledModules
    .map(m => m.template)
    .join('\n\n');
};

/**
 * 참조 이미지 프롬프트 생성
 */
export const buildReferencePrompts = (
  references: {
    characters: ReferenceImage[];
    backgrounds: ReferenceImage[];
    styles: ReferenceImage[];
    objects: ReferenceImage[];
  }
): { prompt: string; images: string[] } => {
  const parts: string[] = [];
  const images: string[] = [];

  // 활성화된 이미지만 필터링 (enabled !== false로 체크하여 하위 호환성 유지)
  const enabledCharacters = references.characters.filter(c => c.enabled !== false);
  const enabledBackgrounds = references.backgrounds.filter(b => b.enabled !== false);
  const enabledStyles = references.styles.filter(s => s.enabled !== false);
  const enabledObjects = references.objects.filter(o => o.enabled !== false);

  // 캐릭터 참조
  if (enabledCharacters.length > 0) {
    const charDescriptions = enabledCharacters
      .filter(c => c.description)
      .map(c => `${c.name}: ${c.description}`)
      .join('; ');

    if (charDescriptions) {
      parts.push(`[Character References: ${charDescriptions}]`);
    }

    images.push(...enabledCharacters.map(c => c.imageData));
  }

  // 배경 참조
  if (enabledBackgrounds.length > 0) {
    parts.push('[Background style reference provided - match this environment]');
    images.push(...enabledBackgrounds.map(b => b.imageData));
  }

  // 스타일 참조
  if (enabledStyles.length > 0) {
    parts.push('[Art style reference provided - match this visual aesthetic]');
    images.push(...enabledStyles.map(s => s.imageData));
  }

  // 오브젝트 참조
  if (enabledObjects.length > 0) {
    const objDescriptions = enabledObjects
      .filter(o => o.description)
      .map(o => o.description)
      .join('; ');

    if (objDescriptions) {
      parts.push(`[Object References: ${objDescriptions}]`);
    }
    images.push(...enabledObjects.map(o => o.imageData));
  }

  return {
    prompt: parts.join('\n'),
    images
  };
};

/**
 * 새로운 설정 시스템을 사용한 프롬프트 빌드
 */
export const buildImagePromptWithSettings = (
  visualPrompt: string,
  settings: ImageGenerationSettings,
  context?: {
    storyContext?: string;
    mainCharacters?: string[];
  }
): { prompt: string; images: string[] } => {
  const parts: string[] = [];
  const images: string[] = [];

  // 1. 스토리 컨텍스트
  if (context?.storyContext) {
    parts.push(`[Story Context]\n${context.storyContext}`);
  }

  // 2. 주요 캐릭터
  if (context?.mainCharacters && context.mainCharacters.length > 0) {
    parts.push(`[Main Characters]\n${context.mainCharacters.join('; ')}`);
  }

  // 3. 참조 이미지 (prompt와 images를 별도로 처리)
  const refResult = buildReferencePrompts(settings.referenceImages);
  if (refResult.prompt) {
    parts.push(refResult.prompt);
  }
  // 이미지는 prompt 유무와 관계없이 항상 추가
  if (refResult.images.length > 0) {
    images.push(...refResult.images);
  }

  // 4. 씬 비주얼 프롬프트
  parts.push(`[Scene]\n${visualPrompt}`);

  // 5. 스타일
  if (settings.style.baseStyle) {
    parts.push(`[Style]\n${settings.style.baseStyle}`);
  } else if (settings.style.customPrompt) {
    parts.push(`[Custom Style]\n${settings.style.customPrompt}`);
  }

  // 6. 프롬프트 모듈들
  const modulePrompts = buildModulePrompts(settings.promptModules);
  if (modulePrompts) {
    parts.push(`[Modules]\n${modulePrompts}`);
  }

  // 7. 추가 프롬프트
  if (settings.additionalPrompt) {
    parts.push(`[Additional Instructions]\n${settings.additionalPrompt}`);
  }

  // 8. 네거티브 프롬프트
  if (settings.negativePrompt) {
    parts.push(`[Avoid]\n${settings.negativePrompt}`);
  }

  // 9. 제약조건 (레거시 호환)
  const constraintTexts: string[] = [];
  if (settings.constraints.singleCut) constraintTexts.push('Single continuous shot, NO split screens');
  if (settings.constraints.noText) constraintTexts.push('NO text, NO watermarks, NO logos');
  if (settings.constraints.cinematicBg) constraintTexts.push('Cinematic background, professional lighting');
  if (settings.constraints.koreanCharacters) constraintTexts.push('Korean ethnicity characters');
  if (settings.constraints.nightMood) constraintTexts.push('Dark atmosphere, night scene');
  if (settings.constraints.vibrantColors) constraintTexts.push('Vibrant colors, saturated tones');

  if (constraintTexts.length > 0) {
    parts.push(`[Constraints]\n${constraintTexts.join('. ')}`);
  }

  return {
    prompt: parts.join('\n\n'),
    images
  };
};

/**
 * 기존 StyleConfig를 새 설정 형식으로 변환
 */
export const convertLegacyConfig = (
  legacyConfig: LegacyStyleConfig
): Partial<ImageGenerationSettings> => {
  return {
    style: {
      baseStyle: legacyConfig.baseStyle || '',
      presetId: undefined,
      customPrompt: ''
    },
    additionalPrompt: legacyConfig.additionalPrompt || '',
    negativePrompt: '',
    constraints: {
      singleCut: legacyConfig.constraints?.singleCut ?? true,
      noText: legacyConfig.constraints?.noText ?? true,
      cinematicBg: legacyConfig.constraints?.cinematicBg ?? false,
      koreanCharacters: legacyConfig.constraints?.koreanCharacters ?? false,
      nightMood: legacyConfig.constraints?.nightMood ?? false,
      vibrantColors: legacyConfig.constraints?.vibrantColors ?? false
    }
  };
};

/**
 * 레거시 호환 프롬프트 빌더
 * 기존 buildImagePrompt 함수와 동일한 시그니처
 */
export const buildImagePromptLegacy = (
  visualPrompt: string,
  config: LegacyStyleConfig
): string => {
  const parts: string[] = [];

  // 스토리 컨텍스트
  if (config.storyContext) {
    parts.push(`[Story Context: ${config.storyContext}]`);
  }

  // 주요 캐릭터
  if (config.mainCharacters && config.mainCharacters.length > 0) {
    parts.push(`[Characters: ${config.mainCharacters.join('; ')}]`);
  }

  // 씬별 시각적 프롬프트
  parts.push(visualPrompt);

  // 기본 스타일
  if (config.baseStyle) {
    parts.push(`Style: ${config.baseStyle}`);
  }

  // 글로벌 스타일
  if (config.globalStyleFromFile) {
    parts.push(`Global guidelines: ${config.globalStyleFromFile}`);
  }

  // 추가 지시사항
  if (config.additionalPrompt) {
    parts.push(`Additional: ${config.additionalPrompt}`);
  }

  // 제약조건
  const constraintTexts: string[] = [];
  if (config.constraints.singleCut) constraintTexts.push('Single continuous shot, NO split screens, NO multiple panels, NO collage');
  if (config.constraints.noText) constraintTexts.push('NO text, NO watermarks, NO logos, NO subtitles in the image itself, NO UI elements');
  if (config.constraints.cinematicBg) constraintTexts.push('Cinematic background, professional lighting, movie scene composition');
  if (config.constraints.koreanCharacters) constraintTexts.push('Korean ethnicity characters only, authentic Korean features and styling');
  if (config.constraints.nightMood) constraintTexts.push('Dark atmosphere, night scene, moonlight or artificial lighting');
  if (config.constraints.vibrantColors) constraintTexts.push('Vibrant colors, saturated tones, eye-catching visuals');

  if (constraintTexts.length > 0) {
    parts.push(`CONSTRAINTS: ${constraintTexts.join('. ')}`);
  }

  // 실사 스타일 네거티브 프롬프트
  const isRealisticStyle = config.baseStyle && (
    config.baseStyle.toLowerCase().includes('realistic') ||
    config.baseStyle.toLowerCase().includes('photorealistic') ||
    config.baseStyle.includes('실사') ||
    config.baseStyle.includes('사실적')
  );

  if (isRealisticStyle) {
    parts.push(`NEGATIVE: cartoon, anime, illustration, drawing, painted, artificial, CGI, rendered, 3D, digital art`);
  }

  return parts.join('\n\n');
};

/**
 * 토큰 수 추정 (간단한 추정)
 */
export const estimateTokenCount = (text: string): number => {
  // 대략 4글자당 1토큰 (영어 기준)
  // 한글은 더 많은 토큰을 사용하지만 간단히 추정
  return Math.ceil(text.length / 4);
};

/**
 * 프롬프트 프리뷰 생성
 */
export const generatePromptPreview = (
  settings: ImageGenerationSettings
): string => {
  const result = buildImagePromptWithSettings(
    '[Scene visual prompt will appear here]',
    settings,
    {
      storyContext: settings.aiEnhancement.enabled ? '[Story context from AI analysis]' : undefined,
      mainCharacters: settings.aiEnhancement.enabled ? ['[Character 1]', '[Character 2]'] : undefined
    }
  );

  return result.prompt;
};
