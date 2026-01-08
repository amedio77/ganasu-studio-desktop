# 다음 단계 가이드

## 즉시 해야 할 작업

### 1단계: 개발 서버 실행 테스트
```bash
npm run dev
```
- Vite 개발 서버가 http://localhost:5173 에서 시작
- Electron 창이 자동으로 열림
- DevTools가 자동으로 열림 (개발 모드)

**예상 결과**:
- API 키 설정 화면이 표시됨
- Gemini/ElevenLabs API 키 입력 폼

**문제 발생 시**:
- 콘솔 에러 확인
- `npm install` 다시 실행
- node_modules 삭제 후 재설치

---

### 2단계: 기존 UI 이식

#### 2.1 필요한 컴포넌트 (yt-studio-lite에서 참고)
```
E:/workspace/prod/yt-studio-lite/App.tsx
```

#### 2.2 생성해야 할 컴포넌트
```
src/
├── components/
│   ├── Header.tsx           # 앱 헤더
│   ├── Sidebar.tsx          # 씬 목록 사이드바
│   ├── SceneEditor.tsx      # 씬 편집 패널
│   ├── ImageGenerator.tsx   # 이미지 생성 UI
│   ├── TTSGenerator.tsx     # TTS 생성 UI
│   ├── VideoExporter.tsx    # 비디오 내보내기 UI
│   ├── ProjectManager.tsx   # 프로젝트 관리 UI
│   └── Settings.tsx         # 설정 패널
├── hooks/
│   ├── useProject.ts        # 프로젝트 상태 관리
│   ├── useProgress.ts       # 진행률 이벤트 리스너
│   └── useElectronAPI.ts    # Electron API 래퍼
└── types/
    └── index.ts             # 타입 정의
```

#### 2.3 이식 시 변경 사항

**API 호출 패턴 변경**
```typescript
// 웹 버전
import { generateImage } from './services/geminiService';
const image = await generateImage(prompt, style);

// Electron 버전
const result = await window.electronAPI.generateImage(prompt, { style });
if (result.success) {
  // 이미지를 프로젝트에 저장
  const imagePath = await window.electronAPI.saveImageToProject(
    projectId, sceneId, result.imageData!
  );
}
```

**상태 관리 변경**
```typescript
// 웹 버전 - 메모리에 이미지 저장
const [images, setImages] = useState<string[]>([]);

// Electron 버전 - 파일 경로만 저장
const [scenes, setScenes] = useState<Scene[]>([]);
// 이미지는 scene.imagePath에 파일 경로로 저장
```

**비디오 내보내기 변경**
```typescript
// Electron 버전
const handleExport = async () => {
  // 저장 위치 선택
  const { canceled, filePath } = await window.electronAPI.showSaveDialog({
    title: '비디오 저장',
    defaultPath: `${project.name}.mp4`,
    filters: [{ name: 'MP4 Video', extensions: ['mp4'] }]
  });

  if (canceled || !filePath) return;

  // 인코딩 시작
  await window.electronAPI.encodeVideo({
    projectId: project.id,
    sceneIds: scenes.map(s => s.id),
    outputPath: filePath,
    enableSubtitle: true,
    resolution: { width: 1920, height: 1080 },
    fps: 30,
    bitrate: '8M',
    codec: 'h264'
  });
};
```

---

### 3단계: 진행률 이벤트 연결

```typescript
// hooks/useProgress.ts
import { useEffect, useState } from 'react';

interface ProgressInfo {
  type: 'image' | 'audio' | 'encode';
  current: number;
  total: number;
  percent: number;
  stage: string;
  fps?: number;
}

export function useProgress() {
  const [progress, setProgress] = useState<ProgressInfo | null>(null);

  useEffect(() => {
    if (!window.electronAPI) return;

    const unsubscribe = window.electronAPI.onProgress((info) => {
      setProgress(info);
    });

    return () => unsubscribe();
  }, []);

  return progress;
}
```

---

### 4단계: 프로젝트 관리 구현

```typescript
// hooks/useProject.ts
export function useProject() {
  const [project, setProject] = useState<Project | null>(null);
  const [recentProjects, setRecentProjects] = useState<ProjectSummary[]>([]);

  const createProject = async (name: string) => {
    const newProject = await window.electronAPI.createProject(name);
    setProject(newProject);
    return newProject;
  };

  const saveProject = async () => {
    if (!project) return false;
    return await window.electronAPI.saveProject(project);
  };

  const loadProject = async (projectId: string) => {
    const loaded = await window.electronAPI.loadProject(projectId);
    if (loaded) setProject(loaded);
    return loaded;
  };

  const loadRecentProjects = async () => {
    const projects = await window.electronAPI.getRecentProjects();
    setRecentProjects(projects);
  };

  return {
    project,
    setProject,
    recentProjects,
    createProject,
    saveProject,
    loadProject,
    loadRecentProjects
  };
}
```

---

## 테스트 체크리스트

### 기본 기능
- [ ] 앱 시작 및 윈도우 표시
- [ ] API 키 설정 및 저장
- [ ] 설정 로드 (앱 재시작 후)

### 프로젝트 관리
- [ ] 새 프로젝트 생성
- [ ] 프로젝트 저장
- [ ] 프로젝트 불러오기
- [ ] 최근 프로젝트 목록

### 이미지 생성
- [ ] Gemini API 호출
- [ ] 이미지 프로젝트에 저장
- [ ] 이미지 미리보기

### TTS 생성
- [ ] ElevenLabs API 호출
- [ ] 오디오 프로젝트에 저장
- [ ] 오디오 재생

### 비디오 내보내기
- [ ] 저장 위치 선택
- [ ] 인코딩 진행률 표시
- [ ] 최종 파일 생성

---

## 문제 해결

### TypeScript 에러
```bash
npx tsc --noEmit
```

### Electron 창이 안 열릴 때
```bash
# 프로세스 강제 종료 후 재시작
taskkill /f /im electron.exe
npm run dev
```

### FFmpeg 관련 에러
```typescript
// ffmpeg 경로 확인
const ffmpegInstaller = require('@ffmpeg-installer/ffmpeg');
console.log('FFmpeg path:', ffmpegInstaller.path);
```
