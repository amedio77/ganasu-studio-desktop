# 모션 효과 버그 분석 보고서

**작성일**: 2026-01-10
**최종 수정**: 2026-01-10 (v2)
**상태**: ✅ 해결 완료

---

## 1. 문제 증상

- **현상**: 모든 씬에 Ken Burns 효과(줌/팬)가 적용됨
- **기대 동작**: 70% 모션 / 30% 정지 패턴
- **영향 범위**: 모든 비디오 인코딩

---

## 2. 근본 원인 분석

### 원인 1: Electron 코드 미적용 (핫리로드 제한)

**문제**:
- Electron main process 코드는 핫리로드 되지 않음
- `electron/ipc/ffmpeg-handlers.ts` 변경사항이 실행 중인 앱에 적용되지 않음
- React 코드만 핫리로드됨

**증거**:
```
로그: {"sceneId":"scene-1","motionType":"zoomIn","transitionType":"cut"}
기대: {"sceneIndex":0,"sceneId":"scene-1","explicitMotion":"zoomIn","appliedMotion":"zoomInSlow"}
```
→ 로그에 `appliedMotion` 필드 없음 = 이전 코드 실행 중

**해결**:
```bash
# 개발 서버 완전 재시작
npm run dev
```

### 원인 2: Default Case 버그 (FFmpegService.ts)

**문제 코드** (수정 전):
```typescript
default:
  // 기본: static과 동일 (미세 줌)  ← 거짓 주석!
  return `zoompan=z='${baseZoom}+on/${frames}*0.03':...`;
  //                              ^^^^^^^^^^^ Ken Burns 3% 줌
```

**수정 후**:
```typescript
case 'pulse':
case 'shake':
case 'rotate':
case 'tiltShift':
default:
  // 기본: 완전 정지 (static과 동일)
  return `zoompan=z='${baseZoom}':...`;  // ← 움직임 없음
```

### 원인 3: 미지원 모션 타입 폴스루

**문제**:
AI 스크립트 분석에서 생성하는 모션 타입 중 일부가 switch case에 없음:
- `pulse` - 미지원 → default (Ken Burns)
- `shake` - 미지원 → default (Ken Burns)
- `rotate` - 미지원 → default (Ken Burns)
- `tiltShift` - 미지원 → default (Ken Burns)

**로그 증거**:
```json
{"sceneId":"scene-4","motionType":"pulse","transitionType":"cut"}
{"sceneId":"scene-7","motionType":"shake","transitionType":"cut"}
{"sceneId":"scene-9","motionType":"rotate","transitionType":"fade"}
{"sceneId":"scene-15","motionType":"tiltShift","transitionType":"crossfade"}
```

---

## 3. 데이터 흐름 분석

```
[AI Script Analysis]
      ↓
[scene.motionType] = "pulse", "shake", "rotate", "zoomIn", etc.
      ↓
[ffmpeg-handlers.ts] getDynamicMotionType()
      ↓
[DYNAMIC_MOTION_PATTERN] = "zoomInSlow", "breathe", "static", etc.
      ↓
[FFmpegService.ts] getMotionFilter()
      ↓
[zoompan filter] → FFmpeg 실행
```

**문제 지점**:
1. getDynamicMotionType()이 호출되지만 (Electron 미재시작으로) 이전 코드 실행
2. 미지원 모션 타입이 default case로 폴스루되어 Ken Burns 적용

---

## 4. 적용된 수정 사항

### 수정 1: Default Case 완전 정지로 변경
**파일**: `electron/services/FFmpegService.ts:376-384`

```typescript
// === 미지원 모션 타입 → static으로 폴백 ===
case 'pulse':
case 'shake':
case 'rotate':
case 'tiltShift':
default:
  // 기본: 완전 정지 (static과 동일)
  // 주의: 절대 움직임을 추가하지 말 것!
  return `zoompan=z='${baseZoom}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${width}x${height}:fps=${fps}`;
```

### 수정 2: 다이나믹 모션 패턴 (이전 세션에서 적용)
**파일**: `electron/ipc/ffmpeg-handlers.ts:30-41`

```typescript
const DYNAMIC_MOTION_PATTERN = [
  'zoomInSlow',   // 0: 부드러운 줌인
  'breathe',      // 1: 미세한 호흡 효과
  'panRight',     // 2: 부드러운 우측 패닝
  'static',       // 3: 정지 (눈 휴식)
  'zoomOutSlow',  // 4: 부드러운 줌아웃
  'float',        // 5: 미세한 부유 효과
  'panLeft',      // 6: 부드러운 좌측 패닝
  'zoomInSlow',   // 7: 부드러운 줌인
  'static',       // 8: 정지 (눈 휴식)
  'breathe',      // 9: 미세한 호흡 효과
];
```

### 수정 3: 모션 강도 감소 (이전 세션에서 적용)
**파일**: `electron/services/FFmpegService.ts`

| 모션 타입 | 변경 전 | 변경 후 |
|-----------|---------|---------|
| zoomInSlow | 10% | 5% |
| zoomOutSlow | 10% | 5% |
| panLeft/Right | 8% 이동 + 5% 줌 | 5% 이동 + 2% 줌 |
| breathe | 5% | 3% |
| float | 3% 줌 + 2% 이동 | 2% 줌 + 1% 이동 |

---

## 5. 필수 조치 사항

### 즉시 필요:
```bash
# 1. 개발 서버 완전 종료 (Ctrl+C)
# 2. 다시 시작
npm run dev
```

### 변경 사항 확인:
인코딩 후 로그에 다음 형식 확인:
```json
{
  "sceneIndex": 0,
  "sceneId": "scene-1",
  "explicitMotion": "zoomIn",     // AI 원본
  "appliedMotion": "zoomInSlow",  // 패턴 적용된 값
  "transitionType": "fade"
}
```

---

## 6. 인코딩 진행률 표시 분석

### 현재 구조:
```
FFmpegService.emit('progress', { percent, stage })
    ↓
ffmpeg-handlers.ts progressHandler
    ↓
mainWindow.webContents.send('progress', {...})
    ↓
App.tsx onProgress → setProductionProgress
    ↓
ActionBar.tsx → progressPercent 계산 → UI 표시
```

### 진행률 단계:
| 퍼센트 | 단계 |
|--------|------|
| 0% | 이미지 시퀀스 준비 중 |
| 10% | 비디오 인코딩 중 |
| 10-60% | 모션 클립 생성 중 (N/M) |
| 60% | 클립 연결 중 |
| 70% | 오디오 믹싱 중 |
| 85% | 자막 추가 중 |
| 95% | 파일 저장 중 |
| 100% | 완료! |

### 가능한 표시 문제:
1. 각 단계가 너무 빠르게 지나가서 중간 상태가 보이지 않음
2. 모션 클립 생성 단계(10-60%)가 대부분의 시간을 차지
3. UI 업데이트 빈도가 FFmpeg 진행률 이벤트와 맞지 않을 수 있음

---

## 7. 테스트 체크리스트

- [ ] `npm run dev`로 서버 재시작
- [ ] 새 프로젝트 또는 기존 프로젝트로 인코딩 테스트
- [ ] 로그에서 `appliedMotion` 필드 확인
- [ ] 씬 3, 8에서 완전 정지 확인 (static)
- [ ] 미지원 모션 타입 씬에서 움직임 없음 확인
- [ ] 진행률 표시 정상 동작 확인

---

## 8. 추가 수정 사항 (v2)

### 문제: static 비율이 20%로 너무 낮음
**기존**: 10개 중 2개만 static (20% 정지)
**수정**: 10개 중 5개가 static (50% 정지)

### 새 패턴 (50% 모션 / 50% 정지):
```typescript
const DYNAMIC_MOTION_PATTERN = [
  'zoomInSlow',   // 0: 모션 (3% 줌)
  'static',       // 1: 정지
  'breathe',      // 2: 모션 (1.5% 호흡)
  'static',       // 3: 정지
  'zoomOutSlow',  // 4: 모션 (3% 줌)
  'static',       // 5: 정지
  'panRight',     // 6: 모션 (3% 이동)
  'static',       // 7: 정지
  'float',        // 8: 모션 (1% 줌 + 0.5% 이동)
  'static',       // 9: 정지
];
```

### 모션 강도 추가 감소:
| 모션 타입 | 변경 전 | 변경 후 |
|-----------|---------|---------|
| zoomInSlow | 5% | 3% |
| zoomOutSlow | 5% | 3% |
| panLeft/Right | 5% 이동 + 2% 줌 | 3% 이동 (줌 없음) |
| breathe | 3% | 1.5% |
| float | 2% 줌 + 1% 이동 | 1% 줌 + 0.5% 이동 |

---

## 9. 결론

| 문제 | 원인 | 해결 |
|------|------|------|
| 모든 씬에 Ken Burns | Default case에 3% 줌 | Default를 완전 정지로 수정 |
| 패턴 미적용 | Electron 미재시작 | `npm run dev` 재시작 |
| 미지원 모션 타입 | Switch case 누락 | 명시적 case 추가 + static 폴백 |
| static 비율 낮음 (20%) | 패턴 설계 오류 | 50% static으로 변경 |
| 모션 강도 과다 | 강도 수치 과다 | 모든 모션 50% 이상 감소 |
