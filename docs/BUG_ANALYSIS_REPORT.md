# 참조 이미지 버그 분석 리포트

## 문제 현황
- **증상**: 참조 이미지를 설정했음에도 생성된 이미지에 "동그란 스틱맨 머리"가 나옴
- **예상 원인**: 참조 이미지 데이터가 API까지 전달되지 않음

---

## 데이터 흐름 전체 추적

```
[ReferenceImageManager.tsx]
        ↓ (이미지 업로드/샘플 추가)
        ↓ base64 데이터 생성
        ↓
[SettingsContext.tsx]
        ↓ updateImageGeneration() 호출
        ↓ deepMerge로 상태 업데이트
        ↓
[App.tsx - buildPromptForScene()]
        ↓ hasNewSettings 조건 체크 ← ⚠️ 핵심 분기점
        ↓ buildImagePromptWithSettings() 호출
        ↓
[promptBuilder.ts - buildReferencePrompts()]
        ↓ enabled 이미지 필터링
        ↓ imageData 추출
        ↓
[electronAPI.generateImage()]
        ↓ referenceImages 배열 전달
        ↓
[api-handlers.ts 또는 mockElectronAPI.ts]
        ↓ base64 파싱
        ↓ Gemini API 호출
        ↓
[결과 이미지]
```

---

## 1단계: 참조 이미지 업로드 (ReferenceImageManager.tsx)

### 파일 위치
`src/components/settings/ReferenceImageManager.tsx`

### 사용자 이미지 업로드 (Line 229-270)
```typescript
const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, type: ReferenceImageType) => {
  // ... FileReader로 base64 변환
  reader.onload = () => {
    const imageData = reader.result as string;  // ← base64 데이터
    const newImage: ReferenceImage = {
      id: `ref-${Date.now()}`,
      type,
      name: file.name.replace(/\.[^/.]+$/, ''),
      imageData,        // ← 여기에 base64 저장됨
      enabled: true,    // ← 기본값 true
      // ...
    };
    // ...
    updateReferenceImages(type, updatedImages);
  };
};
```

### 샘플 캐릭터 추가 (Line 409-492)
```typescript
const addSampleCharacter = async (sampleId: string) => {
  const result = await window.electronAPI.readStaticImage(sample.path);
  // result.data가 base64 형식
  const newImage: ReferenceImage = {
    id: `sample-${sample.id}-${Date.now()}`,
    type: 'character',
    name: sample.name,
    imageData: result.data,  // ← base64 데이터
    enabled: true,
    // ...
  };
};
```

### 검증 방법
브라우저 콘솔에서:
```javascript
// React DevTools 또는 콘솔에서 확인
// 이미지가 추가되면 SettingsContext의 상태 확인
```

---

## 2단계: 설정 상태 관리 (SettingsContext.tsx)

### 파일 위치
`src/contexts/SettingsContext.tsx`

### updateImageGeneration 함수 (Line 591-594)
```typescript
const updateImageGeneration = useCallback((updates: Partial<ImageGenerationSettings>) => {
  setState(prev => ({
    ...prev,
    imageGeneration: deepMerge(prev.imageGeneration, updates)
  }));
}, []);
```

### deepMerge 함수 (Line 112-141)
```typescript
const deepMerge = <T extends Record<string, unknown>>(target: T, source: Partial<T>): T => {
  const output = { ...target };
  for (const key of Object.keys(source) as (keyof T)[]) {
    const sourceValue = source[key];
    const targetValue = target[key];
    if (Array.isArray(sourceValue)) {
      output[key] = sourceValue as T[keyof T];  // ← 배열은 교체됨 (병합 아님)
    }
    // ...
  }
  return output;
};
```

### ⚠️ 잠재적 문제점 #1
`deepMerge`는 중첩 객체의 배열을 제대로 처리하는가?
- `referenceImages.characters`는 중첩 객체 안의 배열
- 테스트 필요

### 검증 방법
```javascript
// 브라우저 콘솔에서 설정 상태 확인
// React DevTools → SettingsContext → imageGeneration.referenceImages
```

---

## 3단계: 프롬프트 빌드 (App.tsx)

### 파일 위치
`src/App.tsx`

### buildPromptForScene 함수 (Line 247-302)

### ⚠️ 핵심 분기점: hasNewSettings (Line 257-261)
```typescript
const hasNewSettings = imageGeneration.promptModules.some(m => m.enabled) ||
  imageGeneration.referenceImages.characters.some(c => c.enabled !== false) ||
  imageGeneration.referenceImages.backgrounds.some(b => b.enabled !== false) ||
  imageGeneration.referenceImages.styles.some(s => s.enabled !== false) ||
  imageGeneration.referenceImages.objects.some(o => o.enabled !== false);

if (hasNewSettings) {
  // ✅ 새 시스템 사용 - 참조 이미지 포함
  const result = buildImagePromptWithSettings(visualPrompt, imageGeneration, {
    storyContext: settings.story.summary || undefined,
    mainCharacters: settings.story.mainCharacters.length > 0
      ? settings.story.mainCharacters : undefined
  });
  return { prompt: result.prompt, referenceImages: result.images };
} else {
  // ❌ 레거시 시스템 - 참조 이미지 무시됨!
  const legacyPrompt = buildImagePromptLegacy(visualPrompt, styleConfig);
  return { prompt: legacyPrompt, referenceImages: [] };  // ← 빈 배열!
}
```

### ⚠️ 잠재적 문제점 #2 - 가장 유력한 원인
**`hasNewSettings`가 false이면 참조 이미지가 완전히 무시됨!**

이 조건이 false가 되는 경우:
1. `referenceImages.characters` 배열이 비어있음
2. 모든 캐릭터의 `enabled`가 `false`임
3. SettingsContext에서 referenceImages가 제대로 업데이트되지 않음

### 검증 방법
`src/App.tsx` Line 257에 디버그 로그 추가:
```typescript
console.log('=== hasNewSettings 체크 ===');
console.log('characters:', imageGeneration.referenceImages.characters);
console.log('characters.length:', imageGeneration.referenceImages.characters.length);
console.log('any enabled?:', imageGeneration.referenceImages.characters.some(c => c.enabled !== false));
console.log('hasNewSettings:', hasNewSettings);
```

---

## 4단계: 참조 이미지 추출 (promptBuilder.ts)

### 파일 위치
`src/utils/promptBuilder.ts`

### buildReferencePrompts 함수 (Line 39-100)
```typescript
export const buildReferencePrompts = (
  references: {
    characters: ReferenceImage[];
    backgrounds: ReferenceImage[];
    styles: ReferenceImage[];
    objects: ReferenceImage[];
    globalStrength: number;
  }
): { prompt: string; images: string[] } => {
  const parts: string[] = [];
  const images: string[] = [];

  // enabled !== false 로 필터링 (undefined도 true로 취급)
  const enabledCharacters = references.characters.filter(c => c.enabled !== false);

  if (enabledCharacters.length > 0) {
    // 설명 텍스트 생성
    const charDescriptions = enabledCharacters
      .filter(c => c.description)
      .map(c => `${c.name}: ${c.description}`)
      .join('; ');

    if (charDescriptions) {
      parts.push(`[Character References: ${charDescriptions}]`);
    }

    // ✅ 여기서 imageData 추출
    images.push(...enabledCharacters.map(c => c.imageData));
  }
  // ...
  return { prompt: parts.join('\n'), images };
};
```

### 검증 방법
`buildReferencePrompts` 시작 부분에 로그 추가:
```typescript
console.log('=== buildReferencePrompts 호출 ===');
console.log('characters 입력:', references.characters);
console.log('enabled characters:', references.characters.filter(c => c.enabled !== false));
```

---

## 5단계: 이미지 생성 호출 (App.tsx)

### generateSceneImage 함수 (Line 402-448)
```typescript
const generateSceneImage = useCallback(async (sceneId: string) => {
  // ...
  const { prompt, referenceImages } = buildPromptForScene(scene);

  console.log('생성 호출:', { prompt: prompt.substring(0, 100), referenceImages: referenceImages?.length });

  const result = await window.electronAPI.generateImage(prompt, {
    style: settings.imageGeneration.style.baseStyle,
    aspectRatio: settings.imageGeneration.aspectRatio,
    referenceImages,  // ← 여기서 전달
  });
  // ...
}, [scenes, settings, buildPromptForScene]);
```

### 검증 방법
Line 420 근처에 로그 추가:
```typescript
console.log('=== generateSceneImage 호출 ===');
console.log('referenceImages 개수:', referenceImages?.length);
console.log('referenceImages 미리보기:', referenceImages?.map(img => img.substring(0, 50)));
```

---

## 6단계: API 핸들러 (api-handlers.ts / mockElectronAPI.ts)

### Electron 모드: api-handlers.ts

#### 파일 위치
`electron/ipc/api-handlers.ts`

#### generate-image 핸들러 (Line 814-1088)

#### 참조 이미지 처리 (Line 874-968)
```typescript
if (options?.referenceImages && options.referenceImages.length > 0) {
  logger.info('참조 이미지 처리 시작:', options.referenceImages.length);

  const imageParts: Array<{ inlineData: { mimeType: string; data: string } }> = [];

  for (const imgData of options.referenceImages) {
    // base64 데이터 URL 파싱
    const base64Match = imgData.match(/^data:([^;]+);base64,(.+)$/);

    if (base64Match) {
      const mimeType = base64Match[1];
      const base64Data = base64Match[2];
      imageParts.push({
        inlineData: { mimeType, data: base64Data }
      });
    } else {
      // 레거시: 파일 경로인 경우
      // ...파일 읽기 시도
    }
  }

  if (imageParts.length > 0) {
    // Gemini API에 이미지 포함하여 호출
    contents = [
      ...imageParts.map(ip => ({ inlineData: ip.inlineData })),
      { text: `Using these reference images..., generate: ${prompt}` }
    ];
  }
}
```

### 웹 개발 모드: mockElectronAPI.ts

#### 파일 위치
`src/mocks/mockElectronAPI.ts`

#### generateImage 함수 (Line 214-359)

#### 참조 이미지 처리 (Line 237-274)
```typescript
if (options?.referenceImages && options.referenceImages.length > 0) {
  console.log('[MockAPI] 참조 이미지 처리:', options.referenceImages.length);

  for (const imgData of options.referenceImages) {
    const base64Match = imgData.match(/^data:([^;]+);base64,(.+)$/);
    if (base64Match) {
      parts.push({
        inlineData: {
          mimeType: base64Match[1],
          data: base64Match[2]
        }
      });
    }
  }

  parts.push({
    text: `Using these reference images for style and character consistency, generate: ${fullPrompt}`
  });
}
```

### 검증 방법
mockElectronAPI.ts Line 237에 이미 로그가 있음. 콘솔 확인.

---

## 잠재적 버그 포인트 요약

### 1. deepMerge 중첩 객체 처리 (가능성: 중)
- 위치: `SettingsContext.tsx` Line 112-141
- 문제: `referenceImages.characters` 같은 중첩 배열이 제대로 병합되는가?

### 2. hasNewSettings 조건 실패 (가능성: 높음) ⚠️
- 위치: `App.tsx` Line 257-261
- 문제: 조건이 false면 참조 이미지 완전 무시됨
- 원인: characters 배열이 비어있거나 enabled가 모두 false

### 3. base64 파싱 실패 (가능성: 낮음)
- 위치: `api-handlers.ts` Line 874-968, `mockElectronAPI.ts` Line 237-274
- 문제: base64 정규식 매칭 실패

### 4. Electron 모드에서 파일 경로 문제 (가능성: 중)
- 위치: `api-handlers.ts` Line 920-960
- 문제: 레거시 파일 경로가 base64로 변환되지 않음

---

## "생성" 버튼 로딩 애니메이션 설명

### 위치
`src/App.tsx` Line 697-726

### 코드
```typescript
const workflowSteps = [
  { id: 'scenes', label: t('workflowSteps.scenes'), status: hasScenes ? 'completed' : 'pending' },
  { id: 'images', label: t('workflowSteps.images'), status: allImagesReady ? 'completed' : (hasScenes ? 'active' : 'pending') },
  // ...
];
```

### 설명
- **상태 "active"** = 로딩 애니메이션 표시
- 조건: `hasScenes = true` AND `allImagesReady = false`
- 의미: 씬은 있지만 이미지가 아직 모두 준비되지 않음
- **이것은 정상 동작입니다!** 이미지 생성이 진행 중이거나 대기 중임을 표시

### 로딩이 멈추는 조건
- 모든 씬에 이미지가 생성되면 `allImagesReady = true`가 되어 "completed" 상태로 변경

---

## 디버깅 순서

### 1단계: hasNewSettings 확인
`App.tsx` Line 257에 다음 추가:
```typescript
console.log('🔍 hasNewSettings 체크:', {
  characters: imageGeneration.referenceImages.characters,
  hasNewSettings
});
```

### 2단계: 브라우저 콘솔 확인
1. 참조 이미지 추가
2. 이미지 생성 실행
3. 콘솔에서 로그 확인

### 3단계: SettingsContext 상태 확인
React DevTools에서 SettingsProvider의 state 확인:
- `imageGeneration.referenceImages.characters` 배열이 비어있는지
- 각 항목의 `enabled` 값이 true인지

---

## 권장 수정사항

### 즉시 적용할 수 있는 디버그 코드

`src/App.tsx` Line 255 근처에 추가:
```typescript
// 디버그: 참조 이미지 상태 확인
useEffect(() => {
  console.log('📸 참조 이미지 상태:', {
    characters: settings.imageGeneration.referenceImages.characters.length,
    backgrounds: settings.imageGeneration.referenceImages.backgrounds.length,
    styles: settings.imageGeneration.referenceImages.styles.length,
    objects: settings.imageGeneration.referenceImages.objects.length,
    characterDetails: settings.imageGeneration.referenceImages.characters.map(c => ({
      name: c.name,
      enabled: c.enabled,
      hasImageData: !!c.imageData && c.imageData.length > 0
    }))
  });
}, [settings.imageGeneration.referenceImages]);
```

---

## 결론

가장 유력한 원인은 **#2: hasNewSettings 조건 실패**입니다.

`App.tsx`의 `buildPromptForScene` 함수에서:
- `hasNewSettings`가 false이면 레거시 모드로 빠지면서 참조 이미지가 완전히 무시됨
- 이 조건이 false가 되는 이유는 `referenceImages.characters` 배열이 비어있거나 SettingsContext에서 제대로 업데이트되지 않았기 때문

**검증 방법**: 아래 콘솔 명령어를 사용하세요.

---

## 즉시 사용 가능한 콘솔 디버깅 명령어

### 브라우저 개발자 도구 (F12) 콘솔에서 실행:

```javascript
// 1. 디버그 요약 출력
window.__debugRefImages.printSummary()

// 2. 전체 디버그 로그 확인
window.__debugRefImages.getLogs()

// 3. 디버그 로그 JSON 내보내기 (저장용)
console.log(window.__debugRefImages.exportLogs())

// 4. 디버그 로그 초기화
window.__debugRefImages.clearLogs()
```

### 이미 추가된 디버그 로그 위치

현재 코드에는 이미 디버그 로그가 포함되어 있습니다:

1. **`src/utils/debugReferenceImages.ts`** - 디버그 유틸리티
2. **`src/App.tsx`** Line 252-253, 297-299 - `buildPromptForScene` 호출 시 로그
3. **`src/App.tsx`** Line 416-426 - `generateSceneImage` API 호출 시 로그

### 확인해야 할 콘솔 출력

이미지 생성 시 콘솔에서 다음 로그를 확인하세요:

```
🔍 [1단계] ImageGeneration 상태
├── characters: X개 (활성: Y개)
│   ├── ✅ [0] 캐릭터이름 - 📷 (strength: 0.8)
│   │       imageData: data:image/png;base64,iVBORw...
├── 전역 강도: 0.8
└── 총 X개 이미지, Y개 활성화

🔧 [2단계] buildPromptForScene 결과
├── 프롬프트: [Story Context]...
└── 참조 이미지 배열: Y개
    └── [0] 📷 Base64: data:image/png;base64,iVBORw...

📤 [3단계] generateImage API 호출
├── 프롬프트: ...
├── 옵션:
│   ├── style: ...
│   └── referenceImages: Y개
└── 참조 이미지 상세:
    └── [0] ✅ Base64 - 123456 bytes

📥 [4단계] generateImage 응답
└── 성공!
```

### 문제 진단 체크리스트

**1단계에서 확인:**
- [ ] characters 개수가 0인가? → 이미지가 추가되지 않음
- [ ] 활성 개수가 0인가? → 모든 이미지가 비활성화됨
- [ ] imageData가 "⚠️없음"인가? → base64 데이터 저장 실패

**2단계에서 확인:**
- [ ] 참조 이미지 배열이 0개인가? → hasNewSettings 조건 실패

**3단계에서 확인:**
- [ ] referenceImages가 "❌ undefined"인가? → 전달 실패

---

## 문제 해결 시나리오

### 시나리오 A: 1단계에서 characters가 0개

**원인**: 이미지가 SettingsContext에 저장되지 않음
**해결**: ReferenceImageManager에서 이미지 추가 후 React DevTools로 상태 확인

### 시나리오 B: 1단계에서 활성 개수가 0개

**원인**: 모든 캐릭터의 `enabled`가 false
**해결**: 참조 이미지 관리에서 이미지 옆 체크박스 활성화

### 시나리오 C: 2단계에서 참조 이미지 배열이 0개

**원인**: `hasNewSettings` 조건이 false
**해결**: App.tsx Line 257-261 조건 확인

### 시나리오 D: 3단계에서 referenceImages가 undefined

**원인**: buildPromptForScene 반환값 문제
**해결**: App.tsx Line 419-420 확인
