# 씬 애니메이션 부드러움 개선 - 종합 분석 및 해결 설계서

**작성일**: 2026-01-13
**버전**: v3.0 (구현 완료)
**상태**: ✅ 구현 완료 - 테스트 필요
**우선순위**: Critical

---

## 🎉 구현 완료 요약 (v3.0)

### 적용된 수정 사항 (`motion_generator.py`)

| 수정 항목 | 이전 값 | 수정 값 | 효과 |
|-----------|---------|---------|------|
| **zoomIn** | 1.0→1.8 (80%) | 1.0→1.15 (15%) | 5배 감소 |
| **zoomInSlow** | 1.0→1.3 (30%) | 1.0→1.08 (8%) | 4배 감소 |
| **panLeft/Right** | 1.0→0.0 (100%) | 0.7→0.3 (40%) | 60% 감소 |
| **kenBurns** | 1.0→1.4 + 40% 팬 | 1.0→1.12 + 20% 팬 | 50% 감소 |
| **업스케일 crop** | 없음 | 2x 업스케일 | 서브픽셀 정밀도 2배 향상 |

### 핵심 코드 변경

```python
# 1. 2x 업스케일 기법 추가 (L599-608)
UPSCALE_FACTOR = 2
upscaled_img = pil_img.resize(
    (img_w * UPSCALE_FACTOR, img_h * UPSCALE_FACTOR),
    Image.LANCZOS
)

# 2. 업스케일 좌표로 crop (L735-745)
up_crop_x = crop_x * upscale_factor
up_crop_y = crop_y * upscale_factor
cropped = upscaled_img.crop((
    int(up_crop_x), int(up_crop_y),
    int(up_crop_x + up_crop_w), int(up_crop_y + up_crop_h)
))
```

### 예상 개선 효과

- **프레임간 점프 감소**: 1픽셀 → 0.5픽셀 (2x 정밀도)
- **체감 떨림 감소**: 약 70-80% 개선 예상
- **움직임 자연스러움**: 미세한 Ken Burns 효과로 영화적 느낌

---

## Executive Summary

씬 애니메이션의 "떨림/끊김" 문제 분석 결과:

### ✅ 현재 아키텍처 (MoviePy 사용)

```
App.tsx (L1124)
    ↓ window.electronAPI.encodeVideoMoviePy()
preload.ts (L467)
    ↓ ipcRenderer.invoke('encode-video-moviepy')
python-handlers.ts (L145)
    ↓ pythonService.createBatchMotionVideo()
PythonService.ts (L413)
    ↓ PythonShell.run('motion_generator.py')
motion_generator.py
    ↓ 2x 업스케일 + PIL LANCZOS 보간  ← 수정됨!
최종 비디오 출력
```

**결론**: ~~PIL crop()의 정수 좌표 제한과 과도한 모션 강도~~ → **2x 업스케일 + 모션 강도 감소로 해결**

| 구분 | 이전 상태 | 수정 후 상태 | 변화 |
|------|----------|-------------|------|
| 인코딩 방식 | PIL 정수 좌표 crop | **2x 업스케일 crop** | ✅ 서브픽셀 정밀도 |
| 줌 강도 | 30-80% | **8-15%** | ✅ 5배 감소 |
| 패닝 범위 | 100% | **30-40%** | ✅ 60% 감소 |
| 특수 효과 | shake 3%, pulse 15% | **shake 1.5%, pulse 8%** | ✅ 50% 감소 |

---

## 1. 문제 상세 분석

### 1.1 증상 정의

```
[사용자 보고]
- 씬 애니메이션이 "뚝뚝" 끊김
- 움직임이 자연스럽지 않음
- 떨림(지터/지글거림) 현상
```

### 1.2 기술적 원인: PIL crop()의 정수 좌표 제한

**현재 MoviePy 사용 중이지만** PIL의 `crop()` 함수가 **정수 좌표만 지원**

```python
# motion_generator.py:683-688 (문제 코드)
cropped = pil_img.crop((
    int(crop_x),        # ← 정수 변환! (서브픽셀 손실)
    int(crop_y),
    int(crop_x + crop_w),
    int(crop_y + crop_h)
))
resized = cropped.resize((width, height), Image.LANCZOS)
```

**문제 시나리오** (5초 클립, 30fps, 느린 줌인 1.0→1.3):
```
Frame 0:   crop_x = 100.0 → int(100.0) = 100
Frame 30:  crop_x = 100.7 → int(100.7) = 100  ← 변화 없음
Frame 60:  crop_x = 101.4 → int(101.4) = 101  ← 1픽셀 점프!
Frame 90:  crop_x = 102.1 → int(102.1) = 102  ← 1픽셀 점프!

결과: 불균일한 움직임 → "뚝뚝" 끊김
```

### 1.3 추가 원인: 과도한 모션 강도

```python
# motion_generator.py:383-407 현재 설정
'zoomIn': {'start_zoom': 1.0, 'end_zoom': 1.8}      # 80% 줌 (너무 강함!)
'zoomInSlow': {'start_zoom': 1.0, 'end_zoom': 1.3}  # 30% 줌 (여전히 강함)
'panLeft': {'start_pan_x': 1.0, 'end_pan_x': 0.0}   # 100% 이동 (전체 화면)
```

강한 움직임 → 프레임당 픽셀 변화량 증가 → 정수 반올림 오차 누적 가속

### 1.4 현재 코드 흐름 (MoviePy 경로)

```
[UI] scene.motionType = "zoomInSlow"
         ↓
[App.tsx:1124] encodeVideoMoviePy()
         ↓
[python-handlers.ts:145] 'encode-video-moviepy' IPC
         ↓
[PythonService.ts:413] createBatchMotionVideo()
         ↓
[motion_generator.py:540] process_scenes()
         ↓
[motion_generator.py:683] pil_img.crop((int(...)))  ← 정수 변환 (문제!)
         ↓
[motion_generator.py:687] resize(LANCZOS)  ← 보간은 좋지만 입력이 이미 정수
         ↓
최종 비디오 (떨림 있음)
```

---

## 2. 현재 구현 분석 (MoviePy 기반)

### 2.1 인코딩 파이프라인

| 단계 | 파일 | 역할 |
|------|------|------|
| UI 호출 | `App.tsx:1124` | `encodeVideoMoviePy()` 호출 |
| IPC Bridge | `preload.ts:467` | `encode-video-moviepy` 전달 |
| 핸들러 | `python-handlers.ts:145` | Python 서비스 호출 |
| Python 실행 | `PythonService.ts:413` | `motion_generator.py` 실행 |
| 모션 생성 | `motion_generator.py:540` | PIL + MoviePy 처리 |

### 2.2 motion_generator.py 핵심 분석

**문제 코드 (L683-688)**:
```python
# crop() 함수는 정수 좌표만 지원!
cropped = pil_img.crop((
    int(crop_x),              # ← 서브픽셀 손실
    int(crop_y),
    int(crop_x + crop_w),
    int(crop_y + crop_h)
))
resized = cropped.resize((width, height), Image.LANCZOS)
```

**LANCZOS가 있어도 무용지물**:
- `resize()`의 LANCZOS는 **크기 조절** 시 서브픽셀 보간
- `crop()`의 **좌표**는 여전히 정수 → 떨림 발생

### 2.3 현재 모션 강도 (motion_generator.py:381-536)

| 모션 타입 | 현재 설정 | 문제 |
|----------|----------|------|
| `zoomIn` | 1.0 → 1.8 (80%) | 너무 강함 |
| `zoomInSlow` | 1.0 → 1.3 (30%) | 여전히 강함 |
| `panLeft` | x: 1.0 → 0.0 (100%) | 전체 화면 이동 |
| `kenBurnsLeftUp` | 1.0 → 1.4 + 대각선 이동 | 복합 움직임 과다 |
| `breathe` | ±10% | 적절 |
| `float` | ±5% | 적절 |
| `shake` | ±3%, 8Hz | 적절 |

### 2.4 FFmpegService.ts (레거시 - 현재 미사용)

참고: `encode-video-direct`는 여전히 FFmpeg 경로를 사용하지만,
**App.tsx에서는 `encodeVideoMoviePy`를 호출**하므로 실제로는 MoviePy 경로 사용 중

```typescript
// 레거시 경로 (현재 미사용)
// FFmpegService.ts의 getSmoothMotionFilter()
const SCALE_MULT = 2;  // 4K 업스케일
```

---

## 3. 해결 방안 비교 (MoviePy 개선)

### Option A: 고해상도 crop 후 다운스케일 (권장)

**원리**: FFmpeg 8000px 업스케일과 동일 - 고해상도에서 crop → 다운스케일로 서브픽셀 효과

```python
# motion_generator.py 수정
SCALE_FACTOR = 4  # 4배 업스케일

def make_frame(t):
    # ... 기존 계산 ...

    # 고해상도로 crop (서브픽셀 효과)
    hi_res_crop_x = crop_x * SCALE_FACTOR
    hi_res_crop_y = crop_y * SCALE_FACTOR
    hi_res_crop_w = crop_w * SCALE_FACTOR
    hi_res_crop_h = crop_h * SCALE_FACTOR

    # 원본 이미지를 4배로 업스케일 (한번만 수행)
    if not hasattr(make_frame, 'hi_res_img'):
        make_frame.hi_res_img = pil_img.resize(
            (img_w * SCALE_FACTOR, img_h * SCALE_FACTOR),
            Image.LANCZOS
        )

    cropped = make_frame.hi_res_img.crop((
        int(hi_res_crop_x),
        int(hi_res_crop_y),
        int(hi_res_crop_x + hi_res_crop_w),
        int(hi_res_crop_y + hi_res_crop_h)
    ))

    # 최종 해상도로 다운스케일 (서브픽셀 보간)
    resized = cropped.resize((width, height), Image.LANCZOS)
    return np.array(resized)
```

| 항목 | 값 |
|------|-----|
| 난이도 | ⭐⭐ 중간 |
| 수정 범위 | `motion_generator.py` make_frame 함수 |
| 메모리 사용 | +300% (고해상도 이미지 캐시) |
| 효과 | ✅✅ 확실한 개선 |

### Option B: scipy/cv2 서브픽셀 crop 사용

**원리**: scipy의 `ndimage.map_coordinates`로 실수 좌표 지원

```python
from scipy import ndimage
import numpy as np

def subpixel_crop(img_array, x, y, w, h, output_size):
    """실수 좌표 지원 crop"""
    # 출력 좌표 그리드 생성
    out_h, out_w = output_size
    y_coords = np.linspace(y, y + h, out_h)
    x_coords = np.linspace(x, x + w, out_w)

    # 메쉬그리드로 좌표 배열 생성
    yy, xx = np.meshgrid(y_coords, x_coords, indexing='ij')

    # 각 채널에 대해 서브픽셀 보간
    result = np.zeros((out_h, out_w, 3), dtype=np.uint8)
    for c in range(3):
        result[:, :, c] = ndimage.map_coordinates(
            img_array[:, :, c],
            [yy, xx],
            order=3,  # cubic interpolation
            mode='nearest'
        )
    return result
```

| 항목 | 값 |
|------|-----|
| 난이도 | ⭐⭐⭐ 높음 |
| 수정 범위 | 새 함수 추가 + make_frame 수정 |
| 성능 | scipy 의존성 추가, 다소 느림 |
| 효과 | ✅✅✅ 가장 정확 |

### Option C: 모션 강도 대폭 감소 (간단)

**원리**: 프레임당 픽셀 변화량 감소 → 정수 반올림 오차 최소화

```python
# motion_generator.py:381-536 수정
params = {
    # 변경 전 → 변경 후
    'zoomIn': {'end_zoom': 1.8 → 1.15},      # 80% → 15%
    'zoomInSlow': {'end_zoom': 1.3 → 1.08},  # 30% → 8%
    'panLeft': {'end_pan_x': 0.0 → 0.3},     # 100% → 70% 이동
    'kenBurnsLeftUp': {'end_zoom': 1.4 → 1.12}, # 40% → 12%
}
```

| 항목 | 값 |
|------|-----|
| 난이도 | ⭐ 매우 낮음 |
| 수정 범위 | 숫자 값만 변경 |
| 부작용 | 모션이 눈에 덜 띔 |
| 효과 | ✅ 떨림 감소, 모션 약화 |

---

## 4. 권장 구현 계획

### Phase 1: 즉시 적용 (Option A + C 조합)

**목표**: 최소 수정으로 최대 효과

#### 4.1.1 모션 강도 감소 (motion_generator.py)

```python
# python/motion_generator.py:381-536 수정

# === 기본 줌 효과 (영화적 수준으로 감소) ===
'zoomIn': {
    'start_zoom': 1.0, 'end_zoom': 1.15,   # 80% → 15%
    ...
},
'zoomOut': {
    'start_zoom': 1.15, 'end_zoom': 1.0,   # 80% → 15%
    ...
},
'zoomInSlow': {
    'start_zoom': 1.0, 'end_zoom': 1.08,   # 30% → 8%
    ...
},
'zoomOutSlow': {
    'start_zoom': 1.08, 'end_zoom': 1.0,   # 30% → 8%
    ...
},

# === 팬 효과 (이동 범위 감소) ===
'panLeft': {
    'start_zoom': 1.2, 'end_zoom': 1.2,    # 1.5 → 1.2
    'start_pan_x': 0.7, 'end_pan_x': 0.3,  # 1.0→0.0 → 0.7→0.3
    ...
},
'panRight': {
    'start_zoom': 1.2, 'end_zoom': 1.2,
    'start_pan_x': 0.3, 'end_pan_x': 0.7,
    ...
},

# === Ken Burns (대폭 감소) ===
'kenBurnsLeftUp': {
    'start_zoom': 1.0, 'end_zoom': 1.12,   # 40% → 12%
    'start_pan_x': 0.6, 'end_pan_x': 0.4,  # 0.7→0.3 → 0.6→0.4
    'start_pan_y': 0.6, 'end_pan_y': 0.4,
    ...
},
```

#### 4.1.2 고해상도 crop 추가 (motion_generator.py)

```python
# python/motion_generator.py - make_frame_for_scene 함수 수정

UPSCALE_FACTOR = 4  # 서브픽셀 효과를 위한 업스케일 배율

def make_frame_for_scene(pil_img, img_w, img_h, output_ratio, motion_params, duration, width, height):
    # 고해상도 이미지 캐시 (한번만 생성)
    hi_res_img = pil_img.resize(
        (img_w * UPSCALE_FACTOR, img_h * UPSCALE_FACTOR),
        Image.LANCZOS
    )
    hi_w, hi_h = hi_res_img.size

    def make_frame(t):
        # ... 기존 zoom/pan 계산 ...

        # 고해상도 좌표로 변환
        hi_crop_w = (img_w / zoom) * UPSCALE_FACTOR
        hi_crop_h = hi_crop_w / output_ratio
        if hi_crop_h > hi_h / zoom:
            hi_crop_h = (img_h / zoom) * UPSCALE_FACTOR
            hi_crop_w = hi_crop_h * output_ratio

        hi_max_x = hi_w - hi_crop_w
        hi_max_y = hi_h - hi_crop_h
        hi_crop_x = hi_max_x * pan_x
        hi_crop_y = hi_max_y * pan_y

        # 고해상도에서 crop (정수 반올림 오차 ÷ 4)
        cropped = hi_res_img.crop((
            int(hi_crop_x),
            int(hi_crop_y),
            int(hi_crop_x + hi_crop_w),
            int(hi_crop_y + hi_crop_h)
        ))

        # 최종 해상도로 다운스케일 (LANCZOS 보간으로 부드럽게)
        resized = cropped.resize((width, height), Image.LANCZOS)
        return np.array(resized)

    return make_frame
```

### Phase 2: 고급 최적화

#### 4.2.1 이미지 프리로드 최적화

```python
# 각 씬 시작 시 한번만 고해상도 이미지 생성
# 현재: 매 프레임마다 계산 가능성 있음
# 개선: 클로저에서 캐시된 고해상도 이미지 재사용
```

#### 4.2.2 메모리 관리

```python
# 씬 처리 완료 후 고해상도 이미지 해제
del hi_res_img
gc.collect()
```

### Phase 3: 선택적 scipy 서브픽셀 (고품질 모드)

```python
# 사용자가 "고품질 모드" 선택 시에만 scipy 사용
if quality_mode == 'high':
    frame = subpixel_crop(img_array, crop_x, crop_y, crop_w, crop_h, (height, width))
else:
    # 기본: 4x 업스케일 방식
    frame = standard_crop(hi_res_img, ...)
```

---

## 5. 모션 패턴 최적화 권장사항

### 5.1 현재 패턴 문제점 (ffmpeg-handlers.ts)

```typescript
// ffmpeg-handlers.ts:30-45 DYNAMIC_MOTION_PATTERN
// 14개 중 11개가 모션 (79% 모션)
// 너무 많은 움직임 → 시청 피로 + 떨림 누적
```

### 5.2 권장 패턴 (영화적 - 40% 모션 / 60% 정지)

```typescript
const DYNAMIC_MOTION_PATTERN = [
  'zoomInSlow',       // 0: 부드러운 줌인 (8%)
  'static',           // 1: 정지
  'breathe',          // 2: 호흡 효과 (미세)
  'static',           // 3: 정지
  'panRight',         // 4: 부드러운 패닝
  'static',           // 5: 정지
  'static',           // 6: 정지
  'zoomOutSlow',      // 7: 부드러운 줌아웃
  'static',           // 8: 정지
  'static',           // 9: 정지
];
// 40% 모션 / 60% 정지 - 영화적 리듬
```

### 5.3 모션 강도 권장값 (motion_generator.py)

| 효과 타입 | 현재 | 권장 | 계산 예시 (5초, 30fps) |
|----------|------|------|----------------------|
| zoomIn | 80% (1.8x) | **15%** (1.15x) | 프레임당 0.1% vs 0.5% |
| zoomInSlow | 30% (1.3x) | **8%** (1.08x) | 프레임당 0.05% |
| panLeft | 100% 이동 | **40%** 이동 | 픽셀 변화 60% 감소 |
| kenBurns | 40% + 대각선 | **12%** + 소폭 | 복합 움직임 최소화 |
| breathe | 10% | **5%** (유지) | 이미 적절 |
| float | 5% | **3%** (유지) | 이미 적절 |
| shake | 3%, 8Hz | **2%, 6Hz** | 약간 감소 |

---

## 6. 테스트 계획

### 6.1 단일 씬 테스트

```bash
# Python 직접 실행으로 단일 모션 테스트
cd python
python motion_generator.py single test.png output.mp4 5 30 1920 1080 zoomInSlow

# 확인 항목:
# - 프레임간 일관성 (PSNR 분산)
# - 시각적 떨림 여부
```

### 6.2 A/B 비교 테스트

| 테스트 | 설정 | 기대 결과 |
|--------|------|----------|
| A | 현재 (int crop) | 떨림 있음 |
| B | 4x 업스케일 crop | 부드러움 |
| C | 모션 강도 50% 감소 | 떨림 감소 |
| D | B + C 조합 | 가장 부드러움 |

### 6.3 분석 스크립트 활용

```bash
# scripts/analyze-smoothness.js로 PSNR 분석
node scripts/analyze-smoothness.js

# 출력: 일관성 점수 (높을수록 부드러움)
```

---

## 7. 위험 요소 및 대응

### 7.1 메모리 증가

**위험**: 4x 업스케일 이미지로 메모리 사용 ~300% 증가

**대응**:
- 씬별 고해상도 이미지 생성/해제
- `gc.collect()` 명시적 호출
- 필요시 2x로 타협

### 7.2 인코딩 시간 증가

**위험**: 고해상도 처리로 인코딩 시간 증가

**대응**:
- NVENC GPU 가속 우선 사용 (이미 구현됨)
- 업스케일은 씬 시작 시 1회만 수행
- 병렬 처리 유지

### 7.3 모션 약화 우려

**위험**: 강도 감소로 모션이 눈에 덜 띔

**대응**:
- 영화적 Ken Burns 효과는 원래 미묘함
- 클라이맥스 씬에만 강한 모션 선택적 사용
- 사용자 강도 조절 UI 제공 (motionIntensity 이미 지원)

---

## 8. 결론 및 권장 행동

### 🔴 즉시 실행 (30분)

1. **motion_generator.py 모션 강도 감소**
   - `zoomIn`: 1.8 → 1.15
   - `zoomInSlow`: 1.3 → 1.08
   - `panLeft/Right`: 이동 범위 40% 감소

2. **테스트 영상 생성** 후 시각적 확인

### 🟡 단기 계획 (1-2일)

1. **4x 업스케일 crop 구현** (motion_generator.py)
2. **ffmpeg-handlers.ts 패턴 최적화** (40% 모션 / 60% 정지)
3. 성능 벤치마크

### 🟢 선택적 개선

1. scipy 서브픽셀 crop (고품질 모드)
2. 사용자 모션 강도 UI 슬라이더
3. 프리셋별 최적 강도 자동 설정

---

## 부록 A: 핵심 코드 위치

| 파일 | 위치 | 역할 |
|------|------|------|
| **motion_generator.py** | `python/` | **핵심 수정 대상** - PIL crop + 모션 파라미터 |
| ffmpeg-handlers.ts | `electron/ipc/` | 모션 패턴 (DYNAMIC_MOTION_PATTERN) |
| PythonService.ts | `electron/services/` | Python 실행 |
| python-handlers.ts | `electron/ipc/` | MoviePy IPC 핸들러 |
| App.tsx | `src/` | encodeVideoMoviePy 호출 (L1124) |

## 부록 B: 참조 문서

- [MOTION_ANIMATION_ANALYSIS.md](./MOTION_ANIMATION_ANALYSIS.md) - FFmpeg 근본 원인 분석
- [MOTION_BUG_ANALYSIS.md](./MOTION_BUG_ANALYSIS.md) - 이전 버그 수정 기록
- [VIDEO_QUALITY_ANALYSIS.md](./VIDEO_QUALITY_ANALYSIS.md) - 전체 품질 분석

## 부록 C: 외부 참조

1. [FFmpeg zoompan integer pixel limitation](https://www.datarecoveryunion.com/video-ffmpeg-smooth-zoompan-with-no-jiggle/) - 8000px 업스케일 원리
2. [PIL Image.crop() documentation](https://pillow.readthedocs.io/en/stable/reference/Image.html#PIL.Image.Image.crop) - 정수 좌표만 지원
3. [MoviePy VideoClip](https://zulko.github.io/moviepy/ref/VideoClip.html) - make_frame 패턴
4. [scipy.ndimage.map_coordinates](https://docs.scipy.org/doc/scipy/reference/generated/scipy.ndimage.map_coordinates.html) - 서브픽셀 보간

---

**문서 끝**
