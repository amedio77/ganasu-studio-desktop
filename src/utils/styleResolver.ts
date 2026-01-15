/**
 * 스타일 결정 유틸리티
 *
 * 스타일 결정 우선순위:
 * 1. 자유형식 스타일 (freeformStyle)
 * 2. 프리셋 선택 (globalStyleId)
 * 3. 커스텀 스타일 (custom + selectedCustomGlobalId)
 * 4. 참조 이미지 기반 스타일 (useReferenceImageStyle)
 * 5. 주제 키워드 기반 자동 스타일
 * 6. 기본값 (cinematic)
 */

import {
  StyleSettings,
  TopicSettings,
  ReferenceImagePool,
  GLOBAL_STYLE_PRESETS,
  GlobalStyleId,
  generateTopicBasedStyle
} from '../types/settings';

export interface StyleResolverInput {
  styleSettings: StyleSettings;
  topic?: TopicSettings;
  referenceImages?: ReferenceImagePool;
}

export interface StyleResolverResult {
  stylePrompt: string;
  source: 'freeform' | 'preset' | 'custom' | 'reference' | 'topic' | 'default';
  details?: string;
}

/**
 * 참조 이미지 존재 여부 확인
 */
const hasReferenceImages = (refs?: ReferenceImagePool): boolean => {
  if (!refs) return false;
  return (
    refs.characters.some(c => c.enabled !== false) ||
    refs.backgrounds.some(b => b.enabled !== false) ||
    refs.styles.some(s => s.enabled !== false) ||
    refs.objects.some(o => o.enabled !== false)
  );
};

/**
 * 스타일 결정 메인 함수
 */
export const resolveImageStyle = (input: StyleResolverInput): StyleResolverResult => {
  const { styleSettings, topic, referenceImages } = input;

  // 1순위: 자유형식 스타일
  if (styleSettings.freeformStyle && styleSettings.freeformStyle.trim()) {
    console.log('[resolveImageStyle] Using freeformStyle');
    return {
      stylePrompt: styleSettings.freeformStyle.trim(),
      source: 'freeform'
    };
  }

  // 2순위: 프리셋 선택 (custom이 아닌 경우)
  if (styleSettings.globalStyleId && styleSettings.globalStyleId !== 'custom') {
    const preset = GLOBAL_STYLE_PRESETS[styleSettings.globalStyleId as GlobalStyleId];
    if (preset?.prompt) {
      console.log('[resolveImageStyle] Using preset:', styleSettings.globalStyleId);
      return {
        stylePrompt: preset.prompt,
        source: 'preset',
        details: styleSettings.globalStyleId
      };
    }
  }

  // 3순위: 커스텀 스타일 선택
  if (styleSettings.globalStyleId === 'custom' && styleSettings.selectedCustomGlobalId) {
    const custom = styleSettings.customGlobalStyles?.find(
      s => s.id === styleSettings.selectedCustomGlobalId
    );
    if (custom?.prompt) {
      console.log('[resolveImageStyle] Using custom style:', custom.name);
      return {
        stylePrompt: custom.prompt,
        source: 'custom',
        details: custom.name
      };
    }
  }

  // 4순위: 참조 이미지 기반 스타일
  if (styleSettings.useReferenceImageStyle && hasReferenceImages(referenceImages)) {
    console.log('[resolveImageStyle] Using reference image style');
    return {
      stylePrompt: 'Match the artistic style of the provided reference images exactly. Maintain visual consistency with the reference.',
      source: 'reference'
    };
  }

  // 5순위: 주제 키워드 기반 자동 스타일
  if (topic?.keyword && topic.keyword.trim()) {
    const topicStyle = generateTopicBasedStyle(topic.keyword);
    if (topicStyle) {
      console.log('[resolveImageStyle] Using topic-based style for:', topic.keyword);
      return {
        stylePrompt: topicStyle,
        source: 'topic',
        details: topic.keyword
      };
    }
  }

  // 6순위: 기본값 (cinematic)
  console.log('[resolveImageStyle] Using default (cinematic)');
  return {
    stylePrompt: GLOBAL_STYLE_PRESETS.cinematic.prompt,
    source: 'default'
  };
};

export default resolveImageStyle;
