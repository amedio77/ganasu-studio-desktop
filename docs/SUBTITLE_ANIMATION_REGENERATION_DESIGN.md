# 자막 스타일 개선 + 애니메이션 + 단계별 재생성 설계 문서

> **작성일**: 2026-01-10
> **버전**: v1.0.0
> **상태**: 설계 완료 - 구현 대기

---

## 1. 요구사항 요약

### 1.1 사용자 요청
| # | 요구사항 | 우선순위 | 현재 상태 |
|---|----------|----------|----------|
| 1 | 자막 글씨가 너무 작음 | **Critical** | 45px (1080p 기준) |
| 2 | 자막 배경을 하얀색 테두리로 변경 | **High** | 검정 외곽선 |
| 3 | 고급스러운 기본 애니메이션 추가 | **High** | fade 150ms만 지원 |
| 4 | 단계별 재생성 기능 구현 | **High** | 배치 처리만 지원 |

### 1.2 참고 대상
- **웹 버전**: `E:\workspace\prod\yt-studio-lite`
- Canvas 기반 실시간 렌더링
- 다양한 애니메이션 효과 지원

---

## 2. 현재 구현 분석

### 2.1 자막 스타일 비교

| 항목 | 웹 버전 (Canvas) | 데스크톱 (ASS) | 목표 |
|------|-----------------|----------------|------|
| **폰트 크기** | 48-64px | 45px (height×0.042) | **60-72px** |
| **텍스트 색상** | #FFFFFF (흰색) | &H00FFFFFF (흰색) | 유지 |
| **외곽선 색상** | #000000 (검정) | &H00000000 (검정) | **#FFFFFF (흰색)** |
| **외곽선 두께** | 4-6px | 2-3px | **4-6px** |
| **그림자** | blur 10px | offset 2px | **blur 효과** |
| **배경 박스** | 없음/반투명 | 없음 | **흰색 테두리** |
| **애니메이션** | fade, slide, typing | fade 150ms | **다양한 효과** |

### 2.2 현재 ASS 스타일 (FFmpegService.ts:519-537)

```ass
Style: Default,Malgun Gothic,45,&H00FFFFFF,&H000000FF,&H00000000,&H80000000,
       -1,0,0,0,100,100,0.5,0,1,3,2,2,30,30,40,1
```

**문제점**:
1. 폰트 크기 45px → 너무 작음 (1080p 기준)
2. OutlineColour `&H00000000` → 검정 외곽선
3. 애니메이션 `\fad(150,150)` → 단순 fade만

### 2.3 현재 재생성 기능

| 기능 | 지원 | 위치 |
|------|------|------|
| 단일 이미지 재생성 | ✅ | App.tsx:411-458 |
| 배치 이미지 생성 | ✅ | App.tsx:461-576 |
| 단일 TTS 재생성 | ✅ | App.tsx:894-928 |
| 배치 TTS 생성 | ✅ | App.tsx:612-730 |
| **실패 항목 재시도** | ❌ | 미구현 |
| **상태별 필터링** | ❌ | 미구현 |
| **단계별 워크플로우 UI** | ❌ | 미구현 |

---

## 3. 상세 설계

### 3.1 자막 스타일 개선

#### 3.1.1 폰트 크기 증가

**변경**: `height × 0.042` → `height × 0.065`

```typescript
// 변경 전 (FFmpegService.ts:519)
const baseFontSize = Math.round(resolution.height * 0.042); // 45px for 1080p

// 변경 후
const baseFontSize = Math.round(resolution.height * 0.065); // 70px for 1080p
```

| 해상도 | 변경 전 | 변경 후 |
|--------|---------|---------|
| 720p | 30px | 47px |
| 1080p | 45px | **70px** |
| 1440p | 60px | 94px |
| 4K | 91px | 140px |

#### 3.1.2 흰색 테두리 배경 스타일

**ASS 스타일 변경**:

```ass
# 변경 전
Style: Default,Malgun Gothic,45,&H00FFFFFF,&H000000FF,&H00000000,&H80000000,...

# 변경 후 - 3D 레이어 스타일
# Layer 1: 흰색 외곽선 (굵음)
# Layer 2: 검정 텍스트 테두리 (얇음)
# Layer 3: 그림자
Style: Default,Malgun Gothic,70,&H00FFFFFF,&H000000FF,&H00FFFFFF,&H80000000,
       -1,0,0,0,100,100,1,0,1,6,3,2,40,40,50,1
```

**변경 사항**:
| 속성 | 변경 전 | 변경 후 | 설명 |
|------|---------|---------|------|
| Fontsize | 45 | **70** | 폰트 크기 증가 |
| OutlineColour | &H00000000 (검정) | **&H00FFFFFF (흰색)** | 외곽선 색상 |
| BackColour | &H80000000 | &H80000000 | 그림자 유지 |
| Outline | 3 | **6** | 외곽선 두께 증가 |
| Shadow | 2 | **3** | 그림자 거리 증가 |
| Spacing | 0.5 | **1** | 자간 증가 |
| MarginV | 40 | **50** | 하단 여백 증가 |

#### 3.1.3 고급 3D 스타일 (레이어링)

ASS는 레이어 스타일링을 지원합니다. 고급스러운 효과를 위해 **다중 레이어 접근**:

```ass
[V4+ Styles]
# 외곽 그림자 레이어 (뒤)
Style: Shadow,Malgun Gothic,70,&H40000000,&H40000000,&H40000000,&H00000000,
       -1,0,0,0,100,100,0,0,1,8,0,2,40,40,53,1

# 흰색 외곽선 레이어 (중간)
Style: Outline,Malgun Gothic,70,&H00FFFFFF,&H00FFFFFF,&H00FFFFFF,&H00000000,
       -1,0,0,0,100,100,0,0,3,6,0,2,40,40,50,1

# 메인 텍스트 레이어 (앞)
Style: Default,Malgun Gothic,70,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,
       -1,0,0,0,100,100,1,0,1,2,0,2,40,40,50,1

[Events]
# 각 자막을 3개 레이어로 렌더링
Dialogue: 0,0:00:00.00,0:00:03.00,Shadow,,0,0,3,,{\blur3\fad(200,200)}텍스트
Dialogue: 1,0:00:00.00,0:00:03.00,Outline,,0,0,0,,{\fad(200,200)}텍스트
Dialogue: 2,0:00:00.00,0:00:03.00,Default,,0,0,0,,{\fad(200,200)}텍스트
```

---

### 3.2 고급 애니메이션 시스템

#### 3.2.1 지원 애니메이션 효과

| 애니메이션 | ASS 태그 | 설명 | 구현 난이도 |
|------------|----------|------|-------------|
| **Fade** | `\fad(in,out)` | 페이드 인/아웃 | ✅ 구현됨 |
| **Pop In** | `\fscx\fscy + \t` | 크기 확대 등장 | Medium |
| **Slide Up** | `\move(x1,y1,x2,y2)` | 아래→위 슬라이드 | Medium |
| **Slide Down** | `\move(x1,y1,x2,y2)` | 위→아래 슬라이드 | Medium |
| **Typewriter** | `\k` + timing | 글자별 순차 표시 | High |
| **Blur In** | `\blur + \t` | 블러→선명 | Medium |
| **Bounce** | `\fscx\fscy + \t` | 바운스 효과 | High |
| **Glow** | `\3c + \t` | 글로우 펄스 | Medium |

#### 3.2.2 애니메이션 프리셋 정의

```typescript
// src/types/index.ts 추가
export type SubtitleAnimationType =
  | 'none'
  | 'fade'           // 기본 페이드
  | 'fade-blur'      // 페이드 + 블러
  | 'pop-in'         // 팝 인 (크기 확대)
  | 'slide-up'       // 아래에서 위로
  | 'slide-down'     // 위에서 아래로
  | 'typewriter'     // 타자기 효과
  | 'elegant-fade';  // 고급 페이드 (기본값)

export interface SubtitleAnimationConfig {
  type: SubtitleAnimationType;
  duration: number;     // ms
  easing?: 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out';
}
```

#### 3.2.3 기본 고급 애니메이션: "Elegant Fade"

**사용자가 원하는 "고급스러운 기본 애니메이션"**:

```ass
# Elegant Fade 효과
# - 200ms 페이드 인 + 약간의 블러
# - 100ms 블러 해제
# - 200ms 페이드 아웃 + 약간의 블러

{\blur2\fad(200,200)\t(0,100,\blur0)}텍스트
```

**ASS 태그 분해**:
- `\blur2`: 초기 블러 2px
- `\fad(200,200)`: 200ms 페이드 인/아웃
- `\t(0,100,\blur0)`: 0-100ms 동안 블러 0으로 전환

#### 3.2.4 애니메이션 코드 구현

```typescript
// FFmpegService.ts - 애니메이션 태그 생성
private getAnimationTags(
  type: SubtitleAnimationType,
  duration: number,
  resolution: { width: number; height: number }
): { prefix: string; suffix: string } {
  const fadeMs = Math.round(duration * 0.15); // 15% of duration
  const marginV = Math.round(resolution.height * 0.05);

  switch (type) {
    case 'none':
      return { prefix: '', suffix: '' };

    case 'fade':
      return {
        prefix: `{\\fad(${fadeMs},${fadeMs})}`,
        suffix: ''
      };

    case 'fade-blur':
      return {
        prefix: `{\\blur3\\fad(${fadeMs},${fadeMs})\\t(0,${fadeMs},\\blur0)}`,
        suffix: ''
      };

    case 'pop-in':
      return {
        prefix: `{\\fscx50\\fscy50\\fad(${fadeMs},${fadeMs})\\t(0,${fadeMs},\\fscx100\\fscy100)}`,
        suffix: ''
      };

    case 'slide-up':
      const startY = resolution.height - marginV + 30;
      const endY = resolution.height - marginV;
      return {
        prefix: `{\\move(${resolution.width/2},${startY},${resolution.width/2},${endY},0,${fadeMs})\\fad(${fadeMs},${fadeMs})}`,
        suffix: ''
      };

    case 'slide-down':
      const sStartY = resolution.height - marginV - 30;
      const sEndY = resolution.height - marginV;
      return {
        prefix: `{\\move(${resolution.width/2},${sStartY},${resolution.width/2},${sEndY},0,${fadeMs})\\fad(${fadeMs},${fadeMs})}`,
        suffix: ''
      };

    case 'elegant-fade':
    default:
      // 고급 페이드: 블러 + 페이드 + 전환
      return {
        prefix: `{\\blur2\\fad(200,200)\\t(0,150,\\blur0)}`,
        suffix: ''
      };
  }
}
```

---

### 3.3 단계별 재생성 기능

#### 3.3.1 워크플로우 단계 정의

```
┌─────────────────────────────────────────────────────────────┐
│                    콘텐츠 생성 워크플로우                      │
├─────────────────────────────────────────────────────────────┤
│  Step 1: 스크립트     → 씬/자막 텍스트 생성                    │
│  Step 2: 이미지 생성   → AI 이미지 (Gemini)                   │
│  Step 3: TTS 생성     → 음성 합성 (ElevenLabs)               │
│  Step 4: 영상 내보내기 → FFmpeg 인코딩                        │
└─────────────────────────────────────────────────────────────┘
```

#### 3.3.2 재생성 기능 매트릭스

| 단계 | 단일 재생성 | 선택 재생성 | 실패 재시도 | 전체 재생성 |
|------|------------|------------|------------|------------|
| 스크립트 | ✅ 기존 | ⬜ 신규 | N/A | ✅ 기존 |
| 이미지 | ✅ 기존 | ⬜ 신규 | ⬜ 신규 | ✅ 기존 |
| TTS | ✅ 기존 | ⬜ 신규 | ⬜ 신규 | ✅ 기존 |
| 내보내기 | ✅ 기존 | N/A | N/A | ✅ 기존 |

#### 3.3.3 UI 컴포넌트 설계

**새로운 StepRegeneration 컴포넌트**:

```typescript
// src/components/StepRegeneration.tsx
interface StepRegenerationProps {
  scenes: Scene[];
  onRegenerateImages: (sceneIds: string[], options?: RegenerateOptions) => void;
  onRegenerateTTS: (items: { sceneId: string; subtitleIndex: number }[]) => void;
  onRetryFailed: (step: 'image' | 'tts') => void;
}

interface RegenerateOptions {
  force?: boolean;        // 성공한 항목도 재생성
  retryOnly?: boolean;    // 실패한 항목만
  selected?: boolean;     // 선택된 항목만
}
```

**UI 레이아웃**:

```
┌─────────────────────────────────────────────────────────────┐
│ 📋 단계별 생성 현황                                          │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  [1] 이미지 생성                                             │
│  ┌──────────────────────────────────────────────────────┐  │
│  │ ✅ 완료: 8  ❌ 실패: 2  ⏳ 대기: 0                    │  │
│  │ [선택 재생성] [실패 재시도] [전체 재생성]              │  │
│  └──────────────────────────────────────────────────────┘  │
│                                                             │
│  [2] TTS 생성                                               │
│  ┌──────────────────────────────────────────────────────┐  │
│  │ ✅ 완료: 15  ❌ 실패: 3  ⏳ 대기: 2                   │  │
│  │ [선택 재생성] [실패 재시도] [전체 재생성]              │  │
│  └──────────────────────────────────────────────────────┘  │
│                                                             │
│  [3] 내보내기                                               │
│  ┌──────────────────────────────────────────────────────┐  │
│  │ ⏳ 준비됨 (이미지 8개, TTS 15개)                      │  │
│  │ [영상 내보내기]                                       │  │
│  └──────────────────────────────────────────────────────┘  │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

#### 3.3.4 상태 확장

```typescript
// src/types/index.ts 수정
export interface Scene {
  id: string;
  selected: boolean;
  status: 'pending' | 'generating' | 'completed' | 'error';
  imageUrl?: string;
  subtitles: Subtitle[];

  // 신규 필드
  imageRetryCount?: number;      // 이미지 재시도 횟수
  imageError?: string;           // 이미지 에러 메시지
  lastImageAttempt?: number;     // 마지막 시도 타임스탬프
}

export interface Subtitle {
  text: string;
  audioUrl?: string;
  duration?: number;

  // 신규 필드
  audioStatus?: 'pending' | 'generating' | 'completed' | 'error';
  audioRetryCount?: number;      // TTS 재시도 횟수
  audioError?: string;           // TTS 에러 메시지
  lastAudioAttempt?: number;     // 마지막 시도 타임스탬프
}
```

#### 3.3.5 재시도 로직

```typescript
// App.tsx 추가 함수
const retryFailedImages = async () => {
  const failedScenes = scenes.filter(s =>
    s.status === 'error' &&
    (s.imageRetryCount || 0) < MAX_RETRY_COUNT
  );

  if (failedScenes.length === 0) {
    showToast('재시도할 항목이 없습니다');
    return;
  }

  for (const scene of failedScenes) {
    // 지수 백오프 지연
    const delay = Math.min(1000 * Math.pow(2, scene.imageRetryCount || 0), 10000);
    await sleep(delay);

    setScenes(prev => prev.map(s =>
      s.id === scene.id
        ? { ...s, imageRetryCount: (s.imageRetryCount || 0) + 1 }
        : s
    ));

    await generateSceneImage(scene);
  }
};

const retryFailedTTS = async () => {
  const failedItems: { sceneId: string; subtitleIndex: number }[] = [];

  scenes.forEach(scene => {
    scene.subtitles.forEach((sub, idx) => {
      if (sub.audioStatus === 'error' && (sub.audioRetryCount || 0) < MAX_RETRY_COUNT) {
        failedItems.push({ sceneId: scene.id, subtitleIndex: idx });
      }
    });
  });

  if (failedItems.length === 0) {
    showToast('재시도할 TTS가 없습니다');
    return;
  }

  for (const item of failedItems) {
    const delay = Math.min(1000 * Math.pow(2, /* retryCount */), 10000);
    await sleep(delay);
    await regenerateSingleTTS(item.sceneId, item.subtitleIndex);
  }
};
```

---

## 4. 구현 계획

### 4.1 Phase 1: 자막 스타일 개선 (1-2시간)

| 작업 | 파일 | 우선순위 |
|------|------|----------|
| 폰트 크기 증가 (height×0.065) | FFmpegService.ts | **Critical** |
| 흰색 외곽선으로 변경 | FFmpegService.ts | **Critical** |
| 외곽선 두께 증가 (6px) | FFmpegService.ts | **High** |
| 그림자 효과 강화 | FFmpegService.ts | **High** |

### 4.2 Phase 2: 애니메이션 시스템 (2-3시간)

| 작업 | 파일 | 우선순위 |
|------|------|----------|
| 애니메이션 타입 정의 | types/index.ts | **High** |
| 애니메이션 태그 생성 함수 | FFmpegService.ts | **High** |
| 기본 "elegant-fade" 적용 | FFmpegService.ts | **High** |
| 설정 UI 추가 (선택) | App.tsx | Medium |

### 4.3 Phase 3: 단계별 재생성 (3-4시간)

| 작업 | 파일 | 우선순위 |
|------|------|----------|
| 상태 필드 확장 | types/index.ts | **High** |
| retryFailedImages 함수 | App.tsx | **High** |
| retryFailedTTS 함수 | App.tsx | **High** |
| StepRegeneration UI 컴포넌트 | 새 파일 | **High** |
| 지수 백오프 재시도 로직 | App.tsx | Medium |

---

## 5. 예상 결과물

### 5.1 자막 스타일 Before/After

**Before**:
```
┌────────────────────────────────────────┐
│                                        │
│                                        │
│         [검정 테두리, 작은 글씨]          │
│              자막 텍스트                 │
└────────────────────────────────────────┘
```

**After**:
```
┌────────────────────────────────────────┐
│                                        │
│                                        │
│    ╔════════════════════════════════╗   │
│    ║ 흰색 외곽선 + 그림자 + 큰 글씨   ║   │
│    ║        자막 텍스트              ║   │
│    ╚════════════════════════════════╝   │
└────────────────────────────────────────┘
```

### 5.2 애니메이션 효과

**Elegant Fade (기본)**:
1. 0-150ms: 블러 2px → 0px + 불투명도 0% → 100%
2. 150ms-끝: 선명한 상태 유지
3. 끝-200ms: 불투명도 100% → 0% + 블러 0px → 2px

### 5.3 재생성 UI

- **실패 항목 뱃지**: 빨간색 숫자 표시
- **재시도 버튼**: 실패 항목만 재시도
- **선택 재생성**: 체크박스로 선택한 항목만
- **진행률 표시**: 배치별 진행 상황

---

## 6. 기술적 고려사항

### 6.1 ASS 렌더링 제한

- FFmpeg libass는 일부 고급 태그 미지원
- `\blur` + `\t` 조합은 지원됨
- `\clip` 마스킹은 복잡한 애니메이션에 제한

### 6.2 성능 영향

- 다중 레이어 자막: 렌더링 시간 ~20% 증가
- 복잡한 애니메이션: 인코딩 속도 ~10% 감소
- 권장: 단일 레이어 + elegant-fade 기본

### 6.3 호환성

- 모든 해상도에서 비례 스케일링
- 한글/영문 모두 지원 (Malgun Gothic)
- Windows/Mac 경로 호환

---

## 7. 검증 체크리스트

### 7.1 자막 스타일
- [ ] 폰트 크기가 이전보다 확실히 커졌는가
- [ ] 흰색 외곽선이 선명하게 보이는가
- [ ] 그림자 효과가 고급스러운가
- [ ] 모든 해상도에서 비례 스케일링 되는가

### 7.2 애니메이션
- [ ] elegant-fade가 부드럽게 동작하는가
- [ ] 블러 효과가 자연스러운가
- [ ] 자막 전환이 끊김 없는가

### 7.3 재생성
- [ ] 실패 항목만 재시도 되는가
- [ ] 재시도 횟수가 올바르게 추적되는가
- [ ] 지수 백오프가 적용되는가
- [ ] UI에서 상태가 실시간 업데이트 되는가

---

## 변경 이력

| 날짜 | 버전 | 변경 내용 |
|------|------|----------|
| 2026-01-10 | 1.0 | 초기 설계 문서 작성 |
