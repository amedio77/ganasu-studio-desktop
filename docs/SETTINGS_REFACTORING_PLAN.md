# 설정 시스템 리팩토링 계획서

> **버전**: 2.0 (2026-01-12 업데이트)
>
> **요약**: 복잡한 설정 시스템을 단순화하여 사용자 혼란을 줄이고 유지보수성을 높임
>
> **핵심 변경**:
> 1. **스타일 2-레벨 구조**: 37개 항목 → 전체 스타일(8) + 캐릭터 스타일(6) = 14개
> 2. **UI 역할 분리**: 상단 모달(관리) + 좌측 패널(선택)
> 3. **단일 설정 시스템**: 레거시 useState 제거 → SettingsContext 통합
> 4. **스마트 스타일 입력**: LLM 기반 자연어/JSON 스타일 파싱
> 5. **스타일 관리 강화**: 편집, 태그, 내보내기/가져오기

---

## 목차

1. [현황 분석](#1-현황-분석)
2. [아키텍처 분석](#2-아키텍처-분석-심층) ⭐ NEW
3. [목표 설계](#3-목표-설계)
4. [스마트 스타일 입력](#4-스마트-스타일-입력-시스템) ⭐ NEW
5. [스타일 관리 시스템](#5-스타일-관리-시스템) ⭐ NEW
6. [리팩토링 계획](#6-리팩토링-계획)
7. [파일별 변경 계획](#7-파일별-변경-계획)
8. [기대 효과](#8-기대-효과)
9. [작업 체크리스트](#9-작업-체크리스트)
10. [위험 요소 및 대응](#10-위험-요소-및-대응)

---

## 1. 현황 분석

### 1.1 설정 UI 이중화 문제

현재 설정 관련 UI가 **2개** 존재하여 사용자에게 혼란을 줌:

| 구분 | 파일 | 위치 | 기능 |
|-----|-----|-----|-----|
| **SettingsPanel2** | `layout/panels/SettingsPanel2.tsx` | 사이드바 패널 | 제작 설정, API 키, 음성 선택 |
| **SettingsPanel** | `settings/SettingsPanel.tsx` | 모달 오버레이 | 콘텐츠, 이미지, 오디오, 비디오, API 탭 |

**문제**: 동일한 설정(API 키, 음성)이 두 곳에서 중복 설정 가능

### 1.2 스타일 시스템 과도한 복잡성 ⚠️

**현재 스타일 관련 항목이 너무 많고 뒤죽박죽:**

```
┌─────────────────────────────────────────────────────────────────────┐
│                      현재 스타일 시스템 (혼란)                        │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  [1] types/index.ts - STYLE_PRESETS (11개)                          │
│      stickman, paperbag, ghibli, pixar, watercolor, minimal,        │
│      retro, webtoon, realistic, ukiyoe, military, refStickman       │
│      ↳ 캐릭터와 화풍이 섞여 있음 ❌                                    │
│                                                                     │
│  [2] ImageSettingsPanel.tsx - STYLE_PRESETS (10개, 중복!)            │
│      cinematic, ghibli, pixar, stickman, minimal, webtoon,          │
│      watercolor, retro, realistic, custom                           │
│      ↳ types/index.ts와 별개 정의 ❌                                  │
│                                                                     │
│  [3] ReferenceImageManager - 참조 이미지 (4 카테고리)                 │
│      characters[], backgrounds[], styles[], objects[]               │
│      ↳ '스타일' 참조 이미지가 화풍 프리셋과 역할 중복 ❌                │
│                                                                     │
│  [4] settings.ts - 프롬프트 모듈 (12개)                              │
│      cinematic-quality, korean-characters, no-text, single-shot,    │
│      full-frame, night-mood, vibrant-colors, soft-lighting,         │
│      dramatic-contrast, depth-of-field, anime-style, photorealistic │
│      ↳ 스타일 프리셋과 기능 중복 ❌                                   │
│                                                                     │
│  [5] App.tsx - 레거시 상태                                          │
│      stylePrompt, customStyles[], additionalPrompt, imageConstraints│
│      ↳ Context와 중복 ❌                                             │
│                                                                     │
│  [6] StylePanel.tsx - UI                                            │
│      프리셋 선택, 커스텀 추가, 이미지 옵션                             │
│      ↳ ImageSettingsPanel과 기능 중복 ❌                             │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘

총합: 스타일 프리셋 21개 + 프롬프트 모듈 12개 + 참조 카테고리 4개 = 37개 항목!
```

**핵심 문제:**
1. 캐릭터 스타일(stickman, paperbag)과 화풍(ghibli, pixar)이 같은 레벨에 섞임
2. 두 파일에서 STYLE_PRESETS 중복 정의
3. 프롬프트 모듈이 스타일 프리셋과 역할 중복
4. 참조 이미지의 'styles' 카테고리가 화풍 프리셋과 역할 중복
5. StylePanel과 ImageSettingsPanel이 비슷한 기능 제공


### 1.3 저장소 이중화

```
electron-store 현재 상태:
┌─────────────────────────────────┬─────────────────────────────────┐
│ 레거시 개별 키 (App.tsx 사용)    │ 새로운 통합 키 (Context 사용)    │
├─────────────────────────────────┼─────────────────────────────────┤
│ geminiApiKey                    │ unified_settings                │
│ elevenLabsApiKey                │   ├── contentType              │
│ elevenLabsVoiceId               │   ├── imageGeneration          │
│ style_prompt                    │   ├── audio                    │
│ custom_styles                   │   ├── videoOutput              │
│ image_constraints               │   └── api                      │
│ additional_prompt               │                                 │
│ target_scenes                   │ settings_profiles              │
│ target_duration                 │   └── [...profiles]            │
│ subtitles_per_scene             │                                 │
│ script_mode                     │                                 │
│ enable_audio                    │                                 │
│ enable_subtitle                 │                                 │
└─────────────────────────────────┴─────────────────────────────────┘
```

### 1.4 문제점 요약

1. **사용자 혼란**: 설정을 어디서 해야 하는지 모름
2. **데이터 불일치**: 같은 설정이 다른 곳에 저장되어 동기화 안됨
3. **코드 복잡성**: 두 시스템 간 머지 로직 필요 (App.tsx:279-315)
4. **유지보수 어려움**: 설정 추가 시 여러 곳 수정 필요
5. **저장소 낭비**: 같은 데이터가 중복 저장

---

## 2. 아키텍처 분석 (심층)

### 2.1 현재 아키텍처 개요

현재 **2개의 경쟁하는 설정 시스템**이 존재하며 서로 통합되지 않음:

```
┌─────────────────────────────────────────────────────────────────────┐
│                    현재 아키텍처 (문제)                               │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │                    App.tsx (레거시 시스템)                    │   │
│  │  • useState 13개로 설정 관리                                 │   │
│  │  • electron-store에 개별 키로 직접 저장                       │   │
│  │  • SettingsContext 사용하지 않음 ❌                          │   │
│  └─────────────────────────────────────────────────────────────┘   │
│                              │                                      │
│              ┌───────────────┴───────────────┐                      │
│              │                               │                      │
│  ┌───────────▼───────────┐    ┌──────────────▼──────────────┐      │
│  │ SettingsContext       │    │ 레거시 패널 컴포넌트          │      │
│  │ (설계되었으나 미사용)    │    │                              │      │
│  │                       │    │ • StylePanel.tsx             │      │
│  │ • UnifiedSettings     │    │ • SettingsPanel2.tsx         │      │
│  │ • 프로필 관리          │    │ • App.tsx에서 props로 전달    │      │
│  │ • 자동 저장            │    │                              │      │
│  │                       │    │                              │      │
│  │ ⚠️ App.tsx에서        │    │                              │      │
│  │   사용되지 않음!       │    │                              │      │
│  └───────────────────────┘    └──────────────────────────────┘      │
│              │                                                      │
│              ▼                                                      │
│  ┌───────────────────────────────────────────────────────────┐     │
│  │ 미사용 컴포넌트들 (SettingsContext 의존)                    │     │
│  │                                                           │     │
│  │ • SettingsPanel.tsx (탭 UI)         ← App.tsx에서 미렌더링 │     │
│  │ • ImageSettingsPanel.tsx            ← App.tsx에서 미렌더링 │     │
│  │ • ProfileManager.tsx                ← App.tsx에서 미렌더링 │     │
│  │ • ContentTypeSelector.tsx           ← App.tsx에서 미렌더링 │     │
│  │ • PromptBuilder.tsx                 ← App.tsx에서 미렌더링 │     │
│  │ • ReferenceImageManager.tsx         ← App.tsx에서 미렌더링 │     │
│  │                                                           │     │
│  │ 결과: 7개 컴포넌트가 죽은 코드!                            │     │
│  └───────────────────────────────────────────────────────────┘     │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

### 2.2 데이터 흐름 분석

**레거시 시스템 (현재 활성):**
```
사용자 입력 → App.tsx useState 업데이트
      ↓
useEffect 감지 (의존성 배열)
      ↓
electron-store.storeSet() 개별 호출
      ↓
앱 재시작 → init()에서 electron-store.storeGet() 로드
```

**새로운 시스템 (설계되었으나 미사용):**
```
초기 로드 → loadSettings()
      ↓
electron-store.storeGet('unified_settings')
      ↓
실패 시 → loadLegacySettings() → v2.0.0 마이그레이션
      ↓
Reducer로 상태 관리
      ↓
자동 저장 (1초 디바운스)
      ↓
electron-store.storeSet('unified_settings')
```

### 2.3 스타일 관련 상수 전체 매핑

| 상수/타입 | 위치 | 상태 | 개수 | 비고 |
|----------|------|------|------|------|
| `STYLE_PRESETS` | types/index.ts:114 | ✅ 사용 | 11개 | 화풍+캐릭터 혼재 |
| `STYLE_PRESETS` (중복) | ImageSettingsPanel.tsx:22 | ⚠️ 중복 | 10개 | 별도 정의 |
| `DEFAULT_STYLE` | types/index.ts:165 | ✅ 사용 | 1개 | stickman.prompt |
| `ImageConstraints` | types/index.ts:32 | ✅ 사용 | 6개 필드 | 제약조건 인터페이스 |
| `DEFAULT_CONSTRAINTS` | types/index.ts:59 | ✅ 사용 | 6개 | 기본값 |
| `CONSTRAINT_OPTIONS` | types/index.ts:68 | ✅ 사용 | 6개 | UI 옵션 메타데이터 |
| `CHARACTER_PRESETS` | types/index.ts:176 | ✅ 사용 | 7개 | paperbag, cat 등 |
| `MOTION_OPTIONS` | types/index.ts:188 | ✅ 사용 | 14개 | 모션 타입 |
| `TRANSITION_OPTIONS` | types/index.ts:207 | ✅ 사용 | 11개 | 전환 타입 |
| `TTS_VOICES` | types/index.ts:223 | ✅ 사용 | 6개 | ElevenLabs 음성 |
| `CONTENT_TYPE_PRESETS` | types/settings.ts:43 | ❌ 미사용 | 5개 | 플랫폼 프리셋 |
| `DEFAULT_PROMPT_MODULES` | types/settings.ts:183 | ❌ 미사용 | 12개 | 프롬프트 모듈 |
| `DEFAULT_IMAGE_GENERATION` | types/settings.ts:315 | ❌ 미사용 | - | 이미지 생성 기본값 |

### 2.4 컴포넌트별 설정 사용 현황

```
┌─ App.tsx ────────────────────────────────────────────────────────┐
│ Import: types/index.ts, contexts/SettingsContext (미사용)        │
│ 설정 관리: useState 13개                                         │
│ 저장: electron-store (레거시 키)                                  │
│ 렌더링:                                                          │
│  ├─ StylePanel ← props 전달 (레거시)                             │
│  ├─ SettingsPanel2 ← props 전달 (레거시)                         │
│  └─ SettingsPanel ← 모달, Context 의존 (동작 안함)               │
└──────────────────────────────────────────────────────────────────┘

┌─ StylePanel.tsx ─────────────────────────────────────────────────┐
│ Import: types/index.ts                                           │
│ Props: stylePrompt, customStyles, imageConstraints               │
│ Context 사용: ❌                                                  │
│ 상태: ✅ 정상 동작 (레거시)                                       │
└──────────────────────────────────────────────────────────────────┘

┌─ SettingsPanel2.tsx ─────────────────────────────────────────────┐
│ Import: lucide-react만                                           │
│ Props: 모든 설정을 개별 props로                                   │
│ Context 사용: ❌                                                  │
│ 상태: ✅ 정상 동작 (레거시)                                       │
└──────────────────────────────────────────────────────────────────┘

┌─ SettingsPanel.tsx ──────────────────────────────────────────────┐
│ Import: contexts/SettingsContext                                 │
│ Hooks: useSettings, useSettingsProfiles                          │
│ 자식: ContentTypeSelector, ImageSettingsPanel, ProfileManager    │
│ 상태: ❌ App.tsx에서 렌더링되지 않음 (죽은 코드)                   │
└──────────────────────────────────────────────────────────────────┘

┌─ ImageSettingsPanel.tsx ─────────────────────────────────────────┐
│ Import: contexts/SettingsContext, types/settings.ts              │
│ 로컬 STYLE_PRESETS 중복 정의!                                    │
│ Hooks: useImageGenerationSettings                                │
│ 상태: ❌ App.tsx에서 렌더링되지 않음 (죽은 코드)                   │
└──────────────────────────────────────────────────────────────────┘
```

### 2.5 심각도별 이슈 분류

| 이슈 | 심각도 | 영향 | 범위 |
|------|--------|------|------|
| 2개 설정 시스템 경쟁 | 🔴 치명적 | 데이터 손실, 불일치 | 전체 설정 |
| SettingsContext 미사용 | 🔴 치명적 | 죽은 코드, 낭비 | 7개 컴포넌트 |
| 스타일 프리셋 중복 | 🟠 높음 | 유지보수 어려움 | 11개 × 2곳 |
| electron-store 키 불일치 | 🟠 높음 | 마이그레이션 복잡 | 모든 영속 데이터 |
| 프롬프트 빌딩 로직 불일치 | 🟠 높음 | 결과물 차이 | 이미지 생성 |
| 하드코딩된 값 산재 | 🟡 중간 | 단일 소스 아님 | 음성 ID, 기본값 |

---

## 3. 목표 설계

### 2.1 스타일 시스템 단순화 ⭐ 핵심

**원칙: 전체 스타일(화풍) + 캐릭터 스타일 = 2개만**

```
┌─────────────────────────────────────────────────────────────────────┐
│                    목표: 2-레벨 스타일 시스템                         │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │ 전체 스타일 (화풍/분위기)                                      │   │
│  │ "이미지 전체가 어떤 스타일로 그려질지"                           │   │
│  ├─────────────────────────────────────────────────────────────┤   │
│  │ 🎬 시네마틱    │ 영화 같은 분위기, 드라마틱 조명              │   │
│  │ 🍃 지브리     │ 스튜디오 지브리 애니메이션 스타일              │   │
│  │ 🎨 픽사       │ 3D 애니메이션 렌더링                         │   │
│  │ 💧 수채화     │ 동양화/수채화 기법                           │   │
│  │ ◻️ 미니멀     │ 깔끔한 플랫 디자인                           │   │
│  │ 📱 웹툰       │ 한국 웹툰 스타일                             │   │
│  │ 📼 레트로     │ 픽셀아트/빈티지                              │   │
│  │ 📷 실사       │ 포토리얼리스틱                               │   │
│  │ ➕ 커스텀     │ 사용자 정의 (상단 설정에서 추가)              │   │
│  └─────────────────────────────────────────────────────────────┘   │
│                              ↓                                      │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │ 캐릭터 스타일 (등장인물 모습)                                  │   │
│  │ "캐릭터가 어떻게 생겼는지"                                     │   │
│  ├─────────────────────────────────────────────────────────────┤   │
│  │ 🏃 스틱맨     │ 하얀 스틱맨 (기본)                            │   │
│  │ 🛍️ 봉투머리   │ 종이봉투 머리 스틱맨                          │   │
│  │ 🐱 고양이     │ 폴리곤 고양이 캐릭터                          │   │
│  │ 🐯 백호       │ 王 마크 백호                                 │   │
│  │ 🦊 여우가면   │ 키츠네 가면 소녀                              │   │
│  │ 🎭 없음       │ 캐릭터 참조 없이 AI 자유 생성                  │   │
│  │ ➕ 커스텀     │ 사용자 이미지 업로드 (상단 설정에서 추가)       │   │
│  └─────────────────────────────────────────────────────────────┘   │
│                                                                     │
│  결과: 총 17개 → 8+7 = 15개 (명확한 2레벨 구조)                     │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

### 2.2 UI 역할 분리

```
┌─────────────────────────────────────────────────────────────────────┐
│                    목표: 관리 vs 선택 분리                           │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  ┌─── 상단 설정 (SettingsPanel 모달) ───────────────────────────┐   │
│  │                                                               │   │
│  │  [스타일 관리 탭]                                             │   │
│  │   • 커스텀 전체 스타일 추가/편집/삭제                          │   │
│  │   • 커스텀 캐릭터 이미지 업로드/삭제                           │   │
│  │   • 프롬프트 상세 설정 (고급)                                  │   │
│  │                                                               │   │
│  │  [제작 설정 탭] - 씬 수, 영상 길이, 자막 수                    │   │
│  │  [오디오 탭] - 음성 선택, TTS 설정                            │   │
│  │  [비디오 탭] - 해상도, FPS, GPU                               │   │
│  │  [API 탭] - Gemini, ElevenLabs 키                            │   │
│  │                                                               │   │
│  └───────────────────────────────────────────────────────────────┘   │
│                              ↓                                      │
│  ┌─── 좌측 패널 (StylePanel) ───────────────────────────────────┐   │
│  │                                                               │   │
│  │  [빠른 선택만 - 단순한 UI]                                    │   │
│  │                                                               │   │
│  │  전체 스타일 ─────────────────────────────                    │   │
│  │  ┌────┐ ┌────┐ ┌────┐ ┌────┐ ┌────┐                          │   │
│  │  │🎬  │ │🍃  │ │🎨  │ │💧  │ │...│  ← 클릭만 (추가/삭제 X)   │   │
│  │  └────┘ └────┘ └────┘ └────┘ └────┘                          │   │
│  │                                                               │   │
│  │  캐릭터 스타일 ───────────────────────                        │   │
│  │  ┌────┐ ┌────┐ ┌────┐ ┌────┐ ┌────┐                          │   │
│  │  │🏃  │ │🛍️  │ │🐱  │ │🐯  │ │...│  ← 클릭만 (추가/삭제 X)   │   │
│  │  └────┘ └────┘ └────┘ └────┘ └────┘                          │   │
│  │                                                               │   │
│  │  [상세 설정 열기] → SettingsPanel 모달                        │   │
│  │                                                               │   │
│  └───────────────────────────────────────────────────────────────┘   │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

### 2.3 제거할 항목

```
❌ 제거 대상:
├── ImageSettingsPanel.tsx의 STYLE_PRESETS (중복)
├── ReferenceImageManager의 'styles' 카테고리 (화풍 프리셋으로 대체)
├── ReferenceImageManager의 'backgrounds', 'objects' 카테고리 (거의 안씀)
├── 프롬프트 모듈 12개 중 스타일과 중복되는 것들
│   ├── anime-style (스타일 프리셋에 포함)
│   ├── photorealistic (스타일 프리셋에 포함)
│   └── night-mood, soft-lighting 등 (전체 스타일에 통합)
├── SettingsPanel2.tsx (SettingsPanel로 통합)
└── App.tsx의 레거시 스타일 상태들

✅ 유지 대상:
├── types/index.ts의 STYLE_PRESETS (정리 후 유지)
├── ReferenceImageManager의 'character' 카테고리만
├── 핵심 프롬프트 모듈만 (no-text, single-shot, full-frame)
├── StylePanel.tsx (선택 UI로 단순화)
└── SettingsPanel.tsx (관리 기능 통합)
```

### 2.4 통합 설정 구조

```
┌─────────────────────────────────────────────────────────────────┐
│                    목표: 단일 설정 시스템                         │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  [통합 설정]                                                     │
│  SettingsContext.tsx                                            │
│  └── UnifiedSettings                                            │
│      ├── production (제작 설정)                                  │
│      │   ├── targetSceneCount                                   │
│      │   ├── targetDuration                                     │
│      │   ├── subtitlesPerScene                                  │
│      │   ├── scriptMode                                         │
│      │   ├── enableAudio                                        │
│      │   └── enableSubtitle                                     │
│      │                                                          │
│      ├── style (스타일 설정) ★ 단순화                            │
│      │   ├── globalStyleId       ← 전체 스타일 (화풍)            │
│      │   ├── characterStyleId    ← 캐릭터 스타일                 │
│      │   ├── customGlobalStyles[]  ← 사용자 추가 화풍            │
│      │   └── customCharacters[]    ← 사용자 업로드 캐릭터         │
│      │                                                          │
│      ├── constraints (이미지 옵션)                               │
│      │   ├── noText: boolean                                    │
│      │   ├── singleCut: boolean                                 │
│      │   └── fullFrame: boolean                                 │
│      │                                                          │
│      ├── audio (오디오)                                          │
│      │   ├── voiceId                                            │
│      │   └── modelId                                            │
│      │                                                          │
│      ├── video (비디오 출력)                                     │
│      │   ├── resolution                                         │
│      │   ├── fps                                                │
│      │   └── gpuAcceleration                                    │
│      │                                                          │
│      └── api (API 키)                                           │
│          ├── geminiApiKey                                       │
│          └── elevenLabsApiKey                                   │
│                                                                 │
│  electron-store 키: unified_settings (단일)                     │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 2.5 스타일 타입 정의 (목표)

```typescript
// types/settings.ts - 새로운 2-레벨 스타일 구조

// 전체 스타일 (화풍) 프리셋
export const GLOBAL_STYLE_PRESETS = {
  cinematic: { label: '시네마틱', prompt: 'Cinematic movie scene, dramatic lighting, film composition' },
  ghibli: { label: '지브리', prompt: 'Studio Ghibli anime style, soft colors, hand-drawn aesthetic' },
  pixar: { label: '픽사', prompt: 'Pixar 3D animation style, vibrant colors, clean rendering' },
  watercolor: { label: '수채화', prompt: 'Watercolor painting style, soft edges, flowing colors' },
  minimal: { label: '미니멀', prompt: 'Minimal flat design, clean lines, simple composition' },
  webtoon: { label: '웹툰', prompt: 'Korean webtoon style, bold lines, expressive characters' },
  retro: { label: '레트로', prompt: 'Retro pixel art style, vintage aesthetic, 80s colors' },
  realistic: { label: '실사', prompt: 'Photorealistic, high detail, natural lighting' },
} as const;

// 캐릭터 스타일 프리셋
export const CHARACTER_STYLE_PRESETS = {
  stickman: { label: '스틱맨', prompt: 'White stick figure character with simple body', imageRef: null },
  paperbag: { label: '봉투머리', prompt: 'Stickman with paper bag on head', imageRef: null },
  cat: { label: '고양이', prompt: 'Cute polygon cat character', imageRef: null },
  tiger: { label: '백호', prompt: 'White tiger with 王 mark on forehead', imageRef: null },
  fox: { label: '여우가면', prompt: 'Girl with kitsune fox mask', imageRef: null },
  none: { label: '없음', prompt: '', imageRef: null }, // AI 자유 생성
} as const;

// 2-레벨 스타일 설정
interface StyleSettings {
  // 전체 스타일 (화풍)
  globalStyleId: keyof typeof GLOBAL_STYLE_PRESETS | 'custom';
  customGlobalStyles: Array<{ id: string; label: string; prompt: string }>;

  // 캐릭터 스타일
  characterStyleId: keyof typeof CHARACTER_STYLE_PRESETS | 'custom';
  customCharacters: Array<{ id: string; label: string; prompt: string; imageData?: string }>;

  // 이미지 제약조건 (최소화)
  constraints: {
    noText: boolean;      // 텍스트 없음
    singleCut: boolean;   // 단일 컷
    fullFrame: boolean;   // 전체 프레임
  };
}

// 프롬프트 빌드
function buildStylePrompt(settings: StyleSettings): string {
  const globalPrompt = settings.globalStyleId === 'custom'
    ? settings.customGlobalStyles.find(s => s.id === settings.globalStyleId)?.prompt
    : GLOBAL_STYLE_PRESETS[settings.globalStyleId]?.prompt;

  const charPrompt = settings.characterStyleId === 'custom'
    ? settings.customCharacters.find(c => c.id === settings.characterStyleId)?.prompt
    : CHARACTER_STYLE_PRESETS[settings.characterStyleId]?.prompt;

  return [globalPrompt, charPrompt].filter(Boolean).join('. ');
}
```

---

## 4. 스마트 스타일 입력 시스템

### 4.1 개요

**목표**: 사용자가 자유형식 텍스트나 JSON으로 스타일을 입력하면 LLM이 분석하여 구조화된 스타일로 변환

**기술적 가능성**: ✅ 100% 가능 (Gemini API 이미 사용 중)

```
┌─────────────────────────────────────────────────────────────────────┐
│                    스마트 스타일 입력 시스템                          │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  [입력 영역]                                                         │
│  ┌───────────────────────────────────────────────────────────────┐ │
│  │ "지브리 느낌인데 밤 분위기로, 캐릭터는 여우가면 소녀"             │ │
│  │                                          [이미지 드롭 📷]       │ │
│  └───────────────────────────────────────────────────────────────┘ │
│                              ↓                                      │
│  ┌───────────────────────────────────────────────────────────────┐ │
│  │ StyleInputParser                                               │ │
│  │                                                                │ │
│  │  입력 타입 감지:                                                │ │
│  │   • JSON 형식 → 즉시 파싱 (API 호출 없음)                       │ │
│  │   • 자유형식 텍스트 → Gemini API 호출                           │ │
│  │   • 이미지 + 텍스트 → Gemini Vision 호출                        │ │
│  └───────────────────────────────────────────────────────────────┘ │
│                              ↓                                      │
│  ┌───────────────────────────────────────────────────────────────┐ │
│  │ [미리보기]                                    confidence: 92%  │ │
│  │                                                                │ │
│  │  전체 스타일: 🍃 지브리 + "night scene, moonlit atmosphere..." │ │
│  │  캐릭터:     🦊 여우가면                                       │ │
│  │  제약조건:   ☑ 텍스트 없음  ☑ 단일 컷                          │ │
│  │                                                                │ │
│  │  [수정하기]                            [적용] [취소]            │ │
│  └───────────────────────────────────────────────────────────────┘ │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

### 4.2 입력 유형별 처리

| 입력 유형 | 예시 | 처리 방식 | API 비용 |
|----------|------|----------|---------|
| **JSON** | `{"globalStyle":"ghibli","mood":"night"}` | 즉시 파싱 | $0 |
| **자유형식** | "지브리 밤 분위기" | Gemini API | ~$0.001 |
| **이미지+텍스트** | 이미지 + "이 느낌으로" | Gemini Vision | ~$0.003 |

### 4.3 LLM 프롬프트 템플릿

```typescript
// src/services/StyleParserService.ts

const STYLE_PARSER_PROMPT = `
사용자의 스타일 설명을 분석하여 JSON으로 변환하세요.

사용 가능한 전체 스타일: cinematic, ghibli, pixar, watercolor, minimal, webtoon, retro, realistic
사용 가능한 캐릭터: stickman, paperbag, cat, tiger, fox, none

입력: "{userInput}"

다음 JSON 형식으로 응답:
{
  "name": "사용자 정의 스타일 이름 (한글)",
  "globalStyle": {
    "base": "가장 가까운 프리셋 ID 또는 null",
    "additionalPrompt": "추가 프롬프트 (영어, 상세하게)"
  },
  "characterStyle": {
    "base": "가장 가까운 프리셋 ID 또는 none",
    "additionalPrompt": "추가 프롬프트 (영어)"
  },
  "constraints": {
    "noText": true/false,
    "singleCut": true/false,
    "fullFrame": true/false
  },
  "confidence": 0.0-1.0,
  "reasoning": "판단 근거 (한글, 간략히)"
}
`;
```

### 4.4 비용 최적화 전략

1. **JSON 입력 권장 UI**: 자동완성, 템플릿 제공
2. **결과 캐싱**: 동일 입력 재사용 (localStorage)
3. **로컬 키워드 매칭 우선**: "지브리" → ghibli 즉시 매핑
4. **배치 처리**: 여러 스타일 한번에 분석

### 4.5 구현 파일

| 파일 | 역할 |
|------|------|
| `src/services/StyleParserService.ts` | 스마트 파서 로직 (신규) |
| `src/components/settings/SmartStyleInput.tsx` | 입력 UI (신규) |
| `src/prompts/styleParser.ts` | LLM 프롬프트 템플릿 (신규) |

---

## 5. 스타일 관리 시스템

### 5.1 현재 상태 vs 목표

**현재 (단순):**
```typescript
// types/index.ts
interface CustomStyle {
  name: string;   // 이름만
  prompt: string; // 프롬프트만
}
// 저장: electron-store → 'custom_styles' (앱 전역)
```

**목표 (확장):**
```typescript
// types/settings.ts
interface CustomGlobalStyle {
  id: string;                    // UUID
  name: string;                  // 표시 이름
  prompt: string;                // 프롬프트
  basePreset: string | null;     // 기반 프리셋 (ghibli, pixar 등)
  tags: string[];                // 검색용 태그
  createdAt: string;             // 생성 시간
  source: 'manual' | 'llm';      // 생성 방식
}

interface CustomCharacter {
  id: string;
  name: string;
  prompt: string;
  basePreset: string | null;
  imageData?: string;            // 참조 이미지 (Base64)
  tags: string[];
  createdAt: string;
  source: 'manual' | 'llm' | 'image';
}
```

### 5.2 저장 계층 구조

```
┌─────────────────────────────────────────────────────────────────────┐
│                    스타일 저장 계층                                   │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  [글로벌] electron-store                                            │
│  └── unified_settings.styles                                       │
│      ├── globalStyles: CustomGlobalStyle[]    ← 전체 스타일 (화풍)  │
│      └── characterStyles: CustomCharacter[]   ← 캐릭터 스타일        │
│                                                                     │
│  [프로젝트별] project.json (선택적, Phase 2)                         │
│  └── styles                                                        │
│      ├── globalStyles[]     ← 프로젝트 전용 화풍                    │
│      └── characterStyles[]  ← 프로젝트 전용 캐릭터                   │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

### 5.3 스타일 관리 UI

```
┌─────────────────────────────────────────────────────────────────────┐
│              SettingsPanel → 스타일 관리 탭                          │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  전체 스타일 (화풍)                                        [+ 추가]  │
│  ┌────────────────────────────────────────────────────────────────┐│
│  │ 🍃 밤의 지브리        [ghibli 기반]          [편집] [삭제]      ││
│  │    "Ghibli style, night scene, moonlit atmosphere..."         ││
│  │    #밤 #애니메이션                            생성: LLM        ││
│  ├────────────────────────────────────────────────────────────────┤│
│  │ 🎬 느와르 시네마틱    [cinematic 기반]        [편집] [삭제]     ││
│  │    "Film noir style, high contrast, shadows..."               ││
│  │    #느와르 #흑백                              생성: 수동        ││
│  └────────────────────────────────────────────────────────────────┘│
│                                                                     │
│  캐릭터 스타일                                             [+ 추가]  │
│  ┌────────────────────────────────────────────────────────────────┐│
│  │ 🦊 파란 눈 여우       [fox 기반]              [편집] [삭제]     ││
│  │    [미리보기 이미지]                                           ││
│  │    "Fox mask girl with blue glowing eyes..."                  ││
│  │    #여우 #소녀                                생성: 이미지분석  ││
│  └────────────────────────────────────────────────────────────────┘│
│                                                                     │
│  ─────────────────────────────────────────────────────────────────  │
│  [📥 가져오기]  [📤 내보내기]  [🗑️ 전체 삭제]                        │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

### 5.4 내보내기/가져오기 형식

```json
{
  "version": "2.0",
  "exportedAt": "2026-01-12T10:30:00Z",
  "globalStyles": [
    {
      "id": "uuid-1",
      "name": "밤의 지브리",
      "prompt": "Ghibli style, night scene, moonlit atmosphere...",
      "basePreset": "ghibli",
      "tags": ["밤", "애니메이션"],
      "source": "llm"
    }
  ],
  "characterStyles": [
    {
      "id": "uuid-2",
      "name": "파란 눈 여우",
      "prompt": "Fox mask girl with blue glowing eyes...",
      "basePreset": "fox",
      "imageData": "data:image/png;base64,...",
      "tags": ["여우", "소녀"],
      "source": "image"
    }
  ]
}
```

### 5.5 스타일 관리 기능 목록

| 기능 | 현재 | 목표 | 우선순위 |
|------|------|------|---------|
| 추가 | ✅ | ✅ | - |
| 삭제 | ✅ | ✅ | - |
| 편집 | ❌ | ✅ | P1 |
| 태그 | ❌ | ✅ | P2 |
| 검색/필터 | ❌ | ✅ | P2 |
| 내보내기 | ❌ | ✅ | P1 |
| 가져오기 | ❌ | ✅ | P1 |
| 프로젝트별 저장 | ❌ | ✅ | P3 |
| 스마트 입력 | ❌ | ✅ | P2 |

### 5.6 구현 파일

| 파일 | 역할 | 상태 |
|------|------|------|
| `src/types/settings.ts` | CustomGlobalStyle, CustomCharacter 타입 | 수정 |
| `src/contexts/SettingsContext.tsx` | 스타일 CRUD 액션 추가 | 수정 |
| `src/components/settings/StyleManager.tsx` | 스타일 관리 UI | 신규 |
| `src/components/settings/StyleEditor.tsx` | 스타일 편집 모달 | 신규 |
| `src/utils/styleExport.ts` | 내보내기/가져오기 | 신규 |

---

## 6. 리팩토링 계획

### Phase 1: 사전 준비 (데이터 마이그레이션)

**목표**: 레거시 설정을 새로운 unified_settings로 마이그레이션

1. **마이그레이션 함수 작성**
   - `migrateV1ToV3()`: 레거시 개별 키 → 통합 설정
   - 기존 style_prompt, custom_styles 등을 새로운 구조로 변환

2. **SettingsContext 업데이트**
   - `loadLegacySettings()` 확장: 모든 레거시 키 로드
   - 마이그레이션 버전 확인 로직 추가

3. **테스트**
   - 기존 설정이 있는 환경에서 마이그레이션 테스트
   - 새로운 설정이 정상 저장/로드되는지 확인

### Phase 2: App.tsx 상태 제거

**목표**: App.tsx의 레거시 상태를 Context로 이동

**제거 대상 상태**:
```typescript
// App.tsx에서 제거할 useState
const [stylePrompt, setStylePrompt] = useState(DEFAULT_STYLE);        // → settings.style
const [customStyles, setCustomStyles] = useState<CustomStyle[]>([]);  // → settings.style.customStyles
const [additionalPrompt, setAdditionalPrompt] = useState('');         // → settings.style.additionalPrompt
const [imageConstraints, setImageConstraints] = useState(...);        // → settings.style.constraints
const [targetSceneCount, setTargetSceneCount] = useState(0);          // → settings.production
const [targetDuration, setTargetDuration] = useState(0);              // → settings.production
const [subtitlesPerScene, setSubtitlesPerScene] = useState('3-8');    // → settings.production
const [scriptMode, setScriptMode] = useState<ScriptMode>('preserve'); // → settings.production
const [enableAudio, setEnableAudio] = useState(true);                 // → settings.production
const [enableSubtitle, setEnableSubtitle] = useState(true);           // → settings.production
const [geminiApiKey, setGeminiApiKey] = useState('');                 // → settings.api
const [elApiKey, setElApiKey] = useState('');                         // → settings.api
const [voiceId, setVoiceId] = useState('...');                        // → settings.audio
```

**변경 사항**:
1. `useSettings()` 훅으로 설정 접근
2. 레거시 상태 제거
3. 자동 저장 useEffect 제거 (Context에서 처리)

### Phase 3: 스타일 시스템 2-레벨 구조 적용

**목표**: 복잡한 스타일 시스템을 전체 스타일 + 캐릭터 스타일 2개로 단순화

1. **types/settings.ts 신규 타입 추가**
   - `GLOBAL_STYLE_PRESETS` 정의 (8개: cinematic, ghibli, pixar 등)
   - `CHARACTER_STYLE_PRESETS` 정의 (6개: stickman, paperbag 등)
   - `StyleSettings` 인터페이스 추가

2. **types/index.ts STYLE_PRESETS 정리**
   - 기존 11개 프리셋 → 화풍/캐릭터로 분리하여 settings.ts로 이동
   - 레거시 STYLE_PRESETS는 deprecated 표시

3. **ImageSettingsPanel.tsx 중복 STYLE_PRESETS 제거**
   - 로컬 STYLE_PRESETS (10개) 삭제
   - types/settings.ts의 새 프리셋 사용

4. **ReferenceImageManager 단순화**
   - 'characters' 카테고리만 유지
   - 'backgrounds', 'styles', 'objects' 카테고리 제거
   - 캐릭터 참조 이미지 → CHARACTER_STYLE_PRESETS.custom으로 연동

5. **프롬프트 모듈 정리**
   - 12개 → 3개로 축소: no-text, single-shot, full-frame
   - 나머지 모듈은 스타일 프리셋에 통합

### Phase 4: UI 통합 (관리 vs 선택 분리)

**목표**: 상단 모달에서 관리, 좌측 패널에서 선택만

1. **SettingsPanel 확장 (관리 기능)**
   - '스타일' 탭 추가
     - 커스텀 전체 스타일 추가/편집/삭제
     - 커스텀 캐릭터 이미지 업로드/삭제
   - '제작' 탭 추가 (SettingsPanel2 기능 흡수)
   - 기존 탭 유지 (오디오, 비디오, API)

2. **StylePanel 단순화 (선택 UI만)**
   - 전체 스타일 그리드 (클릭 선택만, 추가/삭제 X)
   - 캐릭터 스타일 그리드 (클릭 선택만, 추가/삭제 X)
   - 이미지 옵션 토글 (noText, singleCut, fullFrame)
   - [상세 설정] 버튼 → SettingsPanel 모달 열기

3. **SettingsPanel2 제거**
   - 파일 삭제
   - NavigationRail에서 'settings' 옵션 제거
   - App.tsx에서 import 제거

### Phase 5: 레거시 코드 정리

**목표**: 사용하지 않는 코드 삭제

1. **types/index.ts 정리**
   - 레거시 `STYLE_PRESETS` 제거 (settings.ts로 이동 완료 후)
   - `StyleConfig` 타입 제거 또는 settings.ts로 통합
   - `buildImagePrompt` 함수 제거 (promptBuilder.ts로 통합)

2. **App.tsx 정리**
   - 레거시 설정 useState 13개 제거
   - 레거시 설정 저장/로드 useEffect 제거
   - 레거시 상태 관련 함수 제거

3. **ImageSettingsPanel.tsx 정리**
   - 프롬프트 모듈 UI 단순화 (3개만 표시)
   - Context 연동으로 props 최소화

4. **promptBuilder.ts 정리**
   - 새로운 2-레벨 스타일 시스템 지원
   - 레거시 함수 deprecated 처리

5. **electron-store 정리**
   - 마이그레이션 완료 후 레거시 키 삭제 로직 추가
   - 단일 unified_settings 키만 사용

---

## 7. 파일별 변경 계획

### 기존 파일 수정

| 파일 | 작업 | 우선순위 |
|-----|-----|---------|
| `types/settings.ts` | GLOBAL_STYLE_PRESETS, CHARACTER_STYLE_PRESETS, StyleSettings 추가 | P1 |
| `SettingsContext.tsx` | 마이그레이션 v3, useStyleSettings 훅, 스타일 CRUD | P1 |
| `App.tsx` | 레거시 상태 13개 제거, SettingsProvider 래핑, Context 전환 | P1 |
| `types/index.ts` | 레거시 STYLE_PRESETS 제거, StyleConfig 정리 | P2 |
| `ImageSettingsPanel.tsx` | 로컬 STYLE_PRESETS 제거, 프롬프트 모듈 3개로 축소 | P2 |
| `ReferenceImageManager.tsx` | 'characters' 카테고리만 유지, 나머지 제거 | P2 |
| `SettingsPanel.tsx` | 스타일 관리 탭 추가, 제작 설정 탭 추가 | P2 |
| `StylePanel.tsx` | 2-레벨 구조 UI, 선택 전용으로 단순화 | P2 |
| `promptBuilder.ts` | 2-레벨 스타일 시스템 지원 | P3 |
| `NavigationRail.tsx` | settings 패널 옵션 제거 | P3 |
| `layout/index.ts` | SettingsPanel2 export 제거 | P3 |

### 신규 파일 생성

| 파일 | 역할 | 우선순위 |
|-----|-----|---------|
| `services/StyleParserService.ts` | 스마트 스타일 파서 (LLM 연동) | P4 |
| `prompts/styleParser.ts` | LLM 프롬프트 템플릿 | P4 |
| `components/settings/StyleManager.tsx` | 스타일 CRUD UI | P3 |
| `components/settings/StyleEditor.tsx` | 스타일 편집 모달 | P3 |
| `components/settings/SmartStyleInput.tsx` | 스마트 입력 UI | P4 |
| `utils/styleExport.ts` | 내보내기/가져오기 유틸 | P3 |

### 삭제 파일

| 파일 | 이유 |
|-----|-----|
| `SettingsPanel2.tsx` | SettingsPanel로 통합 |

---

## 8. 기대 효과

### 8.1 사용자 경험
- **스타일 선택 직관적**: 2-레벨 구조로 "화풍 먼저, 캐릭터 다음" 명확한 순서
- **설정 혼란 해소**: 모달에서 관리, 패널에서 선택 - 역할 분리
- **항목 수 대폭 감소**: 37개 → 14개 (62% 감소)

### 8.2 개발자 경험
- **단일 진실 공급원**: SettingsContext만 사용
- **설정 추가 간소화**: 한 곳(settings.ts)에서 프리셋 추가
- **타입 안전성 향상**: 명확한 타입 정의

### 8.3 코드 품질
- **중복 코드 제거**: STYLE_PRESETS 2개 → 1개, ~600줄 감소 예상
- **상태 동기화 버그 제거**: 레거시 상태 13개 제거
- **파일 구조 단순화**: SettingsPanel2 삭제, 컴포넌트 정리

### 8.4 새로운 기능
- **스마트 스타일 입력**: 자연어/JSON으로 스타일 생성
- **스타일 관리 강화**: 편집, 태그, 내보내기/가져오기
- **LLM 기반 분석**: Gemini로 이미지 스타일 추출

---

## 9. 작업 체크리스트

### Phase 1: 사전 준비 (데이터 마이그레이션)
- [ ] types/settings.ts에 GLOBAL_STYLE_PRESETS 추가 (8개)
- [ ] types/settings.ts에 CHARACTER_STYLE_PRESETS 추가 (6개)
- [ ] types/settings.ts에 StyleSettings 인터페이스 추가
- [ ] SettingsContext에 마이그레이션 v3 추가
- [ ] useStyleSettings 훅 추가
- [ ] 마이그레이션 테스트

### Phase 2: App.tsx 상태 제거
- [ ] Context 훅으로 상태 접근 변경
- [ ] 레거시 useState 13개 제거
- [ ] 자동 저장 useEffect 제거
- [ ] addCustomStyle 등 관련 함수 Context로 이동

### Phase 3: 스타일 시스템 2-레벨 구조 적용
- [ ] types/index.ts STYLE_PRESETS 정리 (화풍/캐릭터 분리)
- [ ] ImageSettingsPanel.tsx 로컬 STYLE_PRESETS 제거
- [ ] ReferenceImageManager 'characters' 외 카테고리 제거
- [ ] 프롬프트 모듈 12개 → 3개로 축소

### Phase 4: UI 통합 (관리 vs 선택 분리)
- [ ] SettingsPanel에 스타일 관리 탭 추가
- [ ] SettingsPanel에 제작 설정 탭 추가
- [ ] StylePanel 2-레벨 UI로 재구성 (선택만)
- [ ] NavigationRail에서 settings 제거
- [ ] SettingsPanel2.tsx 삭제
- [ ] layout/index.ts 정리

### Phase 5: 레거시 정리
- [ ] types/index.ts 레거시 코드 제거
- [ ] ImageSettingsPanel.tsx 정리
- [ ] promptBuilder.ts 2-레벨 스타일 지원
- [ ] electron-store 레거시 키 정리
- [ ] 전체 기능 테스트

### Phase 6: 스타일 관리 강화 ⭐ NEW
- [ ] CustomGlobalStyle, CustomCharacter 타입 확장
- [ ] 스타일 편집 기능 추가 (StyleEditor.tsx)
- [ ] 태그 시스템 구현
- [ ] 내보내기/가져오기 기능 (styleExport.ts)
- [ ] StyleManager.tsx 컴포넌트 생성

### Phase 7: 스마트 스타일 입력 ⭐ NEW
- [ ] StyleParserService.ts 생성
- [ ] Gemini 스타일 분석 프롬프트 템플릿
- [ ] SmartStyleInput.tsx 컴포넌트
- [ ] 입력 미리보기 및 수정 UI
- [ ] confidence 표시 및 결과 캐싱

---

## 10. 위험 요소 및 대응

| 위험 | 영향 | 대응 |
|-----|-----|-----|
| 기존 설정 손실 | 높음 | 마이그레이션 백업, 롤백 기능 |
| 프로젝트 호환성 깨짐 | 중간 | 프로젝트 파일 마이그레이션 포함 |
| 스타일 동작 변경 | 중간 | 기존 동작 테스트 케이스 작성 |
| LLM 스타일 파싱 실패 | 낮음 | 수동 입력 폴백, 재시도 옵션 |
| API 비용 증가 | 낮음 | 캐싱, JSON 입력 권장 UI |

---

## 11. 버전 정보

- 현재 버전: v1.0.0 (레거시 + 새로운 혼재)
- 목표 버전: v2.0.0 (통합 설정 시스템 + 스마트 입력)
- 문서 버전: 2.0 (2026-01-12 업데이트)
- 문서 작성일: 2026-01-12

---

## 부록: 파일 구조 변경 요약

```
src/
├── types/
│   ├── index.ts                    # 레거시 STYLE_PRESETS 제거
│   └── settings.ts                 # 2-레벨 스타일 타입 추가
├── contexts/
│   └── SettingsContext.tsx         # App.tsx에서 활성화, 스타일 CRUD
├── services/
│   └── StyleParserService.ts       # 스마트 파서 (신규)
├── prompts/
│   └── styleParser.ts              # LLM 프롬프트 템플릿 (신규)
├── utils/
│   ├── promptBuilder.ts            # 2-레벨 스타일 지원
│   └── styleExport.ts              # 내보내기/가져오기 (신규)
├── components/
│   ├── settings/
│   │   ├── SettingsPanel.tsx       # 탭 추가 (스타일 관리, 제작)
│   │   ├── StyleManager.tsx        # 스타일 CRUD UI (신규)
│   │   ├── StyleEditor.tsx         # 편집 모달 (신규)
│   │   ├── SmartStyleInput.tsx     # 스마트 입력 UI (신규)
│   │   └── ImageSettingsPanel.tsx  # 중복 제거
│   └── layout/panels/
│       ├── StylePanel.tsx          # 2-레벨 선택 UI
│       └── SettingsPanel2.tsx      # 삭제
└── App.tsx                         # useState 제거, Context 사용
```
