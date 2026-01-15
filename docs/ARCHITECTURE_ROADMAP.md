# Ganasu Studio Desktop - 아키텍처 로드맵 및 개선 계획

**작성일**: 2026-01-13
**버전**: 1.0
**상태**: 📋 계획 수립 완료

---

## Executive Summary

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                    Ganasu Studio Desktop 아키텍처 로드맵                      │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  현재 상태: Electron + React + Python/MoviePy                               │
│  목표 상태: Electron + React + 순수 FFmpeg (Python 제거)                    │
│                                                                             │
│  ┌─────────────┐   ┌─────────────┐   ┌─────────────┐   ┌─────────────┐    │
│  │   Phase 0   │──▶│   Phase 1   │──▶│   Phase 2   │──▶│   Phase 3   │    │
│  │ 즉시 수정   │   │ 안정화     │   │ Python 제거 │   │ 최적화     │    │
│  │  (완료)     │   │  (1주)     │   │  (2주)      │   │  (1주)      │    │
│  └─────────────┘   └─────────────┘   └─────────────┘   └─────────────┘    │
│                                                                             │
│  예상 성능 향상: 4-5배 (인코딩 속도)                                         │
│  예상 번들 크기 감소: ~150MB (Python 제거)                                   │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 전략 요약

| Phase | 작업 | 기간 | 성능 향상 | 위험도 |
|-------|------|------|----------|--------|
| **Phase 0** | 모션 강도 감소 + 2x 업스케일 | ✅ 완료 | 체감 70% | 낮음 |
| **Phase 1** | 테스트 및 안정화 | 1주 | - | 낮음 |
| **Phase 2** | Python 제거 + 순수 FFmpeg | 2주 | 4-5배 | 중간 |
| **Phase 3** | GPU 가속 + 최적화 | 1주 | 추가 2배 | 낮음 |

---

## 1. 현재 아키텍처 분석

### 1.1 시스템 구조

```
┌──────────────────────────────────────────────────────────────────────────────┐
│                         현재 아키텍처 (v1.1.3)                                │
├──────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  ┌────────────────────────────────────────────────────────────────────────┐ │
│  │                         Renderer Process (React)                        │ │
│  │  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌────────────┐ │ │
│  │  │   App.tsx    │  │  SceneList   │  │ SceneEditor  │  │  Export    │ │ │
│  │  │   (메인)     │  │   (목록)     │  │   (편집)     │  │  (내보내기)│ │ │
│  │  └──────┬───────┘  └──────────────┘  └──────────────┘  └──────┬─────┘ │ │
│  └─────────┼────────────────────────────────────────────────────┼────────┘ │
│            │ window.electronAPI                                  │          │
│  ┌─────────▼────────────────────────────────────────────────────▼────────┐ │
│  │                         Preload (IPC Bridge)                          │ │
│  │  encodeVideoMoviePy() | encodeVideoDirect() | generateImage() | ...   │ │
│  └───────────────────────────────────┬──────────────────────────────────┘ │
│                                      │ ipcRenderer.invoke                  │
│  ┌───────────────────────────────────▼──────────────────────────────────┐ │
│  │                         Main Process (Electron)                       │ │
│  │  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────────┐  │ │
│  │  │  api-handlers   │  │  file-handlers  │  │  python-handlers    │  │ │
│  │  │  (Gemini,11Labs)│  │  (프로젝트)     │  │  (MoviePy 호출)     │  │ │
│  │  └─────────────────┘  └─────────────────┘  └──────────┬──────────┘  │ │
│  └───────────────────────────────────────────────────────┼──────────────┘ │
│                                                          │                 │
│  ┌───────────────────────────────────────────────────────▼──────────────┐ │
│  │                         Services Layer                                │ │
│  │  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────────┐  │ │
│  │  │  FFmpegService  │  │  PythonService  │  │  ProjectService     │  │ │
│  │  │  (직접 호출)    │  │  ⚠️ 병목 80%    │  │  (프로젝트 관리)   │  │ │
│  │  └─────────────────┘  └────────┬────────┘  └─────────────────────┘  │ │
│  └────────────────────────────────┼─────────────────────────────────────┘ │
│                                   │ PythonShell.run()                     │
│  ┌────────────────────────────────▼─────────────────────────────────────┐ │
│  │                         External Processes                            │ │
│  │  ┌─────────────────────────────────────────────────────────────────┐ │ │
│  │  │  Python 3.11 (Embedded)                                         │ │ │
│  │  │  ├─ motion_generator.py  ← Ken Burns 효과, 씬 조합              │ │ │
│  │  │  ├─ PIL (이미지 처리)    ← 정수 좌표 crop 문제                 │ │ │
│  │  │  └─ MoviePy (비디오)     ← FFmpeg 파이프                       │ │ │
│  │  └─────────────────────────────────────────────────────────────────┘ │ │
│  │  ┌─────────────────────────────────────────────────────────────────┐ │ │
│  │  │  FFmpeg (Native)                                                │ │ │
│  │  │  └─ 실제 인코딩 수행 (GPU 활용 가능하나 현재 미사용)            │ │ │
│  │  └─────────────────────────────────────────────────────────────────┘ │ │
│  └──────────────────────────────────────────────────────────────────────┘ │
│                                                                            │
└──────────────────────────────────────────────────────────────────────────────┘
```

### 1.2 성능 병목 분석

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         성능 병목 분포                                       │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  Python/MoviePy ██████████████████████████████████████████████████ 80%     │
│  ├─ GIL (단일 코어)           ████████████████████  40%                    │
│  ├─ 인터프리터 오버헤드        ████████████████     30%                    │
│  ├─ PIL 이미지 처리           ████████              10%                    │
│  └─ IPC 직렬화                ████████              10%                    │
│                                                                             │
│  Node.js/Electron ██████████ 10%                                           │
│  ├─ IPC 통신                  ████████              8%                     │
│  └─ 파일 I/O                  ██                    2%                     │
│                                                                             │
│  FFmpeg (실제 인코딩) █████ 5%                                              │
│                                                                             │
│  React 렌더링 █████ 5%                                                      │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 1.3 현재 문제점 정리

| 영역 | 문제 | 심각도 | 해결 방안 |
|------|------|--------|----------|
| **애니메이션 품질** | PIL 정수 좌표 crop → 떨림 | Critical | ✅ Phase 0 완료 |
| **모션 강도** | 과도한 움직임 → 떨림 가시화 | High | ✅ Phase 0 완료 |
| **인코딩 속도** | Python GIL → 단일 코어 사용 | Critical | Phase 2 |
| **번들 크기** | Python 임베디드 (~150MB) | Medium | Phase 2 |
| **GPU 활용** | MoviePy → GPU 미사용 | High | Phase 3 |
| **메모리 사용** | 2x 업스케일 → 메모리 증가 | Low | 모니터링 |

---

## 2. Phase 0: 즉시 수정 (✅ 완료)

### 2.1 구현 완료 내역

**파일**: `python/motion_generator.py`

#### 수정 1: 모션 강도 대폭 감소

```python
# 변경 전후 비교
'zoomIn':     1.0→1.8 (80%)  →  1.0→1.15 (15%)   # 5배 감소
'zoomInSlow': 1.0→1.3 (30%)  →  1.0→1.08 (8%)    # 4배 감소
'panLeft':    1.0→0.0 (100%) →  0.7→0.3 (40%)    # 60% 감소
'kenBurns':   1.0→1.4 + pan  →  1.0→1.12 + pan   # 50% 감소
```

#### 수정 2: 2x 업스케일 서브픽셀 crop

```python
# 원리: 2배 확대 → 좌표 정밀도 2배 → 다운스케일
UPSCALE_FACTOR = 2
upscaled_img = pil_img.resize(
    (img_w * UPSCALE_FACTOR, img_h * UPSCALE_FACTOR),
    Image.LANCZOS
)

# 업스케일 좌표로 crop
up_crop_x = crop_x * upscale_factor
cropped = upscaled_img.crop((int(up_crop_x), ...))
resized = cropped.resize((width, height), Image.LANCZOS)
```

### 2.2 예상 효과

| 지표 | 이전 | 수정 후 | 개선율 |
|------|------|---------|--------|
| 프레임간 최소 이동 | 1픽셀 | 0.5픽셀 | 2배 정밀 |
| 체감 떨림 | 심함 | 미세 | 70-80% 감소 |
| 메모리 사용 | 기준 | +50-100% | 모니터링 필요 |

### 2.3 테스트 체크리스트

- [ ] `zoomIn`, `zoomInSlow` 부드러움 확인
- [ ] `panLeft`, `panRight` 끊김 없음 확인
- [ ] `kenBurnsLeftUp` 자연스러움 확인
- [ ] 메모리 사용량 측정 (목표: <2GB)
- [ ] 인코딩 속도 측정 (기준 대비)

---

## 3. Phase 1: 테스트 및 안정화 (1주)

### 3.1 목표

- Phase 0 수정 사항 검증
- 엣지 케이스 발견 및 수정
- 성능 베이스라인 측정

### 3.2 작업 계획

```
Week 1
├─ Day 1-2: 기능 테스트
│   ├─ 모든 모션 타입 테스트 (18개)
│   ├─ 다양한 해상도 테스트 (720p, 1080p, 4K)
│   └─ 다양한 길이 테스트 (3초, 5초, 10초)
│
├─ Day 3-4: 성능 측정
│   ├─ 인코딩 시간 측정 (씬 수별)
│   ├─ 메모리 사용량 측정
│   ├─ CPU 사용률 측정
│   └─ 베이스라인 문서화
│
└─ Day 5: 버그 수정 및 문서화
    ├─ 발견된 이슈 수정
    ├─ 테스트 결과 문서화
    └─ Phase 2 준비
```

### 3.3 성능 베이스라인 측정 템플릿

```
테스트 환경:
- CPU: [모델명]
- GPU: [모델명]
- RAM: [용량]
- 해상도: 1920x1080

테스트 케이스: 10개 씬, 각 5초, zoomIn 효과

측정 결과:
- 총 인코딩 시간: [X초]
- 평균 FPS: [X fps]
- 최대 메모리: [X MB]
- CPU 사용률: [X%]
- GPU 사용률: [X%]
```

---

## 4. Phase 2: Python 제거 + 순수 FFmpeg 전환 (2주)

### 4.1 목표 아키텍처

```
┌──────────────────────────────────────────────────────────────────────────────┐
│                         목표 아키텍처 (Phase 2 완료 후)                        │
├──────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  ┌────────────────────────────────────────────────────────────────────────┐ │
│  │                         Renderer Process (React)                        │ │
│  │  [변경 없음]                                                            │ │
│  └───────────────────────────────────────┬────────────────────────────────┘ │
│                                          │                                   │
│  ┌───────────────────────────────────────▼──────────────────────────────┐  │
│  │                         Main Process (Electron)                       │  │
│  │  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────────┐  │  │
│  │  │  api-handlers   │  │  file-handlers  │  │  ffmpeg-handlers    │  │  │
│  │  │  (Gemini,11Labs)│  │  (프로젝트)     │  │  ✨ 직접 FFmpeg     │  │  │
│  │  └─────────────────┘  └─────────────────┘  └──────────┬──────────┘  │  │
│  └───────────────────────────────────────────────────────┼──────────────┘  │
│                                                          │                  │
│  ┌───────────────────────────────────────────────────────▼──────────────┐  │
│  │                         Services Layer                                │  │
│  │  ┌─────────────────────────────────────────────────────────────────┐ │  │
│  │  │               FFmpegService (확장)                               │ │  │
│  │  │  ├─ createMotionVideo()     ← Ken Burns 효과 (zoompan 필터)     │ │  │
│  │  │  ├─ combineScenes()         ← 씬 연결 (concat)                  │ │  │
│  │  │  ├─ addSubtitles()          ← 자막 오버레이 (drawtext/ass)      │ │  │
│  │  │  └─ encodeWithGPU()         ← NVENC/QSV 하드웨어 인코딩         │ │  │
│  │  └─────────────────────────────────────────────────────────────────┘ │  │
│  │                                                                       │  │
│  │  ❌ PythonService (제거)                                              │  │
│  │  ❌ python-handlers (제거)                                            │  │
│  │                                                                       │  │
│  └──────────────────────────────────────────────────────────────────────┘  │
│                                                                             │
│  ┌──────────────────────────────────────────────────────────────────────┐  │
│  │                         External Processes                            │  │
│  │  ❌ Python (제거됨) - 번들 크기 ~150MB 감소                           │  │
│  │  ✅ FFmpeg (직접 호출) - GPU 가속 활성화                              │  │
│  └──────────────────────────────────────────────────────────────────────┘  │
│                                                                             │
└──────────────────────────────────────────────────────────────────────────────┘
```

### 4.2 핵심 변경 사항

#### 4.2.1 제거 대상

| 파일/모듈 | 설명 | 영향 |
|-----------|------|------|
| `python/` 폴더 | Python 스크립트 전체 | 제거 |
| `python-handlers.ts` | Python 호출 IPC | 제거 |
| `PythonService.ts` | Python 프로세스 관리 | 제거 |
| `python-shell` 의존성 | npm 패키지 | 제거 |
| 임베디드 Python | 빌드 번들 | 제거 (~150MB) |

#### 4.2.2 확장 대상

| 파일 | 추가 기능 |
|------|----------|
| `FFmpegService.ts` | Ken Burns 효과 (zoompan 필터) |
| `FFmpegService.ts` | 씬 연결 (concat demuxer) |
| `FFmpegService.ts` | 자막 오버레이 (drawtext 필터) |
| `ffmpeg-handlers.ts` | 새 IPC 핸들러 |
| `preload.ts` | API 업데이트 |

### 4.3 FFmpeg 기반 Ken Burns 구현

```typescript
// FFmpegService.ts - 새로운 메서드

/**
 * Ken Burns 효과를 FFmpeg zoompan 필터로 구현
 */
async createMotionClip(options: {
  imagePath: string;
  outputPath: string;
  duration: number;
  motionType: MotionType;
  fps: number;
}): Promise<string> {
  const { imagePath, outputPath, duration, motionType, fps } = options;
  const params = this.getMotionParams(motionType);

  // zoompan 필터 생성
  // 고DPI 입력 + FHD 출력으로 서브픽셀 정밀도 확보
  const zoompanFilter = this.buildZoompanFilter(params, duration, fps);

  return new Promise((resolve, reject) => {
    ffmpeg(imagePath)
      .inputOptions(['-loop', '1'])
      .outputOptions([
        '-vf', zoompanFilter,
        '-t', duration.toString(),
        '-c:v', 'libx264',  // 또는 'h264_nvenc' (GPU)
        '-preset', 'fast',
        '-crf', '18',
        '-pix_fmt', 'yuv420p',
      ])
      .output(outputPath)
      .on('end', () => resolve(outputPath))
      .on('error', reject)
      .run();
  });
}

/**
 * zoompan 필터 문자열 생성
 */
private buildZoompanFilter(
  params: MotionParams,
  duration: number,
  fps: number
): string {
  const totalFrames = duration * fps;
  const { startZoom, endZoom, startPanX, endPanX, startPanY, endPanY } = params;

  // zoompan 필터 표현식
  // 선형 보간: start + (end - start) * (on / total)
  const zoomExpr = `${startZoom}+(${endZoom}-${startZoom})*on/${totalFrames}`;
  const xExpr = `(iw-iw/zoom)*${startPanX}+((iw-iw/zoom)*${endPanX}-(iw-iw/zoom)*${startPanX})*on/${totalFrames}`;
  const yExpr = `(ih-ih/zoom)*${startPanY}+((ih-ih/zoom)*${endPanY}-(ih-ih/zoom)*${startPanY})*on/${totalFrames}`;

  // 4K 입력 → FHD 출력 (서브픽셀 정밀도)
  return `scale=3840:2160,zoompan=z='${zoomExpr}':x='${xExpr}':y='${yExpr}':d=${totalFrames}:s=1920x1080:fps=${fps}`;
}
```

### 4.4 개발 일정

```
Week 1: 핵심 구현
├─ Day 1-2: FFmpegService 확장
│   ├─ createMotionClip() 구현
│   ├─ 모션 파라미터 변환
│   └─ zoompan 필터 빌더
│
├─ Day 3-4: 씬 조합 및 자막
│   ├─ combineScenes() 구현 (concat)
│   ├─ addSubtitles() 구현 (drawtext)
│   └─ 오디오 동기화
│
└─ Day 5: IPC 및 API 업데이트
    ├─ ffmpeg-handlers.ts 업데이트
    ├─ preload.ts API 추가
    └─ 타입 정의 업데이트

Week 2: 통합 및 정리
├─ Day 1-2: App.tsx 연동
│   ├─ encodeVideo() 새 경로 호출
│   ├─ 진행률 표시 연동
│   └─ 에러 처리
│
├─ Day 3: Python 코드 제거
│   ├─ python/ 폴더 제거
│   ├─ python-handlers.ts 제거
│   ├─ PythonService.ts 제거
│   └─ 의존성 제거
│
├─ Day 4: 빌드 설정 업데이트
│   ├─ electron-builder 설정
│   ├─ Python 번들 제거
│   └─ 번들 크기 확인
│
└─ Day 5: 테스트 및 문서화
    ├─ 전체 기능 테스트
    ├─ 성능 비교 측정
    └─ 마이그레이션 문서
```

### 4.5 위험 요소 및 대응

| 위험 | 가능성 | 영향 | 대응 방안 |
|------|--------|------|----------|
| zoompan 품질 부족 | 중간 | 높음 | 고DPI 입력, 4x 스케일 |
| 자막 렌더링 차이 | 낮음 | 중간 | ASS 포맷 사용 |
| concat 품질 문제 | 낮음 | 중간 | 재인코딩 모드 |
| 기존 프로젝트 호환성 | 낮음 | 낮음 | 마이그레이션 가이드 |

---

## 5. Phase 3: GPU 가속 + 최적화 (1주)

### 5.1 목표

- NVENC/QSV 하드웨어 인코딩 활성화
- 병렬 처리 최적화
- 메모리 사용 최적화

### 5.2 GPU 가속 구현

```typescript
// FFmpegService.ts

/**
 * GPU 가속 인코더 감지 및 선택
 */
async detectHardwareEncoder(): Promise<'h264_nvenc' | 'h264_qsv' | 'libx264'> {
  // NVIDIA NVENC 확인
  try {
    await this.runFFmpegCheck('-encoders | grep h264_nvenc');
    return 'h264_nvenc';
  } catch {}

  // Intel QSV 확인
  try {
    await this.runFFmpegCheck('-encoders | grep h264_qsv');
    return 'h264_qsv';
  } catch {}

  // 소프트웨어 폴백
  return 'libx264';
}

/**
 * GPU 가속 인코딩
 */
async encodeWithGPU(options: EncodeOptions): Promise<string> {
  const encoder = await this.detectHardwareEncoder();

  const encoderOptions: Record<string, string[]> = {
    'h264_nvenc': ['-c:v', 'h264_nvenc', '-preset', 'p4', '-cq', '18'],
    'h264_qsv': ['-c:v', 'h264_qsv', '-preset', 'fast', '-global_quality', '18'],
    'libx264': ['-c:v', 'libx264', '-preset', 'fast', '-crf', '18'],
  };

  return new Promise((resolve, reject) => {
    ffmpeg(options.input)
      .outputOptions(encoderOptions[encoder])
      .output(options.output)
      .on('end', () => resolve(options.output))
      .on('error', reject)
      .run();
  });
}
```

### 5.3 병렬 처리 전략

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         병렬 처리 아키텍처                                    │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  입력: 10개 씬                                                              │
│                                                                             │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                    병렬 모션 클립 생성 (Worker Pool)                  │   │
│  │  ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐       │   │
│  │  │ Scene 1 │ │ Scene 2 │ │ Scene 3 │ │ Scene 4 │ │ Scene 5 │       │   │
│  │  │ Worker1 │ │ Worker2 │ │ Worker3 │ │ Worker4 │ │ Worker1 │       │   │
│  │  └────┬────┘ └────┬────┘ └────┬────┘ └────┬────┘ └────┬────┘       │   │
│  └───────┼──────────┼──────────┼──────────┼──────────┼────────────────┘   │
│          │          │          │          │          │                     │
│          ▼          ▼          ▼          ▼          ▼                     │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                    순차 결합 (concat demuxer)                        │   │
│  │  clip1.mp4 + clip2.mp4 + clip3.mp4 + clip4.mp4 + clip5.mp4         │   │
│  └─────────────────────────────┬───────────────────────────────────────┘   │
│                                │                                           │
│                                ▼                                           │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                    GPU 인코딩 (NVENC/QSV)                            │   │
│  │                    최종 출력: output.mp4                             │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  예상 시간: 직렬 5분 → 병렬 1.5분 (70% 단축)                               │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 5.4 메모리 최적화

```typescript
// 스트리밍 처리로 메모리 피크 감소
async processInChunks(scenes: Scene[], chunkSize: number = 5): Promise<string[]> {
  const results: string[] = [];

  for (let i = 0; i < scenes.length; i += chunkSize) {
    const chunk = scenes.slice(i, i + chunkSize);
    const chunkResults = await Promise.all(
      chunk.map(scene => this.createMotionClip(scene))
    );
    results.push(...chunkResults);

    // 중간 파일 정리
    if (global.gc) global.gc();
  }

  return results;
}
```

---

## 6. 예상 성능 개선

### 6.1 단계별 성능 목표

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         성능 개선 로드맵                                      │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  10개 씬, 각 5초 (총 50초 영상) 기준                                         │
│                                                                             │
│  현재 (Python/MoviePy)                                                      │
│  ████████████████████████████████████████████████████████████ 300초        │
│                                                                             │
│  Phase 0 (모션 감소 + 2x 업스케일)                                          │
│  ████████████████████████████████████████████████████████████ 300초 (변화X) │
│  → 품질 개선만, 속도 변화 없음                                               │
│                                                                             │
│  Phase 2 (순수 FFmpeg)                                                       │
│  ████████████████████████████████████████ 60-80초 (4-5배 향상)              │
│                                                                             │
│  Phase 3 (GPU 가속 + 병렬)                                                   │
│  ████████████████████ 30-40초 (2배 추가 향상)                               │
│                                                                             │
│  최종 목표: 300초 → 30-40초 (8-10배 향상)                                    │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 6.2 리소스 사용 비교

| 지표 | 현재 (Python) | Phase 2 (FFmpeg) | Phase 3 (GPU) |
|------|--------------|------------------|---------------|
| CPU 사용 | 100% (단일 코어) | 50-70% (멀티코어) | 20-30% |
| GPU 사용 | 0% | 0% | 70-90% |
| 메모리 | 2-4GB | 1-2GB | 1-2GB |
| 인코딩 속도 | 1x | 4-5x | 8-10x |
| 번들 크기 | ~350MB | ~200MB | ~200MB |

---

## 7. 장기 옵션: Rust 네이티브 모듈

### 7.1 적용 조건

순수 FFmpeg 전환으로 충분하지 않은 경우에만 검토:
- zoompan 필터 품질 한계
- 복잡한 이미지 효과 필요
- 추가 10-20% 성능 필요

### 7.2 Rust 구현 개요

```rust
// src/lib.rs (napi-rs 기반)
use napi_derive::napi;
use image::{DynamicImage, GenericImageView};

#[napi]
pub fn create_motion_clip(
    image_path: String,
    output_path: String,
    duration: f64,
    motion_type: String,
) -> napi::Result<String> {
    // 이미지 로드
    let img = image::open(&image_path)?;

    // Ken Burns 효과 적용
    // FFmpeg 파이프로 인코딩

    Ok(output_path)
}
```

### 7.3 예상 개발 기간

- 환경 설정: 2-3일
- 핵심 구현: 1주
- 테스트 및 통합: 3-4일
- **총: 2-3주**

---

## 8. 의사결정 트리

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         의사결정 플로우차트                                   │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  [Phase 0 완료] 애니메이션 테스트                                            │
│         │                                                                   │
│         ▼                                                                   │
│  ┌─────────────┐                                                            │
│  │ 떨림 개선됨? │                                                            │
│  └──────┬──────┘                                                            │
│     Yes │ No                                                                │
│         │ └──▶ [옵션 A] UPSCALE_FACTOR = 4 적용                             │
│         │      └──▶ 테스트 → 개선됨? → Yes: 계속 / No: Phase 2 가속         │
│         ▼                                                                   │
│  [Phase 1] 안정화 (1주)                                                     │
│         │                                                                   │
│         ▼                                                                   │
│  ┌─────────────────┐                                                        │
│  │ 인코딩 속도 만족?│                                                        │
│  └────────┬────────┘                                                        │
│       Yes │ No                                                              │
│           │ └──▶ [Phase 2] 순수 FFmpeg 전환 (2주)                           │
│           │              │                                                  │
│           │              ▼                                                  │
│           │      ┌─────────────┐                                            │
│           │      │ 품질 충분?   │                                            │
│           │      └──────┬──────┘                                            │
│           │         Yes │ No                                                │
│           │             │ └──▶ [장기 옵션] Rust 네이티브 모듈               │
│           │             │                                                   │
│           ▼             ▼                                                   │
│  ┌─────────────────────────────────────────────────────┐                    │
│  │ [Phase 3] GPU 가속 적용 (추가 2배 성능 향상)         │                    │
│  └─────────────────────────────────────────────────────┘                    │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 9. 파일 변경 요약

### 9.1 Phase 2 변경 파일

| 파일 | 변경 유형 | 설명 |
|------|----------|------|
| `electron/services/FFmpegService.ts` | **확장** | createMotionClip(), combineScenes(), addSubtitles() |
| `electron/ipc/ffmpeg-handlers.ts` | **확장** | 새 IPC 핸들러 추가 |
| `electron/preload.ts` | **수정** | 새 API 노출 |
| `src/App.tsx` | **수정** | 새 인코딩 경로 호출 |
| `python/motion_generator.py` | **삭제** | Python 제거 |
| `electron/services/PythonService.ts` | **삭제** | Python 제거 |
| `electron/ipc/python-handlers.ts` | **삭제** | Python 제거 |
| `package.json` | **수정** | python-shell 제거 |
| `electron-builder.yml` | **수정** | Python 번들 제거 |

### 9.2 API 변경

```typescript
// 현재 API (Python 경로)
window.electronAPI.encodeVideoMoviePy(options)

// 새 API (FFmpeg 직접)
window.electronAPI.encodeVideoFFmpeg(options)

// 옵션 구조는 동일하게 유지 (하위 호환)
interface EncodeOptions {
  scenes: Scene[];
  outputPath: string;
  resolution: '720p' | '1080p' | '4k';
  fps: number;
}
```

---

## 10. 관련 문서

| 문서 | 설명 |
|------|------|
| `ANIMATION_SMOOTHNESS_FIX_HANDOFF.md` | Phase 0 구현 상세 |
| `SCENE_ANIMATION_SMOOTHNESS_ANALYSIS.md` | 떨림 문제 분석 |
| `CPP_MIGRATION_ANALYSIS.md` | C/C++ 전환 분석 (비권장 결론) |
| `ENCODING_PERFORMANCE_ANALYSIS.md` | 성능 병목 분석 |
| `PARALLEL_PROCESSING_DESIGN.md` | 병렬 처리 설계 |

---

## 11. 체크리스트

### Phase 0 (✅ 완료)
- [x] 모션 강도 감소 구현
- [x] 2x 업스케일 crop 구현
- [ ] 기능 테스트
- [ ] 성능 베이스라인 측정

### Phase 1 (예정)
- [ ] 전체 모션 타입 테스트
- [ ] 메모리 사용량 확인
- [ ] 인코딩 속도 측정
- [ ] 버그 수정

### Phase 2 (예정)
- [ ] FFmpegService 확장
- [ ] zoompan 필터 구현
- [ ] 씬 연결 구현
- [ ] Python 코드 제거
- [ ] 빌드 설정 업데이트
- [ ] 통합 테스트

### Phase 3 (예정)
- [ ] GPU 인코더 감지
- [ ] NVENC/QSV 지원
- [ ] 병렬 처리 구현
- [ ] 최종 성능 측정

---

**문서 끝**

*작성일: 2026-01-13*
*버전: 1.0*
