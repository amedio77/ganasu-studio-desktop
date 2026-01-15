# C/C++ 전환 가능성 분석

**작성일**: 2026-01-13
**버전**: 1.0
**상태**: 📋 분석 완료

---

## Executive Summary

### 결론: 부분 전환 권장, 전체 전환은 비권장

```
┌─────────────────────────────────────────────────────────────────┐
│                    전환 전략 권장 사항                             │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ❌ 전체 전환 (Electron → C++ 네이티브 앱)                       │
│     → 개발 기간: 6-12개월                                        │
│     → UI 재작성 필요 (React → Qt/GTK)                           │
│     → ROI 낮음, 리스크 높음                                      │
│                                                                 │
│  ⚠️ 부분 전환 (Python → C++ 네이티브 모듈)                       │
│     → 개발 기간: 2-4주                                           │
│     → Electron 유지, 핵심 로직만 C++                             │
│     → 성능 향상 가능하나 복잡도 증가                              │
│                                                                 │
│  ✅ 권장: 순수 FFmpeg 전환 (Python 제거)                         │
│     → 개발 기간: 1-2주                                           │
│     → C/C++ 개발 불필요                                          │
│     → 성능 4-5배 향상, 복잡도 감소                                │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

| 전략 | 개발 기간 | 성능 향상 | 복잡도 | 권장 |
|------|----------|----------|--------|------|
| 전체 C++ 전환 | 6-12개월 | 10x | 매우 높음 | ❌ |
| 부분 C++ 모듈 | 2-4주 | 5-8x | 높음 | ⚠️ |
| **순수 FFmpeg** | 1-2주 | 4-5x | 낮음 | ✅ |
| Rust 모듈 | 2-3주 | 5-8x | 중간 | ⭐ |

---

## 1. 현재 프로젝트 구조 분석

### 1.1 아키텍처 개요

```
┌─────────────────────────────────────────────────────────────────┐
│                    Ganasu Studio Desktop                        │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │                    Electron (Node.js)                    │   │
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────────┐  │   │
│  │  │ Main Process│  │   Preload   │  │ Renderer (React)│  │   │
│  │  │ (TypeScript)│  │   Bridge    │  │  (TypeScript)   │  │   │
│  │  └──────┬──────┘  └──────┬──────┘  └────────┬────────┘  │   │
│  └─────────┼────────────────┼──────────────────┼───────────┘   │
│            │                │                  │               │
│            ▼                ▼                  ▼               │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │                    IPC Handlers                          │   │
│  │  • api-handlers.ts    (Gemini, ElevenLabs API)          │   │
│  │  • file-handlers.ts   (프로젝트 파일 관리)               │   │
│  │  • ffmpeg-handlers.ts (FFmpeg 직접 호출)                 │   │
│  │  • python-handlers.ts (Python 프로세스 관리)             │   │
│  └─────────────────────────────────────────────────────────┘   │
│            │                                                   │
│            ▼                                                   │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │                    Services Layer                        │   │
│  │  • FFmpegService.ts   (fluent-ffmpeg 래퍼)              │   │
│  │  • PythonService.ts   (Python/MoviePy 호출) ← 병목!      │   │
│  │  • ProjectService.ts  (프로젝트 CRUD)                   │   │
│  │  • QueueService.ts    (작업 큐 관리)                     │   │
│  │  • AuthService.ts     (인증 관리)                        │   │
│  │  • UpdateService.ts   (자동 업데이트)                    │   │
│  └─────────────────────────────────────────────────────────┘   │
│            │                                                   │
│            ▼                                                   │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │                    External Processes                    │   │
│  │  • Python (motion_generator.py) ← 제거 대상!             │   │
│  │  • FFmpeg (@ffmpeg-installer)                           │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 1.2 코드 규모 분석

| 영역 | 파일 수 | 추정 라인 | 주요 기술 | C++ 전환 난이도 |
|------|--------|----------|----------|---------------|
| Electron Main | 13개 | ~3,000 | TypeScript, Node.js | 높음 |
| React Frontend | 37개+ | ~8,000 | TypeScript, React | 매우 높음 |
| Python Backend | 1개 | ~800 | Python, MoviePy, PIL | 중간 |
| **총계** | **51개+** | **~12,000** | - | - |

### 1.3 핵심 성능 병목 식별

```
성능 병목 분석:

1. PythonService.ts ←─── 프로세스 간 통신 오버헤드
       │
       ▼
2. python-handlers.ts ←─ JSON 직렬화/역직렬화
       │
       ▼
3. motion_generator.py ←─ Python GIL, 인터프리터 오버헤드
       │
       ▼
4. PIL crop/resize ←──── CPU 바운드 이미지 처리
       │
       ▼
5. MoviePy write_videofile ←─ FFmpeg 파이프 (이건 빠름)

⚠️ 병목의 80%는 Python 관련 (3, 4번)
⚠️ C/C++ 전환 시 이 부분만 교체하면 됨
```

---

## 2. 전체 C++ 전환 분석

### 2.1 전체 전환 시 필요한 작업

```
┌─────────────────────────────────────────────────────────────────┐
│              전체 C++ 전환 시 재작성 필요 영역                     │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  [UI Layer] ─────────────────────────────────────────────────  │
│  │ React (37개 파일, ~8,000줄)                                 │
│  │  → Qt (C++) 또는 GTK (C)로 완전 재작성                       │
│  │  → 예상 작업량: 3-4개월                                      │
│  │                                                              │
│  [Application Layer] ────────────────────────────────────────  │
│  │ Electron Main (13개 파일, ~3,000줄)                         │
│  │  → Native C++ 앱으로 재작성                                  │
│  │  → 예상 작업량: 1-2개월                                      │
│  │                                                              │
│  [Backend Layer] ────────────────────────────────────────────  │
│  │ Python (1개 파일, ~800줄)                                   │
│  │  → FFmpeg C API 또는 OpenCV 사용                            │
│  │  → 예상 작업량: 2-3주                                        │
│  │                                                              │
│  [Infrastructure] ───────────────────────────────────────────  │
│  │ 빌드 시스템, 패키징, 배포                                    │
│  │  → CMake, CPack 또는 별도 인스톨러                          │
│  │  → 예상 작업량: 2-3주                                        │
│                                                                 │
│  총 예상 개발 기간: 6-12개월                                     │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 2.2 전체 전환 시 기술 스택 옵션

| 옵션 | UI 프레임워크 | 장점 | 단점 |
|------|-------------|------|------|
| **Qt (C++)** | Qt Widgets/QML | 크로스플랫폼, 풍부한 위젯 | 라이선스 비용 (상용), 대용량 |
| **GTK (C)** | GTK4 | 무료, 네이티브 리눅스 통합 | Windows 지원 약함 |
| **wxWidgets** | C++ | 네이티브 룩앤필, 무료 | API 구식, 문서 부족 |
| **Dear ImGui** | C++ | 초경량, 게임 UI 스타일 | 데스크톱 앱에 부적합 |
| **FLTK** | C++ | 매우 경량 | 현대적 UI 구현 어려움 |

### 2.3 전체 전환의 문제점

```
❌ 전체 C++ 전환 비권장 이유:

1. 개발 비용 대비 효과 낮음
   ┌────────────────────────────────────────┐
   │ 현재 앱에서 성능 병목:                  │
   │   • Python/MoviePy: 80-90%             │
   │   • Electron 오버헤드: 5-10%           │
   │   • React 렌더링: 1-5%                 │
   └────────────────────────────────────────┘
   → Electron/React를 C++로 바꿔도 5-15% 개선
   → Python만 제거해도 80-90% 문제 해결

2. UI 개발 생산성 급감
   • React: 컴포넌트 기반, 빠른 개발
   • Qt/GTK: 수동 메모리 관리, 느린 개발

3. 크로스플랫폼 복잡도 증가
   • Electron: 자동 크로스플랫폼
   • C++: OS별 분기 처리 필요

4. 유지보수 인력 확보 어려움
   • TypeScript/React 개발자: 풍부
   • Qt/C++ 개발자: 상대적 희소
```

### 2.4 전체 전환 시 코드 예시

**현재 (TypeScript + React)**:
```typescript
// 간단한 버튼 컴포넌트
const ExportButton: React.FC = () => {
  const handleClick = async () => {
    await window.electronAPI.encodeVideo(options);
  };

  return (
    <button onClick={handleClick} className="btn-primary">
      영상 내보내기
    </button>
  );
};
```

**Qt (C++)로 전환 시**:
```cpp
// Qt로 같은 기능 구현
class ExportButton : public QPushButton {
    Q_OBJECT
public:
    ExportButton(QWidget* parent = nullptr) : QPushButton("영상 내보내기", parent) {
        connect(this, &QPushButton::clicked, this, &ExportButton::handleClick);
        setStyleSheet("background-color: #3b82f6; color: white;");
    }

private slots:
    void handleClick() {
        // FFmpeg 호출 로직
        QProcess* process = new QProcess(this);
        connect(process, &QProcess::finished, this, [this, process]() {
            process->deleteLater();
            // 결과 처리...
        });
        process->start("ffmpeg", arguments);
    }
};
```

→ 코드량 3배 증가, 메모리 관리 필요

---

## 3. 부분 C++ 전환 분석 (네이티브 모듈)

### 3.1 부분 전환 전략

```
┌─────────────────────────────────────────────────────────────────┐
│              부분 C++ 전환 전략                                   │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  유지 (Electron + React):                                       │
│  ├─ UI Layer (React)                                           │
│  ├─ Application Layer (Electron Main)                          │
│  └─ 대부분의 Services                                           │
│                                                                 │
│  전환 (Python → C++ Native Module):                             │
│  └─ motion_generator.py → motion_native.node                   │
│     ├─ 이미지 처리 (PIL → OpenCV)                              │
│     ├─ 비디오 인코딩 (MoviePy → FFmpeg C API)                  │
│     └─ Ken Burns 효과 생성                                      │
│                                                                 │
│  아키텍처:                                                       │
│  ┌─────────────┐    ┌─────────────┐    ┌─────────────┐        │
│  │   React     │───▶│  Electron   │───▶│ C++ Native  │        │
│  │    (UI)     │    │   (IPC)     │    │   Module    │        │
│  └─────────────┘    └─────────────┘    └──────┬──────┘        │
│                                               │                │
│                                               ▼                │
│                                        ┌─────────────┐        │
│                                        │   FFmpeg    │        │
│                                        │  (libav*)   │        │
│                                        └─────────────┘        │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 3.2 Node.js Native Module 구현 방법

#### 3.2.1 N-API (Node-API) 사용

```cpp
// motion_native.cpp - N-API 기반 네이티브 모듈

#include <napi.h>
#include <opencv2/opencv.hpp>

extern "C" {
#include <libavformat/avformat.h>
#include <libavcodec/avcodec.h>
#include <libswscale/swscale.h>
}

class MotionGenerator : public Napi::ObjectWrap<MotionGenerator> {
public:
    static Napi::Object Init(Napi::Env env, Napi::Object exports) {
        Napi::Function func = DefineClass(env, "MotionGenerator", {
            InstanceMethod("createMotionClip", &MotionGenerator::CreateMotionClip),
            InstanceMethod("createBatchVideo", &MotionGenerator::CreateBatchVideo),
        });

        exports.Set("MotionGenerator", func);
        return exports;
    }

    MotionGenerator(const Napi::CallbackInfo& info)
        : Napi::ObjectWrap<MotionGenerator>(info) {}

private:
    // Ken Burns 효과 적용
    cv::Mat applyKenBurnsEffect(
        const cv::Mat& image,
        double progress,
        double startZoom,
        double endZoom,
        double startPanX,
        double endPanX
    ) {
        // 현재 줌/팬 계산
        double zoom = startZoom + (endZoom - startZoom) * progress;
        double panX = startPanX + (endPanX - startPanX) * progress;

        int imgW = image.cols;
        int imgH = image.rows;

        // 크롭 영역 계산
        int cropW = static_cast<int>(imgW / zoom);
        int cropH = static_cast<int>(imgH / zoom);
        int cropX = static_cast<int>((imgW - cropW) * panX);
        int cropY = static_cast<int>((imgH - cropH) * 0.5);

        // 크롭 및 리사이즈 (OpenCV - GPU 가속 가능)
        cv::Rect roi(cropX, cropY, cropW, cropH);
        cv::Mat cropped = image(roi);

        cv::Mat resized;
        cv::resize(cropped, resized, cv::Size(1920, 1080), 0, 0, cv::INTER_LANCZOS4);

        return resized;
    }

    // 모션 클립 생성
    Napi::Value CreateMotionClip(const Napi::CallbackInfo& info) {
        Napi::Env env = info.Env();

        // 파라미터 파싱
        std::string imagePath = info[0].As<Napi::String>().Utf8Value();
        std::string outputPath = info[1].As<Napi::String>().Utf8Value();
        double duration = info[2].As<Napi::Number>().DoubleValue();
        std::string motionType = info[3].As<Napi::String>().Utf8Value();

        // 이미지 로드
        cv::Mat image = cv::imread(imagePath);
        if (image.empty()) {
            Napi::Error::New(env, "Failed to load image").ThrowAsJavaScriptException();
            return env.Undefined();
        }

        // FFmpeg 인코더 초기화
        // ... (libavcodec 사용)

        // 프레임 생성 및 인코딩
        int fps = 30;
        int totalFrames = static_cast<int>(duration * fps);

        for (int i = 0; i < totalFrames; i++) {
            double progress = static_cast<double>(i) / totalFrames;
            cv::Mat frame = applyKenBurnsEffect(image, progress, 1.0, 1.15, 0.5, 0.5);
            // FFmpeg로 프레임 인코딩...
        }

        return Napi::String::New(env, outputPath);
    }

    Napi::Value CreateBatchVideo(const Napi::CallbackInfo& info) {
        // 여러 씬 처리...
        return info.Env().Undefined();
    }
};

// 모듈 초기화
Napi::Object Init(Napi::Env env, Napi::Object exports) {
    return MotionGenerator::Init(env, exports);
}

NODE_API_MODULE(motion_native, Init)
```

#### 3.2.2 binding.gyp (빌드 설정)

```python
{
    "targets": [{
        "target_name": "motion_native",
        "sources": ["src/motion_native.cpp"],
        "include_dirs": [
            "<!@(node -p \"require('node-addon-api').include\")",
            "/path/to/opencv/include",
            "/path/to/ffmpeg/include"
        ],
        "libraries": [
            "-lopencv_core",
            "-lopencv_imgproc",
            "-lopencv_imgcodecs",
            "-lavformat",
            "-lavcodec",
            "-lavutil",
            "-lswscale"
        ],
        "cflags!": ["-fno-exceptions"],
        "cflags_cc!": ["-fno-exceptions"],
        "defines": ["NAPI_DISABLE_CPP_EXCEPTIONS"]
    }]
}
```

#### 3.2.3 TypeScript에서 사용

```typescript
// electron/services/MotionNativeService.ts
import { MotionGenerator } from '../../build/Release/motion_native.node';

class MotionNativeService {
    private generator: MotionGenerator;

    constructor() {
        this.generator = new MotionGenerator();
    }

    async createMotionClip(
        imagePath: string,
        outputPath: string,
        duration: number,
        motionType: string
    ): Promise<string> {
        // 네이티브 C++ 코드 직접 호출 (Python 프로세스 없음!)
        return this.generator.createMotionClip(imagePath, outputPath, duration, motionType);
    }
}
```

### 3.3 부분 전환의 장단점

**장점**:
- Python 오버헤드 완전 제거
- 네이티브 성능 (5-8배 향상)
- OpenCV GPU 가속 활용 가능
- 기존 UI/Electron 코드 유지

**단점**:
- C++ 빌드 환경 설정 복잡
- 플랫폼별 빌드 필요 (Windows/macOS/Linux)
- FFmpeg/OpenCV 라이브러리 번들링 필요
- 디버깅 어려움
- 메모리 안전성 직접 관리

### 3.4 부분 전환 개발 일정

```
┌─────────────────────────────────────────────────────────────────┐
│                 부분 C++ 전환 개발 일정                           │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  Week 1: 환경 설정 및 기반 작업                                  │
│  ├─ Day 1-2: 빌드 환경 설정 (node-gyp, CMake)                   │
│  ├─ Day 3-4: OpenCV, FFmpeg 라이브러리 통합                     │
│  └─ Day 5: N-API 기본 모듈 구조 작성                            │
│                                                                 │
│  Week 2: 핵심 기능 구현                                          │
│  ├─ Day 1-2: Ken Burns 효과 구현 (OpenCV)                       │
│  ├─ Day 3-4: FFmpeg 인코딩 파이프라인 구현                      │
│  └─ Day 5: 자막 오버레이 구현                                    │
│                                                                 │
│  Week 3: 통합 및 테스트                                          │
│  ├─ Day 1-2: TypeScript 인터페이스 작성                         │
│  ├─ Day 3: 기존 PythonService 대체                              │
│  └─ Day 4-5: 테스트 및 버그 수정                                │
│                                                                 │
│  Week 4: 배포 준비                                               │
│  ├─ Day 1-2: 플랫폼별 빌드 (Windows, macOS)                     │
│  ├─ Day 3: electron-builder 설정                                │
│  └─ Day 4-5: 최종 테스트 및 문서화                              │
│                                                                 │
│  총 예상 기간: 3-4주                                             │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## 4. 대안 기술 분석

### 4.1 Rust 네이티브 모듈 (권장 대안)

```
┌─────────────────────────────────────────────────────────────────┐
│                    Rust 네이티브 모듈 옵션                        │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  장점:                                                          │
│  ├─ 메모리 안전성 보장 (no segfault)                            │
│  ├─ C++ 수준 성능                                               │
│  ├─ 현대적 패키지 관리 (Cargo)                                  │
│  ├─ 크로스 컴파일 용이                                          │
│  └─ napi-rs로 Node.js 바인딩 쉬움                               │
│                                                                 │
│  단점:                                                          │
│  ├─ Rust 학습 곡선                                              │
│  └─ FFmpeg 바인딩 (ffmpeg-next) 문서 부족                       │
│                                                                 │
│  추천 라이브러리:                                                │
│  ├─ napi-rs: Node.js 네이티브 모듈 생성                         │
│  ├─ image-rs: 이미지 처리                                       │
│  └─ ffmpeg-next: FFmpeg Rust 바인딩                             │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

**Rust 예시 코드**:
```rust
// src/lib.rs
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
    let img = image::open(&image_path)
        .map_err(|e| napi::Error::from_reason(format!("Failed to load image: {}", e)))?;

    // Ken Burns 효과 적용 및 인코딩
    // ...

    Ok(output_path)
}
```

### 4.2 순수 FFmpeg 전환 (최고 권장)

```
┌─────────────────────────────────────────────────────────────────┐
│                순수 FFmpeg 전환 (Python 제거)                     │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  현재: React → Electron → Python → MoviePy → FFmpeg             │
│                              ↑                                  │
│                           병목 80%                              │
│                                                                 │
│  개선: React → Electron → FFmpeg (직접 호출)                    │
│                                                                 │
│  장점:                                                          │
│  ├─ C/C++ 개발 불필요                                           │
│  ├─ 기존 fluent-ffmpeg 활용                                     │
│  ├─ 개발 기간 최소 (1-2주)                                      │
│  ├─ 유지보수 용이                                               │
│  └─ 성능 4-5배 향상                                             │
│                                                                 │
│  단점:                                                          │
│  ├─ zoompan 정수 픽셀 한계 (미세 떨림)                          │
│  └─ 복잡한 효과 구현 어려움                                     │
│                                                                 │
│  해결책:                                                         │
│  ├─ 고DPI 이미지 사용 (4K 입력 → FHD 출력)                      │
│  └─ 커스텀 FFmpeg 빌드 (NVENC/QSV 포함)                         │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 4.3 WebAssembly (WASM) 옵션

```
┌─────────────────────────────────────────────────────────────────┐
│                    WebAssembly 옵션 분석                          │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  FFmpeg.wasm:                                                   │
│  ├─ 브라우저에서 FFmpeg 실행                                    │
│  ├─ Electron에서도 사용 가능                                    │
│  └─ GPU 가속 미지원 (치명적 단점)                               │
│                                                                 │
│  성능 비교:                                                      │
│  ├─ Native FFmpeg: 100%                                         │
│  ├─ WASM FFmpeg: 30-50%                                         │
│  └─ Python/MoviePy: 10-20%                                      │
│                                                                 │
│  결론: WASM은 현재 대안으로 부적합                               │
│  이유: GPU 가속 불가, 네이티브 대비 느림                         │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## 5. 전환 전략 비교 매트릭스

### 5.1 종합 비교

| 기준 | 전체 C++ | 부분 C++ | Rust 모듈 | 순수 FFmpeg |
|------|---------|---------|----------|------------|
| **개발 기간** | 6-12개월 | 3-4주 | 2-3주 | 1-2주 |
| **성능 향상** | 10x | 5-8x | 5-8x | 4-5x |
| **복잡도** | 매우 높음 | 높음 | 중간 | 낮음 |
| **유지보수** | 어려움 | 어려움 | 중간 | 쉬움 |
| **크로스플랫폼** | 수동 처리 | prebuild 필요 | prebuild 필요 | 자동 |
| **UI 영향** | 전체 재작성 | 없음 | 없음 | 없음 |
| **리스크** | 매우 높음 | 높음 | 중간 | 낮음 |
| **ROI** | 낮음 | 중간 | 높음 | 매우 높음 |

### 5.2 권장 전략

```
┌─────────────────────────────────────────────────────────────────┐
│                      권장 전환 전략                               │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  [1순위] 순수 FFmpeg 전환 ⭐⭐⭐                                  │
│  ├─ 개발 기간: 1-2주                                            │
│  ├─ Python 완전 제거                                            │
│  ├─ C/C++ 개발 불필요                                           │
│  └─ ROI 최고                                                    │
│                                                                 │
│  [2순위] Rust 네이티브 모듈 ⭐⭐                                  │
│  ├─ 순수 FFmpeg로 해결 안 되는 경우                             │
│  ├─ 복잡한 이미지 효과 필요 시                                  │
│  └─ 메모리 안전성 + 고성능                                      │
│                                                                 │
│  [3순위] C++ 네이티브 모듈 ⭐                                    │
│  ├─ 팀에 C++ 전문가 있는 경우                                   │
│  ├─ OpenCV 필수인 경우                                          │
│  └─ 빌드/배포 복잡도 감수 가능 시                               │
│                                                                 │
│  [비권장] 전체 C++ 전환 ❌                                       │
│  ├─ ROI 낮음                                                    │
│  ├─ 리스크 높음                                                 │
│  └─ 개발 기간 과다                                              │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## 6. 결론 및 권장사항

### 6.1 최종 결론

```
질문: "C/C++로 전환이 가능한가?"

답변: 기술적으로 가능하지만, 비용 대비 효과가 낮습니다.

┌─────────────────────────────────────────────────────────────────┐
│                      핵심 분석 결과                               │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  1. 현재 성능 병목의 80-90%는 Python/MoviePy                    │
│  2. Electron/React 오버헤드는 5-15%에 불과                       │
│  3. Python만 제거해도 대부분의 성능 문제 해결                    │
│  4. C/C++ 전체 전환은 과도한 투자                                │
│                                                                 │
│  권장 전략:                                                       │
│  → Python 제거 + 순수 FFmpeg 전환 (1-2주)                        │
│  → 그래도 부족하면 Rust 네이티브 모듈 검토 (2-3주)               │
│  → C++ 전체 전환은 하지 않음                                     │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 6.2 단계별 실행 계획

| 단계 | 작업 | 기간 | 예상 효과 |
|------|------|------|----------|
| **Phase 1** | 순수 FFmpeg 전환 | 1-2주 | 4-5배 향상 |
| **Phase 2** | 커스텀 FFmpeg 빌드 (NVENC) | 1주 | GPU 활용 90% |
| **Phase 3** | (선택) Rust 모듈 | 2-3주 | 추가 20% 향상 |

### 6.3 투자 대비 효과 요약

```
┌─────────────────────────────────────────────────────────────────┐
│                    ROI 분석 요약                                  │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  순수 FFmpeg 전환:                                               │
│  ├─ 투자: 1-2주 개발                                            │
│  ├─ 효과: 4-5배 성능 향상                                       │
│  └─ ROI: ⭐⭐⭐⭐⭐ (최고)                                        │
│                                                                 │
│  C++ 부분 전환:                                                  │
│  ├─ 투자: 3-4주 개발 + 지속적 유지보수                          │
│  ├─ 효과: 5-8배 성능 향상                                       │
│  └─ ROI: ⭐⭐⭐ (중간)                                            │
│                                                                 │
│  C++ 전체 전환:                                                  │
│  ├─ 투자: 6-12개월 개발 + 팀 재교육                             │
│  ├─ 효과: 10배 성능 향상                                        │
│  └─ ROI: ⭐ (낮음)                                               │
│                                                                 │
│  결론: 순수 FFmpeg 전환이 가장 효율적                            │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## 부록 A: C++ 전환 시 필요한 라이브러리

| 라이브러리 | 용도 | 라이선스 |
|-----------|------|---------|
| OpenCV | 이미지 처리, GPU 가속 | Apache 2.0 |
| FFmpeg (libav*) | 비디오 인코딩 | LGPL/GPL |
| node-addon-api | N-API C++ 래퍼 | MIT |
| prebuildify | 네이티브 모듈 배포 | MIT |
| Qt (선택) | GUI 프레임워크 | LGPL/Commercial |

## 부록 B: 관련 문서

- [ENCODING_PERFORMANCE_ANALYSIS.md](./ENCODING_PERFORMANCE_ANALYSIS.md) - 인코딩 성능 분석
- [SCENE_ANIMATION_SMOOTHNESS_ANALYSIS.md](./SCENE_ANIMATION_SMOOTHNESS_ANALYSIS.md) - 애니메이션 품질 분석

---

*문서 작성일: 2026-01-13*
*버전: 1.0*
