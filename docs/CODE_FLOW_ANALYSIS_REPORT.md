# Ken Burns Motion Effect - Code Flow Analysis Report

**분석일**: 2026-01-11
**분석자**: Claude Code
**버전**: v1.1.1

---

## 1. Executive Summary

Ken Burns 모션 효과의 전체 코드 흐름을 분석하여 잠재적 오류와 개선점을 식별했습니다.

### 핵심 수정 사항 (이번 세션)
| 파일 | 라인 | 이전 | 이후 | 영향 |
|------|------|------|------|------|
| `FFmpegService.ts` | 153-154 | `images.some(img => img.motionType)` | `images.length > 0` | 모션 효과 항상 적용 |

### 분석 결과 요약
- **Critical Issues**: 0개 (수정 완료)
- **Warnings**: 2개 (기본값 불일치, default case)
- **Info**: 3개 (설계 의도 확인 필요)

---

## 2. Code Flow Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│                           USER INTERFACE                                 │
│                                                                         │
│  App.tsx:818                                                            │
│  └─ motionType: scene.motionType || 'zoomIn'  ← 기본값 'zoomIn'         │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                         IPC LAYER                                        │
│                                                                         │
│  ffmpeg-handlers.ts:49-54                                               │
│  └─ getDynamicMotionType(sceneIndex, explicitMotionType)                │
│      └─ AI 설정 무시! 항상 DYNAMIC_MOTION_PATTERN 사용                   │
│                                                                         │
│  DYNAMIC_MOTION_PATTERN (50% static, 50% motion):                       │
│  ┌────────────────────────────────────────────────────────────────────┐ │
│  │ [0] zoomInSlow  [1] static    [2] breathe   [3] static             │ │
│  │ [4] zoomOutSlow [5] static    [6] panRight  [7] static             │ │
│  │ [8] float       [9] static                                          │ │
│  └────────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                       FFMPEG SERVICE                                     │
│                                                                         │
│  FFmpegService.ts:154                                                   │
│  └─ const hasMotion = images.length > 0;  ← 수정됨 (항상 true)          │
│                                                                         │
│  FFmpegService.ts:661                                                   │
│  └─ motionType || 'zoomInSlow'  ← 기본값 'zoomInSlow'                   │
│                                                                         │
│  getScaleMotionFilter():351-483                                         │
│  └─ switch(motionType) → makeCropFilter()                               │
│      └─ scale(fixed) + crop(dynamic) + scale(final)                     │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                         FFMPEG EXECUTION                                 │
│                                                                         │
│  createMotionClip():646-711                                             │
│  └─ ffmpeg -loop 1 -t {duration} -i {image}                             │
│     -vf "fps=30,scale=2496:1404:flags=lanczos,                          │
│          crop=w={expr}:h={expr}:x={expr}:y={expr}:exact=1,              │
│          scale=1920:1080:flags=lanczos"                                 │
│     -c:v libx264 -preset ultrafast -r 30 -frames:v {frames}             │
│                                                                         │
│  concatMotionClips():721-775                                            │
│  └─ ffmpeg -f concat -safe 0 -i clips.txt                               │
│     -c:v libx264 -preset fast -g 60 {output}                            │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Detailed Analysis

### 3.1 motionType 데이터 흐름

#### Stage 1: App.tsx (UI Layer)
```typescript
// Line 818
motionType: scene.motionType || 'zoomIn'
```
- **기본값**: `'zoomIn'`
- **소스**: Gemini AI 분석 결과 또는 사용자 UI 선택

#### Stage 2: ffmpeg-handlers.ts (IPC Layer)
```typescript
// Line 49-54
function getDynamicMotionType(sceneIndex: number, _explicitMotionType?: string): string {
  // AI 설정 무시 - 항상 패턴 기반 자동 할당
  const patternIndex = sceneIndex % DYNAMIC_MOTION_PATTERN.length;
  return DYNAMIC_MOTION_PATTERN[patternIndex];
}
```
- **동작**: AI/사용자 설정을 **무시**하고 인덱스 기반 패턴 적용
- **패턴 구성**:
  - 50% static (눈 휴식)
  - 50% motion (zoomInSlow, breathe, zoomOutSlow, panRight, float)

#### Stage 3: FFmpegService.ts (Encoding Layer)
```typescript
// Line 154 (수정됨)
const hasMotion = images.length > 0;

// Line 661
const motionFilter = this.getScaleMotionFilter(
  image.motionType || 'zoomInSlow',  // 기본값 'zoomInSlow'
  ...
);
```

### 3.2 getScaleMotionFilter 수식 검증

| motionType | Crop Width Expression | Crop Height Expression | 검증 결과 |
|------------|----------------------|------------------------|-----------|
| `static` | `1745` (고정) | `982` (고정) | ✅ 정상 |
| `zoomInSlow` | `1745-n/90*140` | `982-n/90*79` | ✅ 8% 감소 |
| `zoomIn` | `1745-n/90*262` | `982-n/90*147` | ✅ 15% 감소 |
| `zoomOutSlow` | `1606+n/90*140` | `903+n/90*79` | ✅ 8% 증가 |
| `zoomOut` | `1480+n/90*262` | `833+n/90*147` | ✅ 15% 증가 |
| `panLeft` | `1745` (고정) | `982` (고정) | ✅ X 이동만 |
| `panRight` | `1745` (고정) | `982` (고정) | ✅ X 이동만 |
| `kenBurnsLeftUp` | 줌인 + 대각선 | 줌인 + 대각선 | ✅ 복합 효과 |
| `kenBurnsRightDown` | 줌아웃 + 대각선 | 줌아웃 + 대각선 | ✅ 복합 효과 |
| `breathe` | `sin()` 함수 | `sin()` 함수 | ✅ 사인파 |
| `float` | `sin()` 함수 + Y 이동 | `sin()` 함수 + Y 이동 | ✅ 복합 |

**계산 기준** (1920x1080, 3초, 30fps):
- `frames = 90`
- `baseCropW = 1920 / 1.1 = 1745`
- `baseCropH = 1080 / 1.1 = 982`
- `scaledW = 1920 * 1.3 = 2496`
- `scaledH = 1080 * 1.3 = 1404`

### 3.3 오디오/자막 처리 분석

#### 오디오 믹싱 (Line 784-891)
```
입력: AudioSegment[] (path, startTime, duration)
     ↓
필터: afade(in) → volume(1.5) → afade(out) → adelay
     ↓
믹싱: amix → loudnorm(-14 LUFS, YouTube 표준)
     ↓
출력: AAC 192kbps
```
- **Fallback**: 오디오 믹싱 실패 시 무음 오디오 생성

#### 자막 번인 (Line 967-1139)
```
입력: SubtitleInput[] (text, startTime, endTime)
     ↓
ASS 생성: BorderStyle=3 (박스 스타일)
          - 폰트: Malgun Gothic
          - 크기: 해상도 * 0.07 (1080p → 76px)
          - 페이드: 200ms
     ↓
필터: ass='{escaped_path}':fontsdir='C\:/Windows/Fonts'
     ↓
출력: libx264 CRF 18
```

---

## 4. Issues & Warnings

### 4.1 Warning: 기본값 불일치

| 위치 | 기본값 | 비고 |
|------|--------|------|
| App.tsx:818 | `'zoomIn'` | UI 레이어 |
| FFmpegService.ts:661 | `'zoomInSlow'` | 인코딩 레이어 |
| getScaleMotionFilter:479-481 | `'static'` (default case) | unknown 타입 처리 |

**영향**: 실제로는 `getDynamicMotionType`이 모든 값을 덮어쓰므로 현재 영향 없음

**권장 조치**: 기본값을 `'zoomInSlow'`로 통일

### 4.2 Warning: default case가 static 반환

```typescript
// getScaleMotionFilter Line 479-481
default:
  return makeCropFilter(`${baseCropW}`, `${baseCropH}`);  // static과 동일
```

**영향**: 알 수 없는 motionType이 들어오면 정지 상태로 처리됨

**권장 조치**:
1. 로깅 추가하여 알 수 없는 타입 감지
2. 또는 default를 `'zoomInSlow'`와 동일하게 처리

### 4.3 Info: DYNAMIC_MOTION_PATTERN 설계 의도

현재 패턴의 50%가 `static`입니다:
```javascript
const DYNAMIC_MOTION_PATTERN = [
  'zoomInSlow',  // 0
  'static',      // 1 ← 50%가 static
  'breathe',     // 2
  'static',      // 3
  'zoomOutSlow', // 4
  'static',      // 5
  'panRight',    // 6
  'static',      // 7
  'float',       // 8
  'static',      // 9
];
```

**설계 의도**:
- 주석에 "눈 휴식" 목적으로 명시됨
- 차분하고 안정적인 시청 경험 추구

**확인 필요**: 사용자가 더 역동적인 효과를 원하면 패턴 수정 필요

---

## 5. Encoding Pipeline Summary

```
┌─────────────────────────────────────────────────────────────────┐
│                    ENCODING PIPELINE                             │
├─────────────────────────────────────────────────────────────────┤
│  Stage 1: Image Sequence (0-10%)                                │
│  └─ createImageConcatFile()                                     │
│                                                                 │
│  Stage 2: Video Encoding (10-55%)                               │
│  └─ createMotionClip() × N (병렬 4개)                           │
│      └─ getScaleMotionFilter() → crop 기반 서브픽셀 보간        │
│                                                                 │
│  Stage 3: Clip Concatenation (55-70%)                           │
│  └─ concatMotionClips() → GOP 통일 재인코딩                     │
│                                                                 │
│  Stage 4: Audio Mixing (70-82%)                                 │
│  └─ createMixedAudio() → loudnorm -14 LUFS                      │
│  └─ muxVideoAudio()                                             │
│                                                                 │
│  Stage 5: Subtitle Burn (85-95%)                                │
│  └─ createAssSubtitle() → burnSubtitles()                       │
│                                                                 │
│  Stage 6: Finalization (95-100%)                                │
│  └─ 임시 파일 정리, 출력 파일 이동                              │
└─────────────────────────────────────────────────────────────────┘
```

---

## 6. Test Recommendations

### 6.1 모션 효과 테스트
```bash
# 테스트 스크립트 실행
node scripts/test-crop-motion.js
node scripts/test-scale-motion.js
node scripts/test-final-comparison.js
```

### 6.2 확인 항목
- [ ] 모든 씬에 모션 효과가 적용되는지 확인
- [ ] static 씬이 실제로 정지 상태인지 확인
- [ ] 줌 효과가 부드러운지 확인 (떨림 없음)
- [ ] 클립 연결부에서 끊김이 없는지 확인
- [ ] 오디오 동기화 확인
- [ ] 자막 타이밍 확인

---

## 7. Conclusion

### 수정 완료
- `hasMotion` 체크 수정으로 모션 효과가 항상 적용됨
- crop 기반 서브픽셀 필터로 부드러운 줌 효과 구현

### 권장 사항
1. **기본값 통일**: 모든 레이어에서 `'zoomInSlow'`를 기본값으로 사용
2. **로깅 강화**: default case에서 알 수 없는 motionType 로깅
3. **패턴 검토**: `DYNAMIC_MOTION_PATTERN`의 static 비율 사용자 피드백 반영

### 코드 품질
- **안정성**: ✅ 높음 (fallback 처리 완비)
- **성능**: ✅ 양호 (병렬 처리 4개 클립)
- **유지보수성**: ✅ 양호 (모듈화된 구조)

---

*Generated by Claude Code Analysis*
