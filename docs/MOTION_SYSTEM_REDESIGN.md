# 씬별 모션 시스템 재설계 문서

**작성일**: 2026-01-14
**버전**: v1.0
**상태**: 설계 완료 - 구현 대기
**우선순위**: Critical

---

## 1. Executive Summary

현재 FFmpeg 직접 인코딩 경로로 전환되었으나, 씬별 모션 설정이 제대로 전달되지 않는 문제가 발견되었다.

### 핵심 문제점

| 구분 | 문제 | 영향 |
|------|------|------|
| 데이터 전달 단절 | `motionIntensity`, `motionFrequency`가 FFmpeg까지 전달 안됨 | 사용자 설정 무시됨 |
| 모션 타입 불완전 | 14가지 중 4가지 미구현 | `shake`, `pulse`, `rotate`, `tiltShift` 동작 안함 |
| 하드코딩 강도 | 모션 강도가 고정값 | 커스터마이징 불가 |

### 수정 범위

```
preload.ts          → DirectSceneData 타입 확장
types/index.ts      → DirectEncodeOptions 동기화
App.tsx             → ffmpegScenes 변환 시 필드 포함
FFmpegService.ts    → 동적 강도 지원 + 누락 모션 구현
```

---

## 2. 현재 아키텍처 분석

### 2.1 인코딩 데이터 흐름

```
┌─────────────────────────────────────────────────────────────────┐
│  Scene (types/index.ts)                                         │
│  ├─ motionType: MotionType (14가지)                             │
│  ├─ motionIntensity?: number (0.01~0.5)     ← 사용자 설정       │
│  └─ motionFrequency?: number (0.1~15)       ← 사용자 설정       │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│  App.tsx exportVideo() Line 1159-1171                           │
│  sceneData = selectedScenes.map(scene => ({                     │
│    ...                                                          │
│    motionIntensity: scene.motionIntensity,  ✅ 포함             │
│    motionFrequency: scene.motionFrequency,  ✅ 포함             │
│  }))                                                            │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│  App.tsx ffmpegScenes 변환 Line 1199-1206                       │
│  return {                                                       │
│    id, imageData, motionType, transitionType, subtitles         │
│    ❌ motionIntensity 누락!                                     │
│    ❌ motionFrequency 누락!                                     │
│  }                                                              │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│  preload.ts DirectSceneData Line 331-336                        │
│  interface DirectSceneData {                                    │
│    id, imageData, motionType?, transitionType?, subtitles       │
│    ❌ motionIntensity 필드 없음!                                │
│    ❌ motionFrequency 필드 없음!                                │
│  }                                                              │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│  FFmpegService.ts getSmoothMotionFilter Line 564-675            │
│  - ZOOM_STRONG = 0.15      ← 하드코딩                           │
│  - ZOOM_MEDIUM = 0.08      ← 하드코딩                           │
│  - PAN_RANGE = 0.10        ← 하드코딩                           │
│  ❌ motionIntensity 매개변수 없음!                              │
│  ❌ motionFrequency 매개변수 없음!                              │
└─────────────────────────────────────────────────────────────────┘
```

### 2.2 모션 타입 지원 현황

**types/index.ts 정의 (14가지)**:
```typescript
export type MotionType =
  | 'zoomIn' | 'zoomOut' | 'panLeft' | 'panRight'
  | 'zoomInSlow' | 'zoomOutSlow'
  | 'shake' | 'pulse'
  | 'kenBurnsLeftUp' | 'kenBurnsRightDown'
  | 'rotate' | 'tiltShift'
  | 'breathe' | 'float';
```

**FFmpegService.ts 구현 현황**:

| 모션 타입 | 구현 | 현재 동작 | 강도 파라미터 |
|----------|------|----------|--------------|
| `static` | ✅ | BASE(1.25) 고정 줌 | 없음 |
| `zoomIn` | ✅ | BASE + ease * 0.15 | 하드코딩 0.15 |
| `zoomOut` | ✅ | (BASE+0.15) - ease * 0.15 | 하드코딩 0.15 |
| `zoomInSlow` | ✅ | BASE + ease * 0.08 | 하드코딩 0.08 |
| `zoomOutSlow` | ✅ | (BASE+0.08) - ease * 0.08 | 하드코딩 0.08 |
| `panLeft` | ✅ | BASE+0.20, x 이동 | 하드코딩 0.10 |
| `panRight` | ✅ | BASE+0.20, x 이동 | 하드코딩 0.10 |
| `kenBurnsLeftUp` | ✅ | 줌 + 대각선 이동 | 하드코딩 |
| `kenBurnsRightDown` | ✅ | 줌아웃 + 대각선 이동 | 하드코딩 |
| `breathe` | ✅ | sin 기반 줌 펄스 | 하드코딩 0.20 |
| `float` | ✅ | sin 기반 상하 이동 | 하드코딩 0.08 |
| **`shake`** | ❌ | default로 폴백 (static) | - |
| **`pulse`** | ❌ | default로 폴백 (static) | - |
| **`rotate`** | ❌ | default로 폴백 (static) | - |
| **`tiltShift`** | ❌ | default로 폴백 (static) | - |

---

## 3. 수정 설계

### 3.1 Phase 1: 타입 정의 동기화

#### 3.1.1 preload.ts DirectSceneData 수정

**파일**: `electron/preload.ts`
**위치**: Line 331-336

```typescript
// 수정 전
interface DirectSceneData {
  id: string;
  imageData: string;
  motionType?: string;
  transitionType?: string;
  subtitles: DirectSubtitleData[];
}

// 수정 후
interface DirectSceneData {
  id: string;
  imageData: string;
  motionType?: string;
  transitionType?: string;
  motionIntensity?: number;   // 추가: 0.01 ~ 0.5
  motionFrequency?: number;   // 추가: 0.1 ~ 15
  subtitles: DirectSubtitleData[];
}
```

#### 3.1.2 types/index.ts DirectEncodeOptions 동기화

**파일**: `src/types/index.ts`
**위치**: Line 363-370

```typescript
// 수정 전
scenes: Array<{
  id: string;
  imageData: string;
  motionType?: string;
  transitionType?: string;
  subtitles: Array<{...}>;
}>;

// 수정 후
scenes: Array<{
  id: string;
  imageData: string;
  motionType?: string;
  transitionType?: string;
  motionIntensity?: number;   // 추가
  motionFrequency?: number;   // 추가
  subtitles: Array<{...}>;
}>;
```

### 3.2 Phase 2: App.tsx 데이터 전달 수정

**파일**: `src/App.tsx`
**위치**: Line 1199-1206

```typescript
// 수정 전
return {
  id: scene.id,
  imageData: scene.imageData,
  motionType: scene.motionType,
  transitionType: 'fade',
  subtitles: validSubtitles
};

// 수정 후
return {
  id: scene.id,
  imageData: scene.imageData,
  motionType: scene.motionType,
  transitionType: 'fade',
  motionIntensity: scene.motionIntensity,   // 추가
  motionFrequency: scene.motionFrequency,   // 추가
  subtitles: validSubtitles
};
```

### 3.3 Phase 3: FFmpegService.ts 모션 시스템 개선

#### 3.3.1 getSmoothMotionFilter 시그니처 변경

**파일**: `electron/services/FFmpegService.ts`
**위치**: Line 564-569

```typescript
// 수정 전
private getSmoothMotionFilter(
  motionType: string,
  duration: number,
  fps: number,
  resolution: { width: number; height: number }
): string

// 수정 후
private getSmoothMotionFilter(
  motionType: string,
  duration: number,
  fps: number,
  resolution: { width: number; height: number },
  intensity?: number,    // 추가: 사용자 정의 강도
  frequency?: number     // 추가: 사용자 정의 주파수
): string
```

#### 3.3.2 기본값 함수 추가

```typescript
/**
 * 모션 타입별 기본 강도 반환
 */
private getDefaultIntensity(motionType: string): number {
  const defaults: Record<string, number> = {
    'static': 0,
    'zoomIn': 0.15,
    'zoomOut': 0.15,
    'zoomInSlow': 0.08,
    'zoomOutSlow': 0.08,
    'panLeft': 0.10,
    'panRight': 0.10,
    'kenBurnsLeftUp': 0.15,
    'kenBurnsRightDown': 0.15,
    'breathe': 0.05,
    'float': 0.05,
    'shake': 0.015,
    'pulse': 0.08,
    'rotate': 0.10,
    'tiltShift': 0.15
  };
  return defaults[motionType] ?? 0.08;
}

/**
 * 모션 타입별 기본 주파수 반환 (Hz)
 */
private getDefaultFrequency(motionType: string): number {
  const defaults: Record<string, number> = {
    'static': 0,
    'shake': 8,
    'pulse': 2,
    'breathe': 0.5,
    'float': 0.3,
    'rotate': 0.2
  };
  return defaults[motionType] ?? 1;
}
```

#### 3.3.3 동적 강도 적용 (getSmoothMotionFilter 내부)

```typescript
// 기존 하드코딩 삭제
// const ZOOM_STRONG = 0.15;
// const ZOOM_MEDIUM = 0.08;
// const PAN_RANGE = 0.10;

// 동적 강도 계산
const effectiveIntensity = intensity ?? this.getDefaultIntensity(motionType);
const effectiveFrequency = frequency ?? this.getDefaultFrequency(motionType);

// 모션 타입별 강도 매핑
const ZOOM_INTENSITY = effectiveIntensity;
const PAN_RANGE = effectiveIntensity;
```

#### 3.3.4 누락된 모션 타입 구현

```typescript
case 'shake':
  // 고주파 무작위 진동
  // freq: 기본 8Hz, intensity로 진폭 조절
  const shakeFreq = effectiveFrequency;
  const shakeAmp = effectiveIntensity;
  zoompanFilter = makeZoompan(
    `${BASE}`,
    `iw/2-(iw/zoom/2)+sin(2*PI*${shakeFreq}*on/${fps})*iw*${shakeAmp}`,
    `ih/2-(ih/zoom/2)+cos(2*PI*${shakeFreq}*on/${fps})*ih*${shakeAmp}`
  );
  break;

case 'pulse':
  // 줌 펄스 (확대/축소 반복)
  const pulseFreq = effectiveFrequency;
  const pulseAmp = effectiveIntensity;
  zoompanFilter = makeZoompan(
    `${BASE}+sin(2*PI*${pulseFreq}*on/${fps})*${pulseAmp}`
  );
  break;

case 'rotate':
  // 회전 효과 (줌+팬 조합으로 유사 구현)
  // zoompan은 실제 회전 불가, 원형 팬으로 대체
  const rotateAmp = effectiveIntensity;
  zoompanFilter = makeZoompan(
    `${BASE}+${rotateAmp}*0.5`,
    `iw/2-(iw/zoom/2)+sin(2*PI*on/${d})*iw*${rotateAmp}`,
    `ih/2-(ih/zoom/2)+cos(2*PI*on/${d})*ih*${rotateAmp}`
  );
  break;

case 'tiltShift':
  // 줌인하면서 y 이동 (카메라 틸트 효과)
  const tiltAmp = effectiveIntensity;
  zoompanFilter = makeZoompan(
    `${BASE}+${ease}*${tiltAmp}*2`,
    cx,
    `ih/2-(ih/zoom/2)+(1-${ease})*ih*${tiltAmp}`
  );
  break;
```

#### 3.3.5 createMotionClip 수정

**위치**: Line 856-861

```typescript
// 수정 전
const motionFilter = this.getSmoothMotionFilter(
  image.motionType || 'zoomInSlow',
  image.duration,
  outputFps,
  { width, height }
);

// 수정 후
const motionFilter = this.getSmoothMotionFilter(
  image.motionType || 'zoomInSlow',
  image.duration,
  outputFps,
  { width, height },
  image.motionIntensity,    // 추가
  image.motionFrequency     // 추가
);
```

---

## 4. 영향 분석

### 4.1 수정 파일 및 위험도

| 파일 | 수정 내용 | 위험도 | 테스트 필요 |
|------|----------|--------|------------|
| `preload.ts` | 타입 필드 추가 | 낮음 | TypeScript 컴파일 |
| `types/index.ts` | 타입 필드 추가 | 낮음 | TypeScript 컴파일 |
| `App.tsx` | 필드 전달 추가 | 낮음 | 인코딩 테스트 |
| `FFmpegService.ts` | 로직 변경 + 모션 추가 | **높음** | 전체 모션 테스트 |

### 4.2 하위 호환성

**기존 프로젝트 로드 시**:
- `motionIntensity`/`motionFrequency`가 없는 Scene
- → `undefined`로 전달
- → `getDefaultIntensity()`/`getDefaultFrequency()`로 기본값 사용
- → **기존과 동일하게 동작** (하위 호환 보장)

### 4.3 위험 요소 및 대응

| 위험 | 설명 | 대응 방안 |
|------|------|----------|
| FFmpeg 표현식 오류 | 동적 값 삽입 시 문법 오류 | 표현식 로깅 + 검증 테스트 |
| 기존 동작 변경 | 하드코딩 → 동적으로 변경 | 기본값을 기존값과 동일하게 설정 |
| 성능 영향 | 기본값 함수 호출 오버헤드 | 무시 가능 수준 (한번 계산) |

---

## 5. 테스트 계획

### 5.1 TypeScript 컴파일 검증

```bash
npx tsc --noEmit
```

### 5.2 모션 타입별 테스트

| 모션 타입 | 기본 테스트 | 강도 조절 테스트 |
|----------|------------|-----------------|
| `static` | ✅ 정지 확인 | N/A |
| `zoomIn` | ✅ 줌인 확인 | 0.05 / 0.15 / 0.30 비교 |
| `zoomOut` | ✅ 줌아웃 확인 | 0.05 / 0.15 / 0.30 비교 |
| `zoomInSlow` | ✅ 느린 줌인 | 0.03 / 0.08 / 0.15 비교 |
| `zoomOutSlow` | ✅ 느린 줌아웃 | 0.03 / 0.08 / 0.15 비교 |
| `panLeft` | ✅ 좌측 패닝 | 0.05 / 0.10 / 0.20 비교 |
| `panRight` | ✅ 우측 패닝 | 0.05 / 0.10 / 0.20 비교 |
| `kenBurnsLeftUp` | ✅ 대각선 이동 | 강도 조절 확인 |
| `kenBurnsRightDown` | ✅ 대각선 이동 | 강도 조절 확인 |
| `breathe` | ✅ 호흡 효과 | 주파수 조절 확인 |
| `float` | ✅ 부유 효과 | 주파수 조절 확인 |
| `shake` | ✅ **신규** 진동 | 주파수/강도 조절 |
| `pulse` | ✅ **신규** 펄스 | 주파수/강도 조절 |
| `rotate` | ✅ **신규** 회전 | 강도 조절 확인 |
| `tiltShift` | ✅ **신규** 틸트 | 강도 조절 확인 |

### 5.3 하위 호환성 테스트

1. 기존 프로젝트 파일 로드
2. `motionIntensity`/`motionFrequency` 없는 씬 인코딩
3. 결과 영상이 이전과 동일한지 확인

---

## 6. 구현 순서

### Step 1: 타입 정의 수정 (5분)
1. `preload.ts` DirectSceneData 수정
2. `types/index.ts` DirectEncodeOptions 동기화
3. TypeScript 컴파일 확인

### Step 2: 데이터 전달 수정 (3분)
1. `App.tsx` ffmpegScenes 변환 수정
2. TypeScript 컴파일 확인

### Step 3: FFmpegService.ts 개선 (20분)
1. `getDefaultIntensity()`, `getDefaultFrequency()` 함수 추가
2. `getSmoothMotionFilter()` 시그니처 변경
3. 동적 강도 적용 로직 수정
4. 누락된 모션 타입 4가지 구현
5. `createMotionClip()` 호출부 수정
6. TypeScript 컴파일 확인

### Step 4: 테스트 (30분)
1. 기본 인코딩 테스트
2. 14가지 모션 타입 전체 테스트
3. 강도/주파수 조절 테스트
4. 하위 호환성 테스트

---

## 7. Python 제거 조건

### 현재 상태

| 조건 | 상태 | 비고 |
|------|------|------|
| SCALE_MULT = 5 (9600px) | ✅ 완료 | 8000px+ 권장 충족 |
| 모션 강도 15% | ✅ 완료 | Python과 동일 |
| 14가지 모션 타입 전체 구현 | ⏳ 4가지 추가 필요 | shake, pulse, rotate, tiltShift |
| motionIntensity/Frequency 지원 | ⏳ 수정 필요 | 이 문서의 작업 |
| 실제 영상 테스트 검증 | ⏳ 대기 | 구현 후 진행 |

### Python 제거 시 효과

| 항목 | 현재 | 제거 후 |
|------|------|---------|
| 앱 크기 | ~171MB | ~85MB (-50%) |
| python-embedded 폴더 | 206MB | 삭제 |
| 인코딩 병렬처리 | GIL 제한 | FFmpeg 네이티브 병렬 |
| 유지보수 | TypeScript + Python | TypeScript 단일 스택 |

---

## 8. 관련 문서

- `docs/MOTION_ANIMATION_ANALYSIS.md` - FFmpeg zoompan 버그 분석
- `docs/ANIMATION_SMOOTHNESS_FIX_HANDOFF.md` - Python 해결책 구현 기록
- `docs/SCENE_ANIMATION_SMOOTHNESS_ANALYSIS.md` - 모션 부드러움 종합 분석

---

**문서 끝**
