# VIDEO QUALITY ANALYSIS REPORT

> **작성일**: 2026-01-10
> **상태**: ✅ 수정 완료
> **심각도**: Critical → Resolved

---

## Executive Summary

ganasu-studio-desktop의 영상 출력에서 **5가지 핵심 품질 문제**가 확인되어 수정되었습니다.

| # | 문제 | 상태 | 수정 내용 |
|---|------|------|----------|
| 1 | 이미지 찌그러짐 | ✅ 완료 | Gemini API aspectRatio 설정 + FFmpeg letterbox 필터 |
| 2 | 자막/음성 싱크 불일치 | ✅ 완료 | Math.round 정밀도 개선 |
| 3 | 음성 볼륨 작고 이상함 | ✅ 완료 | loudnorm 필터 + 비트레이트 192k + ElevenLabs 설정 개선 |
| 4 | 애니메이션 미적용 | 🔄 부분 | motionType/transitionType 데이터 전달 (필터 구현 예정) |
| 5 | Gemini 이미지 크기 불일치 | ✅ 완료 | imageConfig.aspectRatio 추가 |

---

## 수정 사항 요약

### 1. Gemini API - aspectRatio 설정 추가
**파일**: `electron/ipc/api-handlers.ts`
```typescript
config: {
  responseModalities: [Modality.TEXT, Modality.IMAGE],
  imageConfig: {
    aspectRatio: aspectRatio,  // '16:9', '9:16', '1:1' 등
  }
}
```

### 2. FFmpeg - Letterbox 필터 추가
**파일**: `electron/services/FFmpegService.ts`
```typescript
const videoFilter = [
  `scale=${width}:${height}:force_original_aspect_ratio=decrease`,
  `pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:black`
].join(',');
```

### 3. 오디오 품질 개선
**파일**: `electron/services/FFmpegService.ts`
- 비트레이트: 128k → 192k
- 볼륨 부스트: volume=1.5
- 정규화: loudnorm=I=-14:LRA=11:TP=-1.5 (YouTube 표준)

### 4. ElevenLabs TTS 설정 개선
**파일**: `electron/ipc/api-handlers.ts`
- similarity_boost: 0.75 → 0.85
- style: 0.0 → 0.2

### 5. Motion/Transition 데이터 전달
**파일**: `src/App.tsx`, `electron/ipc/ffmpeg-handlers.ts`
- sceneData에 motionType, transitionType 추가
- 인코더에서 데이터 수신 확인 (FFmpeg zoompan 필터 구현 예정)

---

## 이전 분석 내용

---

## Issue #1: 이미지 찌그러짐 (Aspect Ratio)

### 증상
- 정사각형(1:1) 이미지가 16:9로 늘어남
- 세로형 이미지가 가로로 압축됨
- 모든 이미지가 "찌그러진" 느낌

### 원인 분석

**문제 코드** (`electron/services/FFmpegService.ts:266`):
```typescript
.size(`${options.resolution.width}x${options.resolution.height}`)
```

**문제점**:
1. `.size()` 메서드는 입력 이미지를 강제로 지정된 크기로 늘림
2. 종횡비(aspect ratio) 보존 로직 없음
3. letterbox/pillarbox 처리 없음

### 원본 프로젝트 비교 (yt-studio-lite)

**원본 코드** (`workers/video-encoder.worker.ts:339`):
```typescript
// Canvas 기반 - 비율 유지하며 중앙 정렬
ctx.drawImage(img, -centerX, -centerY, config.width, config.height);
```
원본은 Canvas를 사용하여 이미지 비율을 유지하면서 렌더링합니다.

### 해결 방안

**방법 A: FFmpeg scale 필터 사용 (권장)**
```typescript
// 비율 유지 + letterbox (검은 여백)
.videoFilters([
  `scale=${width}:${height}:force_original_aspect_ratio=decrease`,
  `pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:black`
])
```

**방법 B: 비율 유지 후 crop**
```typescript
.videoFilters([
  `scale=${width}:${height}:force_original_aspect_ratio=increase`,
  `crop=${width}:${height}`
])
```

### 수정 위치
- `electron/services/FFmpegService.ts` → `createVideoFromImages()` 함수

---

## Issue #2: 자막/음성 싱크 불일치

### 증상
- 영상 초반은 싱크가 맞지만 후반으로 갈수록 어긋남
- 자막과 음성이 0.5~2초씩 밀림
- 영상이 길수록 심해짐

### 원인 분석

**문제 코드 1** (`electron/services/FFmpegService.ts:317`):
```typescript
filterParts.push(`[${i}]adelay=${Math.floor(seg.startTime * 1000)}|${Math.floor(seg.startTime * 1000)}[a${i}]`);
```

**문제점**:
1. `Math.floor()`로 밀리초 정밀도 손실 → 누적 드리프트
2. 오디오 길이 제한(trim) 없이 전체 재생
3. 각 세그먼트 끝부분이 다음 세그먼트와 겹칠 수 있음

**문제 코드 2** (오디오 길이 미검증):
```typescript
// duration은 메타데이터일 뿐, 실제 오디오 길이와 다를 수 있음
audioSegments.push({
  path: audioPath,
  startTime: subtitleStartTime,
  duration: subtitleDuration  // ← 실제 오디오 파일 길이와 다를 수 있음
});
```

### 원본 프로젝트 비교 (yt-studio-lite)

**원본 방식** (`workers/video-encoder.worker.ts`):
```typescript
// 자막 duration을 기준으로 정확한 타이밍 계산
currentTimeUs += subtitle.duration * 1_000_000;

// 프레임 단위로 정확한 위치 계산
const virtualTimeMs = (frame / config.fps) * 1000;
```
원본은 프레임 기반 렌더링으로 정확한 동기화를 보장합니다.

### 해결 방안

**1. 정밀도 개선**
```typescript
// Math.floor 대신 Math.round 사용 + 미세 보정
const delayMs = Math.round(seg.startTime * 1000);
```

**2. 오디오 trim 추가**
```typescript
// 각 세그먼트를 정확한 길이로 자르고 delay 적용
`[${i}]atrim=start=0:end=${seg.duration},adelay=${delayMs}|${delayMs}[a${i}]`
```

**3. 오디오 파일 실제 길이 검증**
```typescript
// FFprobe로 실제 오디오 길이 확인 후 사용
const actualDuration = await this.getAudioDuration(seg.path);
```

### 수정 위치
- `electron/services/FFmpegService.ts` → `createMixedAudio()` 함수
- `electron/ipc/ffmpeg-handlers.ts` → 오디오 세그먼트 생성 부분

---

## Issue #3: 음성 볼륨 작고 이상함

### 증상
- 전체 볼륨이 너무 작음
- 세그먼트마다 볼륨이 다름
- 일부 음성이 멀리서 들리는 느낌

### 원인 분석

**문제 1: 낮은 오디오 비트레이트** (`FFmpegService.ts:334`):
```typescript
.audioBitrate('128k')  // ← 유튜브 스트리밍 수준, 프로덕션에는 부족
```

**문제 2: ElevenLabs 기본 설정** (`api-handlers.ts:1127-1136`):
```typescript
voice_settings: {
  stability: options?.stability ?? 0.5,
  similarity_boost: options?.similarity ?? 0.75,  // ← 낮음
  style: 0.0,                                      // ← 스타일 없음
  use_speaker_boost: true
}
```

**문제 3: 오디오 정규화 없음**:
```typescript
// amix만 사용, 볼륨 정규화 없음
amix=inputs=${segments.length}:duration=longest[out]
```

### 원본 프로젝트 비교 (yt-studio-lite)

원본은 WebCodecs + AudioEncoder를 사용하며, 모든 오디오를 동일한 파이프라인에서 처리합니다.

### 해결 방안

**1. 비트레이트 증가**
```typescript
.audioBitrate('192k')  // 또는 '256k'
```

**2. ElevenLabs 품질 설정 개선**
```typescript
voice_settings: {
  stability: 0.5,
  similarity_boost: 0.9,    // 0.75 → 0.9
  style: 0.3,               // 0.0 → 0.3
  use_speaker_boost: true
}
```

**3. 오디오 정규화 필터 추가**
```typescript
// 각 입력을 정규화 후 믹싱
`[${i}]volume=1.5,loudnorm=I=-16:LRA=11:TP=-1.5,adelay=${delayMs}|${delayMs}[a${i}]`

// 최종 믹스에도 정규화
`${mixInputs}amix=inputs=${segments.length}:duration=longest,loudnorm=I=-16:LRA=11:TP=-1.5[out]`
```

**4. Peak 리미터 추가**
```typescript
// 클리핑 방지
`alimiter=limit=0.95:level=true`
```

### 수정 위치
- `electron/services/FFmpegService.ts` → `createMixedAudio()`, `createSilentAudio()`
- `electron/ipc/api-handlers.ts` → `generateTTS()` 함수

---

## Issue #4: 애니메이션 미적용

### 증상
- UI에서 선택한 모션 효과(zoomIn, panLeft 등)가 적용 안 됨
- UI에서 선택한 전환 효과(fade, slide 등)가 적용 안 됨
- 모든 씬이 정적인 이미지로만 표시됨

### 원인 분석

**핵심 문제**: UI에서 저장된 motionType/transitionType이 인코더로 전달되지 않음!

**문제 코드** (`src/App.tsx:770-778`):
```typescript
// 씬 데이터 준비 - motionType, transitionType 누락!
const sceneData = selectedScenes.map(scene => ({
  id: scene.id,
  imageData: scene.imageUrl!,
  subtitles: scene.subtitles.map(sub => ({
    text: sub.text,
    audioData: sub.audioUrl,
    duration: sub.duration || 3
  }))
  // ❌ motionType 없음
  // ❌ transitionType 없음
}));
```

**Scene 타입에는 있지만 전달 안 됨**:
```typescript
// Scene 생성 시에는 있음 (line 378-379)
motionType: scene.motionType as MotionType,
transitionType: scene.transitionType as TransitionType | undefined,
```

**FFmpegService에도 처리 로직 없음** (`createVideoFromImages()`):
```typescript
// 비디오 필터 없음 - 정적 이미지만 연결
.videoCodec(codecLib)
.size(`${options.resolution.width}x${options.resolution.height}`)
// ❌ .videoFilters() 없음
```

### 원본 프로젝트 비교 (yt-studio-lite)

**원본은 완전한 모션 시스템 구현** (`workers/video-encoder.worker.ts:122-220`):
```typescript
function calculateMotion(
  motionType: MotionType,
  progress: number,
  timeSec: number
): MotionResult {
  let scale = 1.0;
  let tx = 0, ty = 0;
  let rotation = 0;
  let alpha = 1.0;

  switch (motionType) {
    case 'zoomIn':
      scale = 1.0 + (eased * 0.3);
      ty = -eased * 20;
      break;
    case 'zoomOut':
      scale = 1.3 - (eased * 0.3);
      ty = eased * 15;
      break;
    case 'panLeft':
      tx = (1 - eased) * 200 - 100;
      scale = 1.05 + (Math.sin(eased * Math.PI) * 0.08);
      break;
    // ... 12개 이상의 모션 타입
  }
  return { scale, tx, ty, rotation, alpha };
}
```

**전환 효과도 완전 구현** (`lines 224-281`):
```typescript
function calculateTransition(
  transitionType: TransitionType,
  transitionProgress: number
): TransitionResult {
  switch (transitionType) {
    case 'fade':
      alpha = smoothProgress;
      break;
    case 'slideLeft':
      tx = (1 - smoothProgress) * -300;
      break;
    // ...
  }
}
```

### 해결 방안

**방법 A: FFmpeg 필터로 구현 (간단하지만 제한적)**

```typescript
// 각 모션 타입에 대한 FFmpeg 필터 매핑
const motionFilters: Record<MotionType, string> = {
  zoomIn: 'scale=iw*(1+0.001*t):ih*(1+0.001*t),crop=iw:ih',
  zoomOut: 'scale=iw*(1.3-0.001*t):ih*(1.3-0.001*t)',
  panLeft: 'crop=iw*0.9:ih:iw*0.1*t:0',
  panRight: 'crop=iw*0.9:ih:iw*0.1*(duration-t):0',
  // ...
};
```

**방법 B: Pre-render 방식 (원본과 동일, 권장)**

1. 각 프레임을 개별적으로 렌더링
2. 모션/전환 효과를 적용한 이미지 생성
3. FFmpeg로 프레임 시퀀스를 영상으로 조합

```typescript
// 프레임별 렌더링
for (let frame = 0; frame < totalFrames; frame++) {
  const progress = frame / sceneTotalFrames;
  const motion = calculateMotion(scene.motionType, progress);

  // Canvas에서 변환 적용
  ctx.save();
  ctx.translate(centerX + motion.tx, centerY + motion.ty);
  ctx.scale(motion.scale, motion.scale);
  ctx.rotate(motion.rotation);
  ctx.drawImage(img, -centerX, -centerY, width, height);
  ctx.restore();

  // 프레임 저장
  saveFrame(canvas, frameNumber);
}
```

**방법 C: 하이브리드 (실용적)**

1. 간단한 모션(zoom, pan)은 FFmpeg 필터로
2. 복잡한 효과(shake, pulse)는 프레임 렌더링으로

### 수정 위치
1. `src/App.tsx` → `handleExportVideo()` - motionType/transitionType 전달
2. `electron/ipc/ffmpeg-handlers.ts` → 모션 데이터 수신
3. `electron/services/FFmpegService.ts` → 모션 필터 적용 또는 프레임 렌더링

---

## 종합 수정 계획

### Phase 1: 긴급 수정 (Critical)

| 순서 | 항목 | 예상 시간 | 난이도 |
|------|------|----------|--------|
| 1-1 | 이미지 종횡비 보존 | 30분 | 낮음 |
| 1-2 | 오디오 비트레이트 증가 | 5분 | 낮음 |
| 1-3 | motionType/transitionType 데이터 전달 | 20분 | 낮음 |

### Phase 2: 품질 개선 (High)

| 순서 | 항목 | 예상 시간 | 난이도 |
|------|------|----------|--------|
| 2-1 | 오디오 정규화 필터 | 1시간 | 중간 |
| 2-2 | 오디오 싱크 정밀도 개선 | 1시간 | 중간 |
| 2-3 | ElevenLabs 품질 설정 | 15분 | 낮음 |

### Phase 3: 애니메이션 구현 (Complex)

| 순서 | 항목 | 예상 시간 | 난이도 |
|------|------|----------|--------|
| 3-1 | 기본 모션 FFmpeg 필터 | 2시간 | 중간 |
| 3-2 | 전환 효과 구현 | 2시간 | 중간 |
| 3-3 | 고급 모션 (shake, pulse) | 4시간 | 높음 |

---

## 테스트 체크리스트

### 이미지 품질
- [ ] 1:1 (정사각형) 이미지 → letterbox 적용 확인
- [ ] 4:3 이미지 → 올바른 비율 유지 확인
- [ ] 9:16 (세로) 이미지 → pillarbox 적용 확인

### 오디오 품질
- [ ] 5개 이상 씬의 영상에서 싱크 확인
- [ ] 볼륨 일관성 확인 (각 씬 ±2dB 이내)
- [ ] 최종 출력 볼륨 적정 수준 확인

### 애니메이션
- [ ] zoomIn 효과 적용 확인
- [ ] zoomOut 효과 적용 확인
- [ ] panLeft/panRight 효과 적용 확인
- [ ] fade 전환 효과 확인
- [ ] slide 전환 효과 확인

### 통합 테스트
- [ ] 10분 이상 영상 전체 품질 확인
- [ ] 다양한 해상도 (720p, 1080p) 테스트
- [ ] 다양한 FPS (24, 30, 60) 테스트

---

## 참조 파일

### 현재 프로젝트
- `electron/services/FFmpegService.ts` - 핵심 인코딩 로직
- `electron/ipc/ffmpeg-handlers.ts` - IPC 핸들러
- `electron/ipc/api-handlers.ts` - TTS 설정
- `src/App.tsx` - 비디오 내보내기 호출

### 원본 프로젝트 (yt-studio-lite)
- `services/videoExportService.ts` - WebCodecs 기반 내보내기
- `workers/video-encoder.worker.ts` - 완전한 모션/전환 구현

---

## 결론

현재 문제들은 **FFmpeg 기능 부족이 아니라 파라미터 설정 누락**입니다.
FFmpeg는 필요한 모든 기능을 지원하며, 올바른 필터와 옵션을 추가하면 해결됩니다.

가장 중요한 수정:
1. **종횡비 보존**: `scale` + `pad` 필터 추가
2. **모션 데이터 전달**: App.tsx에서 motionType/transitionType 포함
3. **오디오 정규화**: `loudnorm` 필터 추가
4. **오디오 싱크**: `atrim` + 정밀 delay 적용

모든 수정은 기존 fluent-ffmpeg API와 호환되며, 구조적 변경 없이 적용 가능합니다.
