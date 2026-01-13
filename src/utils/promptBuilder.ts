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
