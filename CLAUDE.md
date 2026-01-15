# Ganasu Studio Desktop - Claude Code 컨텍스트

## 🚨 필수 작업 지침 (절대 위반 금지)

1. **추측 금지**: 문제의 원인을 추측하지 마라. 반드시 Grep/Read로 코드를 직접 검색하고 확인한 후에 답변하라.
2. **우회 금지**: 문제를 필터링이나 우회로 해결하려 하지 마라. 근본 원인을 찾아서 직접 수정하라.
3. **검색 우선**: 버그나 문제가 보고되면, 먼저 관련 키워드로 전체 코드베이스를 검색(Grep)하여 하드코딩된 값이나 잘못된 기본값을 찾아라.
4. **확인 후 답변**: 코드를 직접 읽고 확인한 후에만 원인을 설명하라. "~일 수 있습니다", "~일 것입니다" 같은 추측성 답변 금지.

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

---

## 📝 문서 생성 지침

### 파일명 규칙
```
md/YYYYMMDD_HHMM_한글제목.md
예: md/20260114_1430_프로젝트_코드_분석.md
```

**제목 작성 규칙**:
- 한글 사용 필수
- 띄어쓰기는 언더스코어(_)로 대체
- 영문 약어는 허용 (API, FFmpeg 등)

### 필수 헤더 형식
```markdown
# 제목

**작성일**: YYYY-MM-DD
**작성자**: Claude Agent
**상태**: ✅/📋/⚠️ 상태 설명
**버전**: X.X

---
```

### 섹션 구조
- `## 1. 대제목` (숫자 번호 필수)
- `### 1.1 소제목`
- `#### 1.1.1 세부 제목`

### 필수 요소
- 코드 블록 (언어 명시: ```python, ```typescript)
- 표 (| 항목 | 값 | 설명 |)
- ASCII 다이어그램 (박스 그림)
- 체크리스트 (- [ ], - [x])
- 관련 문서 링크

### 마무리 형식
```markdown
---

**문서 끝**

*작성일: YYYY-MM-DD*
*버전: X.X*
```

### 저장 위치
- 분석/설계 문서: `md/` 폴더
- 릴리즈/버그 문서: `docs/` 폴더
