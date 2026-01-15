/**
 * Ganasu Studio Desktop - 타입 정의
 * 원본 yt-studio-lite에서 이식
 */

// 설정 시스템 타입 내보내기
export * from './settings';

// 애니메이션 효과 타입 내보내기
export * from './animation';

// STT (Speech-to-Text) 타입 내보내기
export * from './stt';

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

// ===== 이미지 생성 모델 =====

export type ImageModelType = 'nano-banana' | 'nano-banana-pro';

export interface ImageModelOption {
  id: ImageModelType;
  name: string;
  description: string;
  modelId: string;  // 실제 Gemini API 모델 ID
}

export const IMAGE_MODEL_OPTIONS: ImageModelOption[] = [
  {
    id: 'nano-banana',
    name: '나노바나나',
    description: '빠른 생성, 기본 품질',
    modelId: 'gemini-2.0-flash-exp'
  },
  {
    id: 'nano-banana-pro',
    name: '나노바나나 프로',
    description: '고품질, 상세한 이미지',
    modelId: 'gemini-2.0-flash-exp-image-generation'
  }
];

export const DEFAULT_IMAGE_MODEL: ImageModelType = 'nano-banana-pro';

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

// ===== 모션 타입별 기본 강도/주파수 =====

export interface MotionDefaults {
  intensity: number;
  frequency: number;
  intensityRange: { min: number; max: number; step: number };
  frequencyRange: { min: number; max: number; step: number };
  hasIntensity: boolean;  // 강도 조절 가능 여부
  hasFrequency: boolean;  // 주파수 조절 가능 여부
}

export const MOTION_DEFAULTS: Record<MotionType, MotionDefaults> = {
  // 줌 효과 (강도 = 줌 배율 증가량)
  zoomIn: { intensity: 0.8, frequency: 1, intensityRange: { min: 0.3, max: 1.5, step: 0.1 }, frequencyRange: { min: 1, max: 1, step: 1 }, hasIntensity: true, hasFrequency: false },
  zoomOut: { intensity: 0.8, frequency: 1, intensityRange: { min: 0.3, max: 1.5, step: 0.1 }, frequencyRange: { min: 1, max: 1, step: 1 }, hasIntensity: true, hasFrequency: false },
  zoomInSlow: { intensity: 0.3, frequency: 1, intensityRange: { min: 0.1, max: 0.8, step: 0.1 }, frequencyRange: { min: 1, max: 1, step: 1 }, hasIntensity: true, hasFrequency: false },
  zoomOutSlow: { intensity: 0.3, frequency: 1, intensityRange: { min: 0.1, max: 0.8, step: 0.1 }, frequencyRange: { min: 1, max: 1, step: 1 }, hasIntensity: true, hasFrequency: false },
  // 팬 효과 (강도 조절 없음)
  panLeft: { intensity: 1, frequency: 1, intensityRange: { min: 1, max: 1, step: 1 }, frequencyRange: { min: 1, max: 1, step: 1 }, hasIntensity: false, hasFrequency: false },
  panRight: { intensity: 1, frequency: 1, intensityRange: { min: 1, max: 1, step: 1 }, frequencyRange: { min: 1, max: 1, step: 1 }, hasIntensity: false, hasFrequency: false },
  // 켄번스 (강도 = 줌 배율)
  kenBurnsLeftUp: { intensity: 0.4, frequency: 1, intensityRange: { min: 0.2, max: 0.8, step: 0.1 }, frequencyRange: { min: 1, max: 1, step: 1 }, hasIntensity: true, hasFrequency: false },
  kenBurnsRightDown: { intensity: 0.4, frequency: 1, intensityRange: { min: 0.2, max: 0.8, step: 0.1 }, frequencyRange: { min: 1, max: 1, step: 1 }, hasIntensity: true, hasFrequency: false },
  // 특수 효과 (강도 + 주파수)
  shake: { intensity: 0.03, frequency: 8, intensityRange: { min: 0.01, max: 0.1, step: 0.01 }, frequencyRange: { min: 2, max: 15, step: 1 }, hasIntensity: true, hasFrequency: true },
  pulse: { intensity: 0.15, frequency: 2, intensityRange: { min: 0.05, max: 0.4, step: 0.05 }, frequencyRange: { min: 0.5, max: 5, step: 0.5 }, hasIntensity: true, hasFrequency: true },
  breathe: { intensity: 0.1, frequency: 0.3, intensityRange: { min: 0.05, max: 0.3, step: 0.05 }, frequencyRange: { min: 0.1, max: 1, step: 0.1 }, hasIntensity: true, hasFrequency: true },
  float: { intensity: 0.05, frequency: 0.5, intensityRange: { min: 0.02, max: 0.15, step: 0.01 }, frequencyRange: { min: 0.2, max: 1.5, step: 0.1 }, hasIntensity: true, hasFrequency: true },
  rotate: { intensity: 0.08, frequency: 0.8, intensityRange: { min: 0.03, max: 0.2, step: 0.01 }, frequencyRange: { min: 0.3, max: 2, step: 0.1 }, hasIntensity: true, hasFrequency: true },
  tiltShift: { intensity: 0.6, frequency: 1, intensityRange: { min: 0.3, max: 1, step: 0.1 }, frequencyRange: { min: 1, max: 1, step: 1 }, hasIntensity: true, hasFrequency: false },
};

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
  // 업로드 오디오용 절대 타임스탬프 (선택적)
  startTime?: number;  // 절대 시작 시간 (초)
  endTime?: number;    // 절대 종료 시간 (초)
}

// ===== 씬 =====

// 씬 생성 모드 (settings.ts에서도 정의하지만 여기서도 참조용으로 정의)
export type SceneMode = 'auto' | 'fixed';

export interface Scene {
  id: string;
  subtitles: Subtitle[];
  visualPrompt: string;
  motionType: MotionType;
  aiMotionType?: MotionType;  // AI가 분석 시 결정한 원본 모션 (복원용)
  transitionType?: TransitionType;
  aiTransitionType?: TransitionType;  // AI가 분석 시 결정한 원본 전환 (복원용)
  // 모션 강도/주파수 (선택적, 기본값은 모션 타입별로 다름)
  motionIntensity?: number;   // 0.01 ~ 0.5 (기본값: 모션 타입별 기본값)
  motionFrequency?: number;   // 0.1 ~ 15 (기본값: 모션 타입별 기본값)
  imageUrl?: string;
  videoUrl?: string;
  totalDuration?: number;
  status: 'pending' | 'generating' | 'completed' | 'error';
  selected: boolean;
  // 단계별 재생성 지원 필드
  imageRetryCount?: number;
  imageError?: string;
  // 씬 통합 관리용 필드 (선택적)
  sourceMode?: SceneMode;     // 생성 시 사용된 모드 ('auto' | 'fixed')
  sequenceIndex?: number;     // 영상 내 순서 (0부터)
  timeline?: {
    startTime: number;        // 비디오 내 절대 시작 시간 (초)
    endTime: number;          // 종료 시간
    totalDuration: number;    // 씬 전체 길이
  };
  // 업로드 오디오용 필드 (선택적)
  audioSourcePath?: string;   // 업로드된 오디오 파일 경로
  audioSourceType?: 'tts' | 'uploaded';  // 오디오 소스 타입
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

// ===== 스크립트 모드 =====

export type ScriptMode = 'preserve' | 'rewrite' | 'expand';

// ===== API 결과 타입 =====

export interface ImageGenResult {
  success: boolean;
  imageData?: string;
  error?: string;
  warnings?: string[];  // 참조 이미지 로드 실패 등의 경고 메시지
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
    motionType?: string;      // 모션 효과: zoomIn, zoomOut, panLeft, panRight 등
    transitionType?: string;  // 전환 효과: fade, slide, cut 등
    motionIntensity?: number; // 모션 강도: 0.01 ~ 0.5 (기본값: 모션 타입별 기본값)
    motionFrequency?: number; // 모션 주파수: 0.1 ~ 15 Hz (shake, pulse 등에 사용)
    subtitles: Array<{
      text: string;
      audioData?: string;     // TTS용 base64 오디오
      duration: number;
      // 업로드 오디오용 절대 타임스탬프 (선택적)
      startTime?: number;     // 절대 시작 시간 (초)
      endTime?: number;       // 절대 종료 시간 (초)
    }>;
    // 업로드 오디오용 필드 (선택적)
    audioSourcePath?: string;   // 업로드된 오디오 파일 경로
    audioSourceType?: 'tts' | 'uploaded';  // 오디오 소스 타입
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
  motionIntensity?: number; // 사용자 정의 강도 (0.01 ~ 0.5)
  motionFrequency?: number; // 사용자 정의 주파수 (0.1 ~ 15)
  duration: number;
  audioData?: string;       // base64 audio data (optional)
}

// ===== 스타일 파싱 타입 (Phase 7) =====

export interface StyleParseRequest {
  type: 'text' | 'image';
  content: string;
  imageData?: string;
}

export interface StyleParseResult {
  success: boolean;
  result?: {
    name: string;
    globalStyle: {
      base: string | null;
      additionalPrompt: string;
    };
    characterStyle: {
      base: string;
      additionalPrompt: string;
    };
    constraints: {
      noText: boolean;
      singleCut: boolean;
      fullFrame: boolean;
    };
    confidence: number;
    reasoning: string;
  };
  error?: string;
}

export interface RegenerateVisualPromptRequest {
  subtitles: string[];
  currentPrompt?: string;
  globalContext?: string;
  sceneIndex?: number;
}

export interface RegenerateVisualPromptResult {
  success: boolean;
  visualPrompt?: string;
  error?: string;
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
    sceneMode?: SceneMode;  // 씬 생성 모드 ('auto' | 'fixed')
    stylePrompt?: string;
  }): Promise<ScriptAnalysisResult>;
  generateImage(prompt: string, options: {
    style?: string;
    characterRef?: string;
    aspectRatio?: string;  // 지원 모델: gemini-2.5-flash-image, gemini-3-pro-image-preview
    imageSize?: '1K' | '2K' | '4K';  // gemini-3-pro-image-preview 전용 (4K 고품질)
    referenceImages?: string[];  // 참조 이미지 base64 데이터 배열
    seed?: number;  // 배치 이미지 일관성을 위한 시드값
    model?: string;  // 이미지 생성 모델 (Gemini 모델 ID)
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
  parseStyle(request: StyleParseRequest): Promise<StyleParseResult>;
  regenerateVisualPrompt(request: RegenerateVisualPromptRequest): Promise<RegenerateVisualPromptResult>;

  // 음성 인식 (STT) - TranscribeOptions, TranscribeResult는 './stt'에서 re-export됨
  transcribeAudio(audioPath: string, options?: { languageCode?: string; timestampGranularity?: 'word' | 'character'; numSpeakers?: number; tagAudioEvents?: boolean }): Promise<{
    success: boolean;
    text?: string;
    words?: Array<{ text: string; start: number; end: number; type: 'word' | 'punctuation' | 'spacing'; speakerId?: string; confidence?: number }>;
    languageCode?: string;
    totalDuration?: number;
    error?: string;
  }>;
  saveUploadedAudio(bufferData: number[], fileName: string, projectId?: string): Promise<{ success: boolean; savedPath?: string; duration?: number; error?: string }>;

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
  downloadAllImages(images: { data: string; filename: string }[], folderPath: string): Promise<{ success: boolean; savedCount: number; error?: string }>;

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

  // 자동 업데이트
  checkForUpdates(): Promise<{ updateInfo?: { version: string } } | null>;
  downloadUpdate(): Promise<boolean>;
  installUpdate(): Promise<void>;
  getVersion(): Promise<string>;
  onUpdateStatus(callback: (status: UpdateStatus) => void): () => void;

  // 인증 (비밀번호 보호)
  authInit(): Promise<AuthInitResult>;
  authVerify(password: string): Promise<AuthResult>;
  authCheck(): Promise<{ isAuthenticated: boolean }>;
  authExit(): Promise<void>;
}

// ===== 자동 업데이트 타입 =====

export interface UpdateStatus {
  status: 'checking' | 'available' | 'not-available' | 'downloading' | 'downloaded' | 'error';
  info?: {
    version: string;
    releaseNotes?: string;
  };
  progress?: {
    percent: number;
    bytesPerSecond: number;
  };
  error?: string;
}

// ===== 인증 타입 =====

export interface AuthInitResult {
  success: boolean;
  error?: 'no_internet' | 'fetch_failed' | 'version_mismatch';
  minVersion?: string;
  currentVersion?: string;
}

export interface AuthResult {
  success: boolean;
  error?: string;
  attemptsLeft?: number;
}

// ===== Window 타입 확장 =====

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}
