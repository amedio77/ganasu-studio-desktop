/**
 * Ganasu Studio Desktop - 타입 정의
 * 원본 yt-studio-lite에서 이식
 */

// 설정 시스템 타입 내보내기
export * from './settings';

// ===== 모션 타입 (14가지) =====

export type MotionType =
  | 'zoomIn' | 'zoomOut' | 'panLeft' | 'panRight'
  | 'zoomInSlow' | 'zoomOutSlow'
  | 'shake' | 'pulse'
  | 'kenBurnsLeftUp' | 'kenBurnsRightDown'
  | 'rotate' | 'tiltShift'
  | 'breathe' | 'float';

// ===== 전환 효과 (11가지) =====

export type TransitionType =
  | 'cut'
  | 'fade'
  | 'crossfade'
  | 'slideLeft' | 'slideRight' | 'slideUp' | 'slideDown'
  | 'zoomFade'
  | 'blur'
  | 'wipeLeft' | 'wipeRight';

// ===== 이미지 스타일 설정 =====

export interface ImageConstraints {
  singleCut: boolean;
  noText: boolean;
  cinematicBg: boolean;
  koreanCharacters: boolean;
  nightMood: boolean;
  vibrantColors: boolean;
}

export interface StyleConfig {
  baseStyle: string;
  additionalPrompt: string;
  constraints: ImageConstraints;
  globalStyleFromFile: string;
  storyContext?: string;
  mainCharacters?: string[];
}

export interface ConstraintOption {
  key: keyof ImageConstraints;
  label: string;
  description: string;
  prompt: string;
}

// ===== 기본 제약조건 =====

export const DEFAULT_CONSTRAINTS: ImageConstraints = {
  singleCut: true,
  noText: true,
  cinematicBg: true,
  koreanCharacters: false,
  nightMood: false,
  vibrantColors: true,
};

export const CONSTRAINT_OPTIONS: ConstraintOption[] = [
  {
    key: 'singleCut',
    label: '단일 컷 강제',
    description: '분할/콜라주 금지',
    prompt: 'Single unified composition, one continuous scene. NO panel division, NO split screen, NO collage, NO multiple frames'
  },
  {
    key: 'noText',
    label: '텍스트 금지',
    description: '글자/워터마크 제거',
    prompt: 'NO text, NO letters, NO words, NO captions, NO watermarks in the image'
  },
  {
    key: 'cinematicBg',
    label: '시네마틱 배경',
    description: '16:9 풀프레임',
    prompt: 'FULL 16:9 cinematic background, edge-to-edge coverage, no empty borders'
  },
  {
    key: 'koreanCharacters',
    label: '한국인 캐릭터',
    description: '인물은 한국인으로',
    prompt: 'Korean people only, Korean ethnicity characters, Korean facial features'
  },
  {
    key: 'nightMood',
    label: '야간 분위기',
    description: '밤/어두운 조명',
    prompt: 'Night time atmosphere, dark ambient lighting, moonlight or artificial lights'
  },
  {
    key: 'vibrantColors',
    label: '생동감 색상',
    description: '밝고 선명한 색상',
    prompt: 'Vibrant colors, high saturation, visually striking palette'
  }
];

// ===== 스타일 프리셋 (11개) =====

export interface StylePreset {
  name: string;
  prompt: string;
}

export const STYLE_PRESETS: Record<string, StylePreset> = {
  stickman: {
    name: '🎨 화이트 스틱맨',
    prompt: '귀여운 하얀색 스틱맨 캐릭터, 굵은 검은색 테두리, 플랫 벡터 일러스트레이션 스타일, 선명한 색상, 모던한 디자인'
  },
  paperbag: {
    name: '🛍️ 봉투머리 스틱맨',
    prompt: '귀여운 하얀색 스틱맨 캐릭터. 머리는 아무런 장식이나 스티커가 없는 깨끗한 갈색 종이봉투(봉지) 스타일이며, 단순한 검은색 스마일 얼굴만 그려져 있음. 굵고 선명한 검은색 테두리. 아주 깔끔하고 단순한 플랫 벡터 일러스트레이션 스타일. 모던하고 미니멀한 디자인'
  },
  ghibli: {
    name: '🌸 지브리 애니메이션',
    prompt: 'Studio Ghibli animation style, soft watercolor backgrounds, warm lighting, detailed hand-drawn characters, nostalgic atmosphere, Hayao Miyazaki inspired, gentle color palette, whimsical and dreamlike'
  },
  pixar: {
    name: '🎬 픽사 3D',
    prompt: 'Pixar 3D animation style, expressive cartoon characters, vibrant colors, soft global illumination, detailed textures, cinematic lighting, family-friendly aesthetic, high quality render'
  },
  watercolor: {
    name: '🎎 동양화 수채화',
    prompt: 'Traditional East Asian watercolor painting style, ink wash technique, delicate brushstrokes, muted elegant colors, misty atmospheric perspective, zen minimalist aesthetic, rice paper texture'
  },
  minimal: {
    name: '✨ 미니멀 플랫',
    prompt: 'Minimalist flat illustration, geometric shapes, limited color palette, clean lines, modern design, bold compositions, negative space, contemporary graphic style'
  },
  retro: {
    name: '👾 레트로 픽셀아트',
    prompt: 'Retro 16-bit pixel art style, vibrant nostalgic colors, chunky pixels, classic video game aesthetic, detailed sprite work, CRT monitor glow effect'
  },
  webtoon: {
    name: '📱 웹툰 스타일',
    prompt: 'Korean webtoon style, clean line art, soft cel shading, expressive characters, vibrant colors, manhwa aesthetic, digital illustration, modern comic style'
  },
  realistic: {
    name: '📷 시네마틱 실사',
    prompt: 'Cinematic photorealistic style, dramatic lighting, film grain, shallow depth of field, movie poster aesthetic, high contrast, professional cinematography. IMPORTANT: KOREAN ACTORS ONLY, Korean ethnicity, Korean facial features, East Asian appearance. NOT animated, NOT cartoon, NOT anime, NOT illustration, NOT CGI, NOT 3D render. Real human photography, live-action movie still, 35mm film look'
  },
  ukiyoe: {
    name: '🏯 우키요에 에도',
    prompt: 'A still frame from an Edo-period historical animation, exact Ukiyo-e influenced art style, featuring thick bold black ink outlines, flat 2D coloring without shading, muted traditional Japanese pigments, low saturation, heavily textured vintage rice paper finish, parallel projection'
  },
  military: {
    name: '🎖️ 현대 군사',
    prompt: 'Modern military documentary style, realistic tactical gear and uniforms, cinematic battlefield atmosphere, dramatic lighting with smoke and dust particles, high-tech military equipment, professional soldier characters, camouflage patterns, strategic command center aesthetic, photorealistic rendering. IMPORTANT: Korean military personnel, Korean soldiers, Korean ethnicity, East Asian appearance'
  },
  refStickman: {
    name: '🖼️ 참조이미지 스틱맨',
    prompt: 'Maintain EXACT character design from reference image. Same head shape, same body proportions, same color scheme. White stickman body with characteristic head. Environmental Storytelling: Create contextual backgrounds that match the script content. Korean Webtoon Aesthetic: Bold black outlines, cell shading style, character and background integrated as one cohesive manga scene.'
  }
};

export const DEFAULT_STYLE = STYLE_PRESETS.stickman.prompt;

// ===== 캐릭터 참조 프리셋 =====

export interface CharacterPreset {
  id: string;
  name: string;
  file: string;
  description: string;
}

export const CHARACTER_PRESETS: CharacterPreset[] = [
  { id: 'paperbag', name: '🛍️ 봉투머리', file: 'paperbag-stickman.png', description: '깨끗한 종이봉투 머리' },
  { id: 'cat', name: '🐱 고양이', file: 'cat-stickman.png', description: '오렌지색 폴리곤 고양이' },
  { id: 'whitetiger', name: '🐯 백호', file: 'whitetiger-stickman.png', description: '王 마크 백호' },
  { id: 'monkey', name: '🐵 원숭이', file: 'monkey-stickman.png', description: '선글라스 원숭이' },
  { id: 'foxmask', name: '🦊 여우가면', file: 'foxmask-stickman.png', description: '키츠네 여우가면 소녀' },
  { id: 'rabbit', name: '🐰 토끼', file: 'rabbit-stickman.png', description: '폴리곤 토끼' },
  { id: 'tigergirl', name: '🎀 백호녀', file: 'tigergirl-stickman.png', description: '리본 달린 귀여운 호랑이' },
];

// ===== 모션 옵션 =====

export const MOTION_OPTIONS: { value: MotionType; label: string; icon: string }[] = [
  { value: 'zoomIn', label: '줌인', icon: '🔍' },
  { value: 'zoomOut', label: '줌아웃', icon: '🔎' },
  { value: 'zoomInSlow', label: '느린 줌인', icon: '🎬' },
  { value: 'zoomOutSlow', label: '느린 줌아웃', icon: '🎥' },
  { value: 'panLeft', label: '좌로 이동', icon: '⬅️' },
  { value: 'panRight', label: '우로 이동', icon: '➡️' },
  { value: 'kenBurnsLeftUp', label: '켄번스 ↖', icon: '↖️' },
  { value: 'kenBurnsRightDown', label: '켄번스 ↘', icon: '↘️' },
  { value: 'shake', label: '흔들림', icon: '📳' },
  { value: 'pulse', label: '펄스', icon: '💓' },
  { value: 'rotate', label: '회전', icon: '🔄' },
  { value: 'tiltShift', label: '틸트', icon: '🎯' },
  { value: 'breathe', label: '호흡', icon: '🌬️' },
  { value: 'float', label: '부유', icon: '☁️' },
];

// ===== 전환 효과 옵션 =====

export const TRANSITION_OPTIONS: { value: TransitionType; label: string; icon: string }[] = [
  { value: 'cut', label: '컷', icon: '✂️' },
  { value: 'fade', label: '페이드', icon: '🌅' },
  { value: 'crossfade', label: '크로스페이드', icon: '🔀' },
  { value: 'slideLeft', label: '좌 슬라이드', icon: '⬅️' },
  { value: 'slideRight', label: '우 슬라이드', icon: '➡️' },
  { value: 'slideUp', label: '상 슬라이드', icon: '⬆️' },
  { value: 'slideDown', label: '하 슬라이드', icon: '⬇️' },
  { value: 'zoomFade', label: '줌 페이드', icon: '🔭' },
  { value: 'blur', label: '블러', icon: '🌫️' },
  { value: 'wipeLeft', label: '좌 와이프', icon: '🧹' },
  { value: 'wipeRight', label: '우 와이프', icon: '🧽' },
];

// ===== TTS 음성 =====

export const TTS_VOICES: { value: string; label: string }[] = [
  { value: 'uyVNoMrnUku1dZyVEXwD', label: '기본 (한국어)' },
  { value: 'pMsXgVXv3BLzUgSXRplE', label: 'Aria (여성, 자연스러운)' },
  { value: 'nPczCjzI2devNBz1zQrb', label: 'Brian (남성, 내레이션)' },
  { value: '21m00Tcm4TlvDq8ikWAM', label: 'Rachel (여성, 차분한)' },
  { value: 'AZnzlk1XvdvUeBnXmlld', label: 'Domi (여성, 활발한)' },
  { value: 'EXAVITQu4vr4xnSDxMaL', label: 'Bella (여성, 따뜻한)' },
];

// ===== 자막 =====

export interface Subtitle {
  text: string;
  audioUrl?: string;
  duration?: number;
  // 단계별 재생성 지원 필드
  audioStatus?: 'pending' | 'generating' | 'completed' | 'error';
  audioRetryCount?: number;
  audioError?: string;
}

// ===== 씬 =====

export interface Scene {
  id: string;
  subtitles: Subtitle[];
  visualPrompt: string;
  motionType: MotionType;
  transitionType?: TransitionType;
  imageUrl?: string;
  videoUrl?: string;
  totalDuration?: number;
  status: 'pending' | 'generating' | 'completed' | 'error';
  selected: boolean;
  // 단계별 재생성 지원 필드
  imageRetryCount?: number;
  imageError?: string;
}

// ===== 재생성 상태 통계 =====

export interface RegenerationStats {
  images: {
    completed: number;
    failed: number;
    pending: number;
    total: number;
  };
  tts: {
    completed: number;
    failed: number;
    pending: number;
    total: number;
  };
}

// ===== 커스텀 스타일 =====

export interface CustomStyle {
  name: string;
  prompt: string;
}

// ===== 스크립트 모드 =====

export type ScriptMode = 'preserve' | 'regenerate';

// ===== 프롬프트 빌더 =====

export const buildImagePrompt = (
  visualPrompt: string,
  config: StyleConfig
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
  for (const option of CONSTRAINT_OPTIONS) {
    if (config.constraints[option.key]) {
      constraintTexts.push(option.prompt);
    }
  }

  if (constraintTexts.length > 0) {
    parts.push(`CONSTRAINTS: ${constraintTexts.join('. ')}`);
  }

  // 실사 스타일 네거티브 프롬프트
  const isRealisticStyle = config.baseStyle && (
    config.baseStyle.toLowerCase().includes('realistic') ||
    config.baseStyle.toLowerCase().includes('photorealistic') ||
    config.baseStyle.includes('실사') ||
    config.baseStyle.includes('군사')
  );

  if (isRealisticStyle) {
    parts.push('NEGATIVE: anime, cartoon, illustration, animated, CGI, 3D render, digital art, drawing, sketch');
  }

  return parts.join('. ');
};

// ===== 마크다운 파서 =====

export const parseStyleMarkdown = (content: string): string => {
  const lines = content.split('\n');
  const instructions: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('#')) continue;
    if (!trimmed) continue;
    const cleaned = trimmed.replace(/^[-*]\s*/, '');
    if (cleaned) {
      instructions.push(cleaned);
    }
  }

  return instructions.join(' ');
};

// ===== API 결과 타입 =====

export interface ImageGenResult {
  success: boolean;
  imageData?: string;
  error?: string;
}

export interface TTSResult {
  success: boolean;
  audioData?: ArrayBuffer;
  duration?: number;
  error?: string;
}

// ===== 진행률 타입 =====

export interface ProgressInfo {
  type: 'image' | 'audio' | 'encode';
  current: number;
  total: number;
  percent: number;
  stage: string;
}

// ===== 앱 정보 =====

export interface AppInfo {
  version: string;
  name: string;
  userData: string;
  temp: string;
}

// ===== 인코딩 진행률 =====

export interface EncodeProgressInfo extends ProgressInfo {
  fps?: number;
}

// ===== 스크립트 분석 결과 =====

export interface ScriptAnalysisResult {
  success: boolean;
  scenes?: Array<{
    texts: string[];
    visualPrompt: string;
    motionType: string;
    transitionType?: string;
  }>;
  globalContext?: string;
  mainCharacters?: string[];
  totalTextLength?: number;
  error?: string;
}

// 저장된 스크립트 분석 결과
export interface StoredScriptAnalysisResult {
  timestamp: string;
  input: {
    script: string;
    scriptMode: string;
    targetSceneCount: number;
    targetDuration: number;
    subtitlesPerScene: string;
  };
  output: {
    sceneCount: number;
    totalChars: number;
    globalContext: string;
    mainCharacters: string[];
  };
  scenes: {
    index: number;
    textCount: number;
    totalChars: number;
    avgCharsPerText: number;
    texts: { index: number; chars: number; text: string }[];
    visualPrompt: string;
    motionType: string;
    transitionType: string;
  }[];
  rawResponse?: string;
}

export interface ScriptAnalysisHistoryItem {
  fileName: string;
  timestamp: string;
}

// ===== Direct 인코딩 옵션 =====

export interface DirectEncodeOptions {
  scenes: Array<{
    id: string;
    imageData: string;
    subtitles: Array<{
      text: string;
      audioData?: string;
      duration: number;
    }>;
  }>;
  outputPath: string;
  enableSubtitle: boolean;
  resolution: { width: number; height: number };
  fps: number;
  bitrate: string;
  codec: 'h264' | 'h265';
}

export interface DirectEncodeResult {
  success: boolean;
  outputPath?: string;
  error?: string;
}

// ===== Python/MoviePy 타입 =====

export interface PythonStatus {
  pythonAvailable: boolean;
  moviepyInstalled: boolean;
  pythonVersion?: string;
  scriptPath: string;
}

// Python 환경 상세 상태 (설정 위저드용)
export interface PythonEnvironmentStatus {
  pythonAvailable: boolean;
  pythonVersion?: string;
  pythonPath?: string;
  usingEmbeddedPython: boolean;
  moviepyInstalled: boolean;
  moviepyVersion?: string;
  pillowInstalled: boolean;
  pillowVersion?: string;
  numpyInstalled: boolean;
  numpyVersion?: string;
  ffmpegAvailable: boolean;
  nvencAvailable: boolean;
  allRequirementsMet: boolean;
  missingPackages: string[];
  installCommand?: string;
  scriptPath: string;
}

export interface MoviePyEncodeOptions {
  scenes: MoviePySceneData[];
  outputPath: string;
  resolution: { width: number; height: number };
  fps: number;
  gpuAcceleration?: 'auto' | 'gpu' | 'cpu';  // GPU 가속 옵션
}

export interface MoviePySceneData {
  id: string;
  imageData: string;        // base64 data URL
  motionType?: string;      // zoomIn, zoomOut, panLeft, panRight, etc.
  duration: number;
  audioData?: string;       // base64 audio data (optional)
}

// ===== Electron API 타입 =====

export interface ElectronAPI {
  // 앱 정보
  getAppInfo(): Promise<AppInfo>;

  // 설정 (localStorage 대체)
  storeGet<T>(key: string, defaultValue?: T): Promise<T>;
  storeSet(key: string, value: unknown): Promise<boolean>;

  // 다이얼로그
  showSaveDialog(options: {
    title?: string;
    defaultPath?: string;
    filters?: { name: string; extensions: string[] }[];
  }): Promise<{ canceled: boolean; filePath?: string }>;
  showOpenDialog(options: {
    title?: string;
    defaultPath?: string;
    filters?: { name: string; extensions: string[] }[];
    properties?: ('openFile' | 'openDirectory' | 'multiSelections')[];
  }): Promise<{ canceled: boolean; filePaths: string[] }>;

  // AI API 호출
  analyzeScript(script: string, options?: {
    projectId?: string;  // 프로젝트에 결과 저장
    targetSceneCount?: number;
    targetDuration?: number;
    subtitlesPerScene?: string;
    scriptMode?: ScriptMode;
    stylePrompt?: string;
  }): Promise<ScriptAnalysisResult>;
  generateImage(prompt: string, options: {
    style?: string;
    characterRef?: string;
    aspectRatio?: string;
    referenceImages?: string[];  // 참조 이미지 base64 데이터 배열
  }): Promise<ImageGenResult>;
  generateTTS(text: string, voiceId: string, options?: {
    stability?: number;
    similarity?: number;
  }): Promise<TTSResult>;
  getVoices(): Promise<{
    success: boolean;
    voices?: Array<{ voice_id: string; name: string }>;
    error?: string;
  }>;
  testElevenLabs(voiceId?: string): Promise<{ success: boolean; message: string }>;
  validateApiKey(type: 'gemini' | 'elevenlabs', apiKey: string): Promise<boolean>;

  // 프로젝트 관리 (향후)
  createProject(name: string): Promise<unknown>;
  saveProject(project: unknown): Promise<boolean>;
  loadProject(projectId: string): Promise<unknown>;
  getRecentProjects(): Promise<unknown[]>;
  deleteProject(projectId: string): Promise<boolean>;

  // 파일 작업 (향후)
  saveImageToProject(projectId: string, sceneId: string, imageData: string): Promise<string>;
  saveAudioToProject(projectId: string, sceneId: string, subtitleId: string, audioData: ArrayBuffer): Promise<string>;
  getProjectPath(projectId: string): Promise<string>;
  readStaticImage(relativePath: string): Promise<string | null>;

  // 스크립트 분석 이력
  loadLatestScriptAnalysis(projectId: string): Promise<StoredScriptAnalysisResult | null>;
  getScriptAnalysisHistory(projectId: string): Promise<ScriptAnalysisHistoryItem[]>;
  loadScriptAnalysis(projectId: string, fileName: string): Promise<StoredScriptAnalysisResult | null>;

  // 비디오 인코딩
  encodeVideo(options: unknown): Promise<string>;
  encodeVideoDirect(options: DirectEncodeOptions): Promise<DirectEncodeResult>;
  cancelEncode(): Promise<boolean>;

  // Python/MoviePy (부드러운 Ken Burns 효과)
  checkPython(): Promise<PythonStatus>;
  checkPythonDetailed(): Promise<PythonEnvironmentStatus>;
  installPythonRequirements(): Promise<{ success: boolean; output: string; error?: string }>;
  encodeVideoMoviePy(options: MoviePyEncodeOptions): Promise<DirectEncodeResult>;

  // 큐 관리
  getQueueStatus(): Promise<unknown>;
  cancelCurrentTask(): Promise<boolean>;

  // 진행률 리스너
  onProgress(callback: (info: ProgressInfo | EncodeProgressInfo) => void): () => void;
  onQueueUpdate(callback: (status: unknown) => void): () => void;
  onError(callback: (error: { message: string; type?: string; details?: unknown }) => void): () => void;
}

// ===== Window 타입 확장 =====

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}
