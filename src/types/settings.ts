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

// 기본 프롬프트 모듈
export const DEFAULT_PROMPT_MODULES: PromptModule[] = [
  {
    id: 'cinematic-quality',
    name: '시네마틱 품질',
    category: 'quality',
    enabled: true,
    order: 1,
    template: 'Cinematic quality, professional lighting, movie scene composition, 8K resolution detail'
  },
  {
    id: 'korean-characters',
    name: '한국인 캐릭터',
    category: 'character',
    enabled: false,
    order: 2,
    template: 'Korean ethnicity characters only, authentic Korean features and styling'
  },
  {
    id: 'no-text',
    name: '텍스트 제거',
    category: 'constraint',
    enabled: true,
    order: 3,
    template: 'NO text, NO watermarks, NO logos, NO subtitles in the image itself, NO UI elements'
  },
  {
    id: 'single-shot',
    name: '단일 컷',
    category: 'constraint',
    enabled: true,
    order: 4,
    template: 'Single continuous shot, NO split screens, NO multiple panels, NO collage'
  },
  {
    id: 'full-frame',
    name: '풀프레임 구도',
    category: 'scene',
    enabled: true,
    order: 5,
    template: 'Full edge-to-edge composition, complete 16:9 frame utilization, NO black bars'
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
    enabled: true,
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
  // 스타일
  style: {
    presetId?: string;
    customPrompt?: string;
    baseStyle: string;
  };

  // 프롬프트 모듈
  promptModules: PromptModule[];

  // 추가 프롬프트
  additionalPrompt: string;
  negativePrompt: string;

  // 제약조건 (기존 호환)
  constraints: ImageConstraints;

  // 참조 이미지
  referenceImages: ReferenceImagePool;

  // AI 향상
  aiEnhancement: {
    enabled: boolean;
    creativity: number; // 0-1
    consistency: number; // 0-1
  };
}

export const DEFAULT_IMAGE_GENERATION: ImageGenerationSettings = {
  style: {
    baseStyle: '',
    presetId: 'stickman'
  },
  promptModules: DEFAULT_PROMPT_MODULES,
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
  }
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

export interface VideoOutputSettings {
  resolution: {
    preset: ResolutionPreset;
    width: number;
    height: number;
  };

  encoding: {
    fps: 24 | 30 | 60;
    gpuAcceleration: GpuAcceleration;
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
    gpuAcceleration: 'auto'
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
}

export const DEFAULT_API_SETTINGS: ApiSettings = {
  geminiApiKey: '',
  elevenLabsApiKey: '',
  openaiApiKey: '',
  anthropicApiKey: ''
};

// ============================================================
// 통합 설정 (런타임)
// ============================================================

export interface UnifiedSettings {
  version: string;

  contentType: ContentTypeSettings;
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
  version: '2.0.0',
  contentType: {
    platform: 'youtube',
    aspectRatio: '16:9',
    orientation: 'landscape',
    recommendedStyles: ['cinematic', 'ghibli', 'pixar']
  },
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

// v1.x → v2.0 마이그레이션 (기존 설정과의 호환)
export const MIGRATIONS: SettingsMigration[] = [
  {
    fromVersion: '1.0.0',
    toVersion: '2.0.0',
    migrate: (old: any): UnifiedSettings => {
      return {
        ...DEFAULT_UNIFIED_SETTINGS,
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
            voiceId: old.voice_id || DEFAULT_AUDIO.tts.voiceId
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
