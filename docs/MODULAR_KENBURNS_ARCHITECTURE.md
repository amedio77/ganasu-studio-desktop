# Ken Burns 렌더러 모듈화 아키텍처 설계

**작성일**: 2026-01-15
**작성자**: Claude Agent
**상태**: ✅ 설계 완료
**버전**: 1.0

---

## 1. 개요

### 1.1 목표
3가지 Ken Burns 렌더러(Sharp, WebGPU, CUDA)를 **전략 패턴(Strategy Pattern)**으로 모듈화하여:
- 런타임에 최적 렌더러 자동 선택
- 사용자 수동 선택 가능
- 폴백(fallback) 체인 지원
- 새로운 렌더러 추가 용이

### 1.2 아키텍처 다이어그램

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         KenBurnsRenderer (Interface)                     │
├─────────────────────────────────────────────────────────────────────────┤
│  + isSupported(): Promise<boolean>                                       │
│  + getName(): string                                                     │
│  + getPriority(): number                                                 │
│  + renderFrames(options: RenderOptions): AsyncGenerator<Buffer>          │
│  + getCapabilities(): RendererCapabilities                               │
└────────────────────────────────┬────────────────────────────────────────┘
                                 │
          ┌──────────────────────┼──────────────────────┐
          │                      │                      │
          ▼                      ▼                      ▼
┌─────────────────┐   ┌─────────────────┐   ┌─────────────────┐
│  SharpRenderer  │   │ WebGPURenderer  │   │  CUDARenderer   │
│  (Priority: 1)  │   │  (Priority: 2)  │   │  (Priority: 3)  │
├─────────────────┤   ├─────────────────┤   ├─────────────────┤
│ ✅ 항상 사용가능 │   │ ⚠️ Electron 28+ │   │ ⚠️ NVIDIA 전용  │
│ ✅ 크로스플랫폼  │   │ ⚠️ GPU 필요     │   │ ⚠️ CUDA 필요    │
│ ★★☆☆☆ 성능    │   │ ★★★★☆ 성능    │   │ ★★★★★ 성능    │
└─────────────────┘   └─────────────────┘   └─────────────────┘
          │                      │                      │
          └──────────────────────┼──────────────────────┘
                                 │
                                 ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                       KenBurnsRendererFactory                            │
├─────────────────────────────────────────────────────────────────────────┤
│  + getRenderer(preferred?: RendererType): KenBurnsRenderer               │
│  + getAvailableRenderers(): RendererInfo[]                               │
│  + detectBestRenderer(): Promise<KenBurnsRenderer>                       │
└─────────────────────────────────────────────────────────────────────────┘
                                 │
                                 ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                           FFmpegService                                  │
├─────────────────────────────────────────────────────────────────────────┤
│  - renderer: KenBurnsRenderer                                            │
│  + setRenderer(type: RendererType): void                                 │
│  + encodeWithKenBurns(options): Promise<void>                            │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 2. 인터페이스 정의

### 2.1 핵심 인터페이스

```typescript
// electron/services/kenburns/types.ts

/**
 * 렌더러 타입 열거
 */
export type RendererType = 'sharp' | 'webgpu' | 'cuda' | 'auto';

/**
 * 렌더러 우선순위 (낮을수록 기본값으로 선호)
 */
export enum RendererPriority {
  SHARP = 1,    // 기본 (항상 가능)
  WEBGPU = 2,   // GPU 있으면 선호
  CUDA = 3,     // NVIDIA 전용, 최고 성능
}

/**
 * 렌더러 기능 정보
 */
export interface RendererCapabilities {
  name: string;
  type: RendererType;
  supportsSubpixel: boolean;      // 서브픽셀 정밀도
  supportsHardwareAccel: boolean; // 하드웨어 가속
  maxResolution: { width: number; height: number };
  estimatedSpeedMultiplier: number; // 1.0 = 기준, 2.0 = 2배 빠름
  platformSupport: {
    windows: boolean;
    macos: boolean;
    linux: boolean;
  };
  gpuRequired: 'none' | 'any' | 'nvidia';
}

/**
 * Ken Burns 모션 파라미터
 */
export interface KenBurnsMotion {
  type: 'zoomIn' | 'zoomOut' | 'panLeft' | 'panRight' | 'panUp' | 'panDown' |
        'zoomInPanLeft' | 'zoomInPanRight' | 'zoomOutPanLeft' | 'zoomOutPanRight' |
        'shake' | 'pulse' | 'rotate' | 'drift' | 'breathe' | 'none';
  intensity: number;      // 0.01 ~ 0.5
  frequency?: number;     // 0.1 ~ 15 Hz (shake, pulse 등)
  easing: 'linear' | 'easeInOut' | 'easeIn' | 'easeOut';
}

/**
 * 렌더링 옵션
 */
export interface RenderOptions {
  imagePath: string;
  width: number;
  height: number;
  fps: number;
  duration: number;       // 초 단위
  motion: KenBurnsMotion;
  outputFormat: 'rgba' | 'rgb' | 'yuv420p';
}

/**
 * 렌더링 프레임 결과
 */
export interface RenderFrame {
  data: Buffer;
  frameNumber: number;
  timestamp: number;      // ms
}

/**
 * Ken Burns 렌더러 인터페이스 (전략 패턴)
 */
export interface IKenBurnsRenderer {
  /**
   * 렌더러가 현재 환경에서 사용 가능한지 확인
   */
  isSupported(): Promise<boolean>;

  /**
   * 렌더러 이름 반환
   */
  getName(): string;

  /**
   * 렌더러 타입 반환
   */
  getType(): RendererType;

  /**
   * 우선순위 반환 (낮을수록 기본값)
   */
  getPriority(): RendererPriority;

  /**
   * 렌더러 기능 정보 반환
   */
  getCapabilities(): RendererCapabilities;

  /**
   * 프레임 렌더링 (AsyncGenerator로 스트리밍)
   */
  renderFrames(options: RenderOptions): AsyncGenerator<RenderFrame, void, unknown>;

  /**
   * 리소스 정리
   */
  dispose(): Promise<void>;
}
```

### 2.2 렌더러 팩토리

```typescript
// electron/services/kenburns/KenBurnsRendererFactory.ts

import { IKenBurnsRenderer, RendererType, RendererCapabilities } from './types';
import { SharpRenderer } from './renderers/SharpRenderer';
import { WebGPURenderer } from './renderers/WebGPURenderer';
import { CUDARenderer } from './renderers/CUDARenderer';

/**
 * 렌더러 정보
 */
export interface RendererInfo {
  type: RendererType;
  name: string;
  available: boolean;
  capabilities: RendererCapabilities;
}

/**
 * Ken Burns 렌더러 팩토리
 * - 싱글톤 패턴으로 렌더러 인스턴스 관리
 * - 자동 감지 및 수동 선택 지원
 */
export class KenBurnsRendererFactory {
  private static instance: KenBurnsRendererFactory;
  private renderers: Map<RendererType, IKenBurnsRenderer> = new Map();
  private currentRenderer: IKenBurnsRenderer | null = null;

  private constructor() {
    // 렌더러 등록
    this.registerRenderer(new SharpRenderer());
    this.registerRenderer(new WebGPURenderer());
    this.registerRenderer(new CUDARenderer());
  }

  /**
   * 싱글톤 인스턴스 반환
   */
  static getInstance(): KenBurnsRendererFactory {
    if (!KenBurnsRendererFactory.instance) {
      KenBurnsRendererFactory.instance = new KenBurnsRendererFactory();
    }
    return KenBurnsRendererFactory.instance;
  }

  /**
   * 렌더러 등록
   */
  private registerRenderer(renderer: IKenBurnsRenderer): void {
    this.renderers.set(renderer.getType(), renderer);
  }

  /**
   * 사용 가능한 렌더러 목록 반환
   */
  async getAvailableRenderers(): Promise<RendererInfo[]> {
    const results: RendererInfo[] = [];

    for (const [type, renderer] of this.renderers) {
      const available = await renderer.isSupported();
      results.push({
        type,
        name: renderer.getName(),
        available,
        capabilities: renderer.getCapabilities(),
      });
    }

    // 우선순위 순으로 정렬
    return results.sort((a, b) => {
      const rendererA = this.renderers.get(a.type);
      const rendererB = this.renderers.get(b.type);
      return (rendererA?.getPriority() ?? 99) - (rendererB?.getPriority() ?? 99);
    });
  }

  /**
   * 최적 렌더러 자동 감지
   * - 우선순위와 지원 여부를 고려하여 선택
   */
  async detectBestRenderer(): Promise<IKenBurnsRenderer> {
    const rendererList = Array.from(this.renderers.values())
      .sort((a, b) => b.getPriority() - a.getPriority()); // 높은 우선순위(성능 좋은 것) 먼저

    for (const renderer of rendererList) {
      if (await renderer.isSupported()) {
        return renderer;
      }
    }

    // 폴백: Sharp는 항상 지원됨
    return this.renderers.get('sharp')!;
  }

  /**
   * 특정 렌더러 가져오기
   * @param preferred - 원하는 렌더러 타입 ('auto'면 자동 감지)
   */
  async getRenderer(preferred: RendererType = 'auto'): Promise<IKenBurnsRenderer> {
    if (preferred === 'auto') {
      return this.detectBestRenderer();
    }

    const renderer = this.renderers.get(preferred);
    if (!renderer) {
      throw new Error(`Unknown renderer type: ${preferred}`);
    }

    if (!(await renderer.isSupported())) {
      console.warn(`Renderer ${preferred} is not supported, falling back to auto-detect`);
      return this.detectBestRenderer();
    }

    return renderer;
  }

  /**
   * 현재 활성 렌더러 설정
   */
  async setActiveRenderer(type: RendererType): Promise<void> {
    if (this.currentRenderer) {
      await this.currentRenderer.dispose();
    }
    this.currentRenderer = await this.getRenderer(type);
  }

  /**
   * 현재 활성 렌더러 반환
   */
  async getActiveRenderer(): Promise<IKenBurnsRenderer> {
    if (!this.currentRenderer) {
      this.currentRenderer = await this.detectBestRenderer();
    }
    return this.currentRenderer;
  }

  /**
   * 모든 렌더러 리소스 정리
   */
  async dispose(): Promise<void> {
    for (const renderer of this.renderers.values()) {
      await renderer.dispose();
    }
    this.currentRenderer = null;
  }
}
```

---

## 3. 렌더러 구현

### 3.1 Sharp 렌더러 (기본)

```typescript
// electron/services/kenburns/renderers/SharpRenderer.ts

import sharp from 'sharp';
import {
  IKenBurnsRenderer,
  RendererType,
  RendererPriority,
  RendererCapabilities,
  RenderOptions,
  RenderFrame,
  KenBurnsMotion,
} from '../types';

export class SharpRenderer implements IKenBurnsRenderer {
  private imageCache: Map<string, sharp.Sharp> = new Map();

  getName(): string {
    return 'Sharp (CPU)';
  }

  getType(): RendererType {
    return 'sharp';
  }

  getPriority(): RendererPriority {
    return RendererPriority.SHARP;
  }

  async isSupported(): Promise<boolean> {
    // Sharp는 항상 지원됨
    return true;
  }

  getCapabilities(): RendererCapabilities {
    return {
      name: this.getName(),
      type: 'sharp',
      supportsSubpixel: true,
      supportsHardwareAccel: false,
      maxResolution: { width: 7680, height: 4320 }, // 8K
      estimatedSpeedMultiplier: 1.0,
      platformSupport: {
        windows: true,
        macos: true,
        linux: true,
      },
      gpuRequired: 'none',
    };
  }

  async *renderFrames(options: RenderOptions): AsyncGenerator<RenderFrame, void, unknown> {
    const { imagePath, width, height, fps, duration, motion, outputFormat } = options;
    const totalFrames = Math.ceil(duration * fps);

    // 이미지 로드 및 캐시
    let image = this.imageCache.get(imagePath);
    if (!image) {
      image = sharp(imagePath);
      this.imageCache.set(imagePath, image);
    }

    const metadata = await image.metadata();
    const srcWidth = metadata.width!;
    const srcHeight = metadata.height!;

    for (let frameNum = 0; frameNum < totalFrames; frameNum++) {
      const t = frameNum / totalFrames;
      const easedT = this.easeInOut(t);

      // 모션에 따른 크롭 영역 계산
      const { cropX, cropY, cropWidth, cropHeight } = this.calculateCrop(
        srcWidth, srcHeight, width, height, easedT, motion
      );

      // Sharp로 프레임 생성
      const frameBuffer = await sharp(imagePath)
        .extract({
          left: Math.max(0, Math.round(cropX)),
          top: Math.max(0, Math.round(cropY)),
          width: Math.min(Math.round(cropWidth), srcWidth - Math.round(cropX)),
          height: Math.min(Math.round(cropHeight), srcHeight - Math.round(cropY)),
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
      };
    }
  }

  private easeInOut(t: number): number {
    return (1 - Math.cos(t * Math.PI)) / 2;
  }

  private calculateCrop(
    srcW: number, srcH: number,
    outW: number, outH: number,
    t: number,
    motion: KenBurnsMotion
  ): { cropX: number; cropY: number; cropWidth: number; cropHeight: number } {
    const intensity = motion.intensity || 0.1;
    let zoom = 1.0;
    let panX = 0;
    let panY = 0;

    switch (motion.type) {
      case 'zoomIn':
        zoom = 1.0 + intensity * t;
        break;
      case 'zoomOut':
        zoom = 1.0 + intensity * (1 - t);
        break;
      case 'panLeft':
        panX = -intensity * t;
        break;
      case 'panRight':
        panX = intensity * t;
        break;
      case 'panUp':
        panY = -intensity * t;
        break;
      case 'panDown':
        panY = intensity * t;
        break;
      case 'zoomInPanLeft':
        zoom = 1.0 + intensity * t;
        panX = -intensity * 0.5 * t;
        break;
      case 'zoomInPanRight':
        zoom = 1.0 + intensity * t;
        panX = intensity * 0.5 * t;
        break;
      // ... 추가 모션 타입
      case 'none':
      default:
        zoom = 1.0;
        break;
    }

    const cropWidth = srcW / zoom;
    const cropHeight = srcH / zoom;
    const cropX = (srcW - cropWidth) / 2 + panX * srcW;
    const cropY = (srcH - cropHeight) / 2 + panY * srcH;

    return { cropX, cropY, cropWidth, cropHeight };
  }

  async dispose(): Promise<void> {
    this.imageCache.clear();
  }
}
```

### 3.2 WebGPU 렌더러

```typescript
// electron/services/kenburns/renderers/WebGPURenderer.ts

import {
  IKenBurnsRenderer,
  RendererType,
  RendererPriority,
  RendererCapabilities,
  RenderOptions,
  RenderFrame,
} from '../types';

export class WebGPURenderer implements IKenBurnsRenderer {
  private device: GPUDevice | null = null;
  private pipeline: GPURenderPipeline | null = null;

  getName(): string {
    return 'WebGPU (GPU)';
  }

  getType(): RendererType {
    return 'webgpu';
  }

  getPriority(): RendererPriority {
    return RendererPriority.WEBGPU;
  }

  async isSupported(): Promise<boolean> {
    try {
      if (typeof navigator === 'undefined' || !navigator.gpu) {
        return false;
      }
      const adapter = await navigator.gpu.requestAdapter();
      return adapter !== null;
    } catch {
      return false;
    }
  }

  getCapabilities(): RendererCapabilities {
    return {
      name: this.getName(),
      type: 'webgpu',
      supportsSubpixel: true,
      supportsHardwareAccel: true,
      maxResolution: { width: 4096, height: 4096 }, // GPU 텍스처 제한
      estimatedSpeedMultiplier: 2.5,
      platformSupport: {
        windows: true,
        macos: true,
        linux: false, // Vulkan 제한
      },
      gpuRequired: 'any',
    };
  }

  private async initializeGPU(): Promise<void> {
    if (this.device) return;

    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) throw new Error('No GPU adapter found');

    this.device = await adapter.requestDevice();
    // 셰이더 및 파이프라인 초기화...
  }

  async *renderFrames(options: RenderOptions): AsyncGenerator<RenderFrame, void, unknown> {
    await this.initializeGPU();

    const { width, height, fps, duration } = options;
    const totalFrames = Math.ceil(duration * fps);

    // GPU 텍스처 및 버퍼 생성
    // ... WebGPU 렌더링 로직

    for (let frameNum = 0; frameNum < totalFrames; frameNum++) {
      // GPU에서 렌더링 후 CPU로 복사
      // ... 실제 구현 필요

      yield {
        data: Buffer.alloc(width * height * 4), // placeholder
        frameNumber: frameNum,
        timestamp: (frameNum / fps) * 1000,
      };
    }
  }

  async dispose(): Promise<void> {
    this.pipeline = null;
    this.device?.destroy();
    this.device = null;
  }
}
```

### 3.3 CUDA 렌더러 (스텁)

```typescript
// electron/services/kenburns/renderers/CUDARenderer.ts

import {
  IKenBurnsRenderer,
  RendererType,
  RendererPriority,
  RendererCapabilities,
  RenderOptions,
  RenderFrame,
} from '../types';

export class CUDARenderer implements IKenBurnsRenderer {
  private cudaModule: any = null;

  getName(): string {
    return 'CUDA (NVIDIA GPU)';
  }

  getType(): RendererType {
    return 'cuda';
  }

  getPriority(): RendererPriority {
    return RendererPriority.CUDA;
  }

  async isSupported(): Promise<boolean> {
    try {
      // 네이티브 addon 로드 시도
      // this.cudaModule = require('../../native/cuda-kenburns.node');
      // return this.cudaModule.isNvidiaGpuAvailable();
      return false; // 미구현
    } catch {
      return false;
    }
  }

  getCapabilities(): RendererCapabilities {
    return {
      name: this.getName(),
      type: 'cuda',
      supportsSubpixel: true,
      supportsHardwareAccel: true,
      maxResolution: { width: 7680, height: 4320 }, // 8K
      estimatedSpeedMultiplier: 4.0,
      platformSupport: {
        windows: true,
        macos: false,
        linux: true,
      },
      gpuRequired: 'nvidia',
    };
  }

  async *renderFrames(options: RenderOptions): AsyncGenerator<RenderFrame, void, unknown> {
    throw new Error('CUDA renderer not implemented');
  }

  async dispose(): Promise<void> {
    this.cudaModule = null;
  }
}
```

---

## 4. 설정 UI 통합

### 4.1 설정 타입 추가

```typescript
// src/types/settings.ts 에 추가

export interface RenderingSettings {
  kenburnsRenderer: 'auto' | 'sharp' | 'webgpu' | 'cuda';
  preferGpuAcceleration: boolean;
}
```

### 4.2 설정 패널 UI

```tsx
// src/components/settings/RenderingSettings.tsx

import React, { useState, useEffect } from 'react';

interface RendererInfo {
  type: string;
  name: string;
  available: boolean;
  capabilities: {
    estimatedSpeedMultiplier: number;
    gpuRequired: string;
  };
}

export function RenderingSettings() {
  const [renderers, setRenderers] = useState<RendererInfo[]>([]);
  const [selected, setSelected] = useState<string>('auto');

  useEffect(() => {
    // 사용 가능한 렌더러 목록 로드
    window.electronAPI.getAvailableRenderers().then(setRenderers);
    window.electronAPI.getSettings().then(s => setSelected(s.kenburnsRenderer));
  }, []);

  const handleChange = async (type: string) => {
    setSelected(type);
    await window.electronAPI.setKenBurnsRenderer(type);
  };

  return (
    <div className="rendering-settings">
      <h3>Ken Burns 렌더러</h3>
      <div className="renderer-options">
        <label>
          <input
            type="radio"
            name="renderer"
            value="auto"
            checked={selected === 'auto'}
            onChange={() => handleChange('auto')}
          />
          <span>자동 선택 (권장)</span>
          <small>환경에 맞는 최적 렌더러 자동 선택</small>
        </label>

        {renderers.map(r => (
          <label key={r.type} className={!r.available ? 'disabled' : ''}>
            <input
              type="radio"
              name="renderer"
              value={r.type}
              checked={selected === r.type}
              onChange={() => handleChange(r.type)}
              disabled={!r.available}
            />
            <span>{r.name}</span>
            <small>
              {r.available
                ? `속도 ${r.capabilities.estimatedSpeedMultiplier}x`
                : `사용 불가 (${r.capabilities.gpuRequired} GPU 필요)`}
            </small>
          </label>
        ))}
      </div>
    </div>
  );
}
```

---

## 5. FFmpegService 통합

### 5.1 기존 코드 수정

```typescript
// electron/services/FFmpegService.ts 수정사항

import { KenBurnsRendererFactory } from './kenburns/KenBurnsRendererFactory';
import { IKenBurnsRenderer, RenderOptions } from './kenburns/types';

export class FFmpegService extends EventEmitter {
  private rendererFactory = KenBurnsRendererFactory.getInstance();

  /**
   * 렌더러 설정
   */
  async setKenBurnsRenderer(type: RendererType): Promise<void> {
    await this.rendererFactory.setActiveRenderer(type);
  }

  /**
   * 사용 가능한 렌더러 목록
   */
  async getAvailableRenderers(): Promise<RendererInfo[]> {
    return this.rendererFactory.getAvailableRenderers();
  }

  /**
   * 기존 zoompan 필터 대신 모듈화된 렌더러 사용
   */
  private async encodeClipWithKenBurns(
    image: ImageInput,
    clipPath: string,
    resolution: { width: number; height: number },
    fps: number
  ): Promise<void> {
    const renderer = await this.rendererFactory.getActiveRenderer();

    const renderOptions: RenderOptions = {
      imagePath: image.path,
      width: resolution.width,
      height: resolution.height,
      fps,
      duration: image.duration,
      motion: {
        type: image.motionType as any || 'zoomIn',
        intensity: image.motionIntensity || 0.1,
        easing: 'easeInOut',
      },
      outputFormat: 'rgba',
    };

    // FFmpeg 프로세스 시작
    const ffmpegProcess = spawn(ffmpegInstaller.path, [
      '-y',
      '-f', 'rawvideo',
      '-pix_fmt', 'rgba',
      '-s', `${resolution.width}x${resolution.height}`,
      '-r', String(fps),
      '-i', 'pipe:0',
      '-c:v', 'h264_nvenc', // GPU 인코딩
      '-preset', 'p4',
      '-pix_fmt', 'yuv420p',
      clipPath,
    ]);

    // 렌더러에서 프레임 스트리밍
    for await (const frame of renderer.renderFrames(renderOptions)) {
      ffmpegProcess.stdin.write(frame.data);
    }

    ffmpegProcess.stdin.end();
  }
}
```

---

## 6. 디렉토리 구조

```
electron/services/
├── FFmpegService.ts          # 기존 서비스 (수정)
├── kenburns/
│   ├── types.ts              # 인터페이스 및 타입 정의
│   ├── KenBurnsRendererFactory.ts  # 팩토리 패턴
│   └── renderers/
│       ├── SharpRenderer.ts   # Sharp 구현 (기본)
│       ├── WebGPURenderer.ts  # WebGPU 구현
│       └── CUDARenderer.ts    # CUDA 구현 (스텁)
└── native/                    # CUDA 네이티브 addon (향후)
    ├── cuda-kenburns.node
    └── binding.gyp
```

---

## 7. 구현 우선순위

```
┌─────────────────────────────────────────────────────────────────────────┐
│                          구현 우선순위 로드맵                             │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  [Phase 1: 기반 구조] ─────────────────────────────────────── 2-3일     │
│  │                                                                      │
│  ├─ ✅ types.ts - 인터페이스 정의                                       │
│  ├─ ✅ KenBurnsRendererFactory.ts - 팩토리 패턴                         │
│  └─ ✅ SharpRenderer.ts - 기본 렌더러 (즉시 사용 가능)                   │
│                                                                         │
│  [Phase 2: Sharp 완성] ─────────────────────────────────────── 3-5일    │
│  │                                                                      │
│  ├─ ⬜ 모든 모션 타입 구현 (12개)                                        │
│  ├─ ⬜ FFmpegService 통합                                               │
│  ├─ ⬜ 설정 UI 추가                                                     │
│  └─ ⬜ 테스트 및 최적화                                                 │
│                                                                         │
│  [Phase 3: WebGPU] ────────────────────────────────────────── 2-4주     │
│  │                                                                      │
│  ├─ ⬜ WGSL 셰이더 작성                                                 │
│  ├─ ⬜ 텍스처 업로드/다운로드                                            │
│  ├─ ⬜ 프레임 추출 최적화                                                │
│  └─ ⬜ WebCodecs 통합 (선택)                                            │
│                                                                         │
│  [Phase 4: CUDA] ──────────────────────────────────────────── 4-8주     │
│  │                                                                      │
│  ├─ ⬜ 네이티브 addon 빌드 환경                                          │
│  ├─ ⬜ CUDA 커널 작성                                                    │
│  ├─ ⬜ NVENC 통합                                                        │
│  └─ ⬜ 플랫폼별 배포                                                     │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 8. 결론

### 8.1 가능 여부

**✅ 예, 3가지 모두 모듈화하여 선택적 사용 가능합니다.**

### 8.2 핵심 이점

| 항목 | 설명 |
|------|------|
| **확장성** | 새 렌더러 추가 시 인터페이스만 구현하면 됨 |
| **유연성** | 사용자가 환경에 맞게 선택 가능 |
| **안정성** | 폴백 체인으로 항상 작동 보장 (Sharp → WebGPU → CUDA) |
| **유지보수** | 각 렌더러가 독립적이므로 개별 수정 용이 |

### 8.3 권장 구현 순서

1. **즉시**: Sharp 렌더러 (기반 구조 + 기본 동작)
2. **단기**: 설정 UI + FFmpegService 통합
3. **중기**: WebGPU 렌더러 (GPU 가속 필요 시)
4. **장기**: CUDA 렌더러 (최고 성능 필요 시)

---

**문서 끝**

*작성일: 2026-01-15*
*버전: 1.0*
