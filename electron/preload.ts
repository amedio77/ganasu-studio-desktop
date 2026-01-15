/**
 * Electron Preload Script
 *
 * Context Bridge를 통해 Renderer Process에 안전하게 API 노출
 */

import { contextBridge, ipcRenderer, IpcRendererEvent } from 'electron';

// ==================== 타입 정의 ====================

export type ScriptMode = 'preserve' | 'regenerate';

/**
 * 씬 생성 모드
 * - 'auto': AI가 시각적 맥락에 따라 씬 분할 (기존 방식)
 * - 'fixed': 문장당 1씬 = 1이미지 (신규)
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

export interface ElevenLabsVoice {
  voice_id: string;
  name: string;
  preview_url: string;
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

export interface ElectronAPI {
  // App Info
  getAppInfo: () => Promise<AppInfo>;

  // Settings
  storeGet: <T>(key: string, defaultValue?: T) => Promise<T>;
  storeSet: (key: string, value: unknown) => Promise<boolean>;

  // Dialogs
  showSaveDialog: (options: SaveDialogOptions) => Promise<SaveDialogResult>;
  showOpenDialog: (options: OpenDialogOptions) => Promise<OpenDialogResult>;

  // AI API Calls
  analyzeScript: (script: string, options?: ScriptAnalysisOptions) => Promise<ScriptAnalysisResult>;
  generateImage: (prompt: string, options?: ImageGenOptions) => Promise<ImageGenResult>;
  generateTTS: (text: string, voiceId: string, options?: TTSOptions) => Promise<TTSResult>;
  getVoices: () => Promise<VoicesResult>;
  testElevenLabs: (voiceId?: string) => Promise<{ success: boolean; message: string }>;
  validateApiKey: (type: 'gemini' | 'elevenlabs', apiKey: string) => Promise<boolean>;
  parseStyle: (request: StyleParseRequest) => Promise<StyleParseResult>;
  regenerateVisualPrompt: (request: RegenerateVisualPromptRequest) => Promise<RegenerateVisualPromptResult>;

  // Speech-to-Text (STT)
  transcribeAudio: (audioPath: string, options?: TranscribeOptions) => Promise<TranscribeResult>;
  saveUploadedAudio: (bufferData: number[], fileName: string, projectId?: string) => Promise<SaveUploadedAudioResult>;

  // Project Management
  createProject: (name: string) => Promise<Project>;
  saveProject: (project: Project) => Promise<boolean>;
  loadProject: (projectId: string) => Promise<Project>;
  getRecentProjects: () => Promise<ProjectSummary[]>;
  deleteProject: (projectId: string) => Promise<boolean>;

  // File Operations
  saveImageToProject: (projectId: string, sceneId: string, imageData: string) => Promise<string>;
  saveAudioToProject: (projectId: string, sceneId: string, subtitleId: string, audioData: ArrayBuffer) => Promise<string>;
  getProjectPath: (projectId: string) => Promise<string>;
  readStaticImage: (relativePath: string) => Promise<string | null>;
  downloadAllImages: (images: { data: string; filename: string }[], folderPath: string) => Promise<{ success: boolean; savedCount: number; error?: string }>;

  // Script Analysis History
  loadLatestScriptAnalysis: (projectId: string) => Promise<StoredScriptAnalysisResult | null>;
  getScriptAnalysisHistory: (projectId: string) => Promise<ScriptAnalysisHistoryItem[]>;
  loadScriptAnalysis: (projectId: string, fileName: string) => Promise<StoredScriptAnalysisResult | null>;

  // Video Encoding
  encodeVideo: (options: EncodeOptions) => Promise<string>;
  encodeVideoDirect: (options: DirectEncodeOptions) => Promise<DirectEncodeResult>;
  cancelEncode: () => Promise<boolean>;

  // Ken Burns 렌더러
  getKenBurnsRenderers: () => Promise<KenBurnsRenderersResult>;
  setKenBurnsRenderer: (type: KenBurnsRendererType) => Promise<KenBurnsRendererResult>;
  getKenBurnsRenderer: () => Promise<KenBurnsRendererResult>;

  // Python/MoviePy (부드러운 Ken Burns 효과)
  checkPython: () => Promise<PythonStatus>;
  checkPythonDetailed: () => Promise<PythonEnvironmentStatus>;
  installPythonRequirements: () => Promise<{ success: boolean; output: string; error?: string }>;
  encodeVideoMoviePy: (options: MoviePyEncodeOptions) => Promise<DirectEncodeResult>;

  // Queue Management
  getQueueStatus: () => Promise<QueueStatus>;
  cancelCurrentTask: () => Promise<boolean>;

  // Progress Listeners
  onProgress: (callback: (progress: ProgressInfo) => void) => () => void;
  onQueueUpdate: (callback: (status: QueueStatus) => void) => () => void;
  onError: (callback: (error: ErrorInfo) => void) => () => void;

  // Auto Update
  checkForUpdates: () => Promise<{ updateInfo?: { version: string } } | null>;
  downloadUpdate: () => Promise<boolean>;
  installUpdate: () => Promise<void>;
  getVersion: () => Promise<string>;
  onUpdateStatus: (callback: (status: UpdateStatus) => void) => () => void;

  // Authentication
  authInit: () => Promise<AuthInitResult>;
  authVerify: (password: string) => Promise<AuthResult>;
  authCheck: () => Promise<{ isAuthenticated: boolean }>;
  authExit: () => Promise<void>;
}

interface UpdateStatus {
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

interface AuthInitResult {
  success: boolean;
  error?: 'no_internet' | 'fetch_failed' | 'version_mismatch';
  minVersion?: string;
  currentVersion?: string;
}

interface AuthResult {
  success: boolean;
  error?: string;
  attemptsLeft?: number;
}

// ==================== 타입 선언 ====================

interface AppInfo {
  version: string;
  name: string;
  userData: string;
  temp: string;
}

interface SaveDialogOptions {
  title?: string;
  defaultPath?: string;
  filters?: { name: string; extensions: string[] }[];
}

interface SaveDialogResult {
  canceled: boolean;
  filePath?: string;
}

interface OpenDialogOptions {
  title?: string;
  defaultPath?: string;
  filters?: { name: string; extensions: string[] }[];
  properties?: ('openFile' | 'openDirectory' | 'multiSelections')[];
}

interface OpenDialogResult {
  canceled: boolean;
  filePaths: string[];
}

interface ImageGenOptions {
  style?: string;
  characterRef?: string;
  characterDescription?: string;
  aspectRatio?: string;  // 지원 모델: gemini-2.5-flash-image, gemini-3-pro-image-preview
  imageSize?: '1K' | '2K' | '4K';  // gemini-3-pro-image-preview 전용 (4K 고품질)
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

interface VoicesResult {
  success: boolean;
  voices?: ElevenLabsVoice[];
  error?: string;
}

// Phase 7: 스마트 스타일 입력 타입
interface StyleParseRequest {
  type: 'text' | 'image';
  content: string;
  imageData?: string;
}

interface StyleParseResult {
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
}

interface RegenerateVisualPromptRequest {
  subtitles: string[];
  currentPrompt?: string;
  globalContext?: string;
  sceneIndex?: number;
}

interface RegenerateVisualPromptResult {
  success: boolean;
  visualPrompt?: string;
  error?: string;
}

// STT (Speech-to-Text) 타입
interface TranscribeOptions {
  languageCode?: string;
  timestampGranularity?: 'word' | 'character';
  numSpeakers?: number;
  tagAudioEvents?: boolean;
}

interface TranscribeResult {
  success: boolean;
  text?: string;
  words?: TranscribedWord[];
  languageCode?: string;
  totalDuration?: number;
  error?: string;
}

interface TranscribedWord {
  text: string;
  start: number;
  end: number;
  type: 'word' | 'punctuation' | 'spacing';
  speakerId?: string;
  confidence?: number;
}

interface SaveUploadedAudioResult {
  success: boolean;
  savedPath?: string;
  duration?: number;
  error?: string;
}

interface Project {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  settings: ProjectSettings;
  scenes: Scene[];
}

interface ProjectSettings {
  style: string;
  voice: string;
  resolution: { width: number; height: number };
  fps: number;
  subtitlesPerScene: string;
}

interface Scene {
  id: string;
  visualPrompt: string;
  imagePath?: string;
  subtitles: Subtitle[];
  motionType: string;
  transitionType: string;
  totalDuration: number;
  status: string;
  selected: boolean;
}

interface Subtitle {
  id: string;
  text: string;
  duration: number;
  audioPath?: string;
}

interface ProjectSummary {
  id: string;
  name: string;
  updatedAt: string;
  sceneCount: number;
  thumbnailPath?: string;
}

interface EncodeOptions {
  projectId: string;
  sceneIds: string[];
  outputPath: string;
  enableSubtitle: boolean;
  resolution: { width: number; height: number };
  fps: number;
  bitrate: string;
  codec: 'h264' | 'h265';
}

// Direct encoding (without project)
interface DirectEncodeOptions {
  scenes: DirectSceneData[];
  outputPath: string;
  enableSubtitle: boolean;
  resolution: { width: number; height: number };
  fps: number;
  bitrate: string;
  codec: 'h264' | 'h265';
}

interface DirectSceneData {
  id: string;
  imageData: string;        // base64 data URL
  motionType?: string;      // 모션 효과: zoomIn, zoomOut, panLeft, panRight 등
  transitionType?: string;  // 전환 효과: fade, slide, cut 등
  motionIntensity?: number; // 모션 강도: 0.01 ~ 0.5 (기본값: 모션 타입별 기본값)
  motionFrequency?: number; // 모션 주파수: 0.1 ~ 15 Hz (shake, pulse 등에 사용)
  subtitles: DirectSubtitleData[];
}

interface DirectSubtitleData {
  text: string;
  audioData?: string;       // base64 data URL
  duration: number;
}

interface DirectEncodeResult {
  success: boolean;
  outputPath?: string;
  error?: string;
}

// Ken Burns 렌더러 타입
type KenBurnsRendererType = 'auto' | 'sharp' | 'webgpu';

interface KenBurnsRendererStatus {
  type: KenBurnsRendererType;
  name: string;
  available: boolean;
  description: string;
  gpuInfo?: string;
}

interface KenBurnsRenderersResult {
  success: boolean;
  renderers?: KenBurnsRendererStatus[];
  error?: string;
}

interface KenBurnsRendererResult {
  success: boolean;
  type?: KenBurnsRendererType;
  error?: string;
}

// Python/MoviePy types
interface PythonStatus {
  pythonAvailable: boolean;
  moviepyInstalled: boolean;
  pythonVersion?: string;
  scriptPath: string;
}

// Python 환경 상세 상태 (설정 위저드용)
interface PythonEnvironmentStatus {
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

interface MoviePyEncodeOptions {
  scenes: MoviePySceneData[];
  outputPath: string;
  resolution: { width: number; height: number };
  fps: number;
}

interface MoviePySceneData {
  id: string;
  imageData: string;        // base64 data URL
  motionType?: string;      // zoomIn, zoomOut, panLeft, panRight, etc.
  duration: number;
  audioData?: string;       // base64 audio data (optional)
}

interface QueueStatus {
  total: number;
  completed: number;
  failed: number;
  pending: number;
  running: number;
  currentItem?: string;
}

interface ProgressInfo {
  type: 'image' | 'audio' | 'encode';
  current: number;
  total: number;
  percent: number;
  stage: string;
  fps?: number;
}

interface ErrorInfo {
  type: string;
  message: string;
  details?: { message?: string; stack?: string };
}

// ==================== API 노출 ====================

const electronAPI: ElectronAPI = {
  // App Info
  getAppInfo: () => ipcRenderer.invoke('get-app-info'),

  // Settings
  storeGet: (key, defaultValue) => ipcRenderer.invoke('store-get', key, defaultValue),
  storeSet: (key, value) => ipcRenderer.invoke('store-set', key, value),

  // Dialogs
  showSaveDialog: (options) => ipcRenderer.invoke('show-save-dialog', options),
  showOpenDialog: (options) => ipcRenderer.invoke('show-open-dialog', options),

  // AI API Calls
  analyzeScript: (script, options) => ipcRenderer.invoke('analyze-script', script, options),
  generateImage: (prompt, options) => ipcRenderer.invoke('generate-image', prompt, options),
  generateTTS: (text, voiceId, options) => ipcRenderer.invoke('generate-tts', text, voiceId, options),
  getVoices: () => ipcRenderer.invoke('get-voices'),
  testElevenLabs: (voiceId) => ipcRenderer.invoke('test-elevenlabs', voiceId),
  validateApiKey: (type, apiKey) => ipcRenderer.invoke('validate-api-key', type, apiKey),
  parseStyle: (request) => ipcRenderer.invoke('parse-style', request),
  regenerateVisualPrompt: (request) => ipcRenderer.invoke('regenerate-visual-prompt', request),

  // Speech-to-Text (STT)
  transcribeAudio: (audioPath, options) => ipcRenderer.invoke('transcribe-audio', audioPath, options),
  saveUploadedAudio: (bufferData, fileName, projectId) => ipcRenderer.invoke('save-uploaded-audio', bufferData, fileName, projectId),

  // Project Management
  createProject: (name) => ipcRenderer.invoke('create-project', name),
  saveProject: (project) => ipcRenderer.invoke('save-project', project),
  loadProject: (projectId) => ipcRenderer.invoke('load-project', projectId),
  getRecentProjects: () => ipcRenderer.invoke('get-recent-projects'),
  deleteProject: (projectId) => ipcRenderer.invoke('delete-project', projectId),

  // File Operations
  saveImageToProject: (projectId, sceneId, imageData) =>
    ipcRenderer.invoke('save-image-to-project', projectId, sceneId, imageData),
  saveAudioToProject: (projectId, sceneId, subtitleId, audioData) =>
    ipcRenderer.invoke('save-audio-to-project', projectId, sceneId, subtitleId, audioData),
  getProjectPath: (projectId) => ipcRenderer.invoke('get-project-path', projectId),
  readStaticImage: (relativePath) => ipcRenderer.invoke('read-static-image', relativePath),
  downloadAllImages: (images, folderPath) => ipcRenderer.invoke('download-all-images', images, folderPath),

  // Script Analysis History
  loadLatestScriptAnalysis: (projectId) => ipcRenderer.invoke('load-latest-script-analysis', projectId),
  getScriptAnalysisHistory: (projectId) => ipcRenderer.invoke('get-script-analysis-history', projectId),
  loadScriptAnalysis: (projectId, fileName) => ipcRenderer.invoke('load-script-analysis', projectId, fileName),

  // Video Encoding
  encodeVideo: (options) => ipcRenderer.invoke('encode-video', options),
  encodeVideoDirect: (options) => ipcRenderer.invoke('encode-video-direct', options),
  cancelEncode: () => ipcRenderer.invoke('cancel-encode'),

  // Ken Burns 렌더러
  getKenBurnsRenderers: () => ipcRenderer.invoke('kenburns:get-available-renderers'),
  setKenBurnsRenderer: (type) => ipcRenderer.invoke('kenburns:set-renderer', type),
  getKenBurnsRenderer: () => ipcRenderer.invoke('kenburns:get-renderer'),

  // Python/MoviePy (부드러운 Ken Burns 효과)
  checkPython: () => ipcRenderer.invoke('check-python'),
  checkPythonDetailed: () => ipcRenderer.invoke('check-python-detailed'),
  installPythonRequirements: () => ipcRenderer.invoke('install-python-requirements'),
  encodeVideoMoviePy: (options) => ipcRenderer.invoke('encode-video-moviepy', options),

  // Queue Management
  getQueueStatus: () => ipcRenderer.invoke('get-queue-status'),
  cancelCurrentTask: () => ipcRenderer.invoke('cancel-current-task'),

  // Progress Listeners
  onProgress: (callback) => {
    const handler = (_: IpcRendererEvent, progress: ProgressInfo) => callback(progress);
    ipcRenderer.on('progress', handler);
    return () => ipcRenderer.removeListener('progress', handler);
  },

  onQueueUpdate: (callback) => {
    const handler = (_: IpcRendererEvent, status: QueueStatus) => callback(status);
    ipcRenderer.on('queue-update', handler);
    return () => ipcRenderer.removeListener('queue-update', handler);
  },

  onError: (callback) => {
    const handler = (_: IpcRendererEvent, error: ErrorInfo) => callback(error);
    ipcRenderer.on('error', handler);
    return () => ipcRenderer.removeListener('error', handler);
  },

  // Auto Update
  checkForUpdates: () => ipcRenderer.invoke('update:check'),
  downloadUpdate: () => ipcRenderer.invoke('update:download'),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  getVersion: () => ipcRenderer.invoke('update:version'),
  onUpdateStatus: (callback) => {
    const handler = (_: IpcRendererEvent, status: UpdateStatus) => callback(status);
    ipcRenderer.on('update:status', handler);
    return () => ipcRenderer.removeListener('update:status', handler);
  },

  // Authentication
  authInit: () => ipcRenderer.invoke('auth:init'),
  authVerify: (password) => ipcRenderer.invoke('auth:verify', password),
  authCheck: () => ipcRenderer.invoke('auth:check'),
  authExit: () => ipcRenderer.invoke('auth:exit')
};

// Context Bridge로 안전하게 노출
contextBridge.exposeInMainWorld('electronAPI', electronAPI);

// TypeScript 타입 선언은 src/types/index.ts에서 전역으로 선언됨
