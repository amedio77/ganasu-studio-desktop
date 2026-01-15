/**
 * Ken Burns 모션 계산 로직
 *
 * 기존 FFmpegService의 zoompan 표현식을 JavaScript로 변환
 * 서브픽셀 정밀도로 부드러운 모션 제공
 */

import {
  MotionType,
  MotionParams,
  MotionInput,
  TransformParams,
  MotionDefaults,
  EasingType,
  CropRegion
} from './types';

/**
 * 모션별 기본값 (2026-01-15 v2 - 추가 감소)
 *
 * 조정 원칙:
 * - 줌 효과: 3-4% (미세하지만 인지 가능한 수준)
 * - 팬 효과: 3-4% (부드러운 이동)
 * - 주기적 효과: 0.6-0.8Hz (느리고 자연스러운 느낌)
 * - shake: 2-3Hz (미세한 흔들림)
 *
 * 4x upscale과 함께 사용하여 최대한 부드러운 모션 구현
 */
const MOTION_DEFAULTS: Record<MotionType, MotionDefaults> = {
  static:           { intensity: 0,      frequency: 0 },

  // 줌 효과 - 3-4% (미세하지만 인지 가능)
  zoomIn:           { intensity: 0.04,   frequency: 0 },
  zoomOut:          { intensity: 0.04,   frequency: 0 },
  zoomInSlow:       { intensity: 0.025,  frequency: 0 },
  zoomOutSlow:      { intensity: 0.025,  frequency: 0 },

  // 팬 효과 - 3-4% (부드러운 이동)
  panLeft:          { intensity: 0.035,  frequency: 0 },
  panRight:         { intensity: 0.035,  frequency: 0 },
  panUp:            { intensity: 0.035,  frequency: 0 },
  panDown:          { intensity: 0.035,  frequency: 0 },

  // Ken Burns (줌+팬) - 4% (결합 효과로 체감 약간 증가)
  kenBurnsLeftUp:   { intensity: 0.04,   frequency: 0 },
  kenBurnsRightDown:{ intensity: 0.04,   frequency: 0 },

  // 주기적 효과 - 느리고 부드럽게
  breathe:          { intensity: 0.02,   frequency: 0.7 },  // 약 1.4초에 1사이클
  float:            { intensity: 0.02,   frequency: 0.5 },  // 2초에 1사이클
  shake:            { intensity: 0.005,  frequency: 2.5 },  // 2.5Hz 미세한 흔들림
  pulse:            { intensity: 0.025,  frequency: 1.0 },  // 1초에 1사이클

  // 특수 효과
  rotate:           { intensity: 0.03,   frequency: 0.2 },  // 느린 회전
  tiltShift:        { intensity: 0.04,   frequency: 0 },    // 4%×2=8% 틸트
};

/**
 * 이징 함수들
 */
export function easing(t: number, type: EasingType): number {
  // t를 0~1 범위로 클램핑
  const clampedT = Math.max(0, Math.min(1, t));

  switch (type) {
    case 'linear':
      return clampedT;
    case 'easeIn':
      return clampedT * clampedT;
    case 'easeOut':
      return clampedT * (2 - clampedT);
    case 'easeInOut':
      // FFmpeg 원본: (1 - cos(PI * t)) / 2
      return (1 - Math.cos(clampedT * Math.PI)) / 2;
    default:
      return clampedT;
  }
}

/**
 * 기본값 가져오기
 */
export function getMotionDefaults(type: MotionType): MotionDefaults {
  return MOTION_DEFAULTS[type] || { intensity: 0.08, frequency: 1 };
}

/**
 * 모션 파라미터 정규화 (기본값 적용)
 */
export function normalizeMotionParams(params: MotionInput): MotionParams {
  const type = params.type;
  const defaults = getMotionDefaults(type);

  return {
    type,
    intensity: params.intensity ?? defaults.intensity,
    frequency: params.frequency ?? defaults.frequency,
    easing: params.easing || 'easeInOut',
  };
}

/**
 * 프레임별 변환 파라미터 계산 (핵심 로직)
 *
 * @param motion 모션 파라미터
 * @param progress 진행률 (0.0 ~ 1.0)
 * @param fps 프레임 레이트
 * @param frameNumber 현재 프레임 번호
 * @returns 변환 파라미터 (zoom, panX, panY)
 */
export function calculateTransform(
  motion: MotionParams,
  progress: number,
  fps: number,
  frameNumber: number
): TransformParams {
  const { type, intensity, frequency = 1, easing: easingType } = motion;
  const t = easing(progress, easingType);
  const time = frameNumber / fps; // 초 단위 시간

  // 기본 줌 (가장자리 보호) - FFmpegService와 동일
  const BASE_ZOOM = 1.25;

  let zoom = BASE_ZOOM;
  let panX = 0;
  let panY = 0;

  switch (type) {
    // === 정적 ===
    case 'static':
      zoom = BASE_ZOOM;
      break;

    // === 줌 효과 ===
    case 'zoomIn':
    case 'zoomInSlow':
      // 시작: BASE_ZOOM → 끝: BASE_ZOOM + intensity
      zoom = BASE_ZOOM + t * intensity;
      break;

    case 'zoomOut':
    case 'zoomOutSlow':
      // 시작: BASE_ZOOM + intensity → 끝: BASE_ZOOM
      zoom = BASE_ZOOM + intensity - t * intensity;
      break;

    // === 팬 효과 ===
    case 'panLeft':
      zoom = BASE_ZOOM + 0.20; // 팬 시 여유 확보
      panX = intensity * (1 - t); // 오른쪽 → 왼쪽
      break;

    case 'panRight':
      zoom = BASE_ZOOM + 0.20;
      panX = -intensity * (1 - t); // 왼쪽 → 오른쪽
      break;

    case 'panUp':
      zoom = BASE_ZOOM + 0.20;
      panY = intensity * (1 - t); // 아래 → 위
      break;

    case 'panDown':
      zoom = BASE_ZOOM + 0.20;
      panY = -intensity * (1 - t); // 위 → 아래
      break;

    // === Ken Burns (줌 + 팬) ===
    case 'kenBurnsLeftUp':
      zoom = BASE_ZOOM + t * intensity;
      panX = intensity * (1 - t);
      panY = intensity * (1 - t);
      break;

    case 'kenBurnsRightDown':
      zoom = BASE_ZOOM + intensity - t * intensity;
      panX = -intensity * (1 - t);
      panY = -intensity * (1 - t);
      break;

    // === 주기적 효과 ===
    case 'breathe':
      // 숨쉬기: 사인파 줌
      zoom = BASE_ZOOM + Math.sin(Math.PI * frequency * time) * intensity;
      break;

    case 'float':
      // 떠다니기: 줌 + 수직 패닝
      zoom = BASE_ZOOM + Math.sin(Math.PI * frequency * time) * intensity;
      panY = Math.sin(Math.PI * 2 * frequency * time) * intensity;
      break;

    case 'shake':
      // 흔들림: 빠른 XY 패닝
      panX = Math.sin(2 * Math.PI * frequency * time) * intensity;
      panY = Math.cos(2 * Math.PI * frequency * time) * intensity;
      break;

    case 'pulse':
      // 맥박: 빠른 줌 인아웃
      zoom = BASE_ZOOM + Math.sin(2 * Math.PI * frequency * time) * intensity;
      break;

    case 'rotate':
      // 원형 패닝으로 유사 회전 구현
      zoom = BASE_ZOOM + intensity * 0.5;
      panX = Math.sin(2 * Math.PI * progress) * intensity;
      panY = Math.cos(2 * Math.PI * progress) * intensity;
      break;

    case 'tiltShift':
      // 틸트 시프트: 줌인 + 수직 패닝
      zoom = BASE_ZOOM + t * intensity * 2;
      panY = (1 - t) * intensity;
      break;

    default:
      zoom = BASE_ZOOM;
  }

  return { zoom, panX, panY };
}

/**
 * 크롭 영역 계산 (Sharp용)
 *
 * 변환 파라미터(zoom, panX, panY)를 픽셀 단위 크롭 영역으로 변환
 *
 * @param transform 변환 파라미터
 * @param srcWidth 소스 이미지 너비
 * @param srcHeight 소스 이미지 높이
 * @param outWidth 출력 너비
 * @param outHeight 출력 높이
 * @returns 크롭 영역 (left, top, width, height)
 */
export function calculateCropRegion(
  transform: TransformParams,
  srcWidth: number,
  srcHeight: number,
  outWidth: number,
  outHeight: number
): CropRegion {
  const { zoom, panX, panY } = transform;

  // 출력 비율 유지를 위한 크롭 영역 계산
  const aspectRatio = outWidth / outHeight;

  let cropWidth: number;
  let cropHeight: number;

  // 소스 이미지의 비율과 출력 비율 비교
  const srcAspect = srcWidth / srcHeight;
  if (srcAspect > aspectRatio) {
    // 소스가 더 넓음 → 높이 기준
    cropHeight = srcHeight / zoom;
    cropWidth = cropHeight * aspectRatio;
  } else {
    // 소스가 더 높음 → 너비 기준
    cropWidth = srcWidth / zoom;
    cropHeight = cropWidth / aspectRatio;
  }

  // 크롭 영역이 소스보다 크면 조정
  if (cropWidth > srcWidth) {
    cropWidth = srcWidth;
    cropHeight = cropWidth / aspectRatio;
  }
  if (cropHeight > srcHeight) {
    cropHeight = srcHeight;
    cropWidth = cropHeight * aspectRatio;
  }

  // 중앙 기준 + 패닝 적용 (panX, panY는 -0.5 ~ 0.5 범위)
  const centerX = srcWidth / 2 + panX * srcWidth;
  const centerY = srcHeight / 2 + panY * srcHeight;

  let left = centerX - cropWidth / 2;
  let top = centerY - cropHeight / 2;

  // 경계 클램핑 (크롭 영역이 이미지 밖으로 나가지 않도록)
  left = Math.max(0, Math.min(left, srcWidth - cropWidth));
  top = Math.max(0, Math.min(top, srcHeight - cropHeight));

  // 정수로 반올림 (Sharp는 정수 픽셀 필요)
  // 주의: 이 함수는 정수 반올림으로 인해 떨림이 발생할 수 있음
  // 고품질 렌더링에는 calculateCropRegionFloat + 2x upscale 기법 사용 권장
  return {
    left: Math.round(left),
    top: Math.round(top),
    width: Math.round(cropWidth),
    height: Math.round(cropHeight),
  };
}

/**
 * 부동소수점 크롭 영역 (서브픽셀 정밀도)
 */
export interface CropRegionFloat {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * 크롭 영역 계산 - 부동소수점 버전 (2x Upscale 기법용)
 *
 * 정수 반올림 없이 부동소수점 값을 그대로 반환
 * SharpRenderer에서 2x upscale 후 정수 변환하여 0.5px 정밀도 달성
 *
 * @param transform 변환 파라미터
 * @param srcWidth 소스 이미지 너비
 * @param srcHeight 소스 이미지 높이
 * @param outWidth 출력 너비
 * @param outHeight 출력 높이
 * @returns 크롭 영역 (부동소수점)
 */
export function calculateCropRegionFloat(
  transform: TransformParams,
  srcWidth: number,
  srcHeight: number,
  outWidth: number,
  outHeight: number
): CropRegionFloat {
  const { zoom, panX, panY } = transform;

  // 출력 비율 유지를 위한 크롭 영역 계산
  const aspectRatio = outWidth / outHeight;

  let cropWidth: number;
  let cropHeight: number;

  // 소스 이미지의 비율과 출력 비율 비교
  const srcAspect = srcWidth / srcHeight;
  if (srcAspect > aspectRatio) {
    // 소스가 더 넓음 → 높이 기준
    cropHeight = srcHeight / zoom;
    cropWidth = cropHeight * aspectRatio;
  } else {
    // 소스가 더 높음 → 너비 기준
    cropWidth = srcWidth / zoom;
    cropHeight = cropWidth / aspectRatio;
  }

  // 크롭 영역이 소스보다 크면 조정
  if (cropWidth > srcWidth) {
    cropWidth = srcWidth;
    cropHeight = cropWidth / aspectRatio;
  }
  if (cropHeight > srcHeight) {
    cropHeight = srcHeight;
    cropWidth = cropHeight * aspectRatio;
  }

  // 중앙 기준 + 패닝 적용 (panX, panY는 -0.5 ~ 0.5 범위)
  const centerX = srcWidth / 2 + panX * srcWidth;
  const centerY = srcHeight / 2 + panY * srcHeight;

  let left = centerX - cropWidth / 2;
  let top = centerY - cropHeight / 2;

  // 경계 클램핑 (크롭 영역이 이미지 밖으로 나가지 않도록)
  left = Math.max(0, Math.min(left, srcWidth - cropWidth));
  top = Math.max(0, Math.min(top, srcHeight - cropHeight));

  // 부동소수점 그대로 반환 (2x upscale 후 정수 변환됨)
  return { left, top, width: cropWidth, height: cropHeight };
}

/**
 * 전체 프레임 수 계산
 */
export function calculateTotalFrames(duration: number, fps: number): number {
  return Math.ceil(duration * fps);
}

/**
 * 프레임 번호에서 진행률 계산
 */
export function calculateProgress(frameNumber: number, totalFrames: number): number {
  if (totalFrames <= 1) return 0;
  return frameNumber / (totalFrames - 1);
}
