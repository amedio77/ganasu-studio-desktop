/**
 * Ken Burns 렌더러 모듈
 *
 * FFmpeg zoompan 필터를 대체하는 모듈화된 렌더러 시스템
 *
 * 사용 예:
 * ```typescript
 * import { KenBurnsRendererFactory, RenderOptions } from './kenburns';
 *
 * const factory = KenBurnsRendererFactory.getInstance();
 * const renderer = await factory.getRenderer();
 *
 * const options: RenderOptions = {
 *   imagePath: '/path/to/image.jpg',
 *   width: 1920,
 *   height: 1080,
 *   fps: 30,
 *   duration: 5,
 *   motion: { type: 'zoomIn', intensity: 0.15, easing: 'easeInOut' }
 * };
 *
 * for await (const frame of renderer.renderFrames(options)) {
 *   // frame.data: RGBA Buffer
 *   // frame.frameNumber: 0, 1, 2, ...
 *   ffmpegStdin.write(frame.data);
 * }
 * ```
 */

// 타입 내보내기
export type {
  RendererType,
  MotionType,
  EasingType,
  MotionParams,
  MotionInput,
  RenderOptions,
  RenderFrame,
  RendererStatus,
  IKenBurnsRenderer,
  MotionDefaults,
  TransformParams,
  CropRegion,
} from './types';

// 모션 유틸리티 내보내기
export {
  easing,
  getMotionDefaults,
  normalizeMotionParams,
  calculateTransform,
  calculateCropRegion,
  calculateCropRegionFloat,  // 2x Upscale 기법용
  calculateTotalFrames,
  calculateProgress,
} from './motions';

// 렌더러 내보내기
export { SharpRenderer } from './renderers/SharpRenderer';

// 팩토리 내보내기
export { KenBurnsRendererFactory } from './KenBurnsRendererFactory';
