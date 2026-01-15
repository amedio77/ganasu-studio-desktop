/**
 * 씬 관리 유틸리티
 *
 * 씬 생성, 검증, 변환을 위한 중앙화된 유틸리티
 */

import { Scene, Subtitle, MotionType, TransitionType, SceneMode, ScriptAnalysisResult } from '../types';
import { MOTION_DEFAULTS } from '../types';

// 분석 결과 씬 타입
type AnalysisScene = NonNullable<ScriptAnalysisResult['scenes']>[number];

/**
 * 자막 분배 검증 결과
 */
export interface SubtitleDistributionResult {
  isValid: boolean;
  avgSubtitlesPerScene: number;
  maxSubtitles: number;
  minSubtitles: number;
  outlierScenes: number[];  // 이상치 씬 인덱스
  message: string;
}

/**
 * 씬 관리자
 */
export const SceneManager = {
  /**
   * 분석 결과를 Scene 배열로 변환
   *
   * @param result 스크립트 분석 결과
   * @param mode 씬 생성 모드
   * @returns Scene 배열
   */
  fromAnalysisResult(
    result: ScriptAnalysisResult,
    mode: SceneMode = 'auto'
  ): Scene[] {
    if (!result.success || !result.scenes) {
      return [];
    }

    const scenes: Scene[] = result.scenes.map((scene: AnalysisScene, idx: number) => ({
      id: `scene-${idx + 1}`,
      subtitles: scene.texts.map((text: string) => ({ text })),
      visualPrompt: scene.visualPrompt,
      motionType: scene.motionType as MotionType,
      aiMotionType: scene.motionType as MotionType,
      transitionType: scene.transitionType as TransitionType | undefined,
      aiTransitionType: scene.transitionType as TransitionType | undefined,
      status: 'pending' as const,
      selected: true,
      sourceMode: mode,
      sequenceIndex: idx,
    }));

    return scenes;
  },

  /**
   * 자막 분배 검증
   *
   * @param scenes 씬 배열
   * @param threshold 이상치 판정 배수 (기본: 3)
   * @returns 검증 결과
   */
  validateSubtitleDistribution(
    scenes: Scene[],
    threshold: number = 3
  ): SubtitleDistributionResult {
    if (scenes.length === 0) {
      return {
        isValid: true,
        avgSubtitlesPerScene: 0,
        maxSubtitles: 0,
        minSubtitles: 0,
        outlierScenes: [],
        message: '씬이 없습니다.',
      };
    }

    const subtitleCounts = scenes.map(s => s.subtitles.length);
    const total = subtitleCounts.reduce((a, b) => a + b, 0);
    const avg = total / scenes.length;
    const max = Math.max(...subtitleCounts);
    const min = Math.min(...subtitleCounts);

    // 이상치 탐지: 평균의 threshold배 초과
    const outlierThreshold = avg * threshold;
    const outlierScenes = subtitleCounts
      .map((count, idx) => count > outlierThreshold ? idx : -1)
      .filter(idx => idx >= 0);

    const isValid = outlierScenes.length === 0;
    const message = isValid
      ? `정상: 씬당 평균 ${avg.toFixed(1)}개 자막`
      : `경고: 씬 ${outlierScenes.map(i => i + 1).join(', ')}에 자막이 집중됨 (평균의 ${threshold}배 초과)`;

    return {
      isValid,
      avgSubtitlesPerScene: avg,
      maxSubtitles: max,
      minSubtitles: min,
      outlierScenes,
      message,
    };
  },

  /**
   * 자막 분배 정규화 (이상치 수정)
   *
   * @param scenes 씬 배열
   * @param threshold 이상치 판정 배수 (기본: 3)
   * @returns 정규화된 씬 배열
   */
  normalizeSubtitleDistribution(
    scenes: Scene[],
    threshold: number = 3
  ): Scene[] {
    const validation = this.validateSubtitleDistribution(scenes, threshold);

    if (validation.isValid || scenes.length === 0) {
      return scenes;
    }

    // 이상치가 있는 경우: 자막 재분배
    const allSubtitles: Subtitle[] = scenes.flatMap(s => s.subtitles);
    const totalSubtitles = allSubtitles.length;
    const targetPerScene = Math.ceil(totalSubtitles / scenes.length);
    const maxAllowed = Math.ceil(targetPerScene * threshold);

    // 재분배 로직
    let subtitleIndex = 0;
    const normalizedScenes = scenes.map((scene, sceneIdx) => {
      // 이 씬에 할당할 자막 개수 계산
      const remaining = totalSubtitles - subtitleIndex;
      const remainingScenes = scenes.length - sceneIdx;
      const targetForThisScene = Math.min(
        Math.ceil(remaining / remainingScenes),
        maxAllowed
      );

      // 자막 할당
      const assignedSubtitles = allSubtitles.slice(
        subtitleIndex,
        subtitleIndex + targetForThisScene
      );
      subtitleIndex += assignedSubtitles.length;

      return {
        ...scene,
        subtitles: assignedSubtitles,
      };
    });

    console.log(`[SceneManager] 자막 재분배 완료: ${validation.outlierScenes.length}개 이상치 씬 정규화`);

    return normalizedScenes;
  },

  /**
   * 타임라인 자동 계산
   *
   * @param scenes 씬 배열
   * @param defaultSubtitleDuration 자막당 기본 재생 시간 (초)
   * @returns 타임라인이 계산된 씬 배열
   */
  calculateTimeline(
    scenes: Scene[],
    defaultSubtitleDuration: number = 3
  ): Scene[] {
    let currentTime = 0;

    return scenes.map((scene, idx) => {
      // 씬 전체 길이 계산: 각 자막 duration의 합
      const totalDuration = scene.subtitles.reduce(
        (sum, sub) => sum + (sub.duration || defaultSubtitleDuration),
        0
      );

      const timeline = {
        startTime: currentTime,
        endTime: currentTime + totalDuration,
        totalDuration,
      };

      currentTime += totalDuration;

      return {
        ...scene,
        sequenceIndex: idx,
        timeline,
        totalDuration,
      };
    });
  },

  /**
   * 비디오 인코딩용 데이터로 변환
   *
   * @param scenes 씬 배열
   * @returns 인코딩용 데이터 배열
   */
  toExportFormat(scenes: Scene[]): ExportSceneData[] {
    return scenes
      .filter(s => s.selected && s.imageUrl)
      .map(scene => ({
        id: scene.id,
        imageData: scene.imageUrl!,
        motionType: scene.motionType || 'zoomIn',
        transitionType: scene.transitionType || 'fade',
        motionIntensity: scene.motionIntensity,
        motionFrequency: scene.motionFrequency,
        subtitles: scene.subtitles
          .filter(sub => sub.text?.trim())
          .map(sub => ({
            text: sub.text,
            audioData: sub.audioUrl,
            duration: sub.duration || 3,
          })),
      }));
  },

  /**
   * 모션 타입 자동 선택 (고정 모드용)
   *
   * @param index 씬 인덱스
   * @param total 전체 씬 개수
   * @returns 추천 모션 타입
   */
  selectMotionType(index: number, total: number): MotionType {
    // 다양한 모션 순환
    const motionPool: MotionType[] = [
      'zoomIn', 'zoomOut', 'panLeft', 'panRight',
      'zoomInSlow', 'zoomOutSlow', 'kenBurnsLeftUp', 'kenBurnsRightDown',
    ];

    // 시작과 끝은 느린 줌
    if (index === 0) return 'zoomInSlow';
    if (index === total - 1) return 'zoomOutSlow';

    // 나머지는 순환
    return motionPool[index % motionPool.length];
  },

  /**
   * 전환 효과 자동 선택 (고정 모드용)
   *
   * @param index 씬 인덱스
   * @returns 추천 전환 효과
   */
  selectTransitionType(index: number): TransitionType {
    // 빠른 장면 전환을 위해 cut과 fade 교차
    const transitions: TransitionType[] = ['cut', 'fade', 'crossfade'];
    return transitions[index % transitions.length];
  },

  /**
   * 고정 모드용 씬 생성 (문장별)
   *
   * @param sentences 문장 배열
   * @param visualPrompts 각 문장에 대한 visualPrompt 배열
   * @returns Scene 배열
   */
  createFixedModeScenes(
    sentences: string[],
    visualPrompts: string[]
  ): Scene[] {
    return sentences.map((text, idx) => ({
      id: `scene-${idx + 1}`,
      subtitles: [{ text }],  // 항상 1개
      visualPrompt: visualPrompts[idx] || text,
      motionType: this.selectMotionType(idx, sentences.length),
      aiMotionType: this.selectMotionType(idx, sentences.length),
      transitionType: this.selectTransitionType(idx),
      aiTransitionType: this.selectTransitionType(idx),
      status: 'pending' as const,
      selected: true,
      sourceMode: 'fixed' as SceneMode,
      sequenceIndex: idx,
    }));
  },
};

/**
 * 비디오 인코딩용 씬 데이터 타입
 */
export interface ExportSceneData {
  id: string;
  imageData: string;
  motionType: string;
  transitionType: string;
  motionIntensity?: number;
  motionFrequency?: number;
  subtitles: {
    text: string;
    audioData?: string;
    duration: number;
  }[];
}
