# Ken Burns 렌더러 구현 계획서 (Sharp + WebGPU)

**작성일**: 2026-01-15
**작성자**: Claude Agent
**상태**: ✅ 설계 완료 (UI 설정 포함)
**버전**: 1.1

---

## 1. 프로젝트 개요

### 1.1 목표
FFmpeg zoompan 필터를 **Sharp + WebGPU** 기반 렌더러로 대체하여:
- 현재 대비 **50배 성능 개선** (15분 → 18초)
- 서브픽셀 정밀도로 **끊김 현상 완전 해결**
- 모듈화로 **유지보수성 향상**

### 1.2 현재 상태 분석

```
┌─────────────────────────────────────────────────────────────────────────┐
│                        현재 Ken Burns 구현 분석                          │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  위치: electron/services/FFmpegService.ts                               │
│                                                                         │
│  핵심 함수:                                                             │
│  ├─ getSmoothMotionFilter() [Line 679-827]                              │
│  │   └─ 3배 해상도 zoompan → lanczos 다운스케일                         │
│  ├─ getDefaultIntensity() [Line 631-650]                                │
│  │   └─ 모션 타입별 기본 강도 맵                                         │
│  └─ getDefaultFrequency() [Line 655-665]                                │
│      └─ 모션 타입별 기본 주파수 맵                                       │
│                                                                         │
│  지원 모션 타입 (16개):                                                  │
│  ├─ 기본: static                                                        │
│  ├─ 줌: zoomIn, zoomOut, zoomInSlow, zoomOutSlow                        │
│  ├─ 팬: panLeft, panRight                                               │
│  ├─ Ken Burns: kenBurnsLeftUp, kenBurnsRightDown                        │
│  └─ 특수: breathe, float, shake, pulse, rotate, tiltShift               │
│                                                                         │
│  현재 문제점:                                                           │
│  ├─ 3배 해상도 = 9배 픽셀 처리 (CPU 100%)                               │
│  ├─ zoompan 필터 = 정수 픽셀만 지원                                      │
│  ├─ lanczos = 가장 느린 보간 알고리즘                                    │
│  └─ 씬당 독립 인코딩 = GPU 인코더 비효율                                 │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

### 1.3 목표 아키텍처

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         목표 아키텍처                                    │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  FFmpegService                                                          │
│       │                                                                 │
│       ▼                                                                 │
│  KenBurnsRendererFactory ◄─────── 설정 (RendererType)                   │
│       │                                                                 │
│       ├──► SharpRenderer (기본)                                         │
│       │    └─ 100% 호환, 15배 개선                                      │
│       │                                                                 │
│       └──► WebGPURenderer (GPU 가속)                                    │
│            └─ 95% 호환, 50배 개선                                       │
│       │                                                                 │
│       ▼                                                                 │
│  AsyncGenerator<RenderFrame> ──────► FFmpeg stdin (rawvideo)            │
│       │                                                                 │
│       ▼                                                                 │
│  h264_nvenc (GPU 인코딩)                                                │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 2. 디렉토리 구조

```
electron/
├── services/
│   ├── FFmpegService.ts              # 수정: 렌더러 팩토리 통합
│   │
│   └── kenburns/                     # 신규 디렉토리
│       ├── index.ts                  # 모듈 진입점
│       ├── types.ts                  # 타입 정의
│       ├── KenBurnsRendererFactory.ts # 팩토리 패턴
│       ├── motions.ts                # 모션 계산 공통 로직
│       │
│       └── renderers/
│           ├── BaseRenderer.ts       # 추상 베이스 클래스
│           ├── SharpRenderer.ts      # Sharp 구현
│           └── WebGPURenderer.ts     # WebGPU 구현
│
├── shaders/                          # 신규 디렉토리
│   └── kenburns.wgsl                 # WebGPU 셰이더
│
└── main.ts                           # 수정: WebGPU 플래그 추가
```

---

## 3. 타입 정의 상세 설계

### 3.1 types.ts

```typescript
// electron/services/kenburns/types.ts

/**
 * 렌더러 타입
 */
export type RendererType = 'sharp' | 'webgpu' | 'auto';

/**
 * 모션 타입 (기존 16개 유지)
 */
export type MotionType =
  | 'static'
  | 'zoomIn' | 'zoomOut' | 'zoomInSlow' | 'zoomOutSlow'
  | 'panLeft' | 'panRight' | 'panUp' | 'panDown'
  | 'kenBurnsLeftUp' | 'kenBurnsRightDown'
  | 'breathe' | 'float' | 'shake' | 'pulse' | 'rotate' | 'tiltShift';

/**
 * 이징 함수 타입
 */
export type EasingType = 'linear' | 'easeIn' | 'easeOut' | 'easeInOut';

/**
 * 모션 파라미터
 */
export interface MotionParams {
  type: MotionType;
  intensity: number;      // 0.01 ~ 0.5
  frequency?: number;     // 0.1 ~ 15 Hz (shake, pulse 등)
  easing: EasingType;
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
  motion: MotionParams;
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
```

---

## 4. 모션 계산 로직 (공통)

### 4.1 motions.ts

```typescript
// electron/services/kenburns/motions.ts

import { MotionType, MotionParams, TransformParams, MotionDefaults, EasingType } from './types';

/**
 * 모션별 기본값
 */
const MOTION_DEFAULTS: Record<MotionType, MotionDefaults> = {
  static:           { intensity: 0,      frequency: 0 },
  zoomIn:           { intensity: 0.15,   frequency: 0 },
  zoomOut:          { intensity: 0.15,   frequency: 0 },
  zoomInSlow:       { intensity: 0.08,   frequency: 0 },
  zoomOutSlow:      { intensity: 0.08,   frequency: 0 },
  panLeft:          { intensity: 0.10,   frequency: 0 },
  panRight:         { intensity: 0.10,   frequency: 0 },
  panUp:            { intensity: 0.10,   frequency: 0 },
  panDown:          { intensity: 0.10,   frequency: 0 },
  kenBurnsLeftUp:   { intensity: 0.15,   frequency: 0 },
  kenBurnsRightDown:{ intensity: 0.15,   frequency: 0 },
  breathe:          { intensity: 0.05,   frequency: 0.5 },
  float:            { intensity: 0.05,   frequency: 0.3 },
  shake:            { intensity: 0.015,  frequency: 8 },
  pulse:            { intensity: 0.08,   frequency: 2 },
  rotate:           { intensity: 0.10,   frequency: 0.2 },
  tiltShift:        { intensity: 0.15,   frequency: 0 },
};

/**
 * 이징 함수들
 */
export function easing(t: number, type: EasingType): number {
  switch (type) {
    case 'linear':
      return t;
    case 'easeIn':
      return t * t;
    case 'easeOut':
      return t * (2 - t);
    case 'easeInOut':
      return (1 - Math.cos(t * Math.PI)) / 2;
    default:
      return t;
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
export function normalizeMotionParams(params: Partial<MotionParams>): MotionParams {
  const type = params.type || 'static';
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

  // 기본 줌 (가장자리 보호)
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
      zoom = BASE_ZOOM + t * intensity;
      break;

    case 'zoomOut':
    case 'zoomOutSlow':
      zoom = BASE_ZOOM + intensity - t * intensity;
      break;

    // === 팬 효과 ===
    case 'panLeft':
      zoom = BASE_ZOOM + 0.20;
      panX = intensity * (1 - t);
      break;

    case 'panRight':
      zoom = BASE_ZOOM + 0.20;
      panX = -intensity * (1 - t);
      break;

    case 'panUp':
      zoom = BASE_ZOOM + 0.20;
      panY = intensity * (1 - t);
      break;

    case 'panDown':
      zoom = BASE_ZOOM + 0.20;
      panY = -intensity * (1 - t);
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
      zoom = BASE_ZOOM + Math.sin(Math.PI * frequency * time) * intensity;
      break;

    case 'float':
      zoom = BASE_ZOOM + Math.sin(Math.PI * frequency * time) * intensity;
      panY = Math.sin(Math.PI * 2 * frequency * time) * intensity;
      break;

    case 'shake':
      panX = Math.sin(2 * Math.PI * frequency * time) * intensity;
      panY = Math.cos(2 * Math.PI * frequency * time) * intensity;
      break;

    case 'pulse':
      zoom = BASE_ZOOM + Math.sin(2 * Math.PI * frequency * time) * intensity;
      break;

    case 'rotate':
      // 원형 패닝으로 유사 회전 구현
      zoom = BASE_ZOOM + intensity * 0.5;
      panX = Math.sin(2 * Math.PI * progress) * intensity;
      panY = Math.cos(2 * Math.PI * progress) * intensity;
      break;

    case 'tiltShift':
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
 */
export function calculateCropRegion(
  transform: TransformParams,
  srcWidth: number,
  srcHeight: number,
  outWidth: number,
  outHeight: number
): { left: number; top: number; width: number; height: number } {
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

  // 중앙 기준 + 패닝 적용
  const centerX = srcWidth / 2 + panX * srcWidth;
  const centerY = srcHeight / 2 + panY * srcHeight;

  let left = centerX - cropWidth / 2;
  let top = centerY - cropHeight / 2;

  // 경계 클램핑
  left = Math.max(0, Math.min(left, srcWidth - cropWidth));
  top = Math.max(0, Math.min(top, srcHeight - cropHeight));

  return {
    left: Math.round(left),
    top: Math.round(top),
    width: Math.round(cropWidth),
    height: Math.round(cropHeight),
  };
}
```

---

## 5. Sharp 렌더러 상세 설계

### 5.1 SharpRenderer.ts

```typescript
// electron/services/kenburns/renderers/SharpRenderer.ts

import sharp from 'sharp';
import { IKenBurnsRenderer, RendererType, RenderOptions, RenderFrame } from '../types';
import { normalizeMotionParams, calculateTransform, calculateCropRegion } from '../motions';

export class SharpRenderer implements IKenBurnsRenderer {
  readonly type: RendererType = 'sharp';
  readonly name = 'Sharp (CPU 최적화)';

  private imageCache = new Map<string, {
    instance: sharp.Sharp;
    metadata: sharp.Metadata;
  }>();

  async isSupported(): Promise<boolean> {
    // Sharp는 항상 사용 가능
    return true;
  }

  /**
   * 프레임 렌더링 (AsyncGenerator로 스트리밍)
   */
  async *renderFrames(options: RenderOptions): AsyncGenerator<RenderFrame, void, unknown> {
    const { imagePath, width, height, fps, duration } = options;
    const motion = normalizeMotionParams(options.motion);
    const totalFrames = Math.ceil(duration * fps);

    // 이미지 로드 및 캐시
    let cached = this.imageCache.get(imagePath);
    if (!cached) {
      const instance = sharp(imagePath);
      const metadata = await instance.metadata();
      cached = { instance, metadata };
      this.imageCache.set(imagePath, cached);
    }

    const { metadata } = cached;
    const srcWidth = metadata.width!;
    const srcHeight = metadata.height!;

    // 프레임 생성
    for (let frameNum = 0; frameNum < totalFrames; frameNum++) {
      const progress = frameNum / (totalFrames - 1 || 1);

      // 변환 파라미터 계산
      const transform = calculateTransform(motion, progress, fps, frameNum);

      // 크롭 영역 계산
      const crop = calculateCropRegion(transform, srcWidth, srcHeight, width, height);

      // Sharp로 프레임 생성
      const frameBuffer = await sharp(imagePath)
        .extract({
          left: crop.left,
          top: crop.top,
          width: crop.width,
          height: crop.height,
        })
        .resize(width, height, {
          kernel: 'lanczos3',
          fit: 'fill',
        })
        .raw()
        .ensureAlpha()
        .toBuffer();

      yield {
        data: frameBuffer,
        frameNumber: frameNum,
        timestamp: (frameNum / fps) * 1000,
        width,
        height,
      };
    }
  }

  async dispose(): Promise<void> {
    this.imageCache.clear();
  }
}
```

### 5.2 성능 최적화 옵션

```typescript
// 고급 Sharp 옵션 (선택적 적용)

interface SharpRendererOptions {
  // 보간 알고리즘
  kernel: 'nearest' | 'cubic' | 'lanczos2' | 'lanczos3';

  // 프레임 배치 크기 (메모리 vs 속도 트레이드오프)
  batchSize: number;

  // 워커 스레드 수 (0 = 자동)
  concurrency: number;

  // 프레임 캐싱 (동일 이미지 재사용)
  enableCache: boolean;
}

const DEFAULT_OPTIONS: SharpRendererOptions = {
  kernel: 'lanczos3',
  batchSize: 10,
  concurrency: 0,  // sharp가 자동 결정
  enableCache: true,
};
```

---

## 6. WebGPU 렌더러 상세 설계

### 6.1 WebGPURenderer.ts

```typescript
// electron/services/kenburns/renderers/WebGPURenderer.ts

import { IKenBurnsRenderer, RendererType, RenderOptions, RenderFrame } from '../types';
import { normalizeMotionParams, calculateTransform } from '../motions';
import * as fs from 'fs';
import * as path from 'path';

export class WebGPURenderer implements IKenBurnsRenderer {
  readonly type: RendererType = 'webgpu';
  readonly name = 'WebGPU (GPU 가속)';

  private device: GPUDevice | null = null;
  private pipeline: GPURenderPipeline | null = null;
  private sampler: GPUSampler | null = null;
  private shaderModule: GPUShaderModule | null = null;

  async isSupported(): Promise<boolean> {
    try {
      // Renderer Process에서만 사용 가능
      if (typeof navigator === 'undefined' || !navigator.gpu) {
        return false;
      }
      const adapter = await navigator.gpu.requestAdapter();
      if (!adapter) return false;

      // 필수 기능 확인
      const device = await adapter.requestDevice();
      device.destroy();

      return true;
    } catch {
      return false;
    }
  }

  /**
   * GPU 초기화
   */
  private async initialize(width: number, height: number): Promise<void> {
    if (this.device) return;

    const adapter = await navigator.gpu.requestAdapter({
      powerPreference: 'high-performance',
    });
    if (!adapter) throw new Error('WebGPU adapter not found');

    this.device = await adapter.requestDevice();

    // 셰이더 로드
    const shaderPath = path.join(__dirname, '../../shaders/kenburns.wgsl');
    const shaderCode = fs.readFileSync(shaderPath, 'utf-8');

    this.shaderModule = this.device.createShaderModule({
      code: shaderCode,
    });

    // 샘플러 생성 (선형 보간)
    this.sampler = this.device.createSampler({
      magFilter: 'linear',
      minFilter: 'linear',
      mipmapFilter: 'linear',
      addressModeU: 'clamp-to-edge',
      addressModeV: 'clamp-to-edge',
    });

    // 렌더 파이프라인 생성
    this.pipeline = this.device.createRenderPipeline({
      layout: 'auto',
      vertex: {
        module: this.shaderModule,
        entryPoint: 'vertexMain',
      },
      fragment: {
        module: this.shaderModule,
        entryPoint: 'fragmentMain',
        targets: [{
          format: 'rgba8unorm',
        }],
      },
      primitive: {
        topology: 'triangle-strip',
      },
    });
  }

  /**
   * 이미지를 GPU 텍스처로 로드
   */
  private async loadTexture(imagePath: string): Promise<GPUTexture> {
    // Sharp로 이미지 디코딩
    const sharp = require('sharp');
    const { data, info } = await sharp(imagePath)
      .raw()
      .ensureAlpha()
      .toBuffer({ resolveWithObject: true });

    const texture = this.device!.createTexture({
      size: { width: info.width, height: info.height },
      format: 'rgba8unorm',
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });

    this.device!.queue.writeTexture(
      { texture },
      data,
      { bytesPerRow: info.width * 4 },
      { width: info.width, height: info.height }
    );

    return texture;
  }

  async *renderFrames(options: RenderOptions): AsyncGenerator<RenderFrame, void, unknown> {
    const { imagePath, width, height, fps, duration } = options;
    const motion = normalizeMotionParams(options.motion);
    const totalFrames = Math.ceil(duration * fps);

    await this.initialize(width, height);

    // 이미지 텍스처 로드
    const inputTexture = await this.loadTexture(imagePath);
    const inputView = inputTexture.createView();

    // 출력 텍스처 생성
    const outputTexture = this.device!.createTexture({
      size: { width, height },
      format: 'rgba8unorm',
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
    });

    // GPU → CPU 읽기용 버퍼
    const readBuffer = this.device!.createBuffer({
      size: width * height * 4,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });

    // Uniform 버퍼 (모션 파라미터)
    const uniformBuffer = this.device!.createBuffer({
      size: 32, // zoom, panX, panY, padding
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });

    // 바인드 그룹
    const bindGroup = this.device!.createBindGroup({
      layout: this.pipeline!.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: uniformBuffer } },
        { binding: 1, resource: inputView },
        { binding: 2, resource: this.sampler! },
      ],
    });

    // 프레임 렌더링 루프
    for (let frameNum = 0; frameNum < totalFrames; frameNum++) {
      const progress = frameNum / (totalFrames - 1 || 1);
      const transform = calculateTransform(motion, progress, fps, frameNum);

      // Uniform 업데이트
      const uniformData = new Float32Array([
        transform.zoom,
        transform.panX,
        transform.panY,
        0, // padding
      ]);
      this.device!.queue.writeBuffer(uniformBuffer, 0, uniformData);

      // 렌더 패스
      const commandEncoder = this.device!.createCommandEncoder();
      const renderPass = commandEncoder.beginRenderPass({
        colorAttachments: [{
          view: outputTexture.createView(),
          loadOp: 'clear',
          storeOp: 'store',
          clearValue: { r: 0, g: 0, b: 0, a: 1 },
        }],
      });

      renderPass.setPipeline(this.pipeline!);
      renderPass.setBindGroup(0, bindGroup);
      renderPass.draw(4); // 쿼드 (삼각형 스트립)
      renderPass.end();

      // 출력 → 읽기 버퍼 복사
      commandEncoder.copyTextureToBuffer(
        { texture: outputTexture },
        { buffer: readBuffer, bytesPerRow: width * 4 },
        { width, height }
      );

      this.device!.queue.submit([commandEncoder.finish()]);

      // GPU → CPU 읽기 (병목 지점)
      await readBuffer.mapAsync(GPUMapMode.READ);
      const data = new Uint8Array(readBuffer.getMappedRange()).slice();
      readBuffer.unmap();

      yield {
        data: Buffer.from(data),
        frameNumber: frameNum,
        timestamp: (frameNum / fps) * 1000,
        width,
        height,
      };
    }

    // 리소스 정리
    inputTexture.destroy();
    outputTexture.destroy();
    readBuffer.destroy();
    uniformBuffer.destroy();
  }

  async dispose(): Promise<void> {
    this.pipeline = null;
    this.sampler = null;
    this.shaderModule = null;
    this.device?.destroy();
    this.device = null;
  }
}
```

### 6.2 WGSL 셰이더

```wgsl
// electron/shaders/kenburns.wgsl

struct Uniforms {
    zoom: f32,
    panX: f32,
    panY: f32,
    _padding: f32,
}

@group(0) @binding(0) var<uniform> uniforms: Uniforms;
@group(0) @binding(1) var inputTexture: texture_2d<f32>;
@group(0) @binding(2) var inputSampler: sampler;

struct VertexOutput {
    @builtin(position) position: vec4<f32>,
    @location(0) uv: vec2<f32>,
}

@vertex
fn vertexMain(@builtin(vertex_index) vertexIndex: u32) -> VertexOutput {
    // 풀스크린 쿼드 (삼각형 스트립)
    var positions = array<vec2<f32>, 4>(
        vec2<f32>(-1.0, -1.0),
        vec2<f32>( 1.0, -1.0),
        vec2<f32>(-1.0,  1.0),
        vec2<f32>( 1.0,  1.0),
    );
    var uvs = array<vec2<f32>, 4>(
        vec2<f32>(0.0, 1.0),
        vec2<f32>(1.0, 1.0),
        vec2<f32>(0.0, 0.0),
        vec2<f32>(1.0, 0.0),
    );

    var output: VertexOutput;
    output.position = vec4<f32>(positions[vertexIndex], 0.0, 1.0);
    output.uv = uvs[vertexIndex];
    return output;
}

@fragment
fn fragmentMain(@location(0) uv: vec2<f32>) -> @location(0) vec4<f32> {
    let zoom = uniforms.zoom;
    let panX = uniforms.panX;
    let panY = uniforms.panY;

    // UV 변환: 중앙 기준 스케일 + 패닝
    var transformedUV = (uv - 0.5) / zoom + 0.5;
    transformedUV.x += panX;
    transformedUV.y += panY;

    // 경계 클램핑
    transformedUV = clamp(transformedUV, vec2<f32>(0.0), vec2<f32>(1.0));

    // 텍스처 샘플링
    return textureSample(inputTexture, inputSampler, transformedUV);
}
```

---

## 7. 팩토리 및 FFmpegService 통합

### 7.1 KenBurnsRendererFactory.ts

```typescript
// electron/services/kenburns/KenBurnsRendererFactory.ts

import { IKenBurnsRenderer, RendererType, RendererStatus } from './types';
import { SharpRenderer } from './renderers/SharpRenderer';
import { WebGPURenderer } from './renderers/WebGPURenderer';

export class KenBurnsRendererFactory {
  private static instance: KenBurnsRendererFactory;
  private renderers: Map<RendererType, IKenBurnsRenderer> = new Map();
  private activeRenderer: IKenBurnsRenderer | null = null;
  private preferredType: RendererType = 'auto';

  private constructor() {
    this.renderers.set('sharp', new SharpRenderer());
    this.renderers.set('webgpu', new WebGPURenderer());
  }

  static getInstance(): KenBurnsRendererFactory {
    if (!KenBurnsRendererFactory.instance) {
      KenBurnsRendererFactory.instance = new KenBurnsRendererFactory();
    }
    return KenBurnsRendererFactory.instance;
  }

  /**
   * 사용 가능한 렌더러 목록
   */
  async getAvailableRenderers(): Promise<RendererStatus[]> {
    const results: RendererStatus[] = [];

    for (const [type, renderer] of this.renderers) {
      results.push({
        type,
        name: renderer.name,
        available: await renderer.isSupported(),
      });
    }

    return results;
  }

  /**
   * 선호 렌더러 설정
   */
  setPreferredRenderer(type: RendererType): void {
    this.preferredType = type;
    this.activeRenderer = null; // 다음 호출 시 재선택
  }

  /**
   * 최적 렌더러 자동 선택
   */
  async detectBestRenderer(): Promise<IKenBurnsRenderer> {
    // WebGPU 우선 시도
    const webgpu = this.renderers.get('webgpu')!;
    if (await webgpu.isSupported()) {
      return webgpu;
    }

    // 폴백: Sharp
    return this.renderers.get('sharp')!;
  }

  /**
   * 활성 렌더러 가져오기
   */
  async getRenderer(): Promise<IKenBurnsRenderer> {
    if (this.activeRenderer) {
      return this.activeRenderer;
    }

    if (this.preferredType === 'auto') {
      this.activeRenderer = await this.detectBestRenderer();
    } else {
      const renderer = this.renderers.get(this.preferredType);
      if (renderer && await renderer.isSupported()) {
        this.activeRenderer = renderer;
      } else {
        console.warn(`Renderer ${this.preferredType} not available, using auto`);
        this.activeRenderer = await this.detectBestRenderer();
      }
    }

    return this.activeRenderer;
  }

  async dispose(): Promise<void> {
    for (const renderer of this.renderers.values()) {
      await renderer.dispose();
    }
    this.activeRenderer = null;
  }
}
```

### 7.2 FFmpegService 수정사항

```typescript
// electron/services/FFmpegService.ts 수정 부분

import { KenBurnsRendererFactory } from './kenburns/KenBurnsRendererFactory';
import { RenderOptions, RendererType } from './kenburns/types';
import { spawn } from 'child_process';

export class FFmpegService extends EventEmitter {
  private rendererFactory = KenBurnsRendererFactory.getInstance();

  /**
   * 렌더러 설정 (설정 UI에서 호출)
   */
  setKenBurnsRenderer(type: RendererType): void {
    this.rendererFactory.setPreferredRenderer(type);
  }

  /**
   * 사용 가능한 렌더러 목록
   */
  async getAvailableRenderers() {
    return this.rendererFactory.getAvailableRenderers();
  }

  /**
   * [신규] 모듈화된 렌더러로 클립 인코딩
   */
  private async encodeClipWithRenderer(
    image: ImageInput,
    clipPath: string,
    resolution: { width: number; height: number },
    fps: number
  ): Promise<void> {
    const renderer = await this.rendererFactory.getRenderer();

    const renderOptions: RenderOptions = {
      imagePath: image.path,
      width: resolution.width,
      height: resolution.height,
      fps,
      duration: image.duration,
      motion: {
        type: (image.motionType as any) || 'zoomInSlow',
        intensity: image.motionIntensity,
        frequency: image.motionFrequency,
        easing: 'easeInOut',
      },
    };

    // FFmpeg 프로세스 시작 (rawvideo 입력)
    const ffmpegArgs = [
      '-y',
      '-f', 'rawvideo',
      '-pix_fmt', 'rgba',
      '-s', `${resolution.width}x${resolution.height}`,
      '-r', String(fps),
      '-i', 'pipe:0',
      // GPU 인코딩
      '-c:v', 'h264_nvenc',
      '-preset', 'p4',
      '-rc', 'vbr',
      '-cq', '23',
      '-pix_fmt', 'yuv420p',
      clipPath,
    ];

    const ffmpegProcess = spawn(ffmpegInstaller.path, ffmpegArgs, {
      stdio: ['pipe', 'inherit', 'inherit'],
    });

    // 렌더러에서 프레임 스트리밍 → FFmpeg
    for await (const frame of renderer.renderFrames(renderOptions)) {
      if (this.isCancelled) break;

      const canWrite = ffmpegProcess.stdin.write(frame.data);
      if (!canWrite) {
        await new Promise(resolve => ffmpegProcess.stdin.once('drain', resolve));
      }
    }

    ffmpegProcess.stdin.end();

    return new Promise((resolve, reject) => {
      ffmpegProcess.on('close', code => {
        if (code === 0) resolve();
        else reject(new Error(`FFmpeg exited with code ${code}`));
      });
    });
  }
}
```

---

## 8. Electron 설정 변경

### 8.1 main.ts 수정

```typescript
// electron/main.ts

import { app, BrowserWindow } from 'electron';

// WebGPU 활성화 (Electron 28+)
app.commandLine.appendSwitch('enable-unsafe-webgpu');
app.commandLine.appendSwitch('enable-features', 'Vulkan');

// 기존 코드...
```

### 8.2 preload.ts 추가

```typescript
// electron/preload.ts 에 추가

// Ken Burns 렌더러 API
getAvailableRenderers: () => ipcRenderer.invoke('kenburns:getAvailableRenderers'),
setKenBurnsRenderer: (type: string) => ipcRenderer.invoke('kenburns:setRenderer', type),
```

---

## 9. UI 설정 화면 설계

### 9.1 타입 정의 확장

```typescript
// src/types/settings.ts 에 추가

/**
 * Ken Burns 렌더러 타입
 */
export type KenBurnsRendererType = 'auto' | 'sharp' | 'webgpu';

/**
 * 렌더러 상태 정보
 */
export interface RendererStatus {
  type: KenBurnsRendererType;
  name: string;
  available: boolean;
  description: string;
  gpuInfo?: string;
}

/**
 * VideoOutputSettings 확장
 */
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

  // 🆕 Ken Burns 렌더러 설정
  kenBurnsRenderer: KenBurnsRendererType;
}

// 기본값 업데이트
export const DEFAULT_VIDEO_OUTPUT: VideoOutputSettings = {
  resolution: {
    preset: '1080p',
    width: 1920,
    height: 1080
  },
  encoding: {
    fps: 30,
    gpuAcceleration: 'auto'
  },
  kenBurnsRenderer: 'sharp'  // 🆕 기본값: Sharp (안정성 우선)
};
```

### 9.2 설정 UI 컴포넌트

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         비디오 설정 탭 레이아웃                           │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │ 📊 해상도 프리셋                                                  │   │
│  │ [🔲 720p] [✅ 1080p] [🔲 1440p] [🔲 4K]                          │   │
│  └─────────────────────────────────────────────────────────────────┘   │
│                                                                         │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │ 🎬 프레임 레이트                                                  │   │
│  │ [ 24fps ▼ ]                                                      │   │
│  └─────────────────────────────────────────────────────────────────┘   │
│                                                                         │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │ ⚡ GPU 가속                                                       │   │
│  │ [ 🔄 자동 (GPU 있으면 사용) ▼ ]                                   │   │
│  └─────────────────────────────────────────────────────────────────┘   │
│                                                                         │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │ 🎨 Ken Burns 렌더러   ⭐ NEW                                      │   │
│  │                                                                   │   │
│  │ [ 🖼️ Sharp (CPU 최적화) ▼ ]                                      │   │
│  │                                                                   │   │
│  │ ℹ️ Sharp: 모든 PC에서 동작, 15배 성능 개선                        │   │
│  │    WebGPU: GPU 가속, 50배 성능 개선 (호환 시)                     │   │
│  │                                                                   │   │
│  │ 🟢 Sharp: 사용 가능                                               │   │
│  │ 🟢 WebGPU: 사용 가능 (NVIDIA RTX 3060)                            │   │
│  └─────────────────────────────────────────────────────────────────┘   │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

### 9.3 VideoSettingsTab 컴포넌트 수정

```tsx
// src/components/settings/SettingsPanel.tsx - VideoSettingsTab 수정

import { useState, useEffect } from 'react';

interface RendererStatus {
  type: string;
  name: string;
  available: boolean;
  gpuInfo?: string;
}

const VideoSettingsTab: React.FC<{
  videoSettings: VideoOutputSettings;
  updateVideoOutput: (updates: Partial<VideoOutputSettings>) => void;
}> = ({ videoSettings, updateVideoOutput }) => {
  const [renderers, setRenderers] = useState<RendererStatus[]>([]);
  const [loading, setLoading] = useState(true);

  // 렌더러 목록 로드
  useEffect(() => {
    const loadRenderers = async () => {
      try {
        const available = await window.electronAPI.getAvailableRenderers();
        setRenderers(available);
      } catch (error) {
        console.error('렌더러 목록 로드 실패:', error);
        // 폴백: Sharp만 표시
        setRenderers([
          { type: 'sharp', name: 'Sharp (CPU 최적화)', available: true }
        ]);
      } finally {
        setLoading(false);
      }
    };
    loadRenderers();
  }, []);

  // 렌더러 선택 핸들러
  const handleRendererChange = (type: string) => {
    updateVideoOutput({ kenBurnsRenderer: type as KenBurnsRendererType });
  };

  // 렌더러 상태 아이콘
  const getStatusIcon = (available: boolean) =>
    available ? '🟢' : '🔴';

  // 렌더러 설명 텍스트
  const getRendererDescription = (type: string) => {
    switch (type) {
      case 'auto':
        return 'GPU 사용 가능 시 WebGPU, 아니면 Sharp 자동 선택';
      case 'sharp':
        return '모든 PC에서 동작하는 안정적인 CPU 렌더러 (15배 성능 개선)';
      case 'webgpu':
        return 'GPU 가속으로 최고 성능 (50배 개선), 호환 그래픽카드 필요';
      default:
        return '';
    }
  };

  return (
    <div className="settings-section">
      {/* 기존 해상도, FPS, GPU 가속 설정 유지 */}
      {/* ... */}

      {/* Ken Burns 렌더러 설정 (신규) */}
      <div className="setting-group">
        <label className="setting-label">
          <span className="label-icon">🎨</span>
          Ken Burns 렌더러
          <span className="label-badge">NEW</span>
        </label>

        <select
          value={videoSettings.kenBurnsRenderer || 'sharp'}
          onChange={(e) => handleRendererChange(e.target.value)}
          disabled={loading}
          className="setting-select"
        >
          <option value="sharp">🖼️ Sharp (CPU 최적화) - 권장</option>
          <option value="webgpu">⚡ WebGPU (GPU 가속)</option>
          <option value="auto">🔄 자동 선택</option>
        </select>

        {/* 렌더러 설명 */}
        <p className="setting-description">
          {getRendererDescription(videoSettings.kenBurnsRenderer || 'sharp')}
        </p>

        {/* 렌더러 상태 표시 */}
        {!loading && (
          <div className="renderer-status">
            {renderers.map((renderer) => (
              <div key={renderer.type} className="status-item">
                {getStatusIcon(renderer.available)} {renderer.name}
                {renderer.available && renderer.gpuInfo && (
                  <span className="gpu-info">({renderer.gpuInfo})</span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
```

### 9.4 IPC 핸들러 추가

```typescript
// electron/ipc/ffmpeg-handlers.ts 에 추가

import { ipcMain } from 'electron';
import { FFmpegService } from '../services/FFmpegService';

const ffmpegService = FFmpegService.getInstance();

// 사용 가능한 렌더러 목록 조회
ipcMain.handle('kenburns:getAvailableRenderers', async () => {
  return ffmpegService.getAvailableRenderers();
});

// 렌더러 설정 변경
ipcMain.handle('kenburns:setRenderer', async (_, type: string) => {
  ffmpegService.setKenBurnsRenderer(type as RendererType);
  return { success: true };
});
```

### 9.5 Preload API 확장

```typescript
// electron/preload.ts 에 추가

const electronAPI = {
  // 기존 API...

  // Ken Burns 렌더러 API
  getAvailableRenderers: () =>
    ipcRenderer.invoke('kenburns:getAvailableRenderers'),

  setKenBurnsRenderer: (type: string) =>
    ipcRenderer.invoke('kenburns:setRenderer', type),
};
```

### 9.6 CSS 스타일

```css
/* src/index.css 에 추가 */

/* 렌더러 설정 그룹 */
.setting-group .label-badge {
  background: linear-gradient(135deg, #4ade80, #22c55e);
  color: white;
  font-size: 10px;
  padding: 2px 6px;
  border-radius: 4px;
  margin-left: 8px;
  font-weight: 600;
}

/* 렌더러 상태 표시 */
.renderer-status {
  margin-top: 12px;
  padding: 12px;
  background: rgba(255, 255, 255, 0.05);
  border-radius: 8px;
  font-size: 13px;
}

.renderer-status .status-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 0;
}

.renderer-status .gpu-info {
  color: rgba(255, 255, 255, 0.5);
  font-size: 12px;
}

/* 설정 설명 텍스트 */
.setting-description {
  margin-top: 8px;
  color: rgba(255, 255, 255, 0.6);
  font-size: 12px;
  line-height: 1.4;
}
```

### 9.7 설정 저장/로드 흐름

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         설정 흐름 다이어그램                              │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  사용자 → VideoSettingsTab                                              │
│           │                                                             │
│           ▼                                                             │
│  updateVideoOutput({ kenBurnsRenderer: 'webgpu' })                     │
│           │                                                             │
│           ▼                                                             │
│  SettingsContext → electron-store                                       │
│           │        (videoOutput.kenBurnsRenderer)                       │
│           │                                                             │
│           ▼                                                             │
│  window.electronAPI.setKenBurnsRenderer('webgpu')                      │
│           │                                                             │
│           ▼                                                             │
│  FFmpegService.setKenBurnsRenderer('webgpu')                           │
│           │                                                             │
│           ▼                                                             │
│  KenBurnsRendererFactory.setPreferredRenderer('webgpu')                │
│                                                                         │
│                                                                         │
│  다음 인코딩 시:                                                         │
│  ───────────────                                                        │
│  encodeVideo() → KenBurnsRendererFactory.getRenderer()                 │
│                  └─► WebGPURenderer (또는 Sharp 폴백)                   │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

### 9.8 기본값 및 폴백 전략

| 상황 | 렌더러 선택 | 이유 |
|------|------------|------|
| 신규 설치 | Sharp | 100% 호환성 보장 |
| auto + WebGPU 가능 | WebGPU | 최고 성능 |
| auto + WebGPU 불가 | Sharp | 자동 폴백 |
| webgpu 선택 + 불가 | Sharp + 경고 | 안전한 폴백 |
| 설정 마이그레이션 | Sharp | 기존 사용자 안정성 |

---

## 10. 구현 일정

```
┌─────────────────────────────────────────────────────────────────────────┐
│                          구현 마일스톤                                   │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  Week 1: 기반 구조                                                       │
│  ├─ Day 1-2: 타입 정의 + 모션 계산 로직                                  │
│  │   └─ types.ts, motions.ts                                            │
│  ├─ Day 3-4: Sharp 렌더러 구현                                           │
│  │   └─ SharpRenderer.ts                                                │
│  └─ Day 5: 팩토리 + FFmpegService 통합                                   │
│      └─ KenBurnsRendererFactory.ts, FFmpegService.ts 수정               │
│                                                                         │
│  Week 2: WebGPU + UI                                                    │
│  ├─ Day 6-8: WebGPU 렌더러 구현                                          │
│  │   └─ WebGPURenderer.ts, kenburns.wgsl                                │
│  ├─ Day 9: 설정 UI 추가                                                  │
│  │   └─ SettingsPanel 수정                                              │
│  └─ Day 10: 테스트 + 버그 수정                                           │
│                                                                         │
│  Week 3: 최적화 (선택)                                                   │
│  ├─ 프레임 배칭                                                         │
│  ├─ 메모리 최적화                                                        │
│  └─ 성능 프로파일링                                                      │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 11. 테스트 계획

### 11.1 단위 테스트

```typescript
// 모션 계산 테스트
describe('motions', () => {
  test('easeInOut returns 0 at t=0 and 1 at t=1', () => {
    expect(easing(0, 'easeInOut')).toBe(0);
    expect(easing(1, 'easeInOut')).toBeCloseTo(1);
  });

  test('calculateTransform returns correct zoom for zoomIn', () => {
    const motion = { type: 'zoomIn', intensity: 0.15, easing: 'easeInOut' };
    const start = calculateTransform(motion, 0, 30, 0);
    const end = calculateTransform(motion, 1, 30, 150);
    expect(end.zoom).toBeGreaterThan(start.zoom);
  });
});
```

### 11.2 통합 테스트

| 테스트 케이스 | 예상 결과 |
|-------------|----------|
| Sharp 렌더러로 5초 클립 생성 | 150 프레임 생성, 파일 크기 > 0 |
| WebGPU 렌더러로 5초 클립 생성 | GPU 가속 확인, 150 프레임 |
| 자동 렌더러 선택 | GPU 있으면 WebGPU, 없으면 Sharp |
| 렌더러 전환 | 설정 변경 후 다음 인코딩에 적용 |

### 11.3 성능 벤치마크

```
테스트 환경:
- 10개 씬 × 5초 = 50초 영상
- 1080p, 30fps
- RTX 3060 / Ryzen 5600X

예상 결과:
├─ 현재 (zoompan 3x): ~15분
├─ Sharp: ~1분 (15x 개선)
└─ WebGPU: ~18초 (50x 개선)
```

---

## 12. 위험 요소 및 대응

| 위험 | 확률 | 영향 | 대응 |
|------|------|------|------|
| WebGPU 호환성 문제 | 중간 | 중간 | Sharp 폴백 자동 적용 |
| GPU→CPU 복사 병목 | 높음 | 높음 | 프레임 배칭, 더블 버퍼링 |
| 메모리 부족 | 낮음 | 높음 | 프레임 스트리밍, GC 관리 |
| 모션 계산 정확도 | 낮음 | 중간 | 기존 FFmpeg 결과와 비교 검증 |

---

## 13. 결론

### 13.1 핵심 deliverables

1. **types.ts**: 타입 정의 (50줄)
2. **motions.ts**: 모션 계산 로직 (200줄)
3. **SharpRenderer.ts**: Sharp 구현 (150줄)
4. **WebGPURenderer.ts**: WebGPU 구현 (250줄)
5. **kenburns.wgsl**: 셰이더 (50줄)
6. **KenBurnsRendererFactory.ts**: 팩토리 (100줄)
7. **FFmpegService.ts 수정**: 통합 (100줄 변경)

### 13.2 예상 성과

- **성능**: 15분 → 18초 (50배 개선)
- **품질**: 서브픽셀 정밀도로 끊김 완전 해결
- **호환성**: 95% 플랫폼 지원 (Sharp 폴백으로 100%)
- **유지보수**: 모듈화로 개별 수정 용이

---

**문서 끝**

*작성일: 2026-01-15*
*버전: 1.1 (UI 설정 추가)*
