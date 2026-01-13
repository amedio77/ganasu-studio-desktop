/**
 * 씬 애니메이션 효과 관련 타입 정의
 * Phase 8: 씬 애니메이션 일괄 설정
 */

import { MotionType, TransitionType } from './index';

/**
 * 효과 프리셋
 */
export interface EffectPreset {
  id: string;
  name: string;
  icon: string;
  motionType: MotionType;
  transitionType: TransitionType;
  motionIntensity?: number;   // 모션 강도 (선택적)
  motionFrequency?: number;   // 모션 속도/주파수 (선택적)
  description: string;
  isBuiltIn: boolean;  // 기본 제공 vs 사용자 생성
}

/**
 * 기본 효과 프리셋 (5개)
 */
export const DEFAULT_EFFECT_PRESETS: EffectPreset[] = [
  {
    id: 'dramatic',
    name: '드라마틱',
    icon: '🎬',
    motionType: 'zoomIn',
    transitionType: 'fade',
    motionIntensity: 1.0,
    description: '강렬한 줌인과 페이드 전환',
    isBuiltIn: true
  },
  {
    id: 'dynamic',
    name: '다이나믹',
    icon: '⚡',
    motionType: 'shake',
    transitionType: 'cut',
    motionIntensity: 0.05,
    motionFrequency: 10,
    description: '빠른 흔들림과 컷 전환',
    isBuiltIn: true
  },
  {
    id: 'smooth',
    name: '부드러움',
    icon: '🌊',
    motionType: 'breathe',
    transitionType: 'crossfade',
    motionIntensity: 0.08,
    motionFrequency: 0.25,
    description: '호흡 효과와 크로스페이드',
    isBuiltIn: true
  },
  {
    id: 'kenburns',
    name: '켄번스',
    icon: '🎞️',
    motionType: 'kenBurnsLeftUp',
    transitionType: 'zoomFade',
    motionIntensity: 0.5,
    description: '다큐멘터리 스타일 이동',
    isBuiltIn: true
  },
  {
    id: 'dreamy',
    name: '몽환적',
    icon: '☁️',
    motionType: 'float',
    transitionType: 'blur',
    motionIntensity: 0.08,
    motionFrequency: 0.4,
    description: '떠다니는 듯한 효과와 블러',
    isBuiltIn: true
  }
];

/**
 * 일괄 설정 옵션
 */
export interface BatchEffectOptions {
  motionType?: MotionType;
  transitionType?: TransitionType;
  motionIntensity?: number;   // 모션 강도
  motionFrequency?: number;   // 모션 속도/주파수
  applyTo: 'selected' | 'all';
}
