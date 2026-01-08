# Ganasu Studio Desktop - 프로젝트 현황 문서

> **작성일**: 2026-01-06
> **최종 업데이트**: 2026-01-07
> **상태**: ✅ **v1.1.0 배포 준비 완료** (크로스 플랫폼 + 자동 업데이트 + 다국어 지원)
> **목적**: 새 세션에서 컨텍스트 없이 바로 작업을 계속할 수 있도록 모든 정보 기록

---

## 1. 프로젝트 개요

### 1.1 배경
- **원본 프로젝트**: `yt-studio-lite` (웹 기반 AI 영상 생성기)
- **문제점**: 브라우저 메모리 한계 (500장 이미지 = ~2.55GB, 브라우저 한계 초과)
- **해결책**: Electron 데스크톱 앱으로 전환하여 네이티브 FFmpeg 사용

### 1.2 목표
- 500+ 이미지 처리 가능한 대용량 영상 생성
- 파일 시스템 기반 처리로 메모리 제한 해결
- 기존 React 코드 90% 재사용
- 네이티브 FFmpeg으로 고성능 인코딩

### 1.3 기술 스택
```
Frontend: React 19 + TypeScript + Vite
Desktop:  Electron 28
Video:    fluent-ffmpeg + @ffmpeg-installer/ffmpeg
API:      @google/genai (Gemini), ElevenLabs REST API
Storage:  electron-store (설정), File System (프로젝트)
```

---

## 2. 현재 진행 상황

### 2.1 완료된 작업 ✅

| 작업 | 파일 | 상태 |
|------|------|------|
| 프로젝트 초기화 | package.json, tsconfig.json | ✅ 완료 |
| Vite + Electron 통합 | vite.config.ts | ✅ 완료 |
| Electron Main Process | electron/main.ts | ✅ 완료 |
| Preload Script (IPC) | electron/preload.ts | ✅ 완료 |
| FFmpeg 서비스 | electron/services/FFmpegService.ts | ✅ 완료 |
| 프로젝트 서비스 | electron/services/ProjectService.ts | ✅ 완료 |
| 큐 서비스 | electron/services/QueueService.ts | ✅ 완료 |
| API 핸들러 | electron/ipc/api-handlers.ts | ✅ 완료 |
| 파일 핸들러 | electron/ipc/file-handlers.ts | ✅ 완료 |
| FFmpeg 핸들러 | electron/ipc/ffmpeg-handlers.ts | ✅ 완료 |
| React 진입점 | src/main.tsx, src/App.tsx | ✅ 완료 |
| 기본 스타일 | src/index.css | ✅ 완료 |
| 의존성 설치 | npm install | ✅ 완료 |
| 개발 서버 테스트 | npm run dev | ✅ 완료 |
| UI 컴포넌트 이식 | src/components/* | ✅ 완료 |
| 씬 편집 UI | SceneEditor, SubtitleEditor | ✅ 완료 |
| 프로젝트 저장/로드 UI | ProjectManager | ✅ 완료 |
| 오디오 미리듣기 | SubtitleEditor 내 구현 | ✅ 완료 |
| 앱 아이콘 생성 | resources/icon.* | ✅ 완료 |
| 프로덕션 빌드 테스트 | npm run build | ✅ 완료 |
| Windows 설치 파일 생성 | electron-builder NSIS | ✅ 완료 |
| Linux 빌드 설정 | AppImage, deb, rpm | ✅ 완료 |
| macOS 빌드 설정 | DMG, zip (x64, arm64) | ✅ 완료 |
| 자동 업데이트 기능 | UpdateService, GitHub Releases | ✅ 완료 |
| 다국어 지원 (i18n) | 한국어/영어 | ✅ 완료 |

### 2.2 미완료 작업 ❌

**현재 미완료 작업 없음** - v1.1.0 배포 준비 완료!

### 2.3 향후 개선 사항 (선택적)

| 작업 | 우선순위 | 설명 |
|------|----------|------|
| 일본어/중국어 추가 | 🟢 낮음 | i18n 언어 확장 |
| 테마 커스터마이징 | 🟢 낮음 | 라이트/다크 테마 선택 |
| 단축키 지원 | 🟢 낮음 | 키보드 단축키 추가 |

---

## 3. 프로젝트 구조

```
ganasu-studio-desktop/
├── electron/                      # Electron (Main Process)
│   ├── main.ts                   # 앱 진입점, 창 관리, IPC 등록
│   ├── preload.ts                # Context Bridge (Renderer ↔ Main)
│   ├── services/
│   │   ├── FFmpegService.ts      # 네이티브 비디오 인코딩
│   │   ├── ProjectService.ts     # 프로젝트 CRUD, 파일 저장
│   │   ├── QueueService.ts       # 작업 큐, Rate Limit 관리
│   │   └── UpdateService.ts      # 자동 업데이트 (electron-updater)
│   └── ipc/
│       ├── api-handlers.ts       # Gemini/ElevenLabs API 호출
│       ├── file-handlers.ts      # 프로젝트/파일 작업
│       └── ffmpeg-handlers.ts    # 비디오 인코딩 작업
│
├── src/                          # React (Renderer Process)
│   ├── main.tsx                  # React 진입점
│   ├── App.tsx                   # 메인 앱 컴포넌트
│   ├── index.css                 # 전역 스타일
│   ├── vite-env.d.ts             # Vite 타입 선언
│   ├── i18n/                     # 다국어 지원
│   │   ├── index.ts              # i18next 설정
│   │   └── locales/              # 번역 파일
│   │       ├── en.json           # 영어
│   │       └── ko.json           # 한국어
│   └── components/               # UI 컴포넌트
│       ├── SceneList.tsx         # 씬 목록 사이드바
│       ├── SceneEditor.tsx       # 씬 편집기 (이미지, 프롬프트)
│       ├── SubtitleEditor.tsx    # 자막 편집기 (TTS 포함)
│       ├── ProjectManager.tsx    # 프로젝트 저장/로드
│       └── LanguageSelector.tsx  # 언어 선택
│
├── resources/                     # 앱 리소스
│   ├── icon.svg                  # 아이콘 소스 (512x512)
│   ├── icon.png                  # PNG 아이콘 (256x256)
│   ├── icon-512.png              # PNG 아이콘 (512x512)
│   ├── icon.ico                  # Windows ICO 아이콘
│   └── icon.icns                 # macOS ICNS 아이콘 (별도 생성 필요)
│
├── build/                         # 빌드 설정
│   └── entitlements.mac.plist    # macOS 권한 설정
│
├── scripts/                       # 빌드 스크립트
│   └── generate-icons.js         # SVG → PNG/ICO 변환
│
├── release/                       # 빌드 출력 (gitignore)
│   ├── Ganasu Studio Setup 1.0.0.exe  # Windows 설치 파일
│   ├── Ganasu-Studio-1.0.0.AppImage   # Linux AppImage
│   ├── ganasu-studio_1.0.0_amd64.deb  # Linux Debian
│   └── Ganasu Studio-1.0.0.dmg        # macOS DMG
│
├── index.html                    # HTML 템플릿
├── package.json                  # 의존성 및 스크립트
├── vite.config.ts                # Vite + Electron 플러그인 설정
├── tsconfig.json                 # TypeScript 설정
└── tsconfig.node.json            # Node.js 타입 설정
```

---

## 4. 핵심 파일 상세

### 4.1 electron/main.ts
```typescript
// 역할: Electron 앱 생명주기 관리, 메인 윈도우 생성, IPC 핸들러 등록

// 주요 기능:
// - BrowserWindow 생성 (1600x900, 최소 1200x700)
// - 개발모드: http://localhost:5173 로드
// - 프로덕션: file://dist/index.html 로드
// - 윈도우 상태 저장/복원 (electron-store)
// - 단일 인스턴스 락 (중복 실행 방지)

// 서비스 인스턴스:
const ffmpegService = new FFmpegService();
const projectService = new ProjectService();
const queueService = new QueueService();
```

### 4.2 electron/preload.ts
```typescript
// 역할: Renderer Process에 안전하게 Native API 노출

// 노출되는 API (window.electronAPI):
interface ElectronAPI {
  // 앱 정보
  getAppInfo(): Promise<AppInfo>;

  // 설정 저장/로드
  storeGet<T>(key: string, defaultValue?: T): Promise<T>;
  storeSet(key: string, value: any): Promise<boolean>;

  // 다이얼로그
  showSaveDialog(options): Promise<SaveDialogResult>;
  showOpenDialog(options): Promise<OpenDialogResult>;

  // API 호출
  generateImage(prompt, options): Promise<ImageGenResult>;
  generateTTS(text, voiceId, options?): Promise<TTSResult>;

  // 프로젝트 관리
  createProject(name): Promise<Project>;
  saveProject(project): Promise<boolean>;
  loadProject(projectId): Promise<Project>;
  getRecentProjects(): Promise<ProjectSummary[]>;
  deleteProject(projectId): Promise<boolean>;

  // 파일 작업
  saveImageToProject(projectId, sceneId, imageData): Promise<string>;
  saveAudioToProject(projectId, sceneId, subtitleId, audioData): Promise<string>;

  // 비디오 인코딩
  encodeVideo(options): Promise<string>;
  cancelEncode(): Promise<boolean>;

  // 이벤트 리스너
  onProgress(callback): () => void;
  onQueueUpdate(callback): () => void;
  onError(callback): () => void;
}
```

### 4.3 electron/services/FFmpegService.ts
```typescript
// 역할: fluent-ffmpeg를 사용한 네이티브 비디오 인코딩

// 핵심 메서드:
class FFmpegService {
  // 메인 인코딩 함수
  async encode(options: EncodeOptions): Promise<string> {
    // 1. 이미지 concat 파일 생성
    // 2. 이미지 → 무음 비디오 생성
    // 3. 오디오 세그먼트 믹싱
    // 4. 자막 번인 (선택)
    // 5. 최종 출력
  }

  // 인코딩 취소
  cancel(): void;
}

// 지원 기능:
// - H.264/H.265 코덱
// - ASS 자막 번인
// - 다중 오디오 트랙 믹싱
// - 진행률 이벤트 발행
```

### 4.4 electron/services/QueueService.ts
```typescript
// 역할: API 호출 Rate Limit 관리, 작업 큐, 재시도 로직

// Rate Limit 설정:
const rateLimiters = {
  gemini: {
    requestsPerMinute: 10,   // 무료 티어 기준
    requestsPerDay: 1500,
    concurrentLimit: 2
  },
  elevenlabs: {
    requestsPerMinute: 20,
    requestsPerDay: 10000,
    concurrentLimit: 3
  }
};

// 핵심 기능:
// - 우선순위 기반 작업 큐
// - 지수 백오프 재시도 (최대 3회)
// - Rate Limit 자동 대기
// - 작업 상태 추적 (pending/running/completed/failed)
```

### 4.5 electron/services/ProjectService.ts
```typescript
// 역할: 파일 시스템 기반 프로젝트 저장/로드

// 저장 경로: {userData}/projects/{projectId}/
// 구조:
// ├── project.json     # 프로젝트 메타데이터
// ├── images/          # 생성된 이미지
// ├── audio/           # TTS 오디오
// └── output/          # 최종 비디오

// 핵심 메서드:
createProject(name): Project
saveProject(project): boolean
loadProject(projectId): Project | null
deleteProject(projectId): boolean
getRecentProjects(): ProjectSummary[]
saveImage(projectId, sceneId, imageData): string  // 경로 반환
saveAudio(projectId, sceneId, subtitleId, audioData): string
```

---

## 5. 실행 방법

### 5.1 개발 모드
```bash
cd E:/workspace/prod/ganasu-studio-desktop
npm run dev
```

### 5.2 빌드
```bash
npm run build
```

### 5.3 패키징 (설치 파일 생성)
```bash
npm run build
# electron-builder가 dist/ 폴더에 설치 파일 생성
```

---

## 6. 기존 코드 이식 가이드

### 6.1 yt-studio-lite에서 가져올 파일

```
yt-studio-lite/                    →  ganasu-studio-desktop/src/
├── App.tsx (UI 로직)              →  components/Studio.tsx
├── services/
│   └── geminiService.ts          →  (Electron IPC로 대체됨)
└── 스타일 관련 코드               →  src/index.css에 병합
```

### 6.2 주요 변경 사항

**API 호출 변경 (Before → After)**
```typescript
// Before (웹 버전 - 직접 API 호출)
import { generateImage } from './services/geminiService';
const result = await generateImage(prompt, style);

// After (Electron 버전 - IPC 통해 호출)
const result = await window.electronAPI.generateImage(prompt, { style });
```

**파일 저장 변경**
```typescript
// Before (웹 버전 - 메모리에 저장)
setImages(prev => [...prev, imageData]);

// After (Electron 버전 - 파일 시스템에 저장)
const imagePath = await window.electronAPI.saveImageToProject(
  projectId, sceneId, imageData
);
```

**비디오 내보내기 변경**
```typescript
// Before (웹 버전 - WebCodecs + Worker)
const exporter = new VideoExporter();
await exporter.export(scenes);

// After (Electron 버전 - 네이티브 FFmpeg)
const outputPath = await window.electronAPI.encodeVideo({
  projectId,
  sceneIds: scenes.map(s => s.id),
  outputPath: selectedPath,
  enableSubtitle: true,
  resolution: { width: 1920, height: 1080 },
  fps: 30,
  bitrate: '8M',
  codec: 'h264'
});
```

### 6.3 이식 순서 권장

1. **기본 레이아웃**: 헤더, 사이드바, 메인 영역
2. **씬 관리**: 씬 목록, 씬 편집, 씬 추가/삭제
3. **이미지 생성**: 프롬프트 입력, 스타일 선택, 생성 버튼
4. **TTS 생성**: 자막 입력, 음성 선택, 생성 버튼
5. **비디오 내보내기**: 설정 UI, 진행률 표시, 완료 알림
6. **프로젝트 관리**: 저장, 불러오기, 최근 프로젝트

---

## 7. 타입 정의

### 7.1 프로젝트 타입
```typescript
interface Project {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  settings: ProjectSettings;
  scenes: Scene[];
}

interface ProjectSettings {
  style: string;
  voice: string;
  resolution: { width: number; height: number };
  fps: number;
  subtitlesPerScene: string;
  geminiApiKey?: string;
  elevenLabsApiKey?: string;
}

interface Scene {
  id: string;
  visualPrompt: string;
  imagePath?: string;        // 파일 시스템 경로
  subtitles: Subtitle[];
  motionType: string;
  transitionType: string;
  totalDuration: number;
  status: string;
  selected: boolean;
}

interface Subtitle {
  id: string;
  text: string;
  duration: number;
  audioPath?: string;        // 파일 시스템 경로
}
```

### 7.2 API 결과 타입
```typescript
interface ImageGenResult {
  success: boolean;
  imageData?: string;        // base64 data URL
  error?: string;
}

interface TTSResult {
  success: boolean;
  audioData?: ArrayBuffer;
  duration?: number;
  error?: string;
}
```

---

## 8. 알려진 이슈 및 주의사항

### 8.1 의존성 경고
```
⚠️ fluent-ffmpeg@2.1.3 - deprecated (기능은 정상 작동)
⚠️ glob@7.2.3 - deprecated (내부 의존성, 무시 가능)
```

### 8.2 CSP (Content Security Policy)
```html
<!-- index.html에 설정됨 -->
<meta http-equiv="Content-Security-Policy" content="
  default-src 'self';
  script-src 'self';
  style-src 'self' 'unsafe-inline';
  img-src 'self' data: blob:;
  media-src 'self' blob:;
  connect-src 'self'
    https://generativelanguage.googleapis.com
    https://api.elevenlabs.io;
">
```

### 8.3 개발 시 주의
- **IPC 호출은 비동기**: 모든 `window.electronAPI.*` 메서드는 Promise 반환
- **파일 경로는 상대 경로**: `imagePath`는 프로젝트 폴더 기준 상대 경로
- **Rate Limit 준수**: Gemini 무료 티어 10 RPM, ElevenLabs 20 RPM

---

## 9. 실행 및 배포

### 9.1 개발 모드 실행
```bash
cd E:/workspace/prod/ganasu-studio-desktop
npm run dev
```

### 9.2 프로덕션 빌드
```bash
npm run build
```

### 9.3 Windows 설치 파일 생성
```bash
npm run build:win
# 결과: release/Ganasu Studio Setup 1.0.0.exe
```

### 9.4 아이콘 재생성 (필요 시)
```bash
node scripts/generate-icons.js
```

### 9.5 앱 설치 및 실행
1. `release/Ganasu Studio Setup 1.0.0.exe` 실행
2. 설치 경로 선택 후 설치
3. 시작 메뉴 또는 바탕화면에서 "Ganasu Studio" 실행

---

## 10. 참고 자료

### 10.1 원본 아키텍처 설계 문서
- 위치: `E:/workspace/prod/yt-studio-lite/md/ARCHITECTURE_DESIGN.md`
- 내용: Web vs Electron vs Tauri 비교, 메모리 계산, 상세 설계

### 10.2 기존 웹 버전 코드
- 위치: `E:/workspace/prod/yt-studio-lite/`
- 주요 파일:
  - `App.tsx`: 메인 UI 로직
  - `services/geminiService.ts`: Gemini API 호출 (참고용)

---

## 11. v1.0.0 릴리즈 노트 (2026-01-07)

### 주요 기능
- **AI 이미지 생성**: Google Gemini API를 통한 씬 이미지 생성
- **TTS 음성 생성**: ElevenLabs API를 통한 자막 음성 생성
- **비디오 인코딩**: 네이티브 FFmpeg을 통한 고성능 영상 생성
- **프로젝트 관리**: 로컬 파일 시스템 기반 프로젝트 저장/로드
- **씬 편집**: 시각적 프롬프트, 자막, 모션, 전환 효과 편집
- **오디오 미리듣기**: 생성된 TTS 오디오 즉시 재생

### 시스템 요구사항
- **OS**: Windows 10/11 (64-bit)
- **메모리**: 4GB RAM 이상 권장
- **저장공간**: 500MB 이상 (앱 + 프로젝트)
- **인터넷**: API 호출을 위한 인터넷 연결 필요

### 알려진 제한사항
- macOS/Linux 빌드는 현재 미지원 (향후 추가 예정)
- Gemini 무료 티어: 분당 10회 요청 제한
- ElevenLabs 무료 티어: 월 10,000자 제한

### 배포 파일
- **파일명**: `Ganasu Studio Setup 1.0.0.exe`
- **위치**: `release/Ganasu Studio Setup 1.0.0.exe`
- **크기**: ~170MB (NSIS 인스톨러)

---

**문서 끝** - v1.0.0 배포 준비 완료!
