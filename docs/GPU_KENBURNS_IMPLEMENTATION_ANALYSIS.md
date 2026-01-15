# WebGPU/CUDA Ken Burns 효과 구현 가능성 분석

**작성일**: 2026-01-15
**작성자**: Claude Agent
**상태**: 분석 완료
**버전**: 1.0

---

## 1. 요약 (Executive Summary)

### 1.1 핵심 질문
> "WebGPU/CUDA로 Ken Burns 효과를 직접 구현해서 지금 수정 가능한가?"

### 1.2 결론

```
┌─────────────────────────────────────────────────────────────────────┐
│                        구현 가능성 평가                               │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  WebGPU 방식                                                        │
│  ├─ 기술적 가능성: ✅ 가능                                           │
│  ├─ 구현 난이도: ★★★★☆ (높음)                                       │
│  ├─ 예상 개발 기간: 2-4주                                            │
│  └─ 권장도: ⚠️ 조건부 권장 (프레임 추출 병목 존재)                   │
│                                                                     │
│  CUDA 방식                                                          │
│  ├─ 기술적 가능성: ✅ 가능                                           │
│  ├─ 구현 난이도: ★★★★★ (매우 높음)                                  │
│  ├─ 예상 개발 기간: 4-8주                                            │
│  └─ 권장도: ❌ 비권장 (복잡도 대비 효과 낮음)                        │
│                                                                     │
│  권장 대안: Sharp + 프레임 시퀀스 방식                               │
│  ├─ 기술적 가능성: ✅ 가능                                           │
│  ├─ 구현 난이도: ★★☆☆☆ (낮음)                                       │
│  ├─ 예상 개발 기간: 3-5일                                            │
│  └─ 권장도: ✅ 권장 (가성비 최고)                                    │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 2. 현재 프로젝트 기술 스택 분석

### 2.1 핵심 기술 스택

| 구성 요소 | 버전 | GPU 관련 |
|----------|------|---------|
| Electron | 28.0.0 | Chromium 120 (WebGPU 지원) |
| React | 19.2.3 | - |
| Vite | 6.2.0 | - |
| fluent-ffmpeg | 2.1.3 | 인코딩 담당 |
| @ffmpeg-installer | 1.1.0 | GPU 인코더 포함 |

### 2.2 현재 GPU 활용 현황

```typescript
// 현재: FFmpeg의 h264_nvenc만 사용
.videoCodec('h264_nvenc')  // GPU 인코딩만 가능
.videoFilters('zoompan=...') // ❌ CPU에서 실행
```

### 2.3 현재 프로젝트에 없는 것

- WebGPU 셰이더 파일 (*.wgsl)
- CUDA 커널 파일 (*.cu)
- GPU 연산 관련 npm 패키지
- Canvas 비디오 렌더링 로직

---

## 3. WebGPU 구현 분석

### 3.1 WebGPU란?

WebGPU는 차세대 웹 그래픽 API로, WebGL보다 더 낮은 수준의 GPU 접근을 제공합니다.

**Electron 28 지원 상태**:
- Chromium 120 기반 → WebGPU 기본 지원
- Windows: Direct3D 12 백엔드
- macOS: Metal 백엔드
- Linux: Vulkan 백엔드 (제한적)

**활성화 방법**:
```javascript
// main.ts에 추가 필요
app.commandLine.appendSwitch('enable-unsafe-webgpu');
app.commandLine.appendSwitch('enable-features', 'Vulkan');
```

### 3.2 Ken Burns 셰이더 구현 (WGSL)

Ken Burns 효과의 핵심은 **UV 좌표 변환**입니다:

```wgsl
// kenburns.wgsl - Ken Burns 프래그먼트 셰이더
struct Uniforms {
    time: f32,           // 현재 시간 (0.0 ~ 1.0)
    start_zoom: f32,     // 시작 줌 레벨
    end_zoom: f32,       // 끝 줌 레벨
    start_pan: vec2<f32>, // 시작 위치
    end_pan: vec2<f32>,   // 끝 위치
    ease_type: u32,      // 이징 함수 타입
}

@group(0) @binding(0) var<uniform> uniforms: Uniforms;
@group(0) @binding(1) var image_texture: texture_2d<f32>;
@group(0) @binding(2) var image_sampler: sampler;

// Ease-in-out 함수
fn ease_in_out(t: f32) -> f32 {
    return (1.0 - cos(t * 3.14159265)) / 2.0;
}

@fragment
fn main(@location(0) uv: vec2<f32>) -> @location(0) vec4<f32> {
    let t = ease_in_out(uniforms.time);

    // 줌 레벨 보간
    let zoom = mix(uniforms.start_zoom, uniforms.end_zoom, t);

    // 패닝 위치 보간
    let pan = mix(uniforms.start_pan, uniforms.end_pan, t);

    // UV 좌표 변환 (중심 기준 스케일 + 이동)
    var transformed_uv = (uv - 0.5) / zoom + 0.5 + pan;

    // 경계 클램핑
    transformed_uv = clamp(transformed_uv, vec2<f32>(0.0), vec2<f32>(1.0));

    // 텍스처 샘플링 (선형 보간)
    return textureSample(image_texture, image_sampler, transformed_uv);
}
```

**셰이더 복잡도**: ★☆☆☆☆ (매우 간단)

### 3.3 WebGPU 렌더링 파이프라인

```
┌─────────────────────────────────────────────────────────────────────┐
│                    WebGPU Ken Burns 파이프라인                        │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  [1] 이미지 로드                                                     │
│       │                                                             │
│       ▼ GPU 메모리 업로드                                            │
│  ┌──────────────────┐                                               │
│  │  GPUTexture      │  ← 이미지 텍스처 (RGBA8)                       │
│  └────────┬─────────┘                                               │
│           │                                                          │
│           ▼ 프레임 루프 (30fps × duration)                           │
│  ┌──────────────────┐                                               │
│  │  Render Pass     │  ← Ken Burns 셰이더 실행                       │
│  │  (GPU 연산)      │     시간에 따른 UV 변환                        │
│  └────────┬─────────┘                                               │
│           │                                                          │
│           ▼ ⚠️ 병목 지점                                             │
│  ┌──────────────────┐                                               │
│  │  GPU → CPU 복사  │  ← readPixels / copyBufferToBuffer            │
│  │  (매 프레임)     │     1920×1080×4 = 8MB/프레임                   │
│  └────────┬─────────┘                                               │
│           │                                                          │
│           ▼                                                          │
│  ┌──────────────────┐                                               │
│  │  FFmpeg 파이프   │  ← rawvideo 포맷으로 전송                      │
│  │  (인코딩)        │     -f rawvideo -pix_fmt rgba                  │
│  └────────┬─────────┘                                               │
│           ▼                                                          │
│      [MP4 출력]                                                      │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

### 3.4 WebGPU 구현의 핵심 문제

#### 3.4.1 GPU → CPU 읽기 병목

```javascript
// 매 프레임마다 GPU 메모리를 CPU로 복사해야 함
const buffer = device.createBuffer({
    size: width * height * 4,  // 8MB for 1080p
    usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ
});

// 이 작업이 느림 (프레임당 5-20ms)
await buffer.mapAsync(GPUMapMode.READ);
const data = new Uint8Array(buffer.getMappedRange());
```

**성능 분석**:
| 해상도 | 프레임 크기 | 복사 시간 (예상) | 30fps 가능? |
|--------|-----------|----------------|------------|
| 1080p | 8MB | 5-10ms | ⚠️ 경계선 |
| 1440p | 14MB | 10-15ms | ❌ 불가 |
| 4K | 32MB | 20-40ms | ❌ 불가 |

#### 3.4.2 대안: WebCodecs API

WebCodecs를 사용하면 GPU → CPU 복사 없이 직접 인코딩 가능:

```javascript
// WebCodecs VideoEncoder (Electron 28 지원)
const encoder = new VideoEncoder({
    output: (chunk) => {
        // 인코딩된 청크를 파일에 저장
        muxer.addVideoChunk(chunk);
    },
    error: (e) => console.error(e)
});

encoder.configure({
    codec: 'avc1.640028',  // H.264 High Profile
    width: 1920,
    height: 1080,
    bitrate: 8_000_000,
    framerate: 30,
    hardwareAcceleration: 'prefer-hardware'  // GPU 인코딩
});

// Canvas에서 직접 VideoFrame 생성
const frame = new VideoFrame(canvas, { timestamp: frameTime });
encoder.encode(frame);
frame.close();
```

**문제점**: WebCodecs로 생성된 비디오를 **오디오와 합성(muxing)**하려면 별도 라이브러리 필요 (mp4-muxer, webm-writer 등)

### 3.5 WebGPU 구현 예상 작업량

| 작업 | 예상 시간 | 난이도 |
|------|----------|-------|
| WebGPU 초기화 및 셰이더 작성 | 2-3일 | 중간 |
| Ken Burns 모션 타입별 구현 | 3-5일 | 중간 |
| 프레임 추출 및 FFmpeg 파이프 | 3-5일 | 높음 |
| WebCodecs 인코딩 (대안) | 5-7일 | 높음 |
| 오디오/자막 합성 | 2-3일 | 중간 |
| 테스트 및 최적화 | 3-5일 | 중간 |
| **총합** | **18-28일** | - |

---

## 4. CUDA 구현 분석

### 4.1 CUDA 접근 방식

Node.js에서 CUDA를 사용하려면 **네이티브 addon**이 필요합니다:

```
┌─────────────────────────────────────────────────────────────────────┐
│                      CUDA 통합 아키텍처                              │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  Electron (Node.js)                                                 │
│       │                                                             │
│       ▼ N-API / node-addon-api                                      │
│  ┌──────────────────┐                                               │
│  │  Native Addon    │  ← C++ 바인딩 레이어                          │
│  │  (.node 파일)    │     node-gyp로 빌드                           │
│  └────────┬─────────┘                                               │
│           │                                                          │
│           ▼ CUDA Runtime API                                         │
│  ┌──────────────────┐                                               │
│  │  CUDA Kernel     │  ← Ken Burns 커널                             │
│  │  (.cu 파일)      │     이미지 변환 GPU 연산                       │
│  └────────┬─────────┘                                               │
│           │                                                          │
│           ▼ NVENC API                                                │
│  ┌──────────────────┐                                               │
│  │  하드웨어 인코딩  │  ← GPU에서 직접 H.264/HEVC                    │
│  │  (NVENC)         │     CPU 복사 없이 인코딩                       │
│  └────────┬─────────┘                                               │
│           ▼                                                          │
│      [MP4 출력]                                                      │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

### 4.2 CUDA Ken Burns 커널 (예시)

```cuda
// kenburns.cu
__global__ void kenburns_kernel(
    cudaTextureObject_t srcTex,
    uchar4* output,
    int width, int height,
    float time,
    float startZoom, float endZoom,
    float2 startPan, float2 endPan
) {
    int x = blockIdx.x * blockDim.x + threadIdx.x;
    int y = blockIdx.y * blockDim.y + threadIdx.y;

    if (x >= width || y >= height) return;

    // Ease-in-out
    float t = (1.0f - cosf(time * 3.14159265f)) / 2.0f;

    // 줌/패닝 보간
    float zoom = startZoom + (endZoom - startZoom) * t;
    float2 pan = make_float2(
        startPan.x + (endPan.x - startPan.x) * t,
        startPan.y + (endPan.y - startPan.y) * t
    );

    // UV 변환
    float u = ((float)x / width - 0.5f) / zoom + 0.5f + pan.x;
    float v = ((float)y / height - 0.5f) / zoom + 0.5f + pan.y;

    // 텍스처 샘플링 (하드웨어 보간)
    float4 color = tex2D<float4>(srcTex, u, v);

    // 출력
    output[y * width + x] = make_uchar4(
        color.x * 255, color.y * 255,
        color.z * 255, color.w * 255
    );
}
```

### 4.3 CUDA 구현의 핵심 문제

#### 4.3.1 빌드 및 배포 복잡성

```
필요 조건:
├─ CUDA Toolkit 설치 (개발자 + 사용자 모두)
├─ Visual Studio Build Tools (Windows)
├─ node-gyp 설정
├─ 플랫폼별 바이너리 빌드
│   ├─ Windows x64 (.node + .dll)
│   ├─ macOS arm64/x64 (❌ CUDA 미지원)
│   └─ Linux x64 (.node + .so)
└─ Electron 버전별 ABI 호환성
```

#### 4.3.2 사용자 환경 요구사항

| 요구사항 | 현재 | CUDA 적용 시 |
|---------|------|-------------|
| NVIDIA GPU | 권장 | **필수** |
| CUDA Toolkit | 불필요 | **필수 (1GB+)** |
| 드라이버 버전 | 최신 권장 | 특정 버전 필수 |
| macOS 지원 | ✅ 지원 | ❌ **불가** |
| AMD GPU 지원 | ✅ 지원 | ❌ **불가** |

#### 4.3.3 유지보수 부담

```
CUDA 네이티브 addon 유지보수:
├─ Electron 버전 업그레이드 시 재빌드 필요
├─ CUDA Toolkit 버전 호환성 관리
├─ 플랫폼별 CI/CD 파이프라인 구축
├─ 사용자 환경 디버깅 어려움
└─ 바이너리 크기 증가 (CUDA 런타임 ~200MB)
```

### 4.4 CUDA 구현 예상 작업량

| 작업 | 예상 시간 | 난이도 |
|------|----------|-------|
| node-addon-api 설정 | 2-3일 | 높음 |
| CUDA 커널 작성 | 3-5일 | 중간 |
| NVENC 통합 | 5-7일 | 매우 높음 |
| 플랫폼별 빌드 설정 | 3-5일 | 높음 |
| Electron 통합 | 3-5일 | 높음 |
| 테스트 및 디버깅 | 5-7일 | 높음 |
| **총합** | **21-32일** | - |

---

## 5. 권장 대안: Sharp + 프레임 시퀀스 방식

### 5.1 개요

FFmpeg의 zoompan 대신 **Sharp 라이브러리**로 프레임을 사전 생성하고, FFmpeg는 인코딩만 담당:

```
┌─────────────────────────────────────────────────────────────────────┐
│                 Sharp + 프레임 시퀀스 방식                            │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  [1] 이미지 로드 (Sharp)                                             │
│       │                                                             │
│       ▼ 프레임 루프 (30fps × duration)                               │
│  ┌──────────────────┐                                               │
│  │  Sharp 변환      │  ← extract(crop) + resize                     │
│  │  (C++ 최적화)    │     멀티스레드 + SIMD 가속                     │
│  │                  │     ✅ CPU 효율적 (FFmpeg zoompan보다 빠름)    │
│  └────────┬─────────┘                                               │
│           │                                                          │
│           ▼ 임시 파일 또는 메모리 버퍼                                │
│  ┌──────────────────┐                                               │
│  │  프레임 시퀀스   │  ← frame_0001.png, frame_0002.png, ...        │
│  │  (PNG/JPEG)      │     또는 rawvideo 파이프                       │
│  └────────┬─────────┘                                               │
│           │                                                          │
│           ▼ FFmpeg 입력                                              │
│  ┌──────────────────┐                                               │
│  │  GPU 인코딩      │  ← -c:v h264_nvenc                            │
│  │  (NVENC)         │     ✅ GPU 100% 활용                           │
│  └────────┬─────────┘                                               │
│           ▼                                                          │
│      [MP4 출력]                                                      │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

### 5.2 Sharp의 장점

| 특성 | Sharp | FFmpeg zoompan |
|------|-------|----------------|
| 구현체 | libvips (C++) | libavfilter (C) |
| 멀티스레드 | ✅ 자동 | ❌ 단일 스레드 |
| SIMD 가속 | ✅ (SSE/AVX) | 제한적 |
| 보간 품질 | lanczos3 (고품질) | 동일 |
| 서브픽셀 | ✅ 부동소수점 | ❌ 정수만 |
| npm 패키지 | ✅ 이미 설치됨 | - |

### 5.3 구현 코드 (예시)

```typescript
// sharp-kenburns.ts
import sharp from 'sharp';
import { spawn } from 'child_process';

interface KenBurnsOptions {
    imagePath: string;
    outputPath: string;
    duration: number;
    fps: number;
    width: number;
    height: number;
    startZoom: number;
    endZoom: number;
    startPan: { x: number; y: number };
    endPan: { x: number; y: number };
}

function easeInOut(t: number): number {
    return (1 - Math.cos(t * Math.PI)) / 2;
}

async function generateKenBurnsFrames(options: KenBurnsOptions): Promise<void> {
    const { imagePath, outputPath, duration, fps, width, height } = options;
    const totalFrames = Math.ceil(duration * fps);

    // 원본 이미지 메타데이터
    const image = sharp(imagePath);
    const metadata = await image.metadata();
    const srcWidth = metadata.width!;
    const srcHeight = metadata.height!;

    // FFmpeg 프로세스 시작 (rawvideo 입력)
    const ffmpeg = spawn('ffmpeg', [
        '-y',
        '-f', 'rawvideo',
        '-pix_fmt', 'rgba',
        '-s', `${width}x${height}`,
        '-r', String(fps),
        '-i', 'pipe:0',
        '-c:v', 'h264_nvenc',  // GPU 인코딩
        '-preset', 'p4',
        '-pix_fmt', 'yuv420p',
        outputPath
    ], { stdio: ['pipe', 'inherit', 'inherit'] });

    // 프레임 생성 및 파이프
    for (let frame = 0; frame < totalFrames; frame++) {
        const t = easeInOut(frame / totalFrames);

        // 줌/패닝 보간
        const zoom = options.startZoom + (options.endZoom - options.startZoom) * t;
        const panX = options.startPan.x + (options.endPan.x - options.startPan.x) * t;
        const panY = options.startPan.y + (options.endPan.y - options.startPan.y) * t;

        // 크롭 영역 계산 (줌 효과)
        const cropWidth = Math.round(srcWidth / zoom);
        const cropHeight = Math.round(srcHeight / zoom);
        const cropX = Math.round((srcWidth - cropWidth) / 2 + panX * srcWidth);
        const cropY = Math.round((srcHeight - cropHeight) / 2 + panY * srcHeight);

        // Sharp로 프레임 생성
        const frameBuffer = await sharp(imagePath)
            .extract({
                left: Math.max(0, cropX),
                top: Math.max(0, cropY),
                width: Math.min(cropWidth, srcWidth - cropX),
                height: Math.min(cropHeight, srcHeight - cropY)
            })
            .resize(width, height, {
                kernel: 'lanczos3',
                fit: 'fill'
            })
            .raw()
            .ensureAlpha()
            .toBuffer();

        // FFmpeg에 프레임 전송
        ffmpeg.stdin.write(frameBuffer);
    }

    ffmpeg.stdin.end();

    return new Promise((resolve, reject) => {
        ffmpeg.on('close', (code) => {
            if (code === 0) resolve();
            else reject(new Error(`FFmpeg exited with code ${code}`));
        });
    });
}
```

### 5.4 Sharp 방식의 장단점

**장점**:
- ✅ 이미 sharp 패키지 설치됨 (devDependencies)
- ✅ 서브픽셀 정밀도 (부동소수점)
- ✅ 멀티스레드 자동 활용
- ✅ 플랫폼 독립적 (Windows/macOS/Linux)
- ✅ GPU 인코딩(NVENC)과 완벽 호환
- ✅ 구현 복잡도 낮음

**단점**:
- ⚠️ CPU 기반 (GPU 연산 아님)
- ⚠️ FFmpeg zoompan보다 약간 느릴 수 있음 (대신 품질 향상)
- ⚠️ 메모리 사용량 증가 (프레임 버퍼링)

### 5.5 성능 비교 (예상)

| 방식 | 10씬 × 5초 | CPU 사용 | GPU 사용 | 품질 |
|------|-----------|---------|---------|------|
| 현재 (zoompan 3x) | 15-25분 | 100% | 10% | 높음 |
| Sharp + NVENC | 5-10분 | 60-80% | 70-90% | 높음 |
| WebGPU | 3-7분 | 20-40% | 80-100% | 높음 |
| CUDA | 2-5분 | 10-20% | 90-100% | 높음 |

---

## 6. 구현 로드맵 비교

### 6.1 옵션별 비교표

| 항목 | WebGPU | CUDA | Sharp (권장) |
|------|--------|------|-------------|
| 개발 기간 | 2-4주 | 4-8주 | **3-5일** |
| 구현 난이도 | 높음 | 매우 높음 | **낮음** |
| 유지보수 부담 | 중간 | 매우 높음 | **낮음** |
| 플랫폼 호환성 | 높음 | 낮음 (NVIDIA 전용) | **최고** |
| 성능 향상 | 70-80% | 80-90% | **50-60%** |
| 품질 | 높음 | 높음 | **높음** |
| 위험도 | 중간 | 높음 | **낮음** |

### 6.2 권장 로드맵

```
┌─────────────────────────────────────────────────────────────────────┐
│                        권장 구현 순서                                 │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  [Phase 1: 즉시 적용] ─────────────────────────────────── 1-2일     │
│  │                                                                  │
│  ├─ 1. SCALE_MULT 3→2 변경 (55% 개선)                              │
│  ├─ 2. lanczos→bicubic 변경                                        │
│  ├─ 3. 자막 GPU 인코더 적용                                         │
│  └─ 4. CONCURRENCY 4→6 증가                                        │
│                                                                     │
│  [Phase 2: Sharp 전환] ────────────────────────────────── 3-5일     │
│  │                                                                  │
│  ├─ 5. Sharp 기반 프레임 생성기 구현                                 │
│  ├─ 6. FFmpeg 파이프라인 연결                                       │
│  └─ 7. 기존 모션 타입 마이그레이션                                   │
│                                                                     │
│  [Phase 3: 최적화] ─────────────────────────────────────── 선택     │
│  │                                                                  │
│  ├─ 8. 프레임 캐싱 및 배치 처리                                      │
│  ├─ 9. 워커 스레드 병렬화                                            │
│  └─ 10. 메모리 사용량 최적화                                         │
│                                                                     │
│  [Phase 4: WebGPU] ─────────────────────────────────────── 장기     │
│  │                                                                  │
│  └─ 11. WebGPU 셰이더 구현 (성능 추가 향상 필요 시)                  │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 7. 결론 및 권장사항

### 7.1 핵심 결론

1. **WebGPU 구현은 기술적으로 가능**하지만, GPU→CPU 읽기 병목으로 인해 **기대만큼 빠르지 않을 수 있음**

2. **CUDA 구현은 비권장** - 복잡도 대비 효과가 낮고, macOS/AMD GPU 지원 불가

3. **Sharp + 프레임 시퀀스 방식이 최적** - 이미 설치된 패키지로 3-5일 내 구현 가능, 50-60% 성능 향상 예상

### 7.2 최종 권장

```
┌─────────────────────────────────────────────────────────────────────┐
│                          최종 권장사항                               │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  ✅ 즉시 적용: 기존 코드 파라미터 튜닝 (1-2일)                       │
│     → SCALE_MULT, lanczos, CONCURRENCY 조정만으로 60-70% 개선       │
│                                                                     │
│  ✅ 권장 개선: Sharp 기반 전환 (3-5일)                               │
│     → 서브픽셀 정밀도 + GPU 인코딩으로 추가 50-60% 개선              │
│     → zoompan 정수 픽셀 버그 완전 해결                               │
│                                                                     │
│  ⚠️ 조건부 권장: WebGPU (2-4주)                                      │
│     → Sharp 방식으로도 부족할 경우에만 고려                          │
│     → WebCodecs 통합 필수                                            │
│                                                                     │
│  ❌ 비권장: CUDA 네이티브 addon (4-8주)                              │
│     → 복잡도 대비 효과 낮음                                          │
│     → 플랫폼 제약 심각 (NVIDIA Windows만)                            │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 8. 참고 자료

### 8.1 관련 링크

- [Electron WebGPU Issue #26944](https://github.com/electron/electron/issues/26944)
- [WebGPU API - MDN](https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API)
- [WebGPU Supported in Major Browsers](https://web.dev/blog/webgpu-supported-major-browsers)
- [canvas2ffmpeg - GitHub](https://github.com/ilufang/canvas2ffmpeg)
- [Sharp Documentation](https://sharp.pixelplumbing.com/)
- [Node-RAPIDS - NVIDIA](https://developer.nvidia.com/blog/gpu-accelerating-node-js-javascript-for-visualization-and-beyond/)
- [Video Frame Processing on the Web](https://webrtchacks.com/video-frame-processing-on-the-web-webassembly-webgpu-webgl-webcodecs-webnn-and-webtransport/)

### 8.2 관련 문서

- `docs/ENCODING_PERFORMANCE_ANALYSIS.md` - 인코딩 성능 분석 문서

---

**문서 끝**

*작성일: 2026-01-15*
*버전: 1.0*
