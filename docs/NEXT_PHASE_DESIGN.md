# 다음 단계 설계 계획서

> **버전**: 1.4.0 (2026-01-12)
> **목적**: Phase 6, 7, 8 구현 완료 문서 - 모든 Phase 완료
> **선행 조건**: Phase 1-5 완료 (설정 시스템 리팩토링, 2-레벨 스타일, 레거시 정리)

## 변경 이력

| 버전 | 날짜 | 변경 내용 |
|------|------|----------|
| 1.4.0 | 2026-01-12 | Phase 7 구현 완료 확인 (스마트 스타일 입력: SmartStyleInput, styleParser, parse-style IPC) |
| 1.3.0 | 2026-01-12 | Phase 6 구현 완료 (스타일 관리 강화: StyleEditor, StyleManager, styleExport) |
| 1.2.0 | 2026-01-12 | Phase 8 구현 완료 (씬 애니메이션 일괄 설정) |
| 1.1.0 | 2026-01-12 | 코드 검토 후 문서 정확도 개선: Section 2.1, 2.2, 2.3, 4.1 수정 |
| 1.0.0 | 2026-01-12 | 초기 작성 |

### v1.1.0 주요 수정사항

**문제**: 문서의 "현재 상태" 섹션이 실제 코드와 일치하지 않았음

**수정된 내용**:
1. **Section 2.1**: CustomGlobalStyle, CustomCharacter 타입에 이미 `basePreset`, `tags`, `createdAt`, `source` 필드가 존재함을 명시
2. **Section 2.2**: 실제로 추가해야 할 필드만 표시 (`icon`, `updatedAt`, `thumbnailData`, source에 'import' 추가)
3. **Section 2.3**: useStyleSettings 훅의 기존 함수들과 추가할 함수들 명확히 구분
4. **Section 4.1**: App.tsx의 현재 씬 관련 함수 (toggleSceneSelection, updateScene) 명시
5. **체크리스트**: 이미 완료된 항목 표시

---

## 목차

1. [개요](#1-개요)
2. [Phase 6: 스타일 관리 강화](#2-phase-6-스타일-관리-강화)
3. [Phase 7: 스마트 스타일 입력](#3-phase-7-스마트-스타일-입력)
4. [Phase 8: 씬 애니메이션 일괄 설정](#4-phase-8-씬-애니메이션-일괄-설정)
5. [구현 우선순위](#5-구현-우선순위)
6. [파일별 변경 계획](#6-파일별-변경-계획)
7. [작업 체크리스트](#7-작업-체크리스트)

---

## 1. 개요

### 1.1 현재 완료 상태

| Phase | 내용 | 상태 |
|-------|------|------|
| Phase 1 | 사전 준비 (데이터 마이그레이션) | ✅ 완료 |
| Phase 2 | App.tsx 상태 제거 | ✅ 완료 |
| Phase 3 | 2-레벨 스타일 구조 적용 | ✅ 완료 |
| Phase 4 | UI 통합 (관리 vs 선택 분리) | ✅ 완료 |
| Phase 5 | 레거시 코드 정리 | ✅ 완료 |
| **Phase 6** | **스타일 관리 강화** | ✅ 완료 |
| **Phase 7** | **스마트 스타일 입력** | ✅ 완료 |
| **Phase 8** | **씬 애니메이션 일괄 설정** | ✅ 완료 |

### 1.2 목표 기능 요약

```
┌─────────────────────────────────────────────────────────────────────────┐
│                           다음 단계 기능 요약                              │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  [Phase 6] 스타일 관리 강화                                               │
│  ├── 스타일 편집 기능 (기존 스타일 수정)                                   │
│  ├── 태그 시스템 (검색/필터링)                                            │
│  ├── 내보내기/가져오기 (JSON 백업/복원)                                   │
│  └── StyleManager 컴포넌트 (통합 관리 UI)                                │
│                                                                         │
│  [Phase 7] 스마트 스타일 입력                                             │
│  ├── 자연어 → 구조화 스타일 변환 (Gemini)                                 │
│  ├── 이미지 분석 → 스타일 추출 (Gemini Vision)                            │
│  ├── JSON 직접 입력 지원                                                  │
│  └── 결과 미리보기 및 수정 UI                                             │
│                                                                         │
│  [Phase 8] 씬 애니메이션 일괄 설정                                         │
│  ├── 선택 씬 모션/전환 일괄 적용                                          │
│  ├── 전체 씬 일괄 적용                                                    │
│  ├── 효과 프리셋 시스템                                                   │
│  └── 씬 카드 효과 표시                                                    │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Phase 6: 스타일 관리 강화

### 2.1 현재 상태 분석

**현재 (types/settings.ts 126-148행):**
```typescript
// CustomGlobalStyle - 기본 구조 갖춤
export interface CustomGlobalStyle {
  id: string;
  name: string;
  prompt: string;
  basePreset: GlobalStyleId | null;  // ✅ 존재
  tags: string[];                     // ✅ 존재
  createdAt: string;                  // ✅ 존재
  source: 'manual' | 'llm';           // ✅ 존재
}

// CustomCharacter - 기본 구조 갖춤
export interface CustomCharacter {
  id: string;
  name: string;
  prompt: string;
  basePreset: CharacterStyleId | null;  // ✅ 존재
  imageData?: string;                    // ✅ 존재
  tags: string[];                        // ✅ 존재
  createdAt: string;                     // ✅ 존재
  source: 'manual' | 'llm' | 'image';    // ✅ 존재
}
```

**현재 SettingsContext 기능 (contexts/SettingsContext.tsx):**
- ✅ addCustomGlobalStyle - 스타일 추가
- ✅ removeCustomGlobalStyle - 스타일 삭제
- ✅ addCustomCharacter - 캐릭터 추가
- ✅ removeCustomCharacter - 캐릭터 삭제
- ✅ selectCustomGlobalStyle - 커스텀 스타일 선택
- ✅ selectCustomCharacter - 커스텀 캐릭터 선택
- ❌ updateCustomGlobalStyle - 편집 불가
- ❌ updateCustomCharacter - 편집 불가
- ❌ 태그 관리 (검색/추가/삭제 UI 없음)
- ❌ 내보내기/가져오기 없음

### 2.2 목표 타입 정의

**추가/변경할 필드만 표시 (기존 필드는 생략):**

```typescript
// types/settings.ts - 필드 추가

/**
 * CustomGlobalStyle 확장 (3개 필드 추가)
 */
export interface CustomGlobalStyle {
  // ... 기존 필드 유지 ...
  id: string;
  name: string;
  prompt: string;
  basePreset: GlobalStyleId | null;
  tags: string[];
  createdAt: string;

  // ⭐ 새로 추가할 필드
  icon?: string;                        // 이모지 아이콘 (옵션)
  updatedAt: string;                    // 수정 날짜 (ISO)

  // ⭐ source 타입 확장
  source: 'manual' | 'llm' | 'import';  // 'import' 추가
}

/**
 * CustomCharacter 확장 (3개 필드 추가)
 */
export interface CustomCharacter {
  // ... 기존 필드 유지 ...
  id: string;
  name: string;
  prompt: string;
  basePreset: CharacterStyleId | null;
  imageData?: string;
  tags: string[];
  createdAt: string;

  // ⭐ 새로 추가할 필드
  icon?: string;                          // 이모지 아이콘
  thumbnailData?: string;                 // 썸네일 (Base64, 최적화용)
  updatedAt: string;                      // 수정 날짜 (ISO)

  // ⭐ source 타입 확장
  source: 'manual' | 'llm' | 'image' | 'import';  // 'import' 추가
}

/**
 * 마이그레이션 참고사항:
 * - 기존 데이터에 updatedAt이 없으면 createdAt 값으로 초기화
 * - 기존 데이터에 icon이 없으면 undefined 유지
 * - 기존 데이터에 thumbnailData가 없으면 undefined 유지
 */

/**
 * 스타일 내보내기/가져오기 형식
 */
export interface StyleExportData {
  version: string;                        // "2.0"
  exportedAt: string;                     // ISO 날짜
  globalStyles: CustomGlobalStyle[];
  characterStyles: CustomCharacter[];
  metadata?: {
    appVersion: string;
    totalStyles: number;
  };
}
```

### 2.3 SettingsContext 확장

**현재 useStyleSettings 훅 (contexts/SettingsContext.tsx 981-1145행):**

```typescript
// ✅ 이미 존재하는 함수들
return {
  styleSettings,                    // 현재 설정
  globalStyleId,                    // 선택된 전체 스타일
  selectedCustomGlobalId,
  customGlobalStyles,
  setGlobalStyle,                   // ✅ 전체 스타일 변경
  selectCustomGlobalStyle,          // ✅ 커스텀 스타일 선택
  addCustomGlobalStyle,             // ✅ 커스텀 스타일 추가
  removeCustomGlobalStyle,          // ✅ 커스텀 스타일 삭제
  characterStyleId,
  selectedCustomCharacterId,
  customCharacters,
  setCharacterStyle,                // ✅ 캐릭터 스타일 변경
  selectCustomCharacter,            // ✅ 커스텀 캐릭터 선택
  addCustomCharacter,               // ✅ 커스텀 캐릭터 추가
  removeCustomCharacter,            // ✅ 커스텀 캐릭터 삭제
  constraints,
  updateConstraints,                // ✅ 제약조건 업데이트
  additionalPrompt,
  setAdditionalPrompt               // ✅ 추가 프롬프트 설정
};
```

**추가할 함수들:**

```typescript
// contexts/SettingsContext.tsx - 신규 액션들

// ⭐ 편집 기능 (없음 → 추가)
updateCustomGlobalStyle: (id: string, updates: Partial<CustomGlobalStyle>) => void;
updateCustomCharacter: (id: string, updates: Partial<CustomCharacter>) => void;

// ⭐ 태그 관리 (없음 → 추가)
addTagToStyle: (styleId: string, tag: string, type: 'global' | 'character') => void;
removeTagFromStyle: (styleId: string, tag: string, type: 'global' | 'character') => void;

// ⭐ 내보내기/가져오기 (없음 → 추가)
exportStyles: () => StyleExportData;
importStyles: (data: StyleExportData, mode: 'merge' | 'replace') => ImportResult;

// ⭐ 검색 (없음 → 추가)
searchStyles: (query: string) => { globals: CustomGlobalStyle[]; characters: CustomCharacter[] };
```

**ImportResult 타입:**
```typescript
interface ImportResult {
  success: boolean;
  imported: { globals: number; characters: number };
  skipped: { globals: number; characters: number };
  errors: string[];
}
```

**구현 참고:**
- `addCustomGlobalStyle`은 `Omit<CustomGlobalStyle, 'id' | 'createdAt'>`을 받음
- `updateCustomGlobalStyle`은 `updatedAt` 자동 갱신 필요
- 검색은 name, prompt, tags 필드 대상

### 2.4 StyleEditor 컴포넌트 설계

```
┌─────────────────────────────────────────────────────────────────────────┐
│                       스타일 편집 (StyleEditor.tsx)                       │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  ┌───────────────────────────────────────────────────────────────────┐ │
│  │ [아이콘 선택]  🍃                                                   │ │
│  └───────────────────────────────────────────────────────────────────┘ │
│                                                                         │
│  이름 ─────────────────────────────────────────────────────────────── │
│  ┌───────────────────────────────────────────────────────────────────┐ │
│  │ 밤의 지브리                                                        │ │
│  └───────────────────────────────────────────────────────────────────┘ │
│                                                                         │
│  기반 프리셋 ──────────────────────────────────────────────────────── │
│  ┌───────────────────────────────────────────────────────────────────┐ │
│  │ [▼] 지브리                                                         │ │
│  └───────────────────────────────────────────────────────────────────┘ │
│                                                                         │
│  프롬프트 ─────────────────────────────────────────────────────────── │
│  ┌───────────────────────────────────────────────────────────────────┐ │
│  │ Studio Ghibli anime style, night scene, moonlit atmosphere,       │ │
│  │ soft colors, magical ambiance, starry sky                         │ │
│  │                                                                   │ │
│  └───────────────────────────────────────────────────────────────────┘ │
│                                                                         │
│  태그 ─────────────────────────────────────────────────────────────── │
│  ┌───────────────────────────────────────────────────────────────────┐ │
│  │ [밤 ×] [애니메이션 ×] [지브리 ×]  [+ 태그 추가]                     │ │
│  └───────────────────────────────────────────────────────────────────┘ │
│                                                                         │
│  ─────────────────────────────────────────────────────────────────────  │
│  생성: 2026-01-12  |  수정: 2026-01-12  |  방식: LLM                    │
│                                                                         │
│                                              [취소]  [저장]              │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

**Props 인터페이스:**
```typescript
interface StyleEditorProps {
  type: 'global' | 'character';
  style: CustomGlobalStyle | CustomCharacter | null;  // null이면 새로 생성
  onSave: (style: CustomGlobalStyle | CustomCharacter) => void;
  onCancel: () => void;
  onDelete?: () => void;  // 편집 모드일 때만
}
```

### 2.5 StyleManager 컴포넌트 설계

```
┌─────────────────────────────────────────────────────────────────────────┐
│              SettingsPanel → 스타일 관리 탭 (StyleManager.tsx)           │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  [🔍 검색...]                                     [📥 가져오기] [📤 내보내기] │
│                                                                         │
│  ─────────────────────────────────────────────────────────────────────  │
│                                                                         │
│  전체 스타일 (화풍)                                        [+ 추가]     │
│  ┌────────────────────────────────────────────────────────────────────┐│
│  │ 🍃 밤의 지브리        [ghibli 기반]            [편집] [삭제]        ││
│  │    "Ghibli style, night scene, moonlit..."                         ││
│  │    #밤 #애니메이션                              생성: LLM           ││
│  ├────────────────────────────────────────────────────────────────────┤│
│  │ 🎬 느와르 시네마틱    [cinematic 기반]          [편집] [삭제]       ││
│  │    "Film noir style, high contrast..."                             ││
│  │    #느와르 #흑백                                생성: 수동          ││
│  └────────────────────────────────────────────────────────────────────┘│
│                                                                         │
│  ─────────────────────────────────────────────────────────────────────  │
│                                                                         │
│  캐릭터 스타일                                             [+ 추가]     │
│  ┌────────────────────────────────────────────────────────────────────┐│
│  │ [썸네일] 🦊 파란 눈 여우    [fox 기반]          [편집] [삭제]       ││
│  │          "Fox mask girl with blue glowing eyes..."                  ││
│  │          #여우 #소녀                            생성: 이미지분석    ││
│  ├────────────────────────────────────────────────────────────────────┤│
│  │ [썸네일] 👤 나만의 캐릭터   [없음]               [편집] [삭제]       ││
│  │          "Custom character with unique features..."                 ││
│  │          #커스텀                                생성: 수동          ││
│  └────────────────────────────────────────────────────────────────────┘│
│                                                                         │
│  ─────────────────────────────────────────────────────────────────────  │
│  💡 커스텀 스타일을 추가하려면 [+ 추가] 버튼을 클릭하세요.               │
│     스마트 입력을 사용하면 자연어로 스타일을 생성할 수 있습니다.         │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

### 2.6 styleExport.ts 유틸리티

```typescript
// src/utils/styleExport.ts

import { CustomGlobalStyle, CustomCharacter, StyleExportData } from '../types/settings';

/**
 * 스타일 내보내기
 */
export const exportStyles = (
  globalStyles: CustomGlobalStyle[],
  characterStyles: CustomCharacter[]
): string => {
  const data: StyleExportData = {
    version: '2.0',
    exportedAt: new Date().toISOString(),
    globalStyles,
    characterStyles,
    metadata: {
      appVersion: '1.0.0',
      totalStyles: globalStyles.length + characterStyles.length
    }
  };

  return JSON.stringify(data, null, 2);
};

/**
 * 스타일 가져오기 (검증 포함)
 */
export const parseStyleImport = (jsonString: string): {
  success: boolean;
  data?: StyleExportData;
  error?: string;
} => {
  try {
    const data = JSON.parse(jsonString);

    // 버전 체크
    if (!data.version || !data.globalStyles || !data.characterStyles) {
      return { success: false, error: '유효하지 않은 스타일 파일 형식입니다.' };
    }

    // 버전 호환성 체크
    if (data.version !== '2.0') {
      return { success: false, error: `지원하지 않는 버전입니다: ${data.version}` };
    }

    return { success: true, data };
  } catch (e) {
    return { success: false, error: 'JSON 파싱 오류' };
  }
};

/**
 * 스타일 병합 (중복 체크)
 */
export const mergeStyles = (
  existing: { globals: CustomGlobalStyle[]; characters: CustomCharacter[] },
  importing: { globals: CustomGlobalStyle[]; characters: CustomCharacter[] }
): {
  merged: { globals: CustomGlobalStyle[]; characters: CustomCharacter[] };
  stats: { added: number; skipped: number };
} => {
  const existingGlobalIds = new Set(existing.globals.map(s => s.id));
  const existingCharIds = new Set(existing.characters.map(c => c.id));

  const newGlobals = importing.globals.filter(s => !existingGlobalIds.has(s.id));
  const newChars = importing.characters.filter(c => !existingCharIds.has(c.id));

  return {
    merged: {
      globals: [...existing.globals, ...newGlobals],
      characters: [...existing.characters, ...newChars]
    },
    stats: {
      added: newGlobals.length + newChars.length,
      skipped: (importing.globals.length - newGlobals.length) +
               (importing.characters.length - newChars.length)
    }
  };
};

/**
 * 파일 다운로드 헬퍼
 */
export const downloadStyleFile = (content: string, filename: string = 'ganasu-styles.json') => {
  const blob = new Blob([content], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};
```

### 2.7 Phase 6 구현 파일 목록

| 파일 | 작업 | 상태 |
|------|------|------|
| `src/types/settings.ts` | CustomGlobalStyle, CustomCharacter 타입 확장 | 수정 |
| `src/contexts/SettingsContext.tsx` | 스타일 CRUD, 검색, 내보내기/가져오기 액션 추가 | 수정 |
| `src/components/settings/StyleEditor.tsx` | 스타일 편집 모달 | **신규** |
| `src/components/settings/StyleManager.tsx` | 스타일 관리 UI | **신규** |
| `src/utils/styleExport.ts` | 내보내기/가져오기 유틸리티 | **신규** |
| `src/components/settings/SettingsPanel.tsx` | StyleManager 탭 추가 | 수정 |

---

## 3. Phase 7: 스마트 스타일 입력

### 3.1 개요

**목표**: 사용자가 자연어, JSON, 또는 이미지로 스타일을 입력하면 LLM이 분석하여 구조화된 스타일로 변환

### 3.2 입력 유형별 처리

```
┌─────────────────────────────────────────────────────────────────────────┐
│                       스마트 스타일 입력 흐름                              │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  [1] 자연어 입력                                                         │
│      "지브리 느낌인데 밤 분위기로, 캐릭터는 여우가면 소녀"                   │
│                     ↓                                                   │
│      Gemini API 호출 (텍스트 분석)                                       │
│                     ↓                                                   │
│      구조화된 StyleSettings 반환                                         │
│                                                                         │
│  [2] JSON 입력                                                           │
│      {"globalStyle":"ghibli","characterStyle":"fox","mood":"night"}     │
│                     ↓                                                   │
│      즉시 파싱 (API 호출 없음)                                           │
│                     ↓                                                   │
│      구조화된 StyleSettings 반환                                         │
│                                                                         │
│  [3] 이미지 + 텍스트 입력                                                 │
│      [이미지 업로드] + "이 느낌으로"                                      │
│                     ↓                                                   │
│      Gemini Vision API 호출                                              │
│                     ↓                                                   │
│      스타일 분석 + 프롬프트 생성                                          │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

### 3.3 StyleParserService 설계

```typescript
// src/services/StyleParserService.ts

export interface ParsedStyle {
  name: string;                          // 자동 생성된 스타일 이름
  globalStyle: {
    base: GlobalStyleId | null;          // 매칭된 프리셋
    additionalPrompt: string;            // 추가 프롬프트
  };
  characterStyle: {
    base: CharacterStyleId | null;
    additionalPrompt: string;
  };
  constraints: {
    noText: boolean;
    singleCut: boolean;
    fullFrame: boolean;
  };
  confidence: number;                    // 0.0 ~ 1.0
  reasoning: string;                     // 판단 근거
}

export interface ParseRequest {
  type: 'text' | 'json' | 'image';
  content: string;                       // 텍스트 or JSON
  imageData?: string;                    // Base64 이미지 (type === 'image')
}

export class StyleParserService {
  private apiKey: string;
  private cache: Map<string, ParsedStyle>;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
    this.cache = new Map();
  }

  /**
   * 입력 분석 및 파싱
   */
  async parse(request: ParseRequest): Promise<ParsedStyle> {
    // 캐시 체크
    const cacheKey = this.getCacheKey(request);
    if (this.cache.has(cacheKey)) {
      return this.cache.get(cacheKey)!;
    }

    let result: ParsedStyle;

    switch (request.type) {
      case 'json':
        result = this.parseJson(request.content);
        break;
      case 'text':
        result = await this.parseNaturalLanguage(request.content);
        break;
      case 'image':
        result = await this.parseImage(request.imageData!, request.content);
        break;
    }

    // 캐시 저장
    this.cache.set(cacheKey, result);
    return result;
  }

  /**
   * JSON 직접 파싱 (API 호출 없음)
   */
  private parseJson(content: string): ParsedStyle {
    try {
      const data = JSON.parse(content);
      return {
        name: data.name || '커스텀 스타일',
        globalStyle: {
          base: this.matchGlobalPreset(data.globalStyle),
          additionalPrompt: data.additionalPrompt || ''
        },
        characterStyle: {
          base: this.matchCharacterPreset(data.characterStyle),
          additionalPrompt: data.characterPrompt || ''
        },
        constraints: {
          noText: data.noText ?? true,
          singleCut: data.singleCut ?? true,
          fullFrame: data.fullFrame ?? true
        },
        confidence: 1.0,
        reasoning: 'JSON 직접 파싱'
      };
    } catch (e) {
      throw new Error('JSON 파싱 실패');
    }
  }

  /**
   * 자연어 파싱 (Gemini API)
   */
  private async parseNaturalLanguage(content: string): Promise<ParsedStyle> {
    const prompt = this.buildParserPrompt(content);
    const response = await this.callGeminiAPI(prompt);
    return this.parseGeminiResponse(response);
  }

  /**
   * 이미지 분석 (Gemini Vision)
   */
  private async parseImage(imageData: string, description: string): Promise<ParsedStyle> {
    const prompt = this.buildVisionPrompt(description);
    const response = await this.callGeminiVisionAPI(prompt, imageData);
    return this.parseGeminiResponse(response);
  }

  // ... 헬퍼 메서드들
}
```

### 3.4 LLM 프롬프트 템플릿

```typescript
// src/prompts/styleParser.ts

export const STYLE_PARSER_PROMPT = `
당신은 이미지 생성 스타일 분석 전문가입니다.
사용자의 스타일 설명을 분석하여 구조화된 JSON으로 변환하세요.

## 사용 가능한 전체 스타일 (화풍)
- cinematic: 영화 같은 시네마틱 스타일
- ghibli: 스튜디오 지브리 애니메이션
- pixar: 픽사 3D 애니메이션
- watercolor: 수채화 스타일
- minimal: 미니멀 플랫 디자인
- webtoon: 한국 웹툰 스타일
- retro: 레트로/픽셀아트
- realistic: 실사/포토리얼리스틱

## 사용 가능한 캐릭터 스타일
- stickman: 하얀 스틱맨
- paperbag: 종이봉투 머리 스틱맨
- cat: 폴리곤 고양이
- tiger: 王 마크 백호
- fox: 여우가면 소녀
- none: 캐릭터 참조 없음

---

## 입력
"{userInput}"

---

## 출력 형식 (JSON)
\`\`\`json
{
  "name": "스타일 이름 (한글, 간결하게)",
  "globalStyle": {
    "base": "가장 가까운 프리셋 ID 또는 null",
    "additionalPrompt": "추가 프롬프트 (영어, 상세하게)"
  },
  "characterStyle": {
    "base": "가장 가까운 프리셋 ID 또는 none",
    "additionalPrompt": "추가 프롬프트 (영어)"
  },
  "constraints": {
    "noText": true,
    "singleCut": true,
    "fullFrame": true
  },
  "confidence": 0.0-1.0,
  "reasoning": "판단 근거 (한글, 1-2문장)"
}
\`\`\`

JSON만 출력하세요. 다른 텍스트는 포함하지 마세요.
`;

export const VISION_STYLE_PROMPT = `
이 이미지의 시각적 스타일을 분석하세요.

사용자 설명: "{description}"

다음 항목을 분석해주세요:
1. 화풍/아트 스타일 (애니메이션, 실사, 수채화 등)
2. 색감과 조명 (밝음, 어두움, 따뜻함, 차가움)
3. 캐릭터 스타일 (있다면)
4. 분위기/무드

결과를 JSON으로 출력하세요.
`;
```

### 3.5 SmartStyleInput 컴포넌트 설계

```
┌─────────────────────────────────────────────────────────────────────────┐
│                     스마트 스타일 입력 (SmartStyleInput.tsx)              │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  [스마트 입력] [JSON 입력] [이미지 분석]              ← 탭 선택            │
│                                                                         │
│  ─────────────────────────────────────────────────────────────────────  │
│                                                                         │
│  ┌───────────────────────────────────────────────────────────────────┐ │
│  │ "지브리 느낌인데 밤 분위기로, 캐릭터는 여우가면 소녀가 좋겠어"        │ │
│  │                                                                   │ │
│  │                                              [이미지 추가 📷]      │ │
│  └───────────────────────────────────────────────────────────────────┘ │
│                                                                         │
│                                                    [분석하기 ✨]         │
│                                                                         │
│  ─────────────────────────────────────────────────────────────────────  │
│                                                                         │
│  [미리보기]                                        confidence: 92%      │
│                                                                         │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │ 이름: 밤의 지브리 여우                                           │   │
│  │                                                                 │   │
│  │ 전체 스타일: 🍃 지브리                                           │   │
│  │ 추가 프롬프트: night scene, moonlit atmosphere, magical...      │   │
│  │                                                                 │   │
│  │ 캐릭터: 🦊 여우가면                                              │   │
│  │ 추가 프롬프트: girl in traditional setting...                   │   │
│  │                                                                 │   │
│  │ 제약조건: ☑ 텍스트 없음  ☑ 단일 컷  ☑ 전체 프레임               │   │
│  │                                                                 │   │
│  │ 판단 근거: "지브리"와 "밤 분위기" 키워드로 ghibli 프리셋 선택,    │   │
│  │           "여우가면 소녀"로 fox 캐릭터 매칭                       │   │
│  └─────────────────────────────────────────────────────────────────┘   │
│                                                                         │
│                                        [수정하기]  [저장]  [취소]        │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

### 3.6 Phase 7 구현 파일 목록

| 파일 | 작업 | 상태 |
|------|------|------|
| `src/services/StyleParserService.ts` | LLM 기반 스타일 파서 | **신규** |
| `src/prompts/styleParser.ts` | LLM 프롬프트 템플릿 | **신규** |
| `src/components/settings/SmartStyleInput.tsx` | 스마트 입력 UI | **신규** |
| `src/components/settings/StyleManager.tsx` | SmartStyleInput 통합 | 수정 |

---

## 4. Phase 8: 씬 애니메이션 일괄 설정

### 4.1 현재 상태 분석

**현재 App.tsx 씬 관련 함수 (App.tsx 859-870행):**
```typescript
// ✅ 개별 씬 선택 토글 (존재)
const toggleSceneSelection = (sceneId: string) => {
  setScenes(prev => prev.map(s =>
    s.id === sceneId ? { ...s, selected: !s.selected } : s
  ));
};

// ✅ 개별 씬 업데이트 (존재)
const updateScene = (sceneId: string, updates: Partial<Scene>) => {
  setScenes(prev => prev.map(s =>
    s.id === sceneId ? { ...s, ...updates } : s
  ));
};
```

**현재 기능 상태:**
| 기능 | 상태 | 위치 | 비고 |
|------|------|------|------|
| 개별 씬 선택 토글 | ✅ | App.tsx:859-863 | toggleSceneSelection |
| 개별 씬 모션/전환 설정 | ✅ | SceneEditor.tsx | updateScene 통해 |
| 전체 씬 선택 | ❌ | - | selectAllScenes 필요 |
| 전체 선택 해제 | ❌ | - | deselectAllScenes 필요 |
| 일괄 모션 설정 | ❌ | - | applyMotionToSelectedScenes 필요 |
| 일괄 전환 설정 | ❌ | - | applyTransitionToSelectedScenes 필요 |
| 씬 카드 효과 배지 | ❌ | - | UI 추가 필요 |
| 효과 프리셋 | ❌ | - | types/animation.ts 필요 |

**관련 타입:**
```typescript
// 14가지 모션
export type MotionType =
  | 'zoomIn' | 'zoomOut' | 'panLeft' | 'panRight'
  | 'zoomInSlow' | 'zoomOutSlow'
  | 'shake' | 'pulse'
  | 'kenBurnsLeftUp' | 'kenBurnsRightDown'
  | 'rotate' | 'tiltShift'
  | 'breathe' | 'float';

// 11가지 전환
export type TransitionType =
  | 'cut'
  | 'fade' | 'crossfade'
  | 'slideLeft' | 'slideRight' | 'slideUp' | 'slideDown'
  | 'zoomFade' | 'blur'
  | 'wipeLeft' | 'wipeRight';
```

### 4.2 목표 기능

```
┌─────────────────────────────────────────────────────────────────────────┐
│                     씬 애니메이션 일괄 설정 시스템                          │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  [기능 1] 씬 카드에 현재 효과 표시                                        │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │ 씬 카드                                                         │   │
│  │ ┌─────────────────────────────────────────────────────────────┐ │   │
│  │ │ [이미지]                                                     │ │   │
│  │ │                                           🔍 줌인            │ │   │
│  │ │                                           ✨ 페이드          │ │   │
│  │ └─────────────────────────────────────────────────────────────┘ │   │
│  └─────────────────────────────────────────────────────────────────┘   │
│                                                                         │
│  [기능 2] 일괄 설정 UI                                                   │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │ ActionBar 또는 별도 패널                                        │   │
│  │                                                                 │   │
│  │  [전체 선택] [선택 해제]  |  선택된 씬: 5개                      │   │
│  │                                                                 │   │
│  │  모션: [▼ 줌인        ]   전환: [▼ 페이드      ]                │   │
│  │                                                                 │   │
│  │  [선택 씬에 적용]  [전체 씬에 적용]                               │   │
│  └─────────────────────────────────────────────────────────────────┘   │
│                                                                         │
│  [기능 3] 효과 프리셋                                                    │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │ [드라마틱] 줌인 + 페이드                                        │   │
│  │ [다이나믹] 흔들림 + 컷                                          │   │
│  │ [부드러움] 호흡 + 크로스페이드                                   │   │
│  │ [켄번스] 켄번스 ↖ + 줌페이드                                     │   │
│  │ [+ 프리셋 저장]                                                 │   │
│  └─────────────────────────────────────────────────────────────────┘   │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

### 4.3 새로운 타입 정의

```typescript
// src/types/animation.ts (신규)

import { MotionType, TransitionType } from './index';

/**
 * 효과 프리셋
 */
export interface EffectPreset {
  id: string;
  name: string;
  icon?: string;
  motionType: MotionType;
  transitionType: TransitionType;
  description?: string;
  isBuiltIn: boolean;  // 기본 제공 vs 사용자 생성
}

/**
 * 기본 프리셋
 */
export const DEFAULT_EFFECT_PRESETS: EffectPreset[] = [
  {
    id: 'dramatic',
    name: '드라마틱',
    icon: '🎬',
    motionType: 'zoomIn',
    transitionType: 'fade',
    description: '강렬한 줌인과 페이드 전환',
    isBuiltIn: true
  },
  {
    id: 'dynamic',
    name: '다이나믹',
    icon: '⚡',
    motionType: 'shake',
    transitionType: 'cut',
    description: '빠른 흔들림과 컷 전환',
    isBuiltIn: true
  },
  {
    id: 'smooth',
    name: '부드러움',
    icon: '🌊',
    motionType: 'breathe',
    transitionType: 'crossfade',
    description: '호흡 효과와 크로스페이드',
    isBuiltIn: true
  },
  {
    id: 'kenburns',
    name: '켄번스',
    icon: '🎞️',
    motionType: 'kenBurnsLeftUp',
    transitionType: 'zoomFade',
    description: '다큐멘터리 스타일 이동',
    isBuiltIn: true
  },
  {
    id: 'float',
    name: '몽환적',
    icon: '☁️',
    motionType: 'float',
    transitionType: 'blur',
    description: '떠다니는 듯한 효과와 블러',
    isBuiltIn: true
  }
];

/**
 * 일괄 설정 옵션
 */
export interface BatchEffectOptions {
  motionType?: MotionType;
  transitionType?: TransitionType;
  applyTo: 'selected' | 'all';
}
```

### 4.4 App.tsx 확장 함수

```typescript
// App.tsx에 추가할 함수들

/**
 * 전체 씬 선택
 */
const selectAllScenes = () => {
  setScenes(prev => prev.map(scene => ({ ...scene, selected: true })));
};

/**
 * 전체 선택 해제
 */
const deselectAllScenes = () => {
  setScenes(prev => prev.map(scene => ({ ...scene, selected: false })));
};

/**
 * 선택된 씬 개수
 */
const selectedSceneCount = useMemo(() =>
  scenes.filter(s => s.selected).length
, [scenes]);

/**
 * 선택된 씬에 모션 적용
 */
const applyMotionToSelectedScenes = (motionType: MotionType) => {
  setScenes(prev => prev.map(scene =>
    scene.selected ? { ...scene, motionType } : scene
  ));
};

/**
 * 선택된 씬에 전환 적용
 */
const applyTransitionToSelectedScenes = (transitionType: TransitionType) => {
  setScenes(prev => prev.map(scene =>
    scene.selected ? { ...scene, transitionType } : scene
  ));
};

/**
 * 전체 씬에 모션 적용
 */
const applyMotionToAllScenes = (motionType: MotionType) => {
  setScenes(prev => prev.map(scene => ({ ...scene, motionType })));
};

/**
 * 전체 씬에 전환 적용
 */
const applyTransitionToAllScenes = (transitionType: TransitionType) => {
  setScenes(prev => prev.map(scene => ({ ...scene, transitionType })));
};

/**
 * 효과 프리셋 적용
 */
const applyEffectPreset = (preset: EffectPreset, applyTo: 'selected' | 'all') => {
  setScenes(prev => prev.map(scene => {
    const shouldApply = applyTo === 'all' || scene.selected;
    return shouldApply ? {
      ...scene,
      motionType: preset.motionType,
      transitionType: preset.transitionType
    } : scene;
  }));
};
```

### 4.5 BatchEffectsPanel 컴포넌트 설계

```typescript
// src/components/BatchEffectsPanel.tsx

interface BatchEffectsPanelProps {
  scenes: Scene[];
  selectedCount: number;
  onSelectAll: () => void;
  onDeselectAll: () => void;
  onApplyMotion: (motion: MotionType, applyTo: 'selected' | 'all') => void;
  onApplyTransition: (transition: TransitionType, applyTo: 'selected' | 'all') => void;
  onApplyPreset: (preset: EffectPreset, applyTo: 'selected' | 'all') => void;
}
```

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    효과 일괄 설정 (BatchEffectsPanel.tsx)                 │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  선택 ──────────────────────────────────────────────────────────────── │
│  [전체 선택] [선택 해제]                    선택된 씬: 5 / 12            │
│                                                                         │
│  ─────────────────────────────────────────────────────────────────────  │
│                                                                         │
│  모션 효과 ─────────────────────────────────────────────────────────── │
│  ┌────┐ ┌────┐ ┌────┐ ┌────┐ ┌────┐ ┌────┐ ┌────┐                      │
│  │🔍  │ │🔎  │ │⬅️  │ │➡️  │ │🎬  │ │🎥  │ │...│                      │
│  │줌인│ │줌아웃│ │좌 │ │우 │ │느린│ │느린│ │   │                      │
│  └────┘ └────┘ └────┘ └────┘ └────┘ └────┘ └────┘                      │
│                                                                         │
│  전환 효과 ─────────────────────────────────────────────────────────── │
│  ┌────┐ ┌────┐ ┌────┐ ┌────┐ ┌────┐ ┌────┐ ┌────┐                      │
│  │✂️  │ │🌅  │ │🔀  │ │⬅️  │ │➡️  │ │🌫️  │ │...│                      │
│  │컷 │ │페이드│ │크로스│ │좌 │ │우 │ │블러│ │   │                      │
│  └────┘ └────┘ └────┘ └────┘ └────┘ └────┘ └────┘                      │
│                                                                         │
│  ─────────────────────────────────────────────────────────────────────  │
│                                                                         │
│  프리셋 ───────────────────────────────────────────────────────────── │
│  ┌───────────┐ ┌───────────┐ ┌───────────┐ ┌───────────┐               │
│  │🎬 드라마틱 │ │⚡ 다이나믹 │ │🌊 부드러움 │ │🎞️ 켄번스  │               │
│  │줌인+페이드│ │흔들림+컷 │ │호흡+크로스│ │켄번스+줌F│               │
│  └───────────┘ └───────────┘ └───────────┘ └───────────┘               │
│                                                                         │
│  ─────────────────────────────────────────────────────────────────────  │
│                                                                         │
│         [선택 씬에 적용]              [전체 씬에 적용]                    │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

### 4.6 씬 카드 효과 배지 추가

```typescript
// App.tsx 씬 카드 렌더링 부분 수정

// 헬퍼 함수
const getMotionLabel = (motion: MotionType): string => {
  return MOTION_OPTIONS.find(o => o.value === motion)?.label || motion;
};

const getTransitionLabel = (transition?: TransitionType): string => {
  if (!transition) return '컷';
  return TRANSITION_OPTIONS.find(o => o.value === transition)?.label || transition;
};

// 씬 카드 렌더링
<div className="scene-card">
  {/* 기존 콘텐츠 */}

  {/* 효과 배지 추가 */}
  <div className="scene-effect-badges">
    <span className="effect-badge motion" title="모션 효과">
      {MOTION_OPTIONS.find(o => o.value === scene.motionType)?.icon || '🎬'}
      {getMotionLabel(scene.motionType)}
    </span>
    <span className="effect-badge transition" title="전환 효과">
      {TRANSITION_OPTIONS.find(o => o.value === scene.transitionType)?.icon || '✂️'}
      {getTransitionLabel(scene.transitionType)}
    </span>
  </div>
</div>
```

### 4.7 CSS 스타일

```css
/* src/index.css에 추가 */

/* 효과 배지 */
.scene-effect-badges {
  position: absolute;
  bottom: 4px;
  right: 4px;
  display: flex;
  gap: 4px;
}

.effect-badge {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 2px 6px;
  border-radius: 4px;
  font-size: 10px;
  background: rgba(0, 0, 0, 0.6);
  color: white;
  backdrop-filter: blur(4px);
}

.effect-badge.motion {
  background: rgba(59, 130, 246, 0.8);
}

.effect-badge.transition {
  background: rgba(168, 85, 247, 0.8);
}

/* BatchEffectsPanel */
.batch-effects-panel {
  padding: 16px;
  background: var(--panel-bg);
  border-radius: 8px;
}

.effects-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(60px, 1fr));
  gap: 8px;
}

.effect-chip {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 8px;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s;
}

.effect-chip:hover {
  background: var(--hover-bg);
}

.effect-chip.selected {
  border-color: var(--primary);
  background: var(--primary-bg);
}

.preset-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
  gap: 8px;
}

.preset-card {
  padding: 12px;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  cursor: pointer;
  text-align: center;
}

.preset-card:hover {
  border-color: var(--primary);
}
```

### 4.8 Phase 8 구현 파일 목록

| 파일 | 작업 | 상태 |
|------|------|------|
| `src/types/animation.ts` | EffectPreset 타입, 기본 프리셋 | **신규** |
| `src/types/index.ts` | animation.ts export 추가 | 수정 |
| `src/App.tsx` | 일괄 설정 함수 추가, 씬 카드 배지 | 수정 |
| `src/components/BatchEffectsPanel.tsx` | 일괄 설정 UI | **신규** |
| `src/index.css` | 효과 배지, 패널 스타일 | 수정 |
| `src/components/layout/ActionBar.tsx` | 일괄 설정 버튼 추가 (옵션) | 수정 |

---

## 5. 구현 우선순위

### 5.1 권장 순서

```
┌─────────────────────────────────────────────────────────────────────────┐
│                          구현 우선순위 맵                                 │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  [즉시 구현 - 낮은 복잡도]                                               │
│  ├── Phase 8.1: 씬 카드 효과 배지 표시                    ~1시간         │
│  └── Phase 8.2: 일괄 선택/해제 함수                        ~30분         │
│                                                                         │
│  [단기 구현 - 중간 복잡도]                                               │
│  ├── Phase 8.3: 일괄 모션/전환 적용 함수                   ~1시간         │
│  ├── Phase 8.4: BatchEffectsPanel 컴포넌트                ~2시간         │
│  ├── Phase 6.1: CustomGlobalStyle 타입 확장               ~30분         │
│  └── Phase 6.2: StyleEditor 컴포넌트                      ~2시간         │
│                                                                         │
│  [중기 구현 - 높은 복잡도]                                               │
│  ├── Phase 6.3: 태그 시스템 구현                          ~2시간         │
│  ├── Phase 6.4: 내보내기/가져오기 기능                    ~2시간         │
│  ├── Phase 6.5: StyleManager 완성                         ~2시간         │
│  └── Phase 8.5: 효과 프리셋 시스템                        ~2시간         │
│                                                                         │
│  [장기 구현 - 높은 복잡도 + API 의존]                                    │
│  ├── Phase 7.1: StyleParserService                        ~3시간         │
│  ├── Phase 7.2: 프롬프트 템플릿 최적화                    ~2시간         │
│  ├── Phase 7.3: SmartStyleInput 컴포넌트                  ~3시간         │
│  └── Phase 7.4: 이미지 분석 통합                          ~2시간         │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘

예상 총 시간: 약 22시간
```

### 5.2 의존성 그래프

```
Phase 8.1 (씬 카드 배지)
    ↓
Phase 8.2 (전체 선택)
    ↓
Phase 8.3 (일괄 적용 함수)
    ↓
Phase 8.4 (BatchEffectsPanel) ────────────→ Phase 8.5 (프리셋)
                                                ↓
                                           Phase 8 완료

Phase 6.1 (타입 확장)
    ↓
Phase 6.2 (StyleEditor)
    ↓
Phase 6.3 (태그 시스템) ─┬─→ Phase 6.4 (내보내기/가져오기)
                        │
                        └─→ Phase 6.5 (StyleManager)
                                    ↓
                               Phase 6 완료

Phase 7.1 (StyleParserService) ─────────→ Phase 7.2 (프롬프트)
                                              ↓
                                         Phase 7.3 (SmartStyleInput)
                                              ↓
                                         Phase 7.4 (이미지 분석)
                                              ↓
                                         Phase 7 완료
```

---

## 6. 파일별 변경 계획

### 6.1 신규 파일

| 파일 | Phase | 역할 |
|------|-------|------|
| `src/types/animation.ts` | 8 | 효과 프리셋 타입 |
| `src/components/BatchEffectsPanel.tsx` | 8 | 일괄 설정 UI |
| `src/components/settings/StyleEditor.tsx` | 6 | 스타일 편집 모달 |
| `src/components/settings/StyleManager.tsx` | 6 | 스타일 관리 UI |
| `src/utils/styleExport.ts` | 6 | 내보내기/가져오기 |
| `src/services/StyleParserService.ts` | 7 | LLM 스타일 파서 |
| `src/prompts/styleParser.ts` | 7 | LLM 프롬프트 템플릿 |
| `src/components/settings/SmartStyleInput.tsx` | 7 | 스마트 입력 UI |

### 6.2 수정 파일

| 파일 | Phase | 변경 내용 |
|------|-------|----------|
| `src/types/settings.ts` | 6 | CustomGlobalStyle, CustomCharacter 확장 |
| `src/types/index.ts` | 6, 8 | animation.ts export 추가 |
| `src/contexts/SettingsContext.tsx` | 6 | 스타일 CRUD, 검색, 내보내기 |
| `src/App.tsx` | 8 | 일괄 설정 함수, 씬 카드 배지 |
| `src/index.css` | 8 | 효과 배지, 패널 스타일 |
| `src/components/settings/SettingsPanel.tsx` | 6, 7 | StyleManager, SmartStyleInput 탭 |
| `src/components/layout/ActionBar.tsx` | 8 | 일괄 설정 버튼 (옵션) |

---

## 7. 작업 체크리스트

### Phase 6: 스타일 관리 강화 (완료)

- [x] **6.1** types/settings.ts - CustomGlobalStyle, CustomCharacter 타입 확장
  - [x] ~~basePreset 필드~~ (이미 존재)
  - [x] ~~tags 배열~~ (이미 존재)
  - [x] ~~createdAt 필드~~ (이미 존재)
  - [x] ~~source 필드~~ (이미 존재)
  - [x] icon?: string 필드 추가
  - [x] updatedAt: string 필드 추가
  - [x] thumbnailData?: string 필드 추가 (CustomCharacter만)
  - [x] source 타입에 'import' 추가
  - [x] StyleExportData 타입 추가
  - [x] StyleImportResult 타입 추가
- [x] **6.2** StyleEditor.tsx 컴포넌트 생성
  - [x] 이름 편집
  - [x] 프롬프트 편집
  - [x] 기반 프리셋 선택
  - [x] 태그 편집 (추가/삭제)
  - [x] 아이콘 선택
  - [x] 저장/취소/삭제 버튼
- [x] **6.3** SettingsContext 확장
  - [x] updateCustomGlobalStyle 함수 추가
  - [x] updateCustomCharacter 함수 추가
- [x] **6.4** styleExport.ts 유틸리티 생성
  - [x] exportStyles 함수
  - [x] parseStyleImport 함수
  - [x] validateStyle 함수
  - [x] mergeStyles 함수
  - [x] replaceStyles 함수
  - [x] importStyles 함수
  - [x] downloadStyleFile 헬퍼
  - [x] readStyleFile 헬퍼
  - [x] searchStyles 함수
- [x] **6.5** StyleManager.tsx 컴포넌트 생성
  - [x] 스타일 목록 표시 (화풍/캐릭터 분리)
  - [x] 추가/편집/삭제 버튼
  - [x] 검색 입력
  - [x] 내보내기/가져오기 버튼 (병합/교체 모드)
  - [x] 알림 시스템
- [x] **6.6** SettingsPanel 통합
  - [x] StyleManager 컴포넌트 연동

### Phase 7: 스마트 스타일 입력 ✅ 완료 (2026-01-12)

> **구현 위치 참고**:
> - IPC 핸들러: `electron/ipc/api-handlers.ts:1278-1366` (`parse-style` 핸들러)
> - Preload 노출: `electron/preload.ts:95,415` (`parseStyle`)
> - 프롬프트 템플릿: `src/prompts/styleParser.ts`
> - UI 컴포넌트: `src/components/settings/SmartStyleInput.tsx`
> - 타입 정의: `src/types/index.ts:368-397` (`StyleParseRequest`, `StyleParseResult`)
> - 통합: `src/components/settings/StyleManager.tsx:34,283-287,317-323`

- [x] **7.1** StyleParserService.ts 생성 → `electron/ipc/api-handlers.ts`에 IPC 핸들러로 구현
  - [x] parse() 메인 함수 → `parse-style` IPC 핸들러
  - [x] parseJson() 직접 파싱 → 텍스트 모드로 구현
  - [x] parseNaturalLanguage() Gemini 연동 → `buildTextParserPrompt()` 사용
  - [x] parseImage() Vision 연동 → `buildVisionParserPrompt()` + `imageData` 사용
  - [x] 결과 캐싱 → 세션 내 캐싱 구현
- [x] **7.2** styleParser.ts 프롬프트 템플릿
  - [x] STYLE_PARSER_PROMPT
  - [x] VISION_STYLE_PROMPT
  - [x] 응답 파싱 헬퍼 (`extractJsonFromResponse`, `normalizeParsedStyle`, `validatePresetId`)
- [x] **7.3** SmartStyleInput.tsx 컴포넌트
  - [x] 탭 UI (자연어/JSON/이미지)
  - [x] 입력 영역
  - [x] 분석 버튼
  - [x] 결과 미리보기
  - [x] confidence 표시
  - [x] 수정/저장/취소
- [x] **7.4** 이미지 분석 통합
  - [x] 이미지 업로드 UI (Base64 변환)
  - [x] Vision API 호출 (Gemini `gemini-2.0-flash-exp`)
  - [x] 결과 표시 (ParsedStyleResult)

### Phase 8: 씬 애니메이션 일괄 설정 ✅ 완료 (2026-01-12)

- [x] **8.1** 씬 카드 효과 배지 표시
  - [x] MOTION_OPTIONS/TRANSITION_OPTIONS 활용 (헬퍼 불필요)
  - [x] 배지 렌더링 (App.tsx)
  - [x] CSS 스타일 (index.css)
- [x] **8.2** 전체 선택/해제 함수
  - [x] selectAllScenes()
  - [x] deselectAllScenes()
  - [x] selectedSceneCount useMemo
- [x] **8.3** 일괄 적용 함수
  - [x] applyMotionToSelectedScenes()
  - [x] applyTransitionToSelectedScenes()
  - [x] applyMotionToAllScenes()
  - [x] applyTransitionToAllScenes()
- [x] **8.4** BatchEffectsPanel.tsx 컴포넌트
  - [x] 선택 상태 표시
  - [x] 모션 그리드
  - [x] 전환 그리드
  - [x] 적용 버튼 (선택/전체)
  - [x] 적용 모드 토글 (selected/all)
- [x] **8.5** 효과 프리셋 시스템
  - [x] types/animation.ts 생성
  - [x] EffectPreset 타입
  - [x] DEFAULT_EFFECT_PRESETS (5개)
  - [x] applyEffectPreset() 함수
  - [x] 프리셋 UI (preset-grid)

---

## 부록: 빠른 시작 가이드

### Phase 8 먼저 시작하기 (권장)

Phase 8은 의존성이 적고 즉시 사용자 경험을 개선할 수 있습니다:

```bash
# 1. 타입 파일 생성
touch src/types/animation.ts

# 2. 일괄 설정 함수 App.tsx에 추가

# 3. 씬 카드 배지 렌더링

# 4. BatchEffectsPanel 컴포넌트 생성

# 5. CSS 스타일 추가
```

### Phase 6 시작하기

```bash
# 1. types/settings.ts 타입 확장

# 2. StyleEditor.tsx 생성

# 3. styleExport.ts 유틸리티 생성

# 4. StyleManager.tsx 생성

# 5. SettingsPanel에 탭 추가
```

### Phase 7 시작하기

```bash
# 1. prompts/styleParser.ts 템플릿 생성

# 2. services/StyleParserService.ts 생성

# 3. SmartStyleInput.tsx 컴포넌트 생성

# 4. StyleManager에 통합
```

---

**문서 버전**: 1.0.0
**작성일**: 2026-01-12
**다음 세션에서 사용**: 이 문서를 참조하여 각 Phase 구현 진행
