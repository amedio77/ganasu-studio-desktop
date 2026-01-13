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

# 또는 Windows에서 스크립트 사용
scripts\dev.bat
```

개발 서버가 `http://localhost:5173`에서 실행되고, Electron 앱이 자동으로 시작됩니다.

## 빌드

### 빠른 실행 (Windows)

```bash
# 빌드된 앱 바로 실행 (없으면 자동 빌드)
RUN.bat

# 또는 빌드 후 실행
scripts\quick-build-run.bat
```

### Windows 설치 파일 빌드

```bash
npm run build:win

# 또는 스크립트 사용 (의존성 설치 + 타입체크 + 빌드)
scripts\build-release.bat
```

빌드 결과물은 `release/` 폴더에 생성됩니다:
- `Ganasu Studio Setup x.x.x.exe` - NSIS 설치 파일
- `win-unpacked/Ganasu Studio.exe` - 포터블 실행 파일

### macOS 빌드 (macOS에서만)

```bash
npm run build:mac
```

### Linux 빌드

```bash
npm run build:linux
```

## 릴리즈 (GitHub 배포)

### 사전 준비

1. **GitHub CLI 설치**: https://cli.github.com/
2. **GitHub 로그인**:
   ```bash
   gh auth login
   ```

### 릴리즈 스크립트 실행

```bash
scripts\release.bat
```

스크립트가 자동으로:
1. 버전 선택 (patch/minor/major)
2. package.json 버전 업데이트
3. 빌드 실행
4. GitHub Release 생성 및 설치 파일 업로드
5. (선택) Git 커밋 & 푸시

### 수동 릴리즈

```bash
# 1. 버전 업데이트
npm version patch  # 또는 minor, major

# 2. 빌드
npm run build:win

# 3. GitHub Release 생성
gh release create v1.2.0 "release/Ganasu Studio Setup 1.2.0.exe" --title "v1.2.0" --notes "릴리즈 노트"

# 4. 커밋 & 푸시
git push origin main --tags
```

### 빌드 스크립트 목록

| 스크립트 | 설명 |
|---------|------|
| `RUN.bat` | 빌드된 앱 바로 실행 |
| `scripts\dev.bat` | 개발 모드 실행 |
| `scripts\build-release.bat` | 로컬 빌드 (설치+타입체크+빌드) |
| `scripts\run-release.bat` | 빌드된 앱 실행 |
| `scripts\quick-build-run.bat` | 빌드 후 바로 실행 |
| `scripts\release.bat` | GitHub 릴리즈 자동화 |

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

- 새 버전이 릴리즈되면 앱 실행 시 업데이트 알림이 표시됩니다
- `scripts\release.bat`로 릴리즈하면 사용자들에게 자동으로 업데이트가 배포됩니다

## 라이선스

MIT License

## 문의

- GitHub Issues: https://github.com/amedio77/ganasu-studio-desktop/issues
