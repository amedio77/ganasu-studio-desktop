/**
 * Ganasu Studio Desktop - 통합 설정 시스템 타입 정의
 *
 * 설정 계층 구조:
 * - Global Settings: 앱 전역 기본값
 * - Profile Settings: 사용자 프로파일별 설정
 * - Project Settings: 프로젝트별 오버라이드
 */

import { MotionType, TransitionType, ImageConstraints } from './index';

// ============================================================
// 2-레벨 스타일 시스템 (v3.0)
// ============================================================

/**
 * 전체 스타일 (화풍/분위기) 프리셋
 * "이미지 전체가 어떤 스타일로 그려질지"
 */
export interface GlobalStylePreset {
  label: string;
  prompt: string;
  icon: string;
}

export const GLOBAL_STYLE_PRESETS = {
  cinematic: {
    label: '시네마틱',
    prompt: 'Cinematic movie scene, dramatic lighting, film composition, professional cinematography',
    icon: '🎬'
  },
  ghibli: {
    label: '지브리',
    prompt: 'Studio Ghibli anime style, soft watercolor colors, hand-drawn aesthetic, whimsical atmosphere',
    icon: '🍃'
  },
  pixar: {
    label: '픽사',
    prompt: 'Pixar 3D animation style, vibrant colors, clean rendering, expressive characters',
    icon: '🎨'
  },
  watercolor: {
    label: '수채화',
    prompt: 'Watercolor painting style, soft edges, flowing colors, artistic brushstrokes',
    icon: '💧'
  },
  minimal: {
    label: '미니멀',
    prompt: 'Minimal flat design, clean lines, simple composition, modern aesthetic',
    icon: '◻️'
  },
  webtoon: {
    label: '웹툰',
    prompt: 'Korean webtoon style, bold outlines, expressive characters, dynamic composition',
    icon: '📱'
  },
  retro: {
    label: '레트로',
    prompt: 'Retro pixel art style, vintage aesthetic, 80s colors, nostalgic atmosphere',
    icon: '📼'
  },
  realistic: {
    label: '실사',
    prompt: 'Photorealistic, high detail, natural lighting, cinematic photography',
    icon: '📷'
  },
  ukiyoe: {
    label: '우키요에',
    prompt: 'Ukiyo-e Japanese woodblock print style, traditional Japanese art, flat colors, bold outlines, Edo period aesthetic, Hokusai inspired',
    icon: '🎎'
  }
} as const;

export type GlobalStyleId = keyof typeof GLOBAL_STYLE_PRESETS;

/**
 * 스타일별 품질 향상 프롬프트
 * 각 스타일에 맞는 조명, 디테일, 카메라, 배경 프롬프트 정의
 *
 * Gemini 권장 구조 기반:
 * - lighting: 조명 설정
 * - detail: 해상도/디테일 수준
 * - camera: 카메라/렌즈 효과
 * - background: 배경/환경 묘사
 */
export interface QualityEnhancer {
  lighting: string;
  detail: string;
  camera: string;
  background: string;
}

export const QUALITY_ENHANCERS: Record<GlobalStyleId, QualityEnhancer> = {
  cinematic: {
    lighting: 'professional cinematic lighting, three-point lighting setup, dramatic shadows',
    detail: '8K resolution, ultra-sharp focus, fine texture detail',
    camera: 'shallow depth of field, anamorphic lens, subtle lens flare',
    background: 'detailed cinematic environment, atmospheric depth, volumetric lighting'
  },
  realistic: {
    lighting: 'natural lighting, soft realistic shadows, ambient occlusion',
    detail: 'photorealistic rendering, 8K, hyper-detailed textures',
    camera: '85mm portrait lens, natural bokeh, professional photography',
    background: 'realistic detailed environment, natural atmosphere, depth layers'
  },
  ghibli: {
    lighting: 'soft warm lighting, gentle diffused shadows, magical glow',
    detail: 'hand-painted detail, watercolor texture, painterly strokes',
    camera: 'wide establishing composition, painterly perspective',
    background: 'lush detailed backgrounds, Studio Ghibli environment art, whimsical nature'
  },
  pixar: {
    lighting: 'bright colorful lighting, soft shadows, rim lighting',
    detail: 'clean 3D rendering, smooth surfaces, vibrant detail',
    camera: 'dynamic camera angles, expressive composition',
    background: 'detailed 3D environment, colorful stylized world, depth of field'
  },
  watercolor: {
    lighting: 'soft diffused lighting, gentle color gradients',
    detail: 'watercolor texture, soft edges, flowing colors',
    camera: 'artistic composition, painterly framing',
    background: 'watercolor wash background, soft color blending, artistic atmosphere'
  },
  minimal: {
    lighting: 'clean even lighting, minimal shadows',
    detail: '', // 의도적으로 비움 - 미니멀 스타일은 디테일 강조하지 않음
    camera: '',
    background: 'simple clean background, negative space, minimal elements'
  },
  webtoon: {
    lighting: 'flat cel-shading, clean shadows, bold lighting',
    detail: 'crisp line art, clean digital rendering',
    camera: 'dynamic manga-style composition, expressive angles',
    background: 'detailed webtoon backgrounds, screen tone effects, urban/fantasy settings'
  },
  retro: {
    lighting: 'warm nostalgic lighting, CRT glow effect',
    detail: 'pixel art detail, retro texture, vintage grain',
    camera: 'classic composition, retro aspect ratio feel',
    background: '80s/90s aesthetic environment, neon accents, nostalgic atmosphere'
  },
  ukiyoe: {
    lighting: 'flat traditional lighting, no harsh shadows',
    detail: 'woodblock print texture, bold outlines, flat color areas',
    camera: 'traditional Japanese composition, asymmetric balance',
    background: 'ukiyo-e style landscapes, traditional Japanese scenery, wave patterns'
  }
};

/**
 * 유니버설 품질 향상 프롬프트
 * 스타일 중립적 - 어떤 스타일과도 충돌하지 않는 기본 품질 향상
 * basePreset이 없는 커스텀 스타일에 사용
 */
export const UNIVERSAL_QUALITY_ENHANCER: QualityEnhancer = {
  lighting: 'professional studio lighting, balanced exposure, natural shadows',
  detail: 'high resolution, sharp focus, fine details, 4K quality',
  camera: 'professional composition, balanced framing, intentional focus',
  background: 'detailed environment, coherent atmosphere, depth and dimension'
};

/**
 * 키워드 기반 스타일 감지 맵
 * 커스텀 스타일 프롬프트에서 키워드를 분석하여 적절한 품질 프리셋 추론
 */
export const STYLE_KEYWORD_MAP: { keywords: string[]; styleId: GlobalStyleId }[] = [
  { keywords: ['anime', 'cartoon', 'animated', 'animation', 'manga'], styleId: 'ghibli' },
  { keywords: ['realistic', 'photo', 'real', 'photography', 'photorealistic'], styleId: 'realistic' },
  { keywords: ['minimal', 'simple', 'clean', 'flat', 'minimalist'], styleId: 'minimal' },
  { keywords: ['pixel', 'retro', '8-bit', '16-bit', 'vintage', 'nostalgic'], styleId: 'retro' },
  { keywords: ['watercolor', 'painting', 'painted', 'artistic', 'brush'], styleId: 'watercolor' },
  { keywords: ['cinematic', 'movie', 'film', 'dramatic', 'hollywood'], styleId: 'cinematic' },
  { keywords: ['webtoon', 'comic', 'manhwa', 'webcomic'], styleId: 'webtoon' },
  { keywords: ['3d', 'render', 'cgi', 'pixar', 'disney'], styleId: 'pixar' },
  { keywords: ['ukiyo-e', 'woodblock', 'japanese', 'traditional'], styleId: 'ukiyoe' }
];

/**
 * 프롬프트에서 스타일 키워드를 분석하여 가장 적합한 스타일 ID 반환
 * @param prompt - 분석할 프롬프트 문자열
 * @returns 감지된 스타일 ID 또는 null
 */
export const detectStyleFromPrompt = (prompt: string): GlobalStyleId | null => {
  if (!prompt) return null;

  const lowerPrompt = prompt.toLowerCase();
  let bestMatch: { styleId: GlobalStyleId; count: number } | null = null;

  for (const mapping of STYLE_KEYWORD_MAP) {
    const matchCount = mapping.keywords.filter(kw => lowerPrompt.includes(kw)).length;
    if (matchCount > 0 && (!bestMatch || matchCount > bestMatch.count)) {
      bestMatch = { styleId: mapping.styleId, count: matchCount };
    }
  }

  return bestMatch?.styleId || null;
};

/**
 * 품질 향상 레벨
 */
export type QualityLevel = 'off' | 'low' | 'medium' | 'high' | 'ultra';

export const QUALITY_LEVEL_CONFIG: Record<QualityLevel, {
  label: string;
  description: string;
  includes: ('lighting' | 'detail' | 'camera' | 'background')[];
}> = {
  off: {
    label: '끄기',
    description: '품질 향상 프롬프트 없음',
    includes: []
  },
  low: {
    label: '낮음',
    description: '조명만 추가',
    includes: ['lighting']
  },
  medium: {
    label: '보통',
    description: '조명 + 배경',
    includes: ['lighting', 'background']
  },
  high: {
    label: '높음',
    description: '조명 + 디테일 + 배경',
    includes: ['lighting', 'detail', 'background']
  },
  ultra: {
    label: '최고',
    description: '모든 품질 향상 적용',
    includes: ['lighting', 'detail', 'camera', 'background']
  }
};

/**
 * 캐릭터 스타일 프리셋
 * "캐릭터가 어떻게 생겼는지"
 */
export interface CharacterStylePreset {
  label: string;
  prompt: string;
  icon: string;
  imageRef?: string | null;
}

export const CHARACTER_STYLE_PRESETS = {
  stickman: {
    label: '스틱맨',
    prompt: 'White stick figure character with simple body, minimalist human figure',
    icon: '🏃',
    imageRef: null
  },
  paperbag: {
    label: '봉투머리',
    prompt: 'Character with paper bag on head, anonymous figure, simple minimalist body',
    icon: '🛍️',
    imageRef: null
  },
  cat: {
    label: '고양이',
    prompt: 'Cute polygon cat character, low-poly style, adorable feline',
    icon: '🐱',
    imageRef: null
  },
  tiger: {
    label: '백호',
    prompt: 'White tiger character with 王 mark on forehead, majestic beast, Korean folklore style',
    icon: '🐯',
    imageRef: null
  },
  fox: {
    label: '여우가면',
    prompt: 'Girl with kitsune fox mask, traditional Japanese style mask, mysterious character',
    icon: '🦊',
    imageRef: null
  },
  none: {
    label: '없음',
    prompt: '',
    icon: '🎭',
    imageRef: null
  }
} as const;

export type CharacterStyleId = keyof typeof CHARACTER_STYLE_PRESETS;

/**
 * 커스텀 전체 스타일 (사용자 정의)
 * Phase 6: icon, updatedAt 추가, source에 'import' 추가
 */
export interface CustomGlobalStyle {
  id: string;
  name: string;
  prompt: string;
  icon?: string;                        // 이모지 아이콘 (옵션)
  basePreset: GlobalStyleId | null;
  tags: string[];
  createdAt: string;
  updatedAt: string;                    // 수정 날짜 (ISO)
  source: 'manual' | 'llm' | 'import';  // 'import' 추가
}

/**
 * 커스텀 캐릭터 스타일 (사용자 정의)
 * Phase 6: icon, updatedAt, thumbnailData 추가, source에 'import' 추가
 */
export interface CustomCharacter {
  id: string;
  name: string;
  prompt: string;
  icon?: string;                              // 이모지 아이콘
  basePreset: CharacterStyleId | null;
  imageData?: string;                         // Base64 참조 이미지
  thumbnailData?: string;                     // 썸네일 (Base64, 최적화용)
  tags: string[];
  createdAt: string;
  updatedAt: string;                          // 수정 날짜 (ISO)
  source: 'manual' | 'llm' | 'image' | 'import';  // 'import' 추가
}

/**
 * 스타일 내보내기/가져오기 형식
 * Phase 6: 스타일 관리 강화를 위한 데이터 포맷
 */
export interface StyleExportData {
  version: string;                        // "2.0"
  exportedAt: string;                     // ISO 날짜
  globalStyles: CustomGlobalStyle[];
  characterStyles: CustomCharacter[];
  metadata?: {
    appVersion: string;
    totalStyles: number;
  };
}

/**
 * 스타일 가져오기 결과
 */
export interface StyleImportResult {
  success: boolean;
  imported: { globals: number; characters: number };
  skipped: { globals: number; characters: number };
  errors: string[];
}

/**
 * 2-레벨 스타일 설정
 */
export interface StyleSettings {
  // 전체 스타일 (화풍)
  globalStyleId: GlobalStyleId | 'custom';
  selectedCustomGlobalId?: string;  // custom 선택 시 사용
  customGlobalStyles: CustomGlobalStyle[];

  // 캐릭터 스타일
  characterStyleId: CharacterStyleId | 'custom';
  selectedCustomCharacterId?: string;  // custom 선택 시 사용
  customCharacters: CustomCharacter[];

  // 이미지 제약조건 (최소화)
  constraints: {
    noText: boolean;
    singleCut: boolean;
    fullFrame: boolean;
  };

  // 추가 프롬프트
  additionalPrompt: string;

  // 자유형식 스타일 프롬프트 (v3.2) - 프리셋보다 우선
  freeformStyle?: string;

  // 참조 이미지 스타일 사용 여부 (v3.2) - 스타일 미지정 시
  useReferenceImageStyle?: boolean;
}

export const DEFAULT_STYLE_SETTINGS: StyleSettings = {
  globalStyleId: 'cinematic',
  customGlobalStyles: [],
  characterStyleId: 'none',  // 기본값: 캐릭터 스타일 없음
  customCharacters: [],
  constraints: {
    noText: true,
    singleCut: true,
    fullFrame: true
  },
  additionalPrompt: '',
  freeformStyle: '',           // v3.2: 자유형식 스타일
  useReferenceImageStyle: true // v3.2: 참조 이미지 스타일 사용
};

/**
 * 현재 스타일 설정에서 프롬프트 빌드
 */
export const buildStylePrompt = (settings: StyleSettings): string => {
  const parts: string[] = [];

  // 디버깅: 입력된 스타일 설정 확인
  console.log('[buildStylePrompt] Input:', {
    globalStyleId: settings.globalStyleId,
    characterStyleId: settings.characterStyleId,
    selectedCustomCharacterId: settings.selectedCustomCharacterId
  });

  // 전체 스타일 프롬프트
  if (settings.globalStyleId === 'custom' && settings.selectedCustomGlobalId) {
    const custom = settings.customGlobalStyles.find(s => s.id === settings.selectedCustomGlobalId);
    if (custom?.prompt) parts.push(custom.prompt);
  } else if (settings.globalStyleId !== 'custom') {
    const preset = GLOBAL_STYLE_PRESETS[settings.globalStyleId];
    if (preset?.prompt) parts.push(preset.prompt);
  }

  // 캐릭터 스타일 프롬프트
  if (settings.characterStyleId === 'custom' && settings.selectedCustomCharacterId) {
    const custom = settings.customCharacters.find(c => c.id === settings.selectedCustomCharacterId);
    if (custom?.prompt) {
      console.log('[buildStylePrompt] Adding custom character prompt:', custom.prompt);
      parts.push(custom.prompt);
    }
  } else if (settings.characterStyleId !== 'custom' && settings.characterStyleId !== 'none') {
    const preset = CHARACTER_STYLE_PRESETS[settings.characterStyleId];
    console.log('[buildStylePrompt] Adding preset character prompt:', {
      characterStyleId: settings.characterStyleId,
      prompt: preset?.prompt
    });
    if (preset?.prompt) parts.push(preset.prompt);
  } else if (settings.characterStyleId === 'none') {
    // 'none'일 때 명시적으로 리얼리스틱 캐릭터 지시 추가 (스틱맨 방지)
    console.log('[buildStylePrompt] Adding realistic character instruction (characterStyleId: none)');
    parts.push('Realistic human characters with normal proportions. Do NOT use stylized characters like stickman, stick figures, or simplified cartoon characters');
  } else {
    console.log('[buildStylePrompt] No character prompt added (characterStyleId:', settings.characterStyleId, ')');
  }

  // 제약조건
  const constraintParts: string[] = [];
  if (settings.constraints.noText) {
    constraintParts.push('NO text, NO watermarks, NO logos, NO UI elements');
  }
  if (settings.constraints.singleCut) {
    constraintParts.push('Single continuous shot, NO split screens, NO collage');
  }
  if (settings.constraints.fullFrame) {
    constraintParts.push('Full frame composition, edge-to-edge, NO black bars');
  }
  if (constraintParts.length > 0) {
    parts.push(constraintParts.join('. '));
  }

  // 추가 프롬프트
  if (settings.additionalPrompt) {
    parts.push(settings.additionalPrompt);
  }

  return parts.join('. ');
};

/**
 * 스타일 설정에서 참조 이미지 가져오기
 */
export const getStyleReferenceImages = (settings: StyleSettings): string[] => {
  const images: string[] = [];

  // 커스텀 캐릭터의 참조 이미지
  if (settings.characterStyleId === 'custom' && settings.selectedCustomCharacterId) {
    const custom = settings.customCharacters.find(c => c.id === settings.selectedCustomCharacterId);
    if (custom?.imageData) {
      images.push(custom.imageData);
    }
  }

  return images;
};

// ============================================================
// 주제 키워드 시스템 (v3.2)
// ============================================================

/**
 * 주제 키워드 설정
 * 콘텐츠 전체의 맥락과 톤을 결정
 */
export interface TopicSettings {
  /** 필수: 주제 키워드 (예: "조선시대 역사", "우주 과학") */
  keyword: string;

  /** 선택: 상세 설명 */
  description?: string;

  /** 선택: 콘텐츠 톤 */
  tone?: 'formal' | 'casual' | 'dramatic' | 'educational';

  /** 선택: 타겟 청중 */
  targetAudience?: string;
}

export const DEFAULT_TOPIC_SETTINGS: TopicSettings = {
  keyword: '',
  tone: 'educational'
};

/**
 * 주제 키워드 기반 자동 스타일 매핑
 */
export const TOPIC_STYLE_MAP: { keywords: string[]; style: string }[] = [
  {
    keywords: ['역사', '조선', '삼국', '고려', '전쟁', '왕조'],
    style: 'Historical painting style, period-accurate costumes and settings, traditional Korean aesthetics'
  },
  {
    keywords: ['과학', '우주', '물리', '화학', '실험', '연구'],
    style: 'Clean scientific illustration style, modern informative design, educational clarity'
  },
  {
    keywords: ['자연', '동물', '환경', '생태', '숲', '바다'],
    style: 'Nature documentary style, vibrant colors, realistic natural lighting'
  },
  {
    keywords: ['기술', '미래', 'AI', '로봇', '디지털'],
    style: 'Futuristic tech style, sleek modern design, neon accents, sci-fi aesthetic'
  },
  {
    keywords: ['요리', '음식', '레시피', '맛집'],
    style: 'Food photography style, warm appetizing colors, close-up detail'
  },
  {
    keywords: ['여행', '관광', '문화', '도시'],
    style: 'Travel documentary style, scenic wide shots, cultural authenticity'
  },
  {
    keywords: ['공포', '미스터리', '스릴러', '귀신'],
    style: 'Dark atmospheric style, horror movie lighting, suspenseful mood'
  },
  {
    keywords: ['코미디', '유머', '개그', '웃긴'],
    style: 'Bright colorful style, exaggerated expressions, comedic timing'
  }
];

/**
 * 주제 키워드에서 자동 스타일 생성
 */
export const generateTopicBasedStyle = (keyword: string): string => {
  if (!keyword) return '';

  const lowerKeyword = keyword.toLowerCase();

  for (const mapping of TOPIC_STYLE_MAP) {
    if (mapping.keywords.some(kw => lowerKeyword.includes(kw))) {
      return mapping.style;
    }
  }

  // 기본 폴백
  return 'Professional cinematic style, high quality visuals';
};

// ============================================================
// 플랫폼 & 콘텐츠 타입
// ============================================================

export type Platform = 'youtube' | 'tiktok' | 'instagram' | 'custom';
export type AspectRatio = '16:9' | '9:16' | '1:1' | '4:5' | 'custom';
export type Orientation = 'landscape' | 'portrait' | 'square';

export interface ContentTypeSettings {
  platform: Platform;
  aspectRatio: AspectRatio;
  customAspectRatio?: { width: number; height: number };
  orientation: Orientation;
  maxDuration?: number; // 초 단위
  recommendedStyles: string[];
}

export interface ContentTypePreset extends ContentTypeSettings {
  id: string;
  name: string;
  icon: string;
  resolution: { width: number; height: number };
  fps: number;
  subtitlesPerScene: string;
  pacing: 'slow' | 'normal' | 'fast';
  defaultMotion: MotionType;
  defaultTransition: TransitionType;
  subtitlePosition: 'top' | 'center' | 'bottom';
}

// 기본 콘텐츠 타입 프리셋
export const CONTENT_TYPE_PRESETS: ContentTypePreset[] = [
  {
    id: 'youtube-long',
    name: 'YouTube 롱폼',
    icon: '📺',
    platform: 'youtube',
    aspectRatio: '16:9',
    orientation: 'landscape',
    resolution: { width: 1920, height: 1080 },
    fps: 30,
    recommendedStyles: ['cinematic', 'ghibli', 'pixar'],
    subtitlesPerScene: '5-10',
    pacing: 'normal',
    defaultMotion: 'zoomInSlow',
    defaultTransition: 'crossfade',
    subtitlePosition: 'bottom'
  },
  {
    id: 'youtube-shorts',
    name: 'YouTube Shorts',
    icon: '📱',
    platform: 'youtube',
    aspectRatio: '9:16',
    orientation: 'portrait',
    resolution: { width: 1080, height: 1920 },
    fps: 30,
    maxDuration: 60,
    recommendedStyles: ['minimal', 'webtoon', 'stickman'],
    subtitlesPerScene: '2-4',
    pacing: 'fast',
    defaultMotion: 'zoomIn',
    defaultTransition: 'cut',
    subtitlePosition: 'center'
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    icon: '🎵',
    platform: 'tiktok',
    aspectRatio: '9:16',
    orientation: 'portrait',
    resolution: { width: 1080, height: 1920 },
    fps: 30,
    maxDuration: 180,
    recommendedStyles: ['minimal', 'webtoon', 'retro'],
    subtitlesPerScene: '2-4',
    pacing: 'fast',
    defaultMotion: 'shake',
    defaultTransition: 'cut',
    subtitlePosition: 'center'
  },
  {
    id: 'instagram-reels',
    name: 'Instagram Reels',
    icon: '📷',
    platform: 'instagram',
    aspectRatio: '9:16',
    orientation: 'portrait',
    resolution: { width: 1080, height: 1920 },
    fps: 30,
    maxDuration: 90,
    recommendedStyles: ['minimal', 'ghibli', 'watercolor'],
    subtitlesPerScene: '2-4',
    pacing: 'fast',
    defaultMotion: 'pulse',
    defaultTransition: 'fade',
    subtitlePosition: 'center'
  },
  {
    id: 'instagram-feed',
    name: 'Instagram 피드',
    icon: '🖼️',
    platform: 'instagram',
    aspectRatio: '1:1',
    orientation: 'square',
    resolution: { width: 1080, height: 1080 },
    fps: 30,
    recommendedStyles: ['minimal', 'watercolor', 'ghibli'],
    subtitlesPerScene: '3-6',
    pacing: 'normal',
    defaultMotion: 'breathe',
    defaultTransition: 'fade',
    subtitlePosition: 'bottom'
  }
];

// ============================================================
// 참조 이미지 시스템
// ============================================================

export type ReferenceImageType = 'character' | 'background' | 'style' | 'object';

export interface ReferenceImage {
  id: string;
  type: ReferenceImageType;
  name: string;
  imageData: string; // base64
  thumbnail?: string; // 압축된 썸네일
  description?: string; // AI가 참조할 설명
  enabled: boolean; // 선택/활성화 상태
  createdAt: string;
  usedInScenes?: string[]; // 사용된 씬 ID들
}

export interface ReferenceImagePool {
  characters: ReferenceImage[];
  backgrounds: ReferenceImage[];
  styles: ReferenceImage[];
  objects: ReferenceImage[];
}

export const DEFAULT_REFERENCE_POOL: ReferenceImagePool = {
  characters: [],
  backgrounds: [],
  styles: [],
  objects: []
};

// ============================================================
// 프롬프트 모듈 시스템
// ============================================================

export type PromptModuleCategory = 'style' | 'constraint' | 'quality' | 'character' | 'scene';

export interface PromptModule {
  id: string;
  name: string;
  category: PromptModuleCategory;
  enabled: boolean;
  order: number;
  template: string;
  variables?: Record<string, string | number | boolean>;
  conditions?: {
    requiresRef?: boolean;
    incompatibleWith?: string[];
    requiresStyle?: string[];
  };
}

/**
 * 핵심 프롬프트 모듈 (3개)
 * Phase 3: 스타일 프리셋과 중복되는 모듈 제거, 핵심 제약조건만 유지
 */
export const CORE_PROMPT_MODULES: PromptModule[] = [
  {
    id: 'no-text',
    name: '텍스트 제거',
    category: 'constraint',
    enabled: true,
    order: 1,
    template: 'NO text, NO watermarks, NO logos, NO subtitles in the image itself, NO UI elements'
  },
  {
    id: 'single-shot',
    name: '단일 컷',
    category: 'constraint',
    enabled: true,
    order: 2,
    template: 'Single continuous shot, NO split screens, NO multiple panels, NO collage'
  },
  {
    id: 'full-frame',
    name: '풀프레임 구도',
    category: 'scene',
    enabled: true,
    order: 3,
    template: 'Full edge-to-edge composition, complete 16:9 frame utilization, NO black bars'
  }
];

/**
 * @deprecated 레거시 프롬프트 모듈 (12개)
 * 하위 호환성을 위해 유지. 새 코드에서는 CORE_PROMPT_MODULES 사용 권장.
 * 스타일 관련 모듈은 GLOBAL_STYLE_PRESETS로 대체됨.
 */
export const DEFAULT_PROMPT_MODULES: PromptModule[] = [
  ...CORE_PROMPT_MODULES,
  // 레거시 모듈 (deprecated - 스타일 프리셋으로 대체)
  {
    id: 'cinematic-quality',
    name: '시네마틱 품질',
    category: 'quality',
    enabled: false, // 기본 비활성화
    order: 4,
    template: 'Cinematic quality, professional lighting, movie scene composition, 8K resolution detail'
  },
  {
    id: 'korean-characters',
    name: '한국인 캐릭터',
    category: 'character',
    enabled: false,
    order: 5,
    template: 'Korean ethnicity characters only, authentic Korean features and styling'
  },
  {
    id: 'night-mood',
    name: '야간 분위기',
    category: 'scene',
    enabled: false,
    order: 6,
    template: 'Night time atmosphere, dark ambient lighting, moonlight or artificial lights'
  },
  {
    id: 'vibrant-colors',
    name: '생동감 색상',
    category: 'style',
    enabled: false,
    order: 7,
    template: 'Vibrant colors, high saturation, visually striking palette'
  },
  {
    id: 'soft-lighting',
    name: '부드러운 조명',
    category: 'scene',
    enabled: false,
    order: 8,
    template: 'Soft warm lighting, golden hour atmosphere, gentle shadows'
  },
  {
    id: 'dramatic-contrast',
    name: '극적인 대비',
    category: 'style',
    enabled: false,
    order: 9,
    template: 'High contrast lighting, dramatic shadows, cinematic mood'
  },
  {
    id: 'depth-of-field',
    name: '심도 효과',
    category: 'quality',
    enabled: false,
    order: 10,
    template: 'Shallow depth of field, bokeh background, focus on subject'
  },
  {
    id: 'anime-style',
    name: '애니메이션 스타일',
    category: 'style',
    enabled: false,
    order: 11,
    template: 'Anime art style, clean line art, cel shading, expressive characters'
  },
  {
    id: 'photorealistic',
    name: '포토리얼리스틱',
    category: 'style',
    enabled: false,
    order: 12,
    template: 'Photorealistic rendering, real photography, film grain, natural imperfections'
  }
];

// ============================================================
// 이미지 생성 설정
// ============================================================

export interface ImageGenerationSettings {
  // 2-레벨 스타일 시스템 (v3.0) ⭐ NEW
  styleSettings: StyleSettings;

  // 레거시 스타일 (하위 호환용, deprecated)
  /** @deprecated Use styleSettings instead */
  style: {
    presetId?: string;
    customPrompt?: string;
    baseStyle: string;
  };

  // 프롬프트 모듈 (3개로 축소 예정)
  promptModules: PromptModule[];

  // 추가 프롬프트
  additionalPrompt: string;
  negativePrompt: string;

  // 제약조건 (기존 호환, styleSettings.constraints로 이동 예정)
  /** @deprecated Use styleSettings.constraints instead */
  constraints: ImageConstraints;

  // 참조 이미지 (characters만 사용 예정)
  referenceImages: ReferenceImagePool;

  // AI 향상
  aiEnhancement: {
    enabled: boolean;
    creativity: number; // 0-1
    consistency: number; // 0-1
  };

  // 품질 향상 레벨 (스타일별 자동 품질 프롬프트)
  qualityLevel: QualityLevel;
}

export const DEFAULT_IMAGE_GENERATION: ImageGenerationSettings = {
  // 새로운 2-레벨 스타일 시스템
  styleSettings: DEFAULT_STYLE_SETTINGS,

  // 레거시 스타일 (하위 호환)
  style: {
    baseStyle: '',
    presetId: 'cinematic'  // 기본값: cinematic (캐릭터 스타일 없음)
  },
  // 핵심 프롬프트 모듈 3개만 사용 (Phase 3)
  promptModules: CORE_PROMPT_MODULES,
  additionalPrompt: '',
  negativePrompt: '',
  constraints: {
    singleCut: true,
    noText: true,
    cinematicBg: true,
    koreanCharacters: false,
    nightMood: false,
    vibrantColors: true
  },
  referenceImages: DEFAULT_REFERENCE_POOL,
  aiEnhancement: {
    enabled: true,
    creativity: 0.5,
    consistency: 0.8
  },
  qualityLevel: 'high'  // 기본값: 높음 (조명 + 디테일 + 배경)
};


// ============================================================
// 제작 설정 (Production Settings)
// ============================================================

export type ScriptMode = 'preserve' | 'rewrite' | 'expand';

/**
 * 씬 생성 모드
 * - 'auto': AI가 시각적 맥락에 따라 씬 분할 (기존 방식, 씬당 여러 자막)
 * - 'fixed': 문장당 1씬 = 1이미지 (신규, 빠른 장면 전환)
 */
export type SceneMode = 'auto' | 'fixed';

export interface ProductionSettings {
  targetSceneCount: number;
  targetDuration: number;  // 초 단위
  subtitlesPerScene: string;  // "3-8" 형태 (auto 모드에서만 사용)
  scriptMode: ScriptMode;
  enableAudio: boolean;
  enableSubtitle: boolean;
  sceneMode: SceneMode;  // 씬 생성 모드
}

export const DEFAULT_PRODUCTION: ProductionSettings = {
  targetSceneCount: 0,
  targetDuration: 0,
  subtitlesPerScene: '3-8',
  scriptMode: 'preserve',
  enableAudio: true,
  enableSubtitle: true,
  sceneMode: 'auto'  // 기본값: 자동 모드 (하위 호환)
};

// ============================================================
// 오디오 설정 (TTS만 사용)
// ============================================================

export interface AudioSettings {
  tts: {
    voiceId: string;
    modelId: string;
  };
}

export const DEFAULT_AUDIO: AudioSettings = {
  tts: {
    voiceId: 'uyVNoMrnUku1dZyVEXwD',
    modelId: 'eleven_multilingual_v2'
  }
};

// ============================================================
// 비디오 출력 설정 (실제 사용되는 것만)
// ============================================================

export type ResolutionPreset = '720p' | '1080p' | '1440p' | '4k' | 'custom';
export type GpuAcceleration = 'auto' | 'gpu' | 'cpu';
export type KenBurnsRenderer = 'auto' | 'sharp' | 'webgpu';

export interface VideoOutputSettings {
  resolution: {
    preset: ResolutionPreset;
    width: number;
    height: number;
  };

  encoding: {
    fps: 24 | 30 | 60;
    gpuAcceleration: GpuAcceleration;
    /** Ken Burns 렌더러 타입 (auto: 자동 선택, sharp: CPU 최적화, webgpu: GPU 가속) */
    kenBurnsRenderer: KenBurnsRenderer;
  };
}

export const DEFAULT_VIDEO_OUTPUT: VideoOutputSettings = {
  resolution: {
    preset: '1080p',
    width: 1920,
    height: 1080
  },
  encoding: {
    fps: 30,
    gpuAcceleration: 'auto',
    kenBurnsRenderer: 'sharp'  // Sharp 렌더러가 15x 빠름 (기본값)
  }
};

// ============================================================
// 설정 프로파일
// ============================================================

export interface SettingsProfile {
  id: string;
  name: string;
  description?: string;
  icon?: string;

  // 생성 정보
  createdAt: string;
  updatedAt: string;
  version: string;

  // 설정 값들
  settings: {
    contentType?: Partial<ContentTypeSettings>;
    imageGeneration?: Partial<ImageGenerationSettings>;
    audio?: Partial<AudioSettings>;
    videoOutput?: Partial<VideoOutputSettings>;
  };

  // 메타데이터
  meta: {
    isBuiltIn: boolean;
    isDefault: boolean;
    tags: string[];
    usageCount: number;
  };
}

// ============================================================
// API 설정
// ============================================================

export interface ApiSettings {
  geminiApiKey?: string;
  elevenLabsApiKey?: string;
  // 추가 API 키들
  openaiApiKey?: string;
  anthropicApiKey?: string;
  // 이미지 생성 모델
  imageModel?: string;  // Gemini 모델 ID
}

export const DEFAULT_API_SETTINGS: ApiSettings = {
  geminiApiKey: '',
  elevenLabsApiKey: '',
  openaiApiKey: '',
  anthropicApiKey: '',
  imageModel: 'gemini-2.0-flash-exp-image-generation'  // 기본: 나노바나나 프로
};

// ============================================================
// 통합 설정 (런타임)
// ============================================================

export interface UnifiedSettings {
  version: string;

  // 주제 키워드 설정 (v3.2)
  topic: TopicSettings;

  contentType: ContentTypeSettings;
  production: ProductionSettings;
  imageGeneration: ImageGenerationSettings;
  audio: AudioSettings;
  videoOutput: VideoOutputSettings;
  api?: ApiSettings;

  // 프로파일 정보
  profile: {
    id: string;
    name: string;
    isModified: boolean;
  };

  // 메타데이터
  meta: {
    createdAt: string;
    updatedAt: string;
    usageCount: number;
  };
}

// 기본 통합 설정
export const DEFAULT_UNIFIED_SETTINGS: UnifiedSettings = {
  version: '3.2.0',
  topic: DEFAULT_TOPIC_SETTINGS,  // v3.2: 주제 키워드
  contentType: {
    platform: 'youtube',
    aspectRatio: '16:9',
    orientation: 'landscape',
    recommendedStyles: ['cinematic', 'ghibli', 'pixar']
  },
  production: DEFAULT_PRODUCTION,
  imageGeneration: DEFAULT_IMAGE_GENERATION,
  audio: DEFAULT_AUDIO,
  videoOutput: DEFAULT_VIDEO_OUTPUT,
  api: DEFAULT_API_SETTINGS,
  profile: {
    id: 'default',
    name: '기본 설정',
    isModified: false
  },
  meta: {
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    usageCount: 0
  }
};

// ============================================================
// 설정 스코프 (계층)
// ============================================================

export type SettingsScope = 'global' | 'profile' | 'project';

export interface ScopedSetting<T> {
  value: T;
  scope: SettingsScope;
  isOverridden: boolean;
}

// ============================================================
// 설정 변경 이벤트
// ============================================================

export interface SettingsChangeEvent {
  path: string; // 예: 'imageGeneration.style.baseStyle'
  oldValue: unknown;
  newValue: unknown;
  scope: SettingsScope;
  timestamp: string;
}

// ============================================================
// 유틸리티 타입
// ============================================================

// 깊은 Partial
export type DeepPartial<T> = {
  [P in keyof T]?: T[P] extends object ? DeepPartial<T[P]> : T[P];
};

// 설정 경로 타입 (type-safe 경로 접근용)
export type SettingsPath =
  | 'contentType'
  | 'imageGeneration'
  | 'audio'
  | 'videoOutput'
  | `contentType.${keyof ContentTypeSettings}`
  | `imageGeneration.${keyof ImageGenerationSettings}`
  | `audio.${keyof AudioSettings}`
  | `videoOutput.${keyof VideoOutputSettings}`;

// ============================================================
// 마이그레이션
// ============================================================

export interface SettingsMigration {
  fromVersion: string;
  toVersion: string;
  migrate: (oldSettings: unknown) => UnifiedSettings;
}

// 레거시 스타일 프리셋 ID → 새로운 스타일로 매핑
const LEGACY_STYLE_MAP: Record<string, { global: GlobalStyleId; character: CharacterStyleId }> = {
  stickman: { global: 'minimal', character: 'stickman' },
  paperbag: { global: 'minimal', character: 'paperbag' },
  ghibli: { global: 'ghibli', character: 'none' },
  pixar: { global: 'pixar', character: 'none' },
  watercolor: { global: 'watercolor', character: 'none' },
  minimal: { global: 'minimal', character: 'none' },
  retro: { global: 'retro', character: 'none' },
  webtoon: { global: 'webtoon', character: 'none' },
  realistic: { global: 'realistic', character: 'none' },
  ukiyoe: { global: 'ukiyoe', character: 'none' },
  military: { global: 'realistic', character: 'none' },
  refStickman: { global: 'minimal', character: 'stickman' },
  cinematic: { global: 'cinematic', character: 'none' }
};

// 마이그레이션 체인
export const MIGRATIONS: SettingsMigration[] = [
  // v1.x → v2.0 마이그레이션
  {
    fromVersion: '1.0.0',
    toVersion: '2.0.0',
    migrate: (old: any): UnifiedSettings => {
      return {
        ...DEFAULT_UNIFIED_SETTINGS,
        version: '2.0.0',
        production: {
          targetSceneCount: old.target_scenes ?? 0,
          targetDuration: old.target_duration ?? 0,
          subtitlesPerScene: old.subtitles_per_scene ?? '3-8',
          scriptMode: old.script_mode ?? 'preserve',
          sceneMode: old.scene_mode ?? 'auto',  // 씬 생성 모드 기본값
          enableAudio: old.enable_audio ?? true,
          enableSubtitle: old.enable_subtitle ?? true
        },
        imageGeneration: {
          ...DEFAULT_IMAGE_GENERATION,
          style: {
            baseStyle: old.style_prompt || '',
            presetId: undefined,
            customPrompt: old.additional_prompt
          },
          additionalPrompt: old.additional_prompt || '',
          constraints: old.image_constraints || DEFAULT_IMAGE_GENERATION.constraints
        },
        audio: {
          ...DEFAULT_AUDIO,
          tts: {
            ...DEFAULT_AUDIO.tts,
            voiceId: old.voice_id || old.elevenLabsVoiceId || DEFAULT_AUDIO.tts.voiceId
          }
        },
        api: {
          geminiApiKey: old.geminiApiKey || '',
          elevenLabsApiKey: old.elevenLabsApiKey || '',
          openaiApiKey: '',
          anthropicApiKey: ''
        }
      };
    }
  },
  // v2.0 → v3.0 마이그레이션 (2-레벨 스타일 시스템)
  {
    fromVersion: '2.0.0',
    toVersion: '3.0.0',
    migrate: (old: any): UnifiedSettings => {
      const oldImageGen = old.imageGeneration || {};
      const oldStyle = oldImageGen.style || {};
      const oldConstraints = oldImageGen.constraints || {};
      const oldProduction = old.production || {};

      // 레거시 presetId에서 새로운 스타일로 매핑
      const legacyPresetId = oldStyle.presetId || 'cinematic';
      const mapped = LEGACY_STYLE_MAP[legacyPresetId] || { global: 'cinematic', character: 'none' };

      // 레거시 커스텀 스타일을 새로운 형식으로 변환
      const customGlobalStyles: CustomGlobalStyle[] = [];
      const customCharacters: CustomCharacter[] = [];

      // oldStyle.baseStyle이 프리셋이 아니면 커스텀으로 추가
      if (oldStyle.baseStyle && !LEGACY_STYLE_MAP[oldStyle.baseStyle]) {
        const now = new Date().toISOString();
        customGlobalStyles.push({
          id: `migrated-${Date.now()}`,
          name: '마이그레이션된 스타일',
          prompt: oldStyle.baseStyle,
          basePreset: null,
          tags: ['migrated'],
          createdAt: now,
          updatedAt: now,
          source: 'manual'
        });
      }

      // 새로운 StyleSettings 생성
      const styleSettings: StyleSettings = {
        globalStyleId: mapped.global,
        customGlobalStyles,
        characterStyleId: mapped.character,
        customCharacters,
        constraints: {
          noText: oldConstraints.noText ?? true,
          singleCut: oldConstraints.singleCut ?? true,
          fullFrame: true  // 새로운 옵션
        },
        additionalPrompt: oldImageGen.additionalPrompt || ''
      };

      return {
        ...old,
        version: '3.0.0',
        // production 설정 보존 (없으면 기본값)
        production: {
          ...DEFAULT_PRODUCTION,
          ...oldProduction
        },
        imageGeneration: {
          ...DEFAULT_IMAGE_GENERATION,
          ...oldImageGen,
          styleSettings,
          // 레거시 필드는 유지 (하위 호환)
          style: oldStyle,
          constraints: oldConstraints
        }
      };
    }
  },
  // v3.0 → v3.1 마이그레이션 (stickman 기본값 제거)
  {
    fromVersion: '3.0.0',
    toVersion: '3.1.0',
    migrate: (old: any): UnifiedSettings => {
      const oldImageGen = old.imageGeneration || {};
      const oldStyleSettings = oldImageGen.styleSettings || {};

      // stickman이 기본 캐릭터로 설정된 경우 none으로 변경
      const characterStyleId = oldStyleSettings.characterStyleId === 'stickman'
        ? 'none'
        : (oldStyleSettings.characterStyleId || 'none');

      return {
        ...old,
        version: '3.1.0',
        imageGeneration: {
          ...oldImageGen,
          styleSettings: {
            ...oldStyleSettings,
            characterStyleId
          }
        }
      };
    }
  },
  // v3.1 → v3.2 마이그레이션 (주제 키워드 추가)
  {
    fromVersion: '3.1.0',
    toVersion: '3.2.0',
    migrate: (old: any): UnifiedSettings => {
      const oldImageGen = old.imageGeneration || {};
      const oldStyleSettings = oldImageGen.styleSettings || {};

      return {
        ...old,
        version: '3.2.0',

        // 주제 설정 초기화
        topic: {
          keyword: '',
          tone: 'educational'
        },

        imageGeneration: {
          ...oldImageGen,
          styleSettings: {
            ...oldStyleSettings,
            freeformStyle: oldStyleSettings.additionalPrompt || '',
            useReferenceImageStyle: true,
            // 캐릭터 스타일을 none으로 강제 변경 (프리셋 제거 대비)
            characterStyleId: oldStyleSettings.characterStyleId === 'none'
              ? 'none'
              : (oldStyleSettings.characterStyleId === 'custom' ? 'custom' : 'none')
          }
        }
      };
    }
  }
];

// 버전 비교
export const compareVersions = (v1: string, v2: string): number => {
  const parts1 = v1.split('.').map(Number);
  const parts2 = v2.split('.').map(Number);

  for (let i = 0; i < Math.max(parts1.length, parts2.length); i++) {
    const p1 = parts1[i] || 0;
    const p2 = parts2[i] || 0;
    if (p1 > p2) return 1;
    if (p1 < p2) return -1;
  }
  return 0;
};

// 마이그레이션 실행
export const migrateSettings = (settings: any, fromVersion: string): UnifiedSettings => {
  let current = settings;
  let currentVersion = fromVersion;

  for (const migration of MIGRATIONS) {
    if (compareVersions(currentVersion, migration.fromVersion) === 0) {
      current = migration.migrate(current);
      currentVersion = migration.toVersion;
    }
  }

  return current as UnifiedSettings;
};
