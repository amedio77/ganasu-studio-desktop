/**
 * Ken Burns 렌더러 타입 정의
 *
 * FFmpeg zoompan 필터를 대체하는 모듈화된 렌더러 시스템
 */

/**
 * 렌더러 타입
 */
export type RendererType = 'auto' | 'sharp' | 'webgpu';

/**
 * 모션 타입 (기존 FFmpegService 호환 + 확장)
 */
export type MotionType =
  // 정적
  | 'static'
  // 줌 효과
  | 'zoomIn' | 'zoomOut' | 'zoomInSlow' | 'zoomOutSlow'
  // 팬 효과
  | 'panLeft' | 'panRight' | 'panUp' | 'panDown'
  // Ken Burns (줌 + 팬)
  | 'kenBurnsLeftUp' | 'kenBurnsRightDown'
  // 주기적 효과
  | 'breathe' | 'float' | 'shake' | 'pulse' | 'rotate' | 'tiltShift';

/**
 * 이징 함수 타입
 */
export type EasingType = 'linear' | 'easeIn' | 'easeOut' | 'easeInOut';

/**
 * 모션 파라미터 (정규화된 상태)
 */
export interface MotionParams {
  type: MotionType;
  intensity: number;      // 0.01 ~ 0.5
  frequency?: number;     // 0.1 ~ 15 Hz (shake, pulse 등)
  easing: EasingType;
}

/**
 * 모션 입력 (정규화 전, 선택적 필드 허용)
 */
export interface MotionInput {
  type: MotionType;
  intensity?: number;     // 기본값: 모션 타입별 기본값
  frequency?: number;     // 기본값: 모션 타입별 기본값
  easing?: EasingType;    // 기본값: 'easeInOut'
}

/**
 * 렌더링 옵션
 */
export interface RenderOptions {
  imagePath: string;
  width: number;
  height: number;
  fps: number;
  duration: number;       // 초
  motion: MotionInput;    // 정규화 전 입력 (선택적 필드 허용)
}

/**
 * 프레임 데이터
 */
export interface RenderFrame {
  data: Buffer;           // RGBA raw 데이터
  frameNumber: number;
  timestamp: number;      // ms
  width: number;
  height: number;
}

/**
 * 렌더러 상태
 */
export interface RendererStatus {
  type: RendererType;
  name: string;
  available: boolean;
  description: string;
  gpuInfo?: string;
}

/**
 * 렌더러 인터페이스
 */
export interface IKenBurnsRenderer {
  readonly type: RendererType;
  readonly name: string;

  isSupported(): Promise<boolean>;
  renderFrames(options: RenderOptions): AsyncGenerator<RenderFrame, void, unknown>;
  dispose(): Promise<void>;
}

/**
 * 모션별 기본값
 */
export interface MotionDefaults {
  intensity: number;
  frequency: number;
}

/**
 * 프레임 변환 파라미터 (내부용)
 */
export interface TransformParams {
  zoom: number;           // 1.0 = 원본
  panX: number;           // -0.5 ~ 0.5 (이미지 너비 비율)
  panY: number;           // -0.5 ~ 0.5 (이미지 높이 비율)
  rotation?: number;      // 라디안 (향후 확장)
}

/**
 * 크롭 영역
 */
export interface CropRegion {
  left: number;
  top: number;
  width: number;
  height: number;
}
