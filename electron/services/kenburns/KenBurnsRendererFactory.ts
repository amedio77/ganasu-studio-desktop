/**
 * Ken Burns 렌더러 팩토리
 *
 * 사용 가능한 렌더러를 관리하고 최적 렌더러를 자동 선택
 */

import { IKenBurnsRenderer, RendererType, RendererStatus } from './types';
import { SharpRenderer } from './renderers/SharpRenderer';

// WebGPU 렌더러는 Phase 2에서 구현
// import { WebGPURenderer } from './renderers/WebGPURenderer';

export class KenBurnsRendererFactory {
  private static instance: KenBurnsRendererFactory;

  private renderers: Map<RendererType, IKenBurnsRenderer> = new Map();
  private activeRenderer: IKenBurnsRenderer | null = null;
  private preferredType: RendererType = 'sharp'; // 기본값: Sharp

  private constructor() {
    // 렌더러 등록
    this.renderers.set('sharp', new SharpRenderer());
    // WebGPU는 Phase 2에서 추가
    // this.renderers.set('webgpu', new WebGPURenderer());
  }

  /**
   * 싱글톤 인스턴스 가져오기
   */
  static getInstance(): KenBurnsRendererFactory {
    if (!KenBurnsRendererFactory.instance) {
      KenBurnsRendererFactory.instance = new KenBurnsRendererFactory();
    }
    return KenBurnsRendererFactory.instance;
  }

  /**
   * 사용 가능한 렌더러 목록 조회
   */
  async getAvailableRenderers(): Promise<RendererStatus[]> {
    const results: RendererStatus[] = [];

    for (const [type, renderer] of this.renderers) {
      const available = await renderer.isSupported();
      results.push({
        type,
        name: renderer.name,
        available,
        description: this.getRendererDescription(type),
      });
    }

    // WebGPU placeholder (아직 구현 안 됨)
    results.push({
      type: 'webgpu',
      name: 'WebGPU (GPU 가속)',
      available: false,
      description: 'GPU 가속 렌더러 (준비 중)',
    });

    return results;
  }

  /**
   * 렌더러 설명 가져오기
   */
  private getRendererDescription(type: RendererType): string {
    switch (type) {
      case 'sharp':
        return 'CPU 기반 고품질 렌더러, 모든 시스템에서 동작 (15배 성능 개선)';
      case 'webgpu':
        return 'GPU 가속 렌더러, 호환 그래픽카드 필요 (50배 성능 개선)';
      case 'auto':
        return 'GPU 사용 가능 시 WebGPU, 아니면 Sharp 자동 선택';
      default:
        return '';
    }
  }

  /**
   * 선호 렌더러 설정
   */
  setPreferredRenderer(type: RendererType): void {
    this.preferredType = type;
    this.activeRenderer = null; // 다음 호출 시 재선택
    console.log(`[KenBurnsFactory] Preferred renderer set to: ${type}`);
  }

  /**
   * 현재 선호 렌더러 타입 가져오기
   */
  getPreferredRenderer(): RendererType {
    return this.preferredType;
  }

  /**
   * 최적 렌더러 자동 선택
   */
  async detectBestRenderer(): Promise<IKenBurnsRenderer> {
    // WebGPU 우선 시도 (구현되면)
    const webgpu = this.renderers.get('webgpu');
    if (webgpu && await webgpu.isSupported()) {
      console.log('[KenBurnsFactory] Auto-detected: WebGPU');
      return webgpu;
    }

    // 폴백: Sharp (항상 사용 가능)
    const sharp = this.renderers.get('sharp')!;
    console.log('[KenBurnsFactory] Auto-detected: Sharp');
    return sharp;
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
        console.warn(
          `[KenBurnsFactory] Renderer '${this.preferredType}' not available, falling back to Sharp`
        );
        this.activeRenderer = this.renderers.get('sharp')!;
      }
    }

    console.log(`[KenBurnsFactory] Active renderer: ${this.activeRenderer.name}`);
    return this.activeRenderer;
  }

  /**
   * 특정 타입의 렌더러 직접 가져오기
   */
  getRendererByType(type: Exclude<RendererType, 'auto'>): IKenBurnsRenderer | undefined {
    return this.renderers.get(type);
  }

  /**
   * 활성 렌더러 초기화
   */
  resetActiveRenderer(): void {
    this.activeRenderer = null;
  }

  /**
   * 모든 렌더러 정리
   */
  async dispose(): Promise<void> {
    for (const renderer of this.renderers.values()) {
      await renderer.dispose();
    }
    this.activeRenderer = null;
    console.log('[KenBurnsFactory] All renderers disposed');
  }
}
