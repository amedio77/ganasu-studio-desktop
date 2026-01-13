# Ganasu Studio Desktop

AI 기반 영상 생성 데스크톱 애플리케이션

## 소개

Ganasu Studio는 스크립트를 입력하면 AI가 자동으로 이미지를 생성하고, TTS 음성을 합성하여 영상으로 만들어주는 도구입니다.

### 주요 기능

- **AI 이미지 생성**: Google Gemini API를 사용하여 장면별 이미지 자동 생성
- **TTS 음성 합성**: ElevenLabs API를 사용한 자연스러운 나레이션
- **영상 인코딩**: FFmpeg 기반 고품질 MP4 영상 생성
- **모션 효과**: Ken Burns 효과로 정적 이미지에 생동감 부여
- **자막 지원**: 자동 자막 생성 및 스타일 커스터마이징
- **대용량 지원**: 500개 이상의 씬 처리 가능

## 기술 스택

- **Frontend**: React 19 + TypeScript + Vite
- **Desktop**: Electron 28
- **Video**: fluent-ffmpeg + @ffmpeg-installer/ffmpeg
- **AI**: Google Gemini (이미지), ElevenLabs (TTS)

## 개발 환경 설정

### 필수 요구 사항

- Node.js 20+
- npm 또는 yarn

### 설치

```bash
# 저장소 클론
git clone https://github.com/amedio77/ganasu-studio-desktop.git
cd ganasu-studio-desktop

# 의존성 설치
npm install
```

### 환경 변수 설정 (개발용)

`.env.local` 파일을 프로젝트 루트에 생성:

```env
VITE_GEMINI_API_KEY=your_gemini_api_key
VITE_ELEVENLABS_API_KEY=your_elevenlabs_api_key
VITE_ELEVENLABS_VOICE_ID=your_voice_id
```

> 배포 버전에서는 앱 내 설정에서 API 키를 입력합니다.

### 개발 서버 실행

```bash
npm run dev
```

개발 서버가 `http://localhost:5173`에서 실행되고, Electron 앱이 자동으로 시작됩니다.

## 빌드

### Windows 설치 파일 빌드

```bash
npm run build:win
```

빌드 결과물은 `release/` 폴더에 생성됩니다:
- `Ganasu Studio Setup x.x.x.exe` - NSIS 설치 파일

### macOS 빌드 (macOS에서만)

```bash
npm run build:mac
```

### Linux 빌드

```bash
npm run build:linux
```

## 프로젝트 구조

```
electron/           # Main Process
├── main.ts         # 앱 진입점, 창 관리
├── preload.ts      # IPC Bridge (window.electronAPI)
├── services/       # FFmpegService, ProjectService 등
└── ipc/            # API/File/FFmpeg 핸들러

src/                # Renderer Process (React)
├── main.tsx        # React 진입점
├── App.tsx         # 메인 컴포넌트
└── components/     # UI 컴포넌트

resources/          # 앱 아이콘
release/            # 빌드 출력
```

## 자동 업데이트

GitHub Releases를 통해 자동 업데이트가 지원됩니다.
버전 태그(`v*`)를 push하면 GitHub Actions가 자동으로 빌드하고 릴리즈합니다.

```bash
# 버전 업데이트 및 릴리즈
npm version patch  # 또는 minor, major
git push --tags
```

## 라이선스

MIT License

## 문의

- GitHub Issues: https://github.com/amedio77/ganasu-studio-desktop/issues
