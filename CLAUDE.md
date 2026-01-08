# Ganasu Studio Desktop - Claude Code 컨텍스트

## 프로젝트 요약
**Electron 기반 AI 영상 생성 데스크톱 앱** - 웹 버전(yt-studio-lite)의 메모리 한계를 극복하기 위해 네이티브 FFmpeg 사용

> **상태**: ✅ v1.0.0 배포 준비 완료 (2026-01-07)

## 기술 스택
- **Frontend**: React 19 + TypeScript + Vite
- **Desktop**: Electron 28
- **Video**: fluent-ffmpeg + @ffmpeg-installer/ffmpeg
- **API**: @google/genai (Gemini 이미지 생성), ElevenLabs (TTS)
- **Storage**: electron-store (설정), File System (프로젝트)

## 프로젝트 구조
```
electron/           # Main Process
├── main.ts         # 앱 진입점, 창 관리
├── preload.ts      # IPC Bridge (window.electronAPI)
├── services/       # FFmpegService, ProjectService, QueueService
└── ipc/            # API/File/FFmpeg 핸들러

src/                # Renderer Process (React)
├── main.tsx        # React 진입점
├── App.tsx         # 메인 컴포넌트
├── index.css       # 전역 스타일
└── components/     # SceneList, SceneEditor, SubtitleEditor, ProjectManager

resources/          # 앱 아이콘 (SVG, PNG, ICO)
scripts/            # generate-icons.js
release/            # 빌드 출력 (설치 파일)
```

## 현재 상태
- ✅ Electron 기본 구조 완성
- ✅ 모든 서비스 및 IPC 핸들러 구현
- ✅ UI 컴포넌트 구현 완료
- ✅ 앱 아이콘 생성 완료
- ✅ Windows 설치 파일 빌드 완료

## 핵심 API 패턴
```typescript
// React에서 Electron API 호출
const result = await window.electronAPI.generateImage(prompt, { style });
const path = await window.electronAPI.saveImageToProject(projectId, sceneId, imageData);
const output = await window.electronAPI.encodeVideo(options);
```

## 명령어
```bash
npm run dev        # 개발 서버 실행
npm run build      # 프로덕션 빌드
npm run build:win  # Windows 설치 파일 생성
```

## 상세 문서
- **PROJECT_STATUS.md**: 전체 프로젝트 현황, 파일별 상세 설명, 릴리즈 노트
- **원본 설계**: E:/workspace/prod/yt-studio-lite/md/ARCHITECTURE_DESIGN.md
