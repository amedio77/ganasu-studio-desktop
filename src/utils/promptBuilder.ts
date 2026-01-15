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
  ReferenceImage,
  QUALITY_ENHANCERS,
  QUALITY_LEVEL_CONFIG,
  UNIVERSAL_QUALITY_ENHANCER,
  QualityLevel,
  GlobalStyleId,
  CustomGlobalStyle,
  detectStyleFromPrompt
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
 * 커스텀 스타일 정보 인터페이스
 */
interface CustomStyleInfo {
  basePreset: GlobalStyleId | null;
  prompt: string;
}

/**
 * 스타일별 품질 향상 프롬프트 빌드
 *
 * Gemini 권장사항: 키워드 나열보다 서술적 설명 사용
 * "Describe the scene, don't just list keywords"
 *
 * 3단계 품질 향상 전략:
 * 1. 프리셋 스타일 → 해당 프리셋 품질 프롬프트 사용
 * 2. 커스텀 스타일 + basePreset → basePreset 품질 프롬프트 사용
 * 3. 커스텀 스타일 + 키워드 감지 → 감지된 스타일 품질 프롬프트 사용
 * 4. 폴백 → 유니버설 품질 프롬프트 사용
 *
 * @param styleId - 현재 선택된 전체 스타일 ID
 * @param qualityLevel - 품질 향상 레벨 (off/low/medium/high/ultra)
 * @param customStyleInfo - 커스텀 스타일 정보 (optional)
 * @returns 품질 향상 프롬프트 문자열
 */
export const buildQualityPrompt = (
  styleId: GlobalStyleId | 'custom',
  qualityLevel: QualityLevel,
  customStyleInfo?: CustomStyleInfo
): string => {
  // 품질 향상 꺼짐
  if (qualityLevel === 'off') {
    return '';
  }

  const levelConfig = QUALITY_LEVEL_CONFIG[qualityLevel];
  if (!levelConfig) {
    return '';
  }

  // 품질 향상 프롬프트 결정 로직
  let enhancer = styleId !== 'custom'
    ? QUALITY_ENHANCERS[styleId]  // 프리셋 스타일
    : null;

  // 커스텀 스타일인 경우 3단계 폴백
  if (!enhancer && customStyleInfo) {
    // 1단계: basePreset 사용
    if (customStyleInfo.basePreset) {
      enhancer = QUALITY_ENHANCERS[customStyleInfo.basePreset];
      console.log('[buildQualityPrompt] Using basePreset:', customStyleInfo.basePreset);
    }

    // 2단계: 키워드 기반 스타일 감지
    if (!enhancer && customStyleInfo.prompt) {
      const detectedStyle = detectStyleFromPrompt(customStyleInfo.prompt);
      if (detectedStyle) {
        enhancer = QUALITY_ENHANCERS[detectedStyle];
        console.log('[buildQualityPrompt] Detected style from keywords:', detectedStyle);
      }
    }
  }

  // 3단계: 유니버설 폴백
  if (!enhancer) {
    enhancer = UNIVERSAL_QUALITY_ENHANCER;
    console.log('[buildQualityPrompt] Using universal quality enhancer');
  }

  // 레벨에 따라 포함할 품질 요소 선택
  const qualityParts: string[] = [];

  for (const key of levelConfig.includes) {
    const value = enhancer[key];
    if (value && value.trim()) {
      qualityParts.push(value);
    }
  }

  if (qualityParts.length === 0) {
    return '';
  }

  // Gemini 권장: 서술적 문장으로 연결
  return qualityParts.join(', ');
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
 *
 * Gemini API 권장 프롬프트 구조:
 * 1. 메인 프롬프트: 원하는 것을 명확히 설명
 * 2. Constraints (must follow): 하드 제약조건
 * 3. Semantic negative: 피해야 할 것을 긍정형으로 표현
 *
 * 참고: https://ai.google.dev/gemini-api/docs/image-generation
 * "Use semantic negative prompts to describe what you want positively
 *  rather than what you want to avoid."
 */
export const buildImagePromptWithSettings = (
  visualPrompt: string,
  settings: ImageGenerationSettings,
  context?: {
    storyContext?: string;
    mainCharacters?: string[];
    topicKeyword?: string;  // v3.2: 주제 키워드
  }
): { prompt: string; images: string[] } => {
  const mainPromptParts: string[] = [];
  const images: string[] = [];

  // ========================================
  // PART 0: 주제 컨텍스트 (최상단 배치) - v3.2
  // ========================================
  if (context?.topicKeyword && context.topicKeyword.trim()) {
    mainPromptParts.push(`[Topic Context: ${context.topicKeyword}]`);
    mainPromptParts.push(`This image is part of content about "${context.topicKeyword}". Maintain thematic consistency.`);
  }

  // ========================================
  // PART 1: 메인 프롬프트 (원하는 것 설명)
  // ========================================

  // 1-1. 스토리 컨텍스트
  if (context?.storyContext) {
    mainPromptParts.push(context.storyContext);
  }

  // 1-2. 주요 캐릭터
  if (context?.mainCharacters && context.mainCharacters.length > 0) {
    mainPromptParts.push(`Characters: ${context.mainCharacters.join('; ')}`);
  }

  // 1-3. 참조 이미지 설명
  const refResult = buildReferencePrompts(settings.referenceImages);
  if (refResult.prompt) {
    mainPromptParts.push(refResult.prompt);
  }
  if (refResult.images.length > 0) {
    images.push(...refResult.images);
  }

  // 1-4. 씬 비주얼 프롬프트 (핵심)
  mainPromptParts.push(visualPrompt);

  // 1-5. 스타일
  if (settings.style.baseStyle) {
    mainPromptParts.push(settings.style.baseStyle);
  } else if (settings.style.customPrompt) {
    mainPromptParts.push(settings.style.customPrompt);
  }

  // 1-6. 스타일별 품질 향상 프롬프트 (자동)
  const currentStyleId = settings.styleSettings?.globalStyleId || 'cinematic';
  const qualityLevel = settings.qualityLevel || 'high';

  // 커스텀 스타일인 경우 추가 정보 수집
  let customStyleInfo: { basePreset: GlobalStyleId | null; prompt: string } | undefined;
  if (currentStyleId === 'custom' && settings.styleSettings) {
    const selectedCustomId = settings.styleSettings.selectedCustomGlobalId;
    const customStyle = selectedCustomId
      ? settings.styleSettings.customGlobalStyles?.find(s => s.id === selectedCustomId)
      : undefined;

    if (customStyle) {
      customStyleInfo = {
        basePreset: customStyle.basePreset,
        prompt: customStyle.prompt
      };
    }
  }

  const qualityPrompt = buildQualityPrompt(currentStyleId, qualityLevel, customStyleInfo);
  if (qualityPrompt) {
    mainPromptParts.push(qualityPrompt);
  }

  // 1-7. 프롬프트 모듈들 (제약조건 등)
  const modulePrompts = buildModulePrompts(settings.promptModules);
  if (modulePrompts) {
    mainPromptParts.push(modulePrompts);
  }

  // 1-8. 추가 지시사항
  if (settings.additionalPrompt) {
    mainPromptParts.push(settings.additionalPrompt);
  }

  // ========================================
  // PART 2: Constraints (must follow)
  // - 하드 제약조건: NO xxx 형식
  // ========================================
  const constraints: string[] = [];

  // 텍스트/워터마크 금지 (가장 중요)
  if (settings.constraints.noText) {
    constraints.push('No text of any kind (letters, numbers, symbols)');
    constraints.push('No watermark, no logo, no brand marks');
    constraints.push('No UI, captions, subtitles, labels with typography');
  }

  // 단일 컷
  if (settings.constraints.singleCut) {
    constraints.push('Single continuous shot, no split screens, no collage, no multiple panels');
  }

  // 기타 제약조건
  if (settings.constraints.cinematicBg) {
    constraints.push('Cinematic composition with professional studio lighting');
  }
  if (settings.constraints.koreanCharacters) {
    constraints.push('Korean ethnicity characters only');
  }
  if (settings.constraints.nightMood) {
    constraints.push('Night scene with dark atmosphere');
  }
  if (settings.constraints.vibrantColors) {
    constraints.push('Vibrant saturated colors');
  }

  // ========================================
  // PART 3: Semantic negative
  // - 피해야 할 것을 긍정형으로 표현
  // - "no X" 대신 "Y instead of X" 또는 "clean/blank/empty X"
  // ========================================
  const semanticNegatives: string[] = [];

  if (settings.negativePrompt) {
    // 네거티브 프롬프트를 semantic negative 형식으로 변환
    // 사용자가 "cartoon, anime, blurry" 입력 시
    // → "The image has photorealistic quality with sharp focus, not cartoon or anime style."
    semanticNegatives.push(
      `The image should have none of these characteristics: ${settings.negativePrompt}. Instead, focus on the opposite qualities.`
    );
  }

  // noText가 활성화된 경우 semantic negative 추가
  if (settings.constraints.noText) {
    semanticNegatives.push(
      'All surfaces, labels, and signs in the image are completely blank with solid colors, showing no printing, writing, or patterns.'
    );
  }

  // ========================================
  // 최종 프롬프트 조합
  // ========================================
  const finalParts: string[] = [];

  // 메인 프롬프트
  finalParts.push(mainPromptParts.join(', '));

  // Constraints
  if (constraints.length > 0) {
    finalParts.push(`\nConstraints (must follow):\n- ${constraints.join('\n- ')}`);
  }

  // Semantic negative
  if (semanticNegatives.length > 0) {
    finalParts.push(`\nSemantic negative:\n- ${semanticNegatives.join('\n- ')}`);
  }

  return {
    prompt: finalParts.join('\n'),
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
