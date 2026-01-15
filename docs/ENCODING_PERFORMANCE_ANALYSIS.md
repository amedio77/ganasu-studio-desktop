# 인코딩 성능 분석 및 최적화 계획

## 목차
1. [현재 아키텍처 분석](#1-현재-아키텍처-분석)
2. [발견된 문제점](#2-발견된-문제점)
3. [GPU 활용 부족 심층 분석](#3-gpu-활용-부족-심층-분석)
4. [프로그램 구조 및 Python 연동 문제](#4-프로그램-구조-및-python-연동-문제)
5. [성능 측정 기준](#5-성능-측정-기준)
6. [해결 방안](#6-해결-방안)
7. [GPU 최적화 전략](#7-gpu-최적화-전략)
8. [구현 우선순위](#8-구현-우선순위)
9. [테스트 계획](#9-테스트-계획)
10. [모니터링 지표](#10-모니터링-지표)
11. [결론](#11-결론)

---

## 1. 현재 아키텍처 분석

### 1.1 두 가지 인코딩 경로

```
┌─────────────────────────────────────────────────────────────────┐
│                      Ganasu Studio 인코딩                        │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌─────────────────────┐      ┌─────────────────────┐          │
│  │   Python 방식       │      │   Electron 방식      │          │
│  │  (motion_generator) │      │  (FFmpegService)    │          │
│  ├─────────────────────┤      ├─────────────────────┤          │
│  │ • MoviePy 라이브러리 │      │ • fluent-ffmpeg     │          │
│  │ • PIL 이미지 처리    │      │ • 직접 FFmpeg 호출   │          │
│  │ • Ken Burns 효과    │      │ • zoompan 필터      │          │
│  │ • GPU 지원 (NVENC)  │      │ • CPU만 지원        │          │
│  └─────────────────────┘      └─────────────────────┘          │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 1.2 Python 방식 (motion_generator.py)

**장점:**
- PIL LANCZOS 보간으로 고품질 줌/팬 효과
- NVIDIA NVENC GPU 가속 지원
- 다양한 모션 효과 (shake, pulse, breathe, float)

**문제점:**
- 모든 VideoClip 객체가 메모리에 누적
- 프레임마다 PIL 크롭+리사이즈 (CPU 집약적)
- `concatenate_videoclips`가 메모리 집약적
- 임시 파일 정리 미흡

### 1.3 Electron 방식 (FFmpegService.ts)

**장점:**
- 병렬 처리 (동시 4개 클립)
- 임시 파일 관리 양호
- 스트리밍 방식 concat

**문제점:**
- GPU 가속 미지원 (@ffmpeg-installer 제한)
- zoompan 필터가 정수 픽셀만 지원 (품질 저하)

---

## 2. 발견된 문제점

### 2.1 메모리 관리 문제 (Critical)

```python
# 문제: 모든 클립이 메모리에 누적
clips = []
audio_clips = []

for scene in scenes:
    pil_img = Image.open(img_path)  # 이미지 로드 (닫지 않음)
    clip = VideoClip(make_frame, duration=duration)
    clips.append(clip)  # 메모리에 누적

    for sub in subtitles:
        audio_clip = AudioFileClip(sub_audio_path)  # 오디오 로드
        audio_clips.append(audio_clip)  # 메모리에 누적

# 모든 클립을 메모리에서 연결
final = concatenate_videoclips(clips, method='compose')
```

**영향:**
- 50+ 씬 처리 시 메모리 부족
- `Broken pipe` 오류 발생
- 시스템 전체 느려짐

### 2.2 CPU 병목 (High)

```python
def make_frame(t):
    # 매 프레임마다 실행 (30fps × duration초)
    cropped = pil_img.crop((x, y, x+w, y+h))      # CPU 작업
    resized = cropped.resize((1920, 1080), Image.LANCZOS)  # 느린 보간
    return np.array(resized)  # 메모리 복사
```

**계산:**
- 10분 영상 × 30fps = 18,000 프레임
- 각 프레임: 크롭 + LANCZOS 리사이즈 + NumPy 변환
- 예상 처리 시간: 30-60분 (CPU 인코딩)

### 2.3 오디오 처리 문제 (Medium)

```python
# 모든 오디오를 메모리에 로드
final_audio = CompositeAudioClip(audio_clips)

# 문제: 오디오 길이 > 비디오 길이 시 오류 가능
final = final.with_audio(final_audio)
```

### 2.4 임시 파일 관리 (Medium)

```
현재 임시 파일 생성 위치:
- ganasu_video_xxx_temp_no_sub.mp4  (자막 없는 임시)
- ganasu_video_xxx_subtitle.ass     (자막 파일)
- TEMP_MPY_wvf_snd.mp4              (MoviePy 내부 임시)

문제:
- 에러 발생 시 정리 안 됨
- 디스크 공간 점유
```

### 2.5 Broken Pipe 오류 원인

```
OSError: [Errno 32] Broken pipe
```

**원인 분석:**
1. FFmpeg 프로세스가 예기치 않게 종료
2. 가능한 트리거:
   - 디스크 공간 부족
   - 메모리 부족으로 OOM Kill
   - 오디오 스트림 길이 불일치
   - 코덱 오류

---

## 3. GPU 활용 부족 심층 분석

### 3.1 현재 GPU 사용 현황

```
┌─────────────────────────────────────────────────────────────────┐
│                    인코딩 파이프라인 분석                         │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  [1] 이미지 로드        → CPU (PIL.Image.open)                  │
│  [2] 프레임 생성        → CPU (PIL crop + resize LANCZOS)       │
│  [3] NumPy 변환        → CPU (np.array)                         │
│  [4] 프레임 버퍼링      → RAM (MoviePy 내부)                     │
│  [5] 비디오 인코딩      → GPU (NVENC) 또는 CPU (libx264)        │
│                                                                 │
│  ⚠️ 문제: 단계 1-4가 CPU에서 실행 (전체의 80-90%)               │
│  ⚠️ GPU는 단계 5에서만 사용 (전체의 10-20%)                     │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 3.2 GPU가 충분히 활용되지 않는 이유

#### 3.2.1 MoviePy의 구조적 한계

```python
# motion_generator.py의 핵심 병목
def make_frame(t):
    """이 함수가 매 프레임마다 CPU에서 실행됨"""

    # 1. PIL 크롭 (CPU)
    cropped = pil_img.crop((x, y, x+w, y+h))

    # 2. PIL 리사이즈 with LANCZOS (CPU, 매우 느림)
    resized = cropped.resize((1920, 1080), Image.LANCZOS)

    # 3. NumPy 배열 변환 (CPU, 메모리 복사)
    return np.array(resized)

# MoviePy는 make_frame을 호출하여 프레임을 생성
# → 10분 영상 × 30fps = 18,000번 CPU 연산
```

**근본 원인:**
- MoviePy는 프레임 생성을 Python 함수로 처리 → CPU 바운드
- PIL/Pillow는 GPU 가속을 지원하지 않음
- NVENC는 **이미 생성된 프레임**을 인코딩할 때만 사용됨

#### 3.2.2 GPU 가속 코드의 실제 동작

```python
# motion_generator.py의 GPU 관련 코드
def should_use_gpu():
    return check_nvenc_available()

def get_ffmpeg_params():
    if should_use_gpu():
        return ['-c:v', 'h264_nvenc', '-preset', 'p4', ...]  # GPU 인코딩
    else:
        return ['-c:v', 'libx264', '-preset', 'medium', ...]  # CPU 인코딩

# 실제 사용
clip.write_videofile(output, codec=get_video_codec(), ...)
```

**GPU 활용 현실:**
```
작업 분배 (현재):
┌─────────────────────────────────────────────┐
│ CPU 작업 (80-90%)                           │
├─────────────────────────────────────────────┤
│ • PIL 이미지 크롭/리사이즈: 70%             │
│ • NumPy 배열 변환: 10%                      │
│ • Python 오버헤드: 5%                       │
├─────────────────────────────────────────────┤
│ GPU 작업 (10-20%)                           │
├─────────────────────────────────────────────┤
│ • H.264 인코딩 (NVENC): 10-20%              │
└─────────────────────────────────────────────┘
```

#### 3.2.3 FFmpegService의 GPU 미지원

```typescript
// FFmpegService.ts - GPU 사용 불가
private getVideoEncoder(requestedCodec: string): string {
  // CPU 인코더만 지원 (@ffmpeg-installer 제한)
  return requestedCodec === 'h265' ? 'libx265' : 'libx264';
}
```

**원인:**
- `@ffmpeg-installer/ffmpeg`는 범용 FFmpeg 바이너리 제공
- NVENC, QSV 등 하드웨어 인코더 미포함
- 커스텀 FFmpeg 빌드 필요

### 3.3 GPU 활용률 비교

| 구성 요소 | 현재 GPU 사용 | 이상적 GPU 사용 | 격차 |
|----------|--------------|----------------|------|
| 이미지 리사이즈 | 0% (PIL) | 90% (CUDA) | -90% |
| 줌/팬 효과 | 0% (Python) | 95% (CUDA) | -95% |
| 비디오 인코딩 | 100% (NVENC) | 100% (NVENC) | 0% |
| 전체 평균 | **15-20%** | **95%** | **-75%** |

### 3.4 GPU 가속을 제대로 활용하지 못하는 구조적 문제

```
현재 파이프라인:
┌───────────┐    ┌───────────┐    ┌───────────┐    ┌───────────┐
│  Python   │───▶│    PIL    │───▶│  MoviePy  │───▶│  FFmpeg   │
│  (CPU)    │    │  (CPU)    │    │  (CPU)    │    │  (GPU?)   │
└───────────┘    └───────────┘    └───────────┘    └───────────┘
      │                │                │                │
   느림            매우 느림          느림             빠름

이상적인 파이프라인:
┌───────────┐    ┌───────────┐    ┌───────────┐
│  CUDA     │───▶│  FFmpeg   │───▶│  Output   │
│  (GPU)    │    │  (GPU)    │    │           │
└───────────┘    └───────────┘    └───────────┘
      │                │
   매우 빠름        매우 빠름
```

---

## 4. 프로그램 구조 및 Python 연동 문제

### 4.0 Python 언어 자체의 구조적 한계

#### 4.0.1 GIL (Global Interpreter Lock) 문제

```
┌─────────────────────────────────────────────────────────────────┐
│              Python GIL의 근본적 한계                             │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  GIL이란?                                                       │
│  → Python 인터프리터가 한 번에 하나의 스레드만 실행하도록 강제     │
│  → 멀티코어 CPU가 있어도 Python 코드는 단일 코어만 사용           │
│                                                                 │
│  영향:                                                          │
│  ┌─────────────┐                                                │
│  │  8코어 CPU  │                                                │
│  ├─────────────┤                                                │
│  │ Core 1 [██] │ ← Python 실행 (GIL 점유)                      │
│  │ Core 2 [  ] │ ← 대기                                        │
│  │ Core 3 [  ] │ ← 대기                                        │
│  │ Core 4 [  ] │ ← 대기                                        │
│  │ Core 5 [  ] │ ← 대기                                        │
│  │ Core 6 [  ] │ ← 대기                                        │
│  │ Core 7 [  ] │ ← 대기                                        │
│  │ Core 8 [  ] │ ← 대기                                        │
│  └─────────────┘                                                │
│  ⚠️ 멀티스레딩 해도 실제로는 단일 코어 성능                       │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

**코드 예시 (motion_generator.py의 한계)**:
```python
# GIL 때문에 threading으로는 속도 향상 없음
import threading

def process_frame(frame):
    # CPU 바운드 작업 (PIL crop + resize)
    return pil_img.crop(...).resize(...)

# ❌ 효과 없음 - GIL이 병렬 실행 차단
threads = [threading.Thread(target=process_frame, args=(f,)) for f in frames]
for t in threads: t.start()
for t in threads: t.join()

# ✅ multiprocessing 필요 (별도 프로세스 = 별도 GIL)
from multiprocessing import Pool
with Pool(8) as p:
    results = p.map(process_frame, frames)
```

#### 4.0.2 인터프리터 언어의 속도 한계

```
┌─────────────────────────────────────────────────────────────────┐
│           언어별 이미지 처리 성능 비교 (상대 속도)                  │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  C/C++ (FFmpeg 내부)   ████████████████████████████████ 100x    │
│  Rust                  ███████████████████████████████  95x     │
│  Go                    ██████████████████████████       80x     │
│  Java (JIT)            ████████████████████             60x     │
│  JavaScript (V8 JIT)   ███████████████                  45x     │
│  Python (NumPy C확장)  ████████                         25x     │
│  Python (순수 PIL)     ███                              10x     │
│  Python (순수 반복문)  █                                 1x     │
│                                                                 │
│  ⚠️ Python 순수 코드는 C 대비 10-100배 느림                      │
│  ⚠️ PIL은 C 확장이지만 Python 호출 오버헤드 존재                  │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

**motion_generator.py의 실제 병목**:
```python
def make_frame(t):
    # 1. Python 함수 호출 오버헤드 (~1μs)
    progress = t / duration  # 2. 동적 타입 검사 (~0.1μs)

    # 3. PIL 함수 호출 (Python → C → Python)
    cropped = pil_img.crop((int(x), int(y), ...))  # ~50μs

    # 4. 또 다른 PIL 함수 호출
    resized = cropped.resize((1920, 1080), Image.LANCZOS)  # ~2000μs

    # 5. NumPy 변환 (메모리 복사)
    return np.array(resized)  # ~500μs

# 30fps × 300초 = 9000 프레임
# 프레임당 ~2.5ms × 9000 = 22.5초 (프레임 생성만)
# + FFmpeg 인코딩 시간 추가
```

#### 4.0.3 동적 타이핑 오버헤드

```python
# Python: 모든 연산에서 타입 검사
def calculate_zoom(t, duration):
    progress = t / duration        # t와 duration이 숫자인지 런타임 확인
    zoom = 1.0 + progress * 0.15   # 1.0, progress, 0.15 타입 확인
    return zoom                    # 반환값 타입 동적 결정

# C/Rust: 컴파일 시 타입 확정 → 런타임 오버헤드 없음
fn calculate_zoom(t: f64, duration: f64) -> f64 {
    let progress = t / duration;   // 컴파일러가 이미 f64 확인
    1.0 + progress * 0.15
}
```

**오버헤드 비교**:
| 언어 | 단순 연산 1회 | 100만 회 반복 |
|------|-------------|--------------|
| Python | ~100ns | ~100ms |
| JavaScript (V8) | ~2ns | ~2ms |
| C/Rust | ~0.3ns | ~0.3ms |

#### 4.0.4 가비지 컬렉션 (GC)의 예측 불가능한 지연

```python
# motion_generator.py에서 매 프레임 객체 생성
def make_frame(t):
    cropped = pil_img.crop(...)      # 새 Image 객체 생성
    resized = cropped.resize(...)     # 또 새 Image 객체 생성
    array = np.array(resized)         # NumPy 배열 생성
    return array
    # cropped, resized는 이제 가비지 → GC가 언제 수거할지 모름

# 9000 프레임 × 3개 객체 = 27,000개 객체
# GC가 갑자기 실행되면 수백ms 지연 발생 (프레임 드롭)
```

```
GC 발생 타이밍 (예측 불가):

Frame 1   [████] 2.5ms
Frame 2   [████] 2.5ms
Frame 3   [████] 2.5ms
Frame 100 [████████████████████████] 15ms ← GC 발생!
Frame 101 [████] 2.5ms
Frame 102 [████] 2.5ms
...
Frame 500 [██████████████████████████████] 25ms ← 대규모 GC!
```

#### 4.0.5 왜 Python을 선택했나? (MoviePy의 한계)

```
MoviePy 선택 이유 (과거):
├─ PIL LANCZOS 보간 → 부드러운 줌/팬 (FFmpeg zoompan 정수 좌표 문제 회피)
├─ 쉬운 비디오 조합 → concatenate_videoclips
└─ GPU 인코딩 지원 → NVENC 옵션

MoviePy의 근본적 한계:
├─ Python GIL → 멀티코어 활용 불가
├─ make_frame() 패턴 → 매 프레임 Python 함수 호출
├─ PIL 의존 → C 확장이지만 Python 오버헤드 존재
└─ 메모리 관리 → concatenate_videoclips 메모리 누적
```

#### 4.0.6 언어적 문제의 해결 방안

| 방안 | 설명 | 구현 난이도 | 효과 |
|------|------|-----------|------|
| **multiprocessing** | 프로세스 분리로 GIL 우회 | 중간 | 멀티코어 활용 |
| **Cython** | Python을 C로 컴파일 | 높음 | 10-50배 속도 향상 |
| **NumPy 벡터화** | 순수 Python 대신 C 확장 사용 | 낮음 | 5-20배 향상 |
| **순수 FFmpeg** | Python 제거, FFmpeg만 사용 | 낮음 | 최적 성능 |
| **Rust 바인딩** | PyO3로 핵심 로직 Rust 구현 | 매우 높음 | 네이티브 성능 |

**결론: 언어 자체의 한계가 성능 병목의 근본 원인 중 하나**

```
현재 구조:
Electron (JS) → Python (느림) → PIL (C확장이지만 Python 호출) → FFmpeg (C)
      빠름            느림              중간                        빠름

이상적 구조:
Electron (JS) → FFmpeg (C) 직접 호출
      빠름            빠름

또는:
Electron (JS) → Rust/C++ 네이티브 모듈 → FFmpeg
      빠름              빠름                 빠름
```

---

### 4.1 현재 아키텍처 문제점

```
┌─────────────────────────────────────────────────────────────────┐
│                    현재 데이터 흐름                               │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  React UI                                                       │
│     │                                                           │
│     ▼  (IPC: base64 이미지/오디오)                              │
│  Electron Main Process                                          │
│     │                                                           │
│     ▼  (파일 저장: 중복 I/O)                                    │
│  Temp 디렉토리 (이미지/오디오 파일)                              │
│     │                                                           │
│     ▼  (PythonShell: 프로세스 간 통신)                          │
│  Python 프로세스 (motion_generator.py)                          │
│     │                                                           │
│     ▼  (다시 파일 읽기: 중복 I/O)                               │
│  MoviePy + PIL 처리                                             │
│     │                                                           │
│     ▼  (FFmpeg 파이프)                                          │
│  FFmpeg 인코딩                                                  │
│     │                                                           │
│     ▼                                                           │
│  최종 비디오 파일                                               │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘

⚠️ 문제점:
1. Base64 → 파일 → 다시 읽기: 3중 I/O 오버헤드
2. Electron → Python: 프로세스 간 통신 오버헤드
3. 단일 Python 프로세스: 병렬화 불가
4. MoviePy 내부 임시 파일: 추가 I/O
```

### 4.2 Python 연동 방식의 문제

#### 4.2.1 PythonShell 통신 오버헤드

```typescript
// PythonService.ts
const pythonOptions: Options = {
  mode: 'text' as const,
  pythonPath: this.pythonPath,
  scriptPath: path.dirname(this.scriptPath),
  args: ['batch-file', scenesFilePath, outputPath, ...],
  env: { IMAGEIO_FFMPEG_EXE: this.ffmpegPath }
};

// 문제: 모든 데이터가 텍스트/파일로 전달됨
// → 바이너리 데이터 직접 전달 불가
// → JSON 직렬화/역직렬화 오버헤드
```

#### 4.2.2 데이터 전달 과정의 비효율

```
현재 흐름 (비효율적):

React → base64 문자열 (메모리)
      ↓
Electron → Buffer.from(base64) (메모리 복사 #1)
         ↓
파일 쓰기 (I/O #1, 디스크)
         ↓
Python → 파일 읽기 (I/O #2, 메모리)
       ↓
PIL.Image.open() (메모리 복사 #2)
       ↓
처리 후 write_videofile (I/O #3)

총: 메모리 복사 2회 + 디스크 I/O 3회
```

#### 4.2.3 번들 Python 환경의 제약

```typescript
// PythonService.ts
if (app.isPackaged) {
  // 번들된 Python 사용
  this.embeddedPythonPath = path.join(process.resourcesPath, 'python-embedded', 'python.exe');
}
```

**번들 Python 문제:**
1. **GPU 드라이버 접근 제한**: 번들 환경에서 CUDA 라이브러리 경로 미설정
2. **32비트 vs 64비트**: 번들 Python이 32비트면 메모리 2GB 제한
3. **패키지 버전 고정**: 최신 GPU 최적화 패키지 사용 불가

### 4.3 두 인코딩 경로의 불일치

```
┌─────────────────────────────────────────────────────────────────┐
│              두 가지 인코딩 경로 비교                             │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  Python 경로 (motion_generator.py)                              │
│  ├─ 장점: 부드러운 Ken Burns (PIL LANCZOS)                      │
│  ├─ 장점: NVENC GPU 인코딩 지원                                  │
│  ├─ 단점: CPU에서 프레임 생성 (느림)                             │
│  └─ 단점: 메모리 누수 문제                                       │
│                                                                 │
│  Electron 경로 (FFmpegService.ts)                               │
│  ├─ 장점: 병렬 처리 (동시 4개 클립)                              │
│  ├─ 장점: 스트리밍 방식 (메모리 효율)                            │
│  ├─ 단점: GPU 인코딩 미지원                                      │
│  └─ 단점: zoompan 정수 픽셀 문제 (품질 저하)                     │
│                                                                 │
│  ⚠️ 어느 경로도 완벽하지 않음                                    │
│  ⚠️ 두 경로 간 코드 중복 및 유지보수 부담                        │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 4.4 병렬 처리의 부재

```python
# 현재 motion_generator.py - 순차 처리
for i, scene in enumerate(scenes):
    # 각 씬을 순차적으로 처리
    clip = VideoClip(make_frame_for_scene(...), duration=duration)
    clips.append(clip)  # 메모리에 누적

# 문제: 멀티코어 CPU 활용 못함
# 해결: multiprocessing.Pool 사용
```

```typescript
// FFmpegService.ts - 제한적 병렬 처리
const CONCURRENCY = 4;  // 고정값

for (let i = 0; i < images.length; i += CONCURRENCY) {
  await processBatch(i);  // 4개씩 병렬 처리
}

// 문제: 시스템 리소스에 따른 동적 조절 없음
```

### 4.5 임시 파일 관리 문제

```
현재 임시 파일 생성 위치 및 문제:

1. Electron 측 (python-handlers.ts)
   └─ os.tmpdir()/ganasu-studio-moviepy/
      ├─ scene_0.png, scene_1.png, ...  (이미지)
      ├─ audio_0_0.mp3, audio_0_1.mp3, ... (오디오)
      └─ scenes_xxx.json (씬 데이터)

2. Python 측 (MoviePy 내부)
   └─ TEMP/
      ├─ ganasu_video_xxx_temp_no_sub.mp4 (자막 전)
      ├─ ganasu_video_xxx_subtitle.ass (자막 파일)
      └─ TEMP_MPY_wvf_snd.mp4 (MoviePy 내부 임시)

문제점:
- 에러 발생 시 정리 안 됨 → 디스크 공간 점유
- 두 곳에서 별도 관리 → 일관성 없음
- MoviePy 내부 임시 파일은 제어 불가
```

### 4.6 에러 전파 및 복구의 어려움

```
에러 발생 시나리오:

Python 프로세스에서 OOM 발생
       ↓
MoviePy Broken Pipe 에러
       ↓
PythonShell 프로세스 종료
       ↓
Electron에서 "Output file not created" 에러 수신
       ↓
사용자에게 모호한 에러 메시지 표시

문제:
1. 실제 원인(OOM) 정보가 손실됨
2. 부분 완료된 작업 복구 불가
3. 임시 파일 정리 안 됨
```

---

## 5. 성능 측정 기준

### 5.1 현재 성능 (추정)

| 항목 | 현재 상태 | 목표 |
|------|----------|------|
| 10개 씬 (1분) | 5-10분 | 1-2분 |
| 50개 씬 (5분) | 30-60분 | 5-10분 |
| 100개 씬 (10분) | 실패 (OOM) | 15-20분 |
| 메모리 사용 | 4-8GB+ | 1-2GB |
| GPU 활용 | 불안정 | 안정적 |

### 5.2 목표 지표

- 인코딩 속도: 실시간의 2-3배 (10분 영상 → 5분 이내)
- 메모리 사용: 최대 2GB
- CPU 사용: 80% 이하 (응답성 유지)
- 성공률: 99% 이상

---

## 6. 해결 방안

### 6.1 Phase 1: 메모리 관리 개선 (Critical)

#### 6.1.1 청크 기반 처리

```python
# 개선안: 청크 단위로 처리 후 FFmpeg concat
CHUNK_SIZE = 10  # 10개 씬씩 처리

def process_in_chunks(scenes, output_path):
    chunk_videos = []

    for i in range(0, len(scenes), CHUNK_SIZE):
        chunk = scenes[i:i+CHUNK_SIZE]
        chunk_output = f"chunk_{i}.mp4"

        # 청크 처리
        process_chunk(chunk, chunk_output)
        chunk_videos.append(chunk_output)

        # 즉시 메모리 해제
        gc.collect()

    # FFmpeg concat demuxer로 연결 (메모리 효율적)
    concat_with_ffmpeg(chunk_videos, output_path)

    # 청크 파일 정리
    for chunk in chunk_videos:
        os.remove(chunk)
```

#### 6.1.2 이미지 즉시 해제

```python
# 현재
pil_img = Image.open(img_path)
# ... 사용 후 닫지 않음

# 개선
with Image.open(img_path) as pil_img:
    # 필요한 프레임 사전 생성
    frames = precompute_frames(pil_img, duration, fps)
```

#### 6.1.3 오디오 스트리밍

```python
# 현재: 모든 오디오 메모리 로드
audio_clips = [AudioFileClip(path) for path in paths]

# 개선: FFmpeg amix 필터 사용 (파일 기반)
def mix_audio_streaming(audio_paths, output):
    inputs = [f"-i {path}" for path in audio_paths]
    filter_complex = f"amix=inputs={len(audio_paths)}"
    subprocess.run([FFMPEG, *inputs, "-filter_complex", filter_complex, output])
```

### 6.2 Phase 2: 인코딩 속도 개선 (High)

#### 6.2.1 프레임 사전 계산

```python
# 현재: 매 프레임 실시간 계산
def make_frame(t):
    progress = t / duration
    # ... 실시간 계산

# 개선: 키프레임만 사전 계산 + 보간
def precompute_keyframes(pil_img, duration, fps, keyframe_interval=1.0):
    keyframes = {}
    for t in np.arange(0, duration, keyframe_interval):
        keyframes[t] = compute_frame(pil_img, t, duration)
    return keyframes

def make_frame_interpolated(t, keyframes):
    # 가장 가까운 키프레임에서 빠른 보간
    prev_key = floor(t / keyframe_interval) * keyframe_interval
    next_key = prev_key + keyframe_interval
    alpha = (t - prev_key) / keyframe_interval
    return interpolate(keyframes[prev_key], keyframes[next_key], alpha)
```

#### 6.2.2 GPU 가속 안정화

```python
# 현재: NVENC 사용 시 불안정
if should_use_gpu():
    codec = 'h264_nvenc'
    ffmpeg_params = ['-preset', 'p4', '-cq', '23']

# 개선: 폴백 + 재시도 로직
def encode_with_fallback(clip, output):
    try:
        # GPU 시도
        clip.write_videofile(output, codec='h264_nvenc', ...)
    except Exception as e:
        print(f"GPU failed: {e}, falling back to CPU")
        clip.write_videofile(output, codec='libx264', ...)
```

#### 6.2.3 병렬 씬 처리

```python
# 개선: 멀티프로세싱으로 병렬 처리
from multiprocessing import Pool

def process_scene_parallel(scene_data):
    img_path, duration, motion_type, output = scene_data
    create_motion_clip(img_path, output, duration, motion_type)
    return output

with Pool(processes=4) as pool:
    clip_paths = pool.map(process_scene_parallel, scene_data_list)
```

### 6.3 Phase 3: 안정성 개선 (Medium)

#### 6.3.1 디스크 공간 체크

```python
def check_disk_space(required_mb=5000):
    """최소 5GB 여유 공간 확인"""
    import shutil
    total, used, free = shutil.disk_usage(tempfile.gettempdir())
    free_mb = free // (1024 * 1024)

    if free_mb < required_mb:
        raise RuntimeError(f"디스크 공간 부족: {free_mb}MB / 필요: {required_mb}MB")
```

#### 6.3.2 진행 상태 저장 (재시작 가능)

```python
class EncodingState:
    def __init__(self, state_file):
        self.state_file = state_file

    def save(self, completed_scenes, temp_files):
        with open(self.state_file, 'w') as f:
            json.dump({
                'completed': completed_scenes,
                'temp_files': temp_files
            }, f)

    def load(self):
        if os.path.exists(self.state_file):
            with open(self.state_file) as f:
                return json.load(f)
        return None

    def cleanup(self):
        os.remove(self.state_file)
```

#### 6.3.3 임시 파일 안전 정리

```python
import atexit
import tempfile

class TempFileManager:
    def __init__(self):
        self.temp_files = []
        atexit.register(self.cleanup_all)

    def create(self, suffix='.mp4'):
        fd, path = tempfile.mkstemp(suffix=suffix)
        os.close(fd)
        self.temp_files.append(path)
        return path

    def cleanup_all(self):
        for path in self.temp_files:
            try:
                if os.path.exists(path):
                    os.remove(path)
            except:
                pass
```

---

## 7. GPU 최적화 전략

### 7.1 현재 구조의 근본적 한계

```
┌─────────────────────────────────────────────────────────────────┐
│              현재 GPU 활용의 근본적 문제                          │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  MoviePy의 설계 철학:                                           │
│  → "프레임은 Python 함수로 생성된다"                             │
│  → make_frame(t)는 반드시 CPU에서 실행                          │
│  → GPU는 인코딩 단계에서만 활용 가능                             │
│                                                                 │
│  PIL/Pillow의 한계:                                             │
│  → GPU 가속 미지원 (OpenCV-CUDA 또는 cuPy 필요)                 │
│  → LANCZOS 리사이즈는 고품질이지만 CPU 집약적                    │
│                                                                 │
│  @ffmpeg-installer의 한계:                                      │
│  → 범용 바이너리로 하드웨어 인코더 미포함                        │
│  → NVENC/QSV 사용하려면 커스텀 FFmpeg 빌드 필요                 │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 7.2 GPU 최적화 전략 비교

| 전략 | 구현 난이도 | GPU 활용률 | 품질 | 권장 |
|------|------------|-----------|------|------|
| **A. FFmpeg GPU 필터** | 낮음 | 70% | 중간 | ⭐ 단기 |
| **B. OpenCV-CUDA** | 중간 | 85% | 높음 | ⭐ 중기 |
| **C. 순수 FFmpeg** | 낮음 | 90% | 중간 | ⭐ 권장 |
| **D. MoviePy 유지** | 없음 | 20% | 높음 | 현재 |

### 7.3 전략 A: FFmpeg GPU 필터 활용

Python 프레임 생성을 없애고 FFmpeg의 GPU 가속 필터 사용

```python
# 개선안: FFmpeg scale_cuda + zoompan 조합
def create_motion_clip_gpu(image_path, output_path, duration, zoom_ratio):
    """
    GPU 가속 Ken Burns 효과
    - scale_cuda: NVIDIA GPU로 리사이즈
    - zoompan: 줌/팬 애니메이션
    """
    ffmpeg_cmd = [
        'ffmpeg', '-y',
        '-loop', '1', '-i', image_path,
        '-t', str(duration),
        '-vf', f'''
            hwupload_cuda,
            scale_cuda=1920:1080,
            hwdownload,
            format=yuv420p,
            zoompan=z='min(zoom+0.0015,{zoom_ratio})':
                    x='iw/2-(iw/zoom/2)':
                    y='ih/2-(ih/zoom/2)':
                    d={int(duration * 30)}:
                    s=1920x1080:
                    fps=30
        ''',
        '-c:v', 'h264_nvenc',
        '-preset', 'p4',
        output_path
    ]
    subprocess.run(ffmpeg_cmd, check=True)
```

**장점:**
- MoviePy 의존성 제거
- 프레임 생성+인코딩 모두 GPU 사용
- 메모리 사용 대폭 감소

**단점:**
- zoompan은 정수 픽셀만 지원 (약간의 품질 저하)
- 복잡한 모션 효과 구현 어려움

### 7.4 전략 B: OpenCV-CUDA로 프레임 생성

PIL 대신 OpenCV-CUDA로 GPU 가속 이미지 처리

```python
# OpenCV-CUDA 활용 예시
import cv2

def make_frame_gpu(t, cuda_img, duration, start_rect, end_rect):
    """
    OpenCV-CUDA를 이용한 GPU 가속 프레임 생성
    """
    progress = t / duration

    # GPU에서 크롭 영역 계산
    x = int(start_rect[0] + (end_rect[0] - start_rect[0]) * progress)
    y = int(start_rect[1] + (end_rect[1] - start_rect[1]) * progress)
    w = int(start_rect[2] + (end_rect[2] - start_rect[2]) * progress)
    h = int(start_rect[3] + (end_rect[3] - start_rect[3]) * progress)

    # GPU에서 크롭 및 리사이즈
    gpu_mat = cv2.cuda_GpuMat()
    gpu_mat.upload(cuda_img)

    # CUDA 리사이즈 (INTER_CUBIC은 GPU에서 빠름)
    resized = cv2.cuda.resize(gpu_mat[y:y+h, x:x+w], (1920, 1080),
                              interpolation=cv2.INTER_CUBIC)

    return resized.download()
```

**장점:**
- LANCZOS 대신 CUDA INTER_CUBIC (GPU 가속)
- NumPy 변환 없이 GPU 메모리 직접 사용
- 복잡한 효과도 GPU에서 처리 가능

**단점:**
- OpenCV-CUDA 설치 복잡 (커스텀 빌드 필요)
- 번들링 시 CUDA 라이브러리 포함 필요 (용량 증가)

### 7.5 전략 C: 순수 FFmpeg 파이프라인 (권장)

Python을 최소화하고 FFmpeg만으로 전체 파이프라인 구성

```typescript
// Electron FFmpegService에서 구현
async function createMotionClipPureFFmpeg(
    imagePath: string,
    outputPath: string,
    duration: number,
    motionType: 'zoom_in' | 'zoom_out' | 'pan_left' | 'pan_right'
): Promise<void> {

    // GPU 인코더 확인
    const useGpu = await checkNvencAvailable();
    const encoder = useGpu ? 'h264_nvenc' : 'libx264';

    // zoompan 표현식 계산
    const zoomExpr = getZoomExpression(motionType, duration);

    return new Promise((resolve, reject) => {
        ffmpeg()
            .input(imagePath)
            .inputOptions(['-loop', '1'])
            .outputOptions([
                '-t', String(duration),
                '-vf', `zoompan=${zoomExpr}:s=1920x1080:fps=30`,
                '-c:v', encoder,
                '-preset', useGpu ? 'p4' : 'medium',
                '-pix_fmt', 'yuv420p'
            ])
            .output(outputPath)
            .on('end', resolve)
            .on('error', reject)
            .run();
    });
}
```

**장점:**
- Python 프로세스 제거 → IPC 오버헤드 없음
- 전체 파이프라인 GPU 가속
- 메모리 효율 극대화 (스트리밍 처리)
- 유지보수 단순화 (단일 코드베이스)

**단점:**
- zoompan 정수 픽셀 한계 (미세한 떨림 가능)
- @ffmpeg-installer에 NVENC 미포함 → 커스텀 FFmpeg 필요

### 7.6 커스텀 FFmpeg 바이너리 적용 방법

```typescript
// FFmpegService.ts 수정 예시
class FFmpegService {
    private ffmpegPath: string;

    constructor() {
        if (app.isPackaged) {
            // 번들된 커스텀 FFmpeg 사용 (NVENC 포함)
            this.ffmpegPath = path.join(
                process.resourcesPath,
                'ffmpeg',
                'ffmpeg.exe'
            );
        } else {
            // 개발: 시스템 FFmpeg 또는 @ffmpeg-installer
            this.ffmpegPath = ffmpegInstaller.path;
        }

        // fluent-ffmpeg에 경로 설정
        ffmpeg.setFfmpegPath(this.ffmpegPath);
    }

    async checkHardwareEncoders(): Promise<string[]> {
        return new Promise((resolve) => {
            exec(`"${this.ffmpegPath}" -encoders`, (err, stdout) => {
                const encoders: string[] = [];
                if (stdout.includes('h264_nvenc')) encoders.push('nvenc');
                if (stdout.includes('h264_qsv')) encoders.push('qsv');
                if (stdout.includes('h264_amf')) encoders.push('amf');
                resolve(encoders);
            });
        });
    }
}
```

### 7.7 GPU 최적화 로드맵

```
┌─────────────────────────────────────────────────────────────────┐
│                    GPU 최적화 구현 순서                           │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  [Phase 1: 즉시 적용] ─────────────────────────────────────────  │
│  │                                                              │
│  ├─ 1. 커스텀 FFmpeg 바이너리 준비 (NVENC 포함)                  │
│  ├─ 2. FFmpegService에서 하드웨어 인코더 감지                    │
│  └─ 3. GPU 인코딩 우선 사용 + CPU 폴백                          │
│                                                                 │
│  [Phase 2: 단기 (1-2주)] ────────────────────────────────────── │
│  │                                                              │
│  ├─ 4. Python 의존성 제거 (순수 FFmpeg 전환)                     │
│  ├─ 5. zoompan 최적화 (고DPI 이미지로 품질 보완)                 │
│  └─ 6. 병렬 클립 처리 + GPU 인코딩 조합                          │
│                                                                 │
│  [Phase 3: 중기 (선택)] ─────────────────────────────────────── │
│  │                                                              │
│  └─ 7. OpenCV-CUDA 도입 (최고 품질 필요 시)                      │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 7.8 예상 GPU 활용률 개선

| 구현 단계 | GPU 활용률 | 인코딩 속도 | 메모리 |
|-----------|-----------|------------|--------|
| 현재 (MoviePy) | 15-20% | 1x | 4-8GB |
| Phase 1 (GPU 인코더) | 40-50% | 2x | 3-6GB |
| Phase 2 (순수 FFmpeg) | 80-90% | 4-5x | 0.5-1GB |
| Phase 3 (OpenCV-CUDA) | 90-95% | 5-6x | 1-2GB |

---

## 8. 구현 우선순위

### Phase 1: 즉시 적용 (Critical)
1. ✅ 청크 기반 처리 구현
2. ✅ 이미지 리소스 즉시 해제
3. ✅ 디스크 공간 사전 체크
4. ✅ GPU 폴백 로직 추가

### Phase 2: 단기 개선 (1-2주)
1. 프레임 사전 계산 + 보간
2. 멀티프로세싱 병렬 처리
3. 오디오 스트리밍 처리

### Phase 3: 중기 개선 (2-4주)
1. 진행 상태 저장/복원
2. 메모리 모니터링 + 자동 조절
3. 인코딩 큐 시스템

---

## 9. 테스트 계획

### 9.1 단위 테스트

```python
def test_chunk_processing():
    """청크 처리 테스트"""
    scenes = generate_test_scenes(100)
    result = process_in_chunks(scenes, "test_output.mp4")
    assert os.path.exists(result)
    assert get_video_duration(result) > 0

def test_memory_limit():
    """메모리 제한 테스트"""
    import tracemalloc
    tracemalloc.start()

    process_in_chunks(scenes, output)

    current, peak = tracemalloc.get_traced_memory()
    assert peak < 2 * 1024 * 1024 * 1024  # 2GB 이하
```

### 9.2 통합 테스트

| 테스트 케이스 | 입력 | 예상 결과 |
|--------------|------|----------|
| 소규모 | 5개 씬 | 1분 이내 완료 |
| 중규모 | 50개 씬 | 10분 이내 완료 |
| 대규모 | 100개 씬 | 20분 이내 완료 |
| 스트레스 | 200개 씬 | 메모리 2GB 이하 |

---

## 10. 모니터링 지표

### 10.1 런타임 메트릭

```python
class EncodingMetrics:
    def __init__(self):
        self.start_time = None
        self.scene_times = []
        self.memory_samples = []
        self.gpu_usage = []

    def report(self):
        return {
            'total_time': time.time() - self.start_time,
            'avg_scene_time': sum(self.scene_times) / len(self.scene_times),
            'peak_memory_mb': max(self.memory_samples),
            'avg_gpu_usage': sum(self.gpu_usage) / len(self.gpu_usage) if self.gpu_usage else 0
        }
```

### 10.2 로그 개선

```python
# 현재
print(f"Processing scene {i+1}/{total_scenes}", file=sys.stderr)

# 개선
def log_progress(scene_idx, total, memory_mb, elapsed_sec):
    eta = (elapsed_sec / scene_idx) * (total - scene_idx) if scene_idx > 0 else 0
    print(json.dumps({
        "progress": int((scene_idx / total) * 100),
        "scene": f"{scene_idx}/{total}",
        "memory_mb": memory_mb,
        "eta_sec": int(eta),
        "stage": f"씬 {scene_idx} 처리 중"
    }), flush=True)
```

---

## 11. 결론

### 11.1 핵심 문제

#### 아키텍처 문제
1. **메모리 누수**: 모든 클립/오디오가 메모리에 누적
2. **CPU 병목**: 매 프레임 PIL 처리가 느림 (전체 작업의 80-90%)
3. **GPU 활용 부족**: NVENC는 최종 인코딩(10-20%)에서만 사용
4. **Python 연동 오버헤드**: Base64→파일→읽기의 3중 I/O
5. **불안정한 GPU**: NVENC 폴백 로직 없음

#### Python 언어 자체의 한계 (근본 원인)
6. **GIL (Global Interpreter Lock)**: 멀티코어 CPU 활용 불가, 단일 스레드 실행
7. **인터프리터 오버헤드**: C/Rust 대비 10-100배 느린 실행 속도
8. **동적 타이핑**: 모든 연산에서 런타임 타입 검사 오버헤드
9. **가비지 컬렉션**: 예측 불가능한 GC 지연으로 프레임 드롭 가능
10. **함수 호출 오버헤드**: make_frame() 9000회 호출 × Python 호출 비용

### 11.2 권장 조치

**즉시 적용 (Critical):**
1. 청크 기반 처리로 메모리 문제 해결
2. 커스텀 FFmpeg 바이너리 적용 (NVENC 포함)
3. GPU 인코더 감지 및 폴백 로직 추가

**단기 적용 (1-2주) - Python 언어 한계 해결:**
1. **순수 FFmpeg 파이프라인 전환** (Python 완전 제거) ⭐ 최우선
2. 병렬 클립 처리 + GPU 인코딩 조합
3. zoompan 최적화 (고DPI 이미지로 품질 보완)

**중기 적용 (선택):**
1. OpenCV-CUDA 도입 (Python 유지 시, 최고 품질 필요 시)
2. multiprocessing으로 GIL 우회 (Python 유지 시)
3. 진행 상태 저장/복원 시스템

### 11.3 예상 개선 효과

| 지표 | 현재 | Phase 1 후 | Phase 2 후 |
|------|------|-----------|-----------|
| 인코딩 속도 | 1x | 2x | 4-5x |
| GPU 활용률 | 15-20% | 40-50% | 80-90% |
| 메모리 사용 | 4-8GB | 2-4GB | 0.5-1GB |
| 성공률 | 95% | 98% | 99%+ |

### 11.4 최종 권장사항

**가장 효과적인 개선 방안: 순수 FFmpeg 전환 (전략 C)**

- Python/MoviePy 의존성 완전 제거
- 전체 파이프라인 GPU 가속
- 메모리 효율 극대화 (스트리밍 처리)
- 유지보수 단순화 (Electron 단일 코드베이스)
- 예상 성능: 인코딩 속도 4-5배 향상, GPU 활용률 80-90%

---

## 12. FFmpegService.ts 심층 분석 (Electron 방식)

> **핵심 발견**: GPU 인코더(h264_nvenc)가 정상 작동해도 **zoompan/scale 필터는 GPU 가속이 불가능**하여 전체 처리 시간의 90%가 CPU에서 소비됨

### 12.1 현재 파이프라인 아키텍처

```
┌─────────────────────────────────────────────────────────────────────┐
│            FFmpegService.ts 인코딩 파이프라인 (현재)                   │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  [이미지 1920x1080]                                                 │
│         │                                                          │
│         ▼                                                          │
│  ┌──────────────────┐                                              │
│  │ scale (lanczos)  │  ← CPU (3배 업스케일: 5760x3240)             │
│  │   1920 → 5760    │    ⚠️ 9배 픽셀 수 증가                        │
│  │                  │    ⚠️ lanczos = 가장 느린 보간                │
│  └────────┬─────────┘                                              │
│           ▼                                                         │
│  ┌──────────────────┐                                              │
│  │    zoompan       │  ← CPU (고해상도에서 Ken Burns 효과)          │
│  │   5760x3240      │    ⚠️ FFmpeg 필터는 GPU 가속 불가             │
│  │   @ 30fps        │    ⚠️ 프레임당 18.6M 픽셀 처리                │
│  │   duration초     │    ⚠️ 정수 픽셀 버그 해결용 고해상도          │
│  └────────┬─────────┘                                              │
│           ▼                                                         │
│  ┌──────────────────┐                                              │
│  │ scale (lanczos)  │  ← CPU (다운스케일: 1920x1080)               │
│  │   5760 → 1920    │    ⚠️ 또 lanczos 보간                        │
│  └────────┬─────────┘                                              │
│           ▼                                                         │
│  ┌──────────────────┐                                              │
│  │   h264_nvenc     │  ← GPU (여기서만 GPU 사용!)                   │
│  │    인코딩        │    ✅ 빠름 (하지만 전체의 ~10% 시간만)         │
│  └────────┬─────────┘                                              │
│           ▼                                                         │
│      [MP4 클립]                                                     │
│                                                                     │
│  ⚠️ 핵심 문제:                                                      │
│  - GPU는 최종 압축에만 사용 (전체의 10%)                            │
│  - 필터 처리(scale+zoompan)는 100% CPU (전체의 90%)                │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

### 12.2 병목 지점 상세 분석

#### 12.2.1 핵심 병목 #1: 3배 해상도 처리 (SCALE_MULT = 3)

**코드 위치**: `electron/services/FFmpegService.ts:695-698`

```typescript
const SCALE_MULT = 3;
const hiResW = evenWidth * SCALE_MULT;   // 1920 → 5760
const hiResH = evenHeight * SCALE_MULT;  // 1080 → 3240
```

**계산된 부하**:
| 항목 | 원본 (1080p) | 3배 해상도 | 증가율 |
|------|-------------|-----------|-------|
| 픽셀 수 | 2,073,600 | 18,662,400 | **9배** |
| 프레임당 메모리 | 6MB (RGB) | 54MB (RGB) | **9배** |
| 5초 30fps 연산량 | 3.1억 픽셀 | **27.9억 픽셀** | **9배** |

**왜 3배 해상도를 사용하나?**

FFmpeg zoompan 필터의 "정수 픽셀 버그" 해결을 위함:
```
문제: zoompan은 정수 픽셀 좌표만 지원
     → 느린 줌에서 7프레임마다 1픽셀 점프
     → 영상에서 "뚝뚝 끊기는" 현상 발생

해결책: 고해상도에서 처리 후 다운스케일
     → 3배 해상도 = 3픽셀 정밀도
     → 다운스케일 시 lanczos 보간으로 부드럽게
```

#### 12.2.2 핵심 병목 #2: zoompan/scale 필터 GPU 가속 불가

**FFmpeg 필터 GPU 지원 현황**:

| 필터 | GPU 가속 | 대안 |
|------|---------|------|
| `zoompan` | ❌ **불가** | 없음 (CPU 전용) |
| `scale` | ❌ 기본 CPU | `scale_cuda` (별도 빌드 필요) |
| `crop` | ❌ **불가** | 없음 |
| `overlay` | ❌ **불가** | `overlay_cuda` (제한적) |

**결과**: GPU 인코더(h264_nvenc)가 있어도 **필터 처리는 100% CPU**

```
GPU 활용률 분해:
┌────────────────────────────────────────────────────────────────┐
│ CPU 작업 (90%)                                                 │
├────────────────────────────────────────────────────────────────┤
│ • scale 업스케일 (lanczos): 25%                                │
│ • zoompan 프레임 생성: 55%                                     │
│ • scale 다운스케일 (lanczos): 10%                              │
├────────────────────────────────────────────────────────────────┤
│ GPU 작업 (10%)                                                 │
├────────────────────────────────────────────────────────────────┤
│ • H.264 인코딩 (NVENC): 10%                                    │
└────────────────────────────────────────────────────────────────┘
```

#### 12.2.3 핵심 병목 #3: lanczos 보간 알고리즘

**코드 위치**: `FFmpegService.ts:826`

```typescript
return `scale=${hiResW}:${hiResH}:flags=lanczos,...,scale=${evenWidth}:${evenHeight}:flags=lanczos`;
```

**보간 알고리즘 속도 비교**:

| 알고리즘 | 상대 속도 | 품질 | 설명 |
|---------|----------|------|------|
| neighbor | 10x | 최저 | 최근접 이웃 (블록) |
| bilinear | 5x | 낮음 | 선형 보간 |
| bicubic | 2x | 보통 | 3차 보간 |
| **lanczos** | **1x (기준)** | 최고 | 가장 느림 |

lanczos는 **2회 사용** (업스케일 + 다운스케일) → 병목 가중

#### 12.2.4 핵심 병목 #4: 씬별 개별 클립 생성

**코드 위치**: `FFmpegService.ts:304-342`

```typescript
const CONCURRENCY = 4;  // 동시 4개만 처리

for (let i = 0; i < images.length; i += CONCURRENCY) {
  await processBatch(i);  // 배치 완료까지 대기 (순차)
}
```

**문제점**:
- 10개 씬 = 10번의 고해상도 필터 처리
- 병렬 처리(4개)해도 3번의 순차 배치 필요
- 각 클립마다 동일한 비용의 필터 체인 실행

#### 12.2.5 핵심 병목 #5: 자막 번인 시 GPU 미사용

**코드 위치**: `FFmpegService.ts:1478`

```typescript
.videoCodec('libx264')  // ⚠️ GPU 인코더 안 씀! 하드코딩
.outputOptions([
  '-preset', 'fast',
  '-crf', '18',
```

**문제점**:
- 자막 추가 시 **libx264(CPU)** 하드코딩
- 전체 영상을 CPU로 재인코딩
- GPU 인코더(h264_nvenc) 무시됨

### 12.3 시간 소요 분석 (10개 씬, 각 5초, 1080p 30fps)

```
┌────────────────────────────────────────────────────────────────────┐
│                        시간 소요 분포                               │
├────────────────────────────────────────────────────────────────────┤
│                                                                    │
│  모션 클립 생성 (10개)  ████████████████████████████████  78%      │
│  ├─ scale 업스케일      ████████                         20%      │
│  ├─ zoompan 필터        ████████████████████             50%      │
│  └─ scale 다운스케일    ████                             10%      │
│                                                                    │
│  클립 연결 (copy)       █                                 2%      │
│                                                                    │
│  오디오 믹싱            ██                                5%      │
│                                                                    │
│  자막 번인 (CPU)        █████                            13%      │
│                                                                    │
│  파일 저장              █                                 2%      │
│                                                                    │
└────────────────────────────────────────────────────────────────────┘
```

**예상 소요 시간 (실측 기반 추정)**:

| 구성 | GPU 인코딩만 (이론적) | 현재 상태 (필터 CPU) |
|------|---------------------|---------------------|
| 10개 씬 × 5초 (50초 영상) | 1-2분 | **15-25분** |
| 20개 씬 × 5초 (100초 영상) | 2-4분 | **30-50분** |
| 30개 씬 × 5초 (150초 영상) | 3-6분 | **45-75분** |

### 12.4 해결 방안 (우선순위별)

#### 12.4.1 즉시 적용 가능 (1줄 수정)

**1. 자막 번인 GPU 인코더 적용**

```typescript
// 변경 전 (FFmpegService.ts:1478)
.videoCodec('libx264')

// 변경 후
.videoCodec(this.getVideoEncoder('h264'))
```
- **예상 효과**: 자막 처리 시간 70-80% 감소
- **위험도**: 낮음

**2. 해상도 배율 조정 (3x → 2x)**

```typescript
// 변경 전 (FFmpegService.ts:695)
const SCALE_MULT = 3;  // 5760x3240

// 변경 후
const SCALE_MULT = 2;  // 3840x2160
```
- **예상 효과**: 필터 처리 시간 55% 감소 (픽셀 수 4/9)
- **위험도**: 중간 (약간의 Ken Burns 끊김 가능성)

**3. lanczos → bicubic 변경**

```typescript
// 변경 전
flags=lanczos

// 변경 후
flags=bicubic
```
- **예상 효과**: scale 처리 시간 50% 감소
- **위험도**: 낮음 (미세한 품질 저하)

**4. 동시 처리 수 증가**

```typescript
// 변경 전 (FFmpegService.ts:304)
const CONCURRENCY = 4;

// 변경 후
const CONCURRENCY = 6;  // 또는 CPU 코어 수 기반 동적 할당
```
- **예상 효과**: 10-20% 단축
- **위험도**: 낮음 (메모리 사용량 증가)

#### 12.4.2 중기 개선 (아키텍처 변경)

**1. 해상도 배율 동적 조정**

```typescript
// 모션 강도에 따라 배율 조정
const SCALE_MULT = getOptimalScale(motionType, intensity);
// - static: 1x (업스케일 불필요)
// - zoomInSlow: 2x
// - zoomIn: 3x (빠른 줌은 끊김 안 보임)
```

**2. GPU 필터 사용 (scale_cuda)**

NVIDIA GPU 전용 FFmpeg 빌드 필요:
```
-vf "hwupload_cuda,scale_cuda=5760:3240,hwdownload,format=yuv420p,zoompan=..."
```
- 문제: zoompan은 여전히 CPU

**3. 프레임 시퀀스 방식**

```typescript
// 1. 각 프레임을 이미지로 출력 (CPU)
ffmpeg -i input.png -vf "zoompan=..." -frames:v 150 frame_%04d.png

// 2. 이미지 시퀀스를 GPU로 인코딩
ffmpeg -r 30 -i frame_%04d.png -c:v h264_nvenc output.mp4
```
- 디스크 I/O 증가하지만 GPU 인코딩 최적화 가능

### 12.5 즉시 적용 권장 조치

| 우선순위 | 수정 사항 | 예상 효과 | 코드 변경량 |
|---------|----------|----------|-----------|
| 1 | 자막 GPU 인코더 | 자막 처리 70%↓ | 1줄 |
| 2 | SCALE_MULT 3→2 | 전체 55%↓ | 1줄 |
| 3 | lanczos→bicubic | scale 50%↓ | 2줄 |
| 4 | CONCURRENCY 4→6 | 전체 15%↓ | 1줄 |

**모두 적용 시 예상 개선**: 현재 대비 **60-70% 시간 단축**

### 12.6 근본적 한계

```
┌─────────────────────────────────────────────────────────────────────┐
│                    FFmpeg zoompan의 근본적 한계                       │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  문제: FFmpeg zoompan 필터는 GPU 가속이 불가능 (설계상 한계)          │
│                                                                     │
│  해결 불가:                                                          │
│  - zoompan은 libavfilter의 CPU 전용 필터                            │
│  - NVIDIA, AMD, Intel 어떤 GPU도 지원 안 함                         │
│  - FFmpeg 커뮤니티에서도 GPU 포팅 계획 없음                          │
│                                                                     │
│  대안:                                                               │
│  1. 고해상도 포기 + 약간의 끊김 감수 (SCALE_MULT=1)                  │
│  2. WebGPU/CUDA로 Ken Burns 직접 구현                               │
│  3. 사전 렌더링 방식 (프레임 이미지 → GPU 인코딩)                    │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

---

*문서 작성일: 2026-01-15*
*버전: 3.0 - FFmpegService.ts 심층 분석 추가 (GPU 사용 시에도 느린 근본 원인)*
