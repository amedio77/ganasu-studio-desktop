# PARALLEL PROCESSING DESIGN

> **작성일**: 2026-01-10
> **목적**: 이미지/TTS 생성 병렬처리로 처리 시간 50% 이상 단축
> **위험도**: Low (기존 QueueService 활용)

---

## Executive Summary

현재 순차 처리로 인해 10개 씬 생성에 **5분 이상** 소요됩니다.
안전한 병렬처리를 통해 **2.5분 이내**로 단축할 수 있습니다.

| 작업 | 현재 (순차) | 개선 후 (병렬) | 단축률 |
|------|------------|---------------|--------|
| 10개 이미지 생성 | ~300초 | ~150초 | **50%** |
| 20개 TTS 생성 | ~100초 | ~35초 | **65%** |
| **총합** | **~400초** | **~185초** | **54%** |

---

## 1. 현재 구현 분석

### 1.1 순차 처리 병목

**이미지 생성** (`App.tsx:453-553`):
```typescript
// 현재: 순차 처리 (느림)
for (const scene of pendingScenes) {
  await generateSceneImage(scene.id);  // ← 한 번에 하나씩
  completedCount++;
}
```

**TTS 생성** (`App.tsx:589-689`):
```typescript
// 현재: 순차 처리 (느림)
for (const scene of selectedScenes) {
  for (const sub of scene.subtitles) {
    await window.electronAPI.generateTTS(...);  // ← 한 번에 하나씩
  }
}
```

### 1.2 시간 분석

```
[순차 처리 타임라인]

이미지 생성 (Gemini):
├─ Scene 1: ██████████████████████████████ 30s
├─ Scene 2:                                ██████████████████████████████ 30s
├─ Scene 3:                                                                ██████████████████████████████ 30s
└─ ...
총 10개: 30s × 10 = 300초

TTS 생성 (ElevenLabs):
├─ Sub 1: █████ 5s
├─ Sub 2:      █████ 5s
├─ Sub 3:           █████ 5s
└─ ...
총 20개: 5s × 20 = 100초
```

---

## 2. API Rate Limit 분석

### 2.1 Gemini API

| 티어 | RPM (분당) | RPD (일당) | 이미지당 시간 |
|------|-----------|-----------|--------------|
| Free | 60 | 1,500 | ~30초 |
| Paid | 600 | 100,000+ | ~30초 |

**안전한 동시 요청 수 계산**:
```
Free 티어: 60 RPM ÷ 2 요청/분 = 30개 여유
→ 동시 2개 요청 시: 30초마다 2개 완료 = 4 RPM
→ 안전 마진: 60 RPM - 4 RPM = 56 RPM 여유
∴ 동시 요청 수: 2개 (매우 안전)
```

### 2.2 ElevenLabs API

| 티어 | RPM (분당) | 요청당 시간 |
|------|-----------|------------|
| Free | ~20 | ~5초 |
| Paid | ~60+ | ~3초 |

**안전한 동시 요청 수 계산**:
```
Free 티어: 20 RPM ÷ 12 요청/분 (5초당 1개) = 1.67개
→ 동시 3개 요청 시: 5초마다 3개 완료 = 36 RPM
→ 주의: 20 RPM 초과 가능!
→ 안전 조치: 3개 동시 + 요청 간 1초 간격
∴ 동시 요청 수: 3개 (간격 조절 필요)
```

### 2.3 안전한 병렬 처리 한계

| API | 권장 동시 요청 | 요청 간 간격 | 이유 |
|-----|--------------|-------------|------|
| **Gemini** | 2개 | 0초 | 30초/요청으로 자연 조절 |
| **ElevenLabs** | 3개 | 500ms | RPM 제한 준수 |

---

## 3. 병렬 처리 설계

### 3.1 Chunk-based Parallelization

**개념**:
```
[Chunk 병렬 처리]

Chunk 1: [Scene 1, Scene 2] ─────> 동시 처리 (30s)
                                   ↓
Chunk 2: [Scene 3, Scene 4] ─────> 동시 처리 (30s)
                                   ↓
Chunk 3: [Scene 5, Scene 6] ─────> 동시 처리 (30s)
                                   ...
총 10개: 30s × 5 chunks = 150초 (50% 단축!)
```

### 3.2 구현 패턴

**이미지 생성 (2개 동시)**:
```typescript
const CONCURRENT_IMAGES = 2;

const generateAllImagesParallel = async () => {
  const pendingScenes = scenes.filter(s => s.selected && s.status === 'pending');
  let completedCount = 0;

  // Chunk 단위 병렬 처리
  for (let i = 0; i < pendingScenes.length; i += CONCURRENT_IMAGES) {
    const chunk = pendingScenes.slice(i, i + CONCURRENT_IMAGES);

    // 진행률 업데이트
    setProductionProgress({
      current: completedCount,
      total: pendingScenes.length,
      stage: `이미지 생성 중... (${Math.floor(i / CONCURRENT_IMAGES) + 1}/${Math.ceil(pendingScenes.length / CONCURRENT_IMAGES)} 배치)`
    });

    // 청크 내 병렬 처리
    const results = await Promise.allSettled(
      chunk.map(scene => generateSceneImage(scene.id))
    );

    // 결과 처리 (실패해도 계속 진행)
    results.forEach((result, idx) => {
      if (result.status === 'fulfilled') {
        completedCount++;
      } else {
        console.error(`Scene ${chunk[idx].id} failed:`, result.reason);
        // 개별 씬 에러 상태로 표시
      }
    });
  }
};
```

**TTS 생성 (3개 동시 + 간격)**:
```typescript
const CONCURRENT_TTS = 3;
const TTS_DELAY_MS = 500; // Rate limit 보호

const generateAllTTSParallel = async () => {
  // 모든 자막을 플랫 배열로 변환
  const allSubtitles = scenes
    .filter(s => s.selected)
    .flatMap(scene =>
      scene.subtitles.map(sub => ({ sceneId: scene.id, subtitle: sub }))
    );

  let completedCount = 0;

  for (let i = 0; i < allSubtitles.length; i += CONCURRENT_TTS) {
    const chunk = allSubtitles.slice(i, i + CONCURRENT_TTS);

    setProductionProgress({
      current: completedCount,
      total: allSubtitles.length,
      stage: `TTS 생성 중... (${Math.floor(i / CONCURRENT_TTS) + 1}/${Math.ceil(allSubtitles.length / CONCURRENT_TTS)} 배치)`
    });

    // 청크 내 병렬 처리 (간격 적용)
    const results = await Promise.allSettled(
      chunk.map((item, idx) =>
        delay(idx * TTS_DELAY_MS).then(() =>
          generateSubtitleTTS(item.sceneId, item.subtitle)
        )
      )
    );

    completedCount += results.filter(r => r.status === 'fulfilled').length;
  }
};

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
```

### 3.3 에러 처리 전략

**Promise.allSettled 사용 이유**:
- `Promise.all`: 하나 실패 시 전체 실패 (위험)
- `Promise.allSettled`: 개별 결과 반환 (안전)

**부분 실패 처리**:
```typescript
const results = await Promise.allSettled(chunk.map(task));

results.forEach((result, idx) => {
  if (result.status === 'fulfilled') {
    // 성공 처리
    successCount++;
  } else {
    // 실패 처리 - 해당 항목만 에러 표시
    failedItems.push({
      item: chunk[idx],
      error: result.reason
    });
    // 재시도 큐에 추가 (선택적)
    retryQueue.push(chunk[idx]);
  }
});
```

### 3.4 Rate Limit 복구

**429 에러 감지 시**:
```typescript
const handleRateLimitError = async (error: Error, retryFn: () => Promise<any>) => {
  if (error.message.includes('429') || error.message.includes('rate')) {
    // 1. 현재 배치 일시 중지
    console.warn('Rate limit hit, pausing...');

    // 2. 지수 백오프 대기
    const waitTime = Math.min(10000 * Math.pow(2, retryCount), 60000);
    await delay(waitTime);

    // 3. 재시도
    return retryFn();
  }
  throw error;
};
```

---

## 4. 진행률 UI 개선

### 4.1 현재 진행률 모델

```typescript
// 현재 (단순)
interface ProductionProgress {
  current: number;  // 완료된 항목
  total: number;    // 전체 항목
  stage: string;    // 상태 메시지
}
```

### 4.2 개선된 진행률 모델

```typescript
// 개선 (배치 정보 포함)
interface ProductionProgress {
  current: number;
  total: number;
  stage: string;
  batch?: {
    current: number;    // 현재 배치 번호
    total: number;      // 전체 배치 수
    itemsInBatch: number;  // 배치 내 항목 수
    completedInBatch: number;  // 배치 내 완료 수
  };
  errors?: number;  // 실패 항목 수
}
```

### 4.3 UI 표시 예시

```
[현재]
"이미지 생성 중... 3/10"

[개선 후]
"이미지 생성 중... (배치 2/5: 2개 동시 처리)"
"진행: 4/10 완료 | 실패: 1"
[████████░░░░░░░░] 40%
```

---

## 5. 구현 로드맵

### Phase 1: 간단한 Chunk 병렬화 (즉시 적용 가능)

| 작업 | 파일 | 예상 시간 | 위험도 |
|------|------|----------|--------|
| 이미지 생성 병렬화 | `App.tsx` | 2시간 | Low |
| TTS 생성 병렬화 | `App.tsx` | 2시간 | Low |
| 진행률 UI 개선 | `App.tsx` | 1시간 | Low |
| **합계** | | **5시간** | |

### Phase 2: QueueService 통합 (선택적, 고급)

| 작업 | 파일 | 예상 시간 | 위험도 |
|------|------|----------|--------|
| QueueService 활성화 | `main.ts` | 2시간 | Medium |
| IPC 이벤트 연결 | `queue-handlers.ts` | 3시간 | Medium |
| React 큐 상태 통합 | `App.tsx` | 2시간 | Medium |
| 우선순위 관리 | `QueueService.ts` | 2시간 | Low |
| **합계** | | **9시간** | |

---

## 6. 기존 QueueService 활용

### 6.1 이미 구현된 기능

`electron/services/QueueService.ts`에 이미 구현됨:

```typescript
// Rate Limiter 설정 (lines 176-186)
this.rateLimiters.set('gemini', {
  requestsPerMinute: 10,
  requestsPerDay: 1500,
  maxConcurrent: 2,  // ← 이미 2개 설정!
  // ...
});

this.rateLimiters.set('elevenlabs', {
  requestsPerMinute: 20,
  requestsPerDay: 10000,
  maxConcurrent: 3,  // ← 이미 3개 설정!
  // ...
});
```

### 6.2 활성화 방법

```typescript
// electron/main.ts에서 활성화
import { QueueService } from './services/QueueService';

const queueService = new QueueService();

// IPC 핸들러 등록
ipcMain.handle('queue-add-task', (_, task) => queueService.addTask(task));
ipcMain.handle('queue-get-status', () => queueService.getQueueStatus());
```

---

## 7. 테스트 계획

### 7.1 성능 테스트

| 테스트 | 입력 | 예상 결과 | 측정 항목 |
|--------|------|----------|----------|
| 이미지 10개 병렬 | 10 씬 | ~150초 | 총 시간 |
| TTS 20개 병렬 | 20 자막 | ~35초 | 총 시간 |
| 혼합 (이미지+TTS) | 10씬×20자막 | ~185초 | 총 시간 |

### 7.2 안정성 테스트

| 테스트 | 시나리오 | 예상 동작 |
|--------|---------|----------|
| Rate Limit | 의도적 429 발생 | 백오프 후 재시도 |
| 부분 실패 | 2/3 성공 | 성공 항목 저장, 실패 표시 |
| 취소 | 중간 취소 | 진행 중 요청 정리 |
| 네트워크 끊김 | 연결 중단 | 에러 표시, 재시도 옵션 |

### 7.3 메모리 테스트

```
모니터링 항목:
- 동시 요청 시 메모리 사용량
- Base64 이미지 데이터 누적
- 에러 시 메모리 해제
```

---

## 8. 위험 요소 및 완화

| 위험 | 확률 | 영향 | 완화 전략 |
|------|------|------|----------|
| Rate Limit 초과 | Low | Medium | 보수적 동시 요청 수 (2/3) |
| 메모리 과다 사용 | Low | High | 청크 완료 후 GC 유도 |
| 부분 실패 시 혼란 | Medium | Low | 명확한 에러 UI |
| 취소 시 정리 불완전 | Low | Medium | AbortController 사용 |

---

## 9. 결론 및 권장사항

### 즉시 적용 권장 (Phase 1)

1. **이미지 생성**: 2개 동시 처리 → **50% 시간 단축**
2. **TTS 생성**: 3개 동시 처리 + 500ms 간격 → **65% 시간 단축**
3. **총 효과**: 400초 → 185초 (**54% 단축**)

### 구현 우선순위

```
[높음] App.tsx 이미지 생성 병렬화
[높음] App.tsx TTS 생성 병렬화
[중간] 진행률 UI 배치 정보 표시
[낮음] QueueService 완전 통합
```

### 안전 지침

- ✅ `Promise.allSettled` 사용 (개별 실패 허용)
- ✅ 동시 요청 수 제한 (Gemini: 2, ElevenLabs: 3)
- ✅ 요청 간 간격 (TTS: 500ms)
- ✅ Rate limit 감지 및 백오프
- ✅ 취소 시 AbortController 사용

---

## 부록: 코드 템플릿

### A. 범용 병렬 처리 함수

```typescript
/**
 * 안전한 병렬 처리 유틸리티
 */
async function processInParallel<T, R>(
  items: T[],
  processor: (item: T) => Promise<R>,
  options: {
    concurrency: number;
    delayBetweenItems?: number;
    onProgress?: (completed: number, total: number, batch: number) => void;
    onItemComplete?: (item: T, result: R) => void;
    onItemError?: (item: T, error: Error) => void;
  }
): Promise<{ success: R[]; failed: { item: T; error: Error }[] }> {
  const { concurrency, delayBetweenItems = 0, onProgress, onItemComplete, onItemError } = options;

  const results: R[] = [];
  const failures: { item: T; error: Error }[] = [];
  let completed = 0;

  for (let i = 0; i < items.length; i += concurrency) {
    const chunk = items.slice(i, i + concurrency);
    const batchNum = Math.floor(i / concurrency) + 1;

    onProgress?.(completed, items.length, batchNum);

    const batchResults = await Promise.allSettled(
      chunk.map((item, idx) =>
        delay(idx * delayBetweenItems).then(() => processor(item))
      )
    );

    batchResults.forEach((result, idx) => {
      if (result.status === 'fulfilled') {
        results.push(result.value);
        onItemComplete?.(chunk[idx], result.value);
        completed++;
      } else {
        const error = result.reason instanceof Error
          ? result.reason
          : new Error(String(result.reason));
        failures.push({ item: chunk[idx], error });
        onItemError?.(chunk[idx], error);
        completed++;
      }
    });
  }

  return { success: results, failed: failures };
}

const delay = (ms: number) => new Promise(r => setTimeout(r, ms));
```

### B. 사용 예시

```typescript
// 이미지 생성
const imageResults = await processInParallel(
  pendingScenes,
  (scene) => generateSceneImage(scene.id),
  {
    concurrency: 2,
    onProgress: (completed, total, batch) => {
      setProductionProgress({
        current: completed,
        total,
        stage: `이미지 생성 중... (배치 ${batch})`
      });
    }
  }
);

// TTS 생성
const ttsResults = await processInParallel(
  allSubtitles,
  (sub) => generateTTS(sub),
  {
    concurrency: 3,
    delayBetweenItems: 500,
    onProgress: (completed, total, batch) => {
      setProductionProgress({
        current: completed,
        total,
        stage: `TTS 생성 중... (배치 ${batch})`
      });
    }
  }
);
```
