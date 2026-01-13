# Ken Burns 모션 효과 - 전체 코드 흐름 분석

## 현재 상태 요약

**문제**: 모션 효과가 "소극적이고 지글지글" 움직임

**현재 사용 중인 방식**: `getScaleMotionFilter` (scale + crop 기반)
**대안 방식**: `getMotionFilter` (zoompan 기반) - 사용되지 않음

---

## 1단계: UI에서 인코딩 시작

### 파일: `src/App.tsx` (line ~828)

```typescript
const encodeResult = await window.electronAPI.encodeVideoDirect({
  scenes: sceneData,  // ← motionType 포함 안됨!
  outputPath: result.filePath,
  enableSubtitle,
  resolution: { width: 1920, height: 1080 },
  fps: 30,
  bitrate: '8000k',
  codec: 'h264'
});
```

**중요 발견**: `sceneData`에 `motionType`이 **포함되지 않음**!

---

## 2단계: IPC 통신

### 파일: `electron/preload.ts` (line 368)

```typescript
encodeVideoDirect: (options) => ipcRenderer.invoke('encode-video-direct', options)
```

`DirectSceneData` 타입 정의 (line 282-286):
```typescript
interface DirectSceneData {
  id: string;
  imageData: string;        // base64 data URL
  subtitles: DirectSubtitleData[];
  // motionType 없음! (선택적 필드로도 정의 안됨)
}
```

---

## 3단계: 모션 타입 결정

### 파일: `electron/ipc/ffmpeg-handlers.ts` (line 30-58)

```typescript
// 다이나믹 모션 패턴 (14개 중 3개 = 21%가 static)
const DYNAMIC_MOTION_PATTERN = [
  'zoomIn',           // 0
  'panRight',         // 1
  'zoomOutSlow',      // 2
  'static',           // 3 ← 정지
  'kenBurnsLeftUp',   // 4
  'zoomInSlow',       // 5
  'panLeft',          // 6
  'static',           // 7 ← 정지
  'zoomOut',          // 8
  'kenBurnsRightDown',// 9
  'breathe',          // 10
  'static',           // 11 ← 정지
  'float',            // 12
  'zoomInSlow',       // 13
];

// 씬 인덱스 기반으로 패턴 할당
function getDynamicMotionType(sceneIndex: number): string {
  const patternIndex = sceneIndex % DYNAMIC_MOTION_PATTERN.length;
  return DYNAMIC_MOTION_PATTERN[patternIndex];
}
```

**핵심**: AI가 설정한 motionType을 무시하고 항상 패턴 기반으로 할당 (line 53-57)

---

## 4단계: ImageInput 배열 생성

### 파일: `electron/ipc/ffmpeg-handlers.ts` (line 362-367)

```typescript
images.push({
  path: imagePath,
  duration: sceneDuration,
  motionType: dynamicMotion  // ← 다이나믹 패턴 기반 모션
});
```

**확인**: 여기서 `motionType`이 설정됨

---

## 5단계: FFmpegService.encode() 호출

### 파일: `electron/ipc/ffmpeg-handlers.ts` (line 454)

```typescript
const result = await ffmpegService.encode(encodeOptions);
```

---

## 6단계: 모션 클립 생성

### 파일: `electron/services/FFmpegService.ts` (line 676-750)

```typescript
private async createMotionClip(
  image: ImageInput,
  clipIndex: number,
  options: { fps: number; resolution: { width: number; height: number }; codec: string; bitrate: string }
): Promise<string> {

  // ★★★ 핵심: 어떤 필터 함수를 호출하는가? ★★★
  const motionFilter = this.getScaleMotionFilter(  // ← scale+crop 방식 사용!
    image.motionType || 'zoomInSlow',
    image.duration,
    outputFps,
    { width, height }
  );

  // FFmpeg 실행
  ffmpeg()
    .input(image.path)
    .loop()
    .inputOptions(['-t', String(image.duration)])
    .videoFilters(filterChain)  // ← 여기에 필터 적용
    // ...
}
```

---

## 7단계: 모션 필터 생성 (현재 사용 중)

### 파일: `electron/services/FFmpegService.ts` (line 377-509)

**`getScaleMotionFilter` 메서드 (현재 사용 중)**

```typescript
private getScaleMotionFilter(...): string {
  // 설정값
  const SCALE_FACTOR = 1.3;
  const SLOW_MOTION = 0.12;      // 12%
  const STRONG_MOTION = 0.20;    // 20%
  const PAN_MOTION = 0.10;       // 10%

  const baseCropW = Math.round(width / 1.1);  // 1745px (1920/1.1)
  const baseCropH = Math.round(height / 1.1); // 982px (1080/1.1)

  // 필터 체인 생성
  return `scale=${scaledW}:${scaledH}:flags=lanczos,` +
         `crop=w=${cropWExpr}:h=${cropHExpr}:x=${xExpr}:y=${yExpr}:exact=1,` +
         `scale=${width}:${height}:flags=lanczos`;
}
```

**예시 출력 (zoomIn, 10초, 300프레임):**
```
scale=2496:1404:flags=lanczos,
crop=w=1745-n/300*349:h=982-n/300*196:x=(iw-out_w)/2:y=(ih-out_h)/2:exact=1,
scale=1920:1080:flags=lanczos
```

---

## 7단계 대안: zoompan 필터 (사용되지 않음)

### 파일: `electron/services/FFmpegService.ts` (line 519-595)

**`getMotionFilter` 메서드 (사용되지 않음!)**

```typescript
private getMotionFilter(...): string {
  const BASE = 1.15;
  const ZOOM_STRONG = 0.40;   // 40% 줌
  const ZOOM_MEDIUM = 0.30;   // 30% 줌
  const ease = `(1-cos(PI*on/${d}))/2`;  // ease-in-out

  return `zoompan=z='${BASE}+${ease}*${ZOOM_STRONG}':...`;
}
```

---

## 문제 분석

### 문제 1: 움직임이 너무 작음

**현재 설정:**
- `STRONG_MOTION = 0.20` (20%)
- `baseCropW = 1745px`
- 변화량 = 1745 * 0.20 = **349px** (10초 동안)
- 프레임당 = 349 / 300 = **1.16px/프레임**

**계산:**
- 10초 동안 349픽셀 이동 = 초당 34.9픽셀
- 1920px 화면 기준 = 초당 **1.8%** 이동
- 이 정도는 집중해서 봐야 인지됨

### 문제 2: 정수 연산으로 인한 지글거림

FFmpeg crop 표현식:
```
crop=w=1745-n/300*349
```

- `n/300`이 정수로 계산되면 값이 점프함
- n=1: 1/300 = 0 → w=1745
- n=2: 2/300 = 0 → w=1745
- ...
- n=300: 300/300 = 1 → w=1745-349=1396

**실제로는** FFmpeg는 부동소수점 사용하지만, 최종 crop은 정수 픽셀 경계에서 발생

### 문제 3: 이징 없음

현재 `getScaleMotionFilter`는 **선형 보간**만 사용:
```
w=1745-n/300*349  // 선형: 시작과 끝이 갑자기 움직임
```

`getMotionFilter`는 **ease-in-out** 사용:
```
z='1.15+(1-cos(PI*on/300))/2*0.40'  // 부드러운 시작과 끝
```

---

## 해결책

### 옵션 A: 현재 방식(scale+crop) 개선

1. 움직임 강도 증가: 20% → 40%
2. 이징 함수 추가: `sin(n/frames*PI/2)^2`
3. 중간 해상도 증가: 1.3배 → 2배

### 옵션 B: zoompan으로 전환

`createMotionClip`에서 호출 변경:
```typescript
// 현재 (line 691)
const motionFilter = this.getScaleMotionFilter(...);

// 변경
const motionFilter = this.getMotionFilter(...);
```

**장점:**
- 40% 줌 (확실히 보임)
- ease-in-out 내장
- Ken Burns 전용 필터

**단점:**
- 과거에 "정수 픽셀 문제"로 포기했었음
- 테스트 필요

---

## 디버그 확인 방법

### 1. 디버그 파일 확인
```
%APPDATA%\ganasu-studio-desktop\debug\filter_clip_*.txt
```

### 2. 파일 내용 예시
```
motionType: zoomIn
filter: scale=2496:1404:flags=lanczos,crop=w=1745-n/300*349:h=982-n/300*196:x=(iw-out_w)/2:y=(ih-out_h)/2:exact=1,scale=1920:1080:flags=lanczos
path: C:\...\scene_0.png
duration: 10.0
frames: 300
```

### 3. Electron 콘솔 로그
```
===== 모션 클립 0 생성 (zoompan 방식) =====
[CRITICAL] 이미지: ...
[CRITICAL] 원본 motionType: "zoomIn"
[CRITICAL] 적용된 motionType: "zoomIn"
[CRITICAL] 필터 체인: scale=2496:1404:flags=lanczos,...
```

---

## 결론

**현재 상태:**
1. `getScaleMotionFilter` 사용 중 (scale+crop 방식)
2. 움직임 강도: 12-20% (너무 작음)
3. 이징 없음 (선형 보간만)
4. 정수 픽셀 경계에서 미세한 점프 가능

**권장 조치:**
1. `getMotionFilter` (zoompan)로 전환
2. 또는 `getScaleMotionFilter` 강도를 40%로 증가 + 이징 추가

**수정 필요 위치:**
- `electron/services/FFmpegService.ts` line 691
- `this.getScaleMotionFilter` → `this.getMotionFilter`
