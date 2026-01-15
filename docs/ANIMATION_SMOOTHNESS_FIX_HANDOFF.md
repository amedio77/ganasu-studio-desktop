# 씬 애니메이션 부드러움 개선 - 작업 핸드오프 문서

**작성일**: 2026-01-13
**작성자**: Claude Agent
**상태**: ✅ 구현 완료 - 테스트 필요
**대상 파일**: `python/motion_generator.py`

---

## 1. 문제 요약

### 1.1 사용자 보고 증상
- 씬 애니메이션에 "떨림/끊김" 현상
- 움직임이 자연스럽지 않음
- 뚝뚝 끊기는 느낌

### 1.2 근본 원인 (2가지)

**원인 1: PIL crop()의 정수 좌표 제한**
```python
# 문제 코드 (수정 전)
cropped = pil_img.crop((
    int(crop_x),  # ← float → int 변환 시 서브픽셀 정보 손실
    int(crop_y),
    int(crop_x + crop_w),
    int(crop_y + crop_h)
))
```

프레임별 crop 좌표가 소수점으로 변하지만, `int()` 변환으로 인해:
- 여러 프레임 동안 같은 좌표 유지 → 움직임 정체
- 갑자기 1픽셀 점프 → 뚝뚝 끊김

**원인 2: 과도한 모션 강도**
- zoomIn: 80% 줌 (1.0→1.8)
- panLeft: 100% 이동 (1.0→0.0)
- 강한 움직임 = 정수 반올림 오차가 더 눈에 띔

---

## 2. 적용된 해결책

### 2.1 해결책 A: 모션 강도 대폭 감소

**위치**: `python/motion_generator.py` 라인 381-546 (`get_motion_params` 함수)

| 모션 타입 | 이전 값 | 수정 값 | 변화 |
|-----------|---------|---------|------|
| `zoomIn` | 1.0→1.8 (80%) | 1.0→1.15 (15%) | 5배 감소 |
| `zoomOut` | 1.8→1.0 (80%) | 1.15→1.0 (15%) | 5배 감소 |
| `zoomInSlow` | 1.0→1.3 (30%) | 1.0→1.08 (8%) | 4배 감소 |
| `zoomOutSlow` | 1.3→1.0 (30%) | 1.08→1.0 (8%) | 4배 감소 |
| `panLeft` | 1.0→0.0, zoom 1.5 | 0.7→0.3, zoom 1.2 | 60% 감소 |
| `panRight` | 0.0→1.0, zoom 1.5 | 0.3→0.7, zoom 1.2 | 60% 감소 |
| `panUp` | 1.0→0.0, zoom 1.5 | 0.7→0.3, zoom 1.2 | 60% 감소 |
| `panDown` | 0.0→1.0, zoom 1.5 | 0.3→0.7, zoom 1.2 | 60% 감소 |
| `kenBurnsLeftUp` | 1.0→1.4, pan 0.7→0.3 | 1.0→1.12, pan 0.6→0.4 | 50% 감소 |
| `kenBurnsRightDown` | 1.0→1.4, pan 0.3→0.7 | 1.0→1.12, pan 0.4→0.6 | 50% 감소 |
| `zoomInPanLeft` | 1.0→1.8, pan 1.0→0.0 | 1.0→1.15, pan 0.65→0.35 | 70% 감소 |
| `zoomInPanRight` | 1.0→1.8, pan 0.0→1.0 | 1.0→1.15, pan 0.35→0.65 | 70% 감소 |
| `zoomOutPanLeft` | 1.8→1.0, pan 0.8→0.2 | 1.15→1.0, pan 0.6→0.4 | 60% 감소 |
| `zoomOutPanRight` | 1.8→1.0, pan 0.2→0.8 | 1.15→1.0, pan 0.4→0.6 | 60% 감소 |
| `shake` | zoom 1.3, intensity 0.03 | zoom 1.15, intensity 0.015 | 50% 감소 |
| `pulse` | zoom 1.2, intensity 0.15 | zoom 1.1, intensity 0.08 | 50% 감소 |
| `breathe` | zoom 1.1, intensity 0.1 | zoom 1.05, intensity 0.05 | 50% 감소 |
| `float` | zoom 1.2, intensity 0.05 | zoom 1.1, intensity 0.025 | 50% 감소 |
| `rotate` | 1.0→1.5, pan 0.3→0.7 | 1.0→1.15, pan 0.4→0.6 | 60% 감소 |
| `tiltShift` | 1.0→1.6, pan 0.6→0.4 | 1.0→1.15, pan 0.55→0.45 | 70% 감소 |

### 2.2 해결책 B: 2x 업스케일 서브픽셀 crop

**원리**:
```
원본 이미지 (1920x1080)
      ↓ 2x LANCZOS 업스케일
업스케일 이미지 (3840x2160)
      ↓ 업스케일 좌표로 crop (2x 정밀도)
      ↓ LANCZOS 다운스케일
최종 출력 (1920x1080)
```

**추가된 코드** (라인 599-608):
```python
# 2x 업스케일 기법 (서브픽셀 정밀도 향상)
UPSCALE_FACTOR = 2
upscaled_img = pil_img.resize(
    (img_w * UPSCALE_FACTOR, img_h * UPSCALE_FACTOR),
    Image.LANCZOS
)
upscaled_w = img_w * UPSCALE_FACTOR
upscaled_h = img_h * UPSCALE_FACTOR

# 원본 이미지 참조 해제 (메모리 최적화)
del pil_img
```

**수정된 함수 시그니처** (라인 641):
```python
# 이전
def make_frame_for_scene(pil_img, img_w, img_h, output_ratio, motion_params, duration):

# 수정 후
def make_frame_for_scene(upscaled_img, upscaled_w, upscaled_h, original_w, original_h, output_ratio, motion_params, duration, upscale_factor):
```

**수정된 crop 로직** (라인 735-749):
```python
# 업스케일 좌표로 변환 (서브픽셀 정밀도 확보)
up_crop_x = crop_x * upscale_factor
up_crop_y = crop_y * upscale_factor
up_crop_w = crop_w * upscale_factor
up_crop_h = crop_h * upscale_factor

# 업스케일된 이미지에서 crop
cropped = upscaled_img.crop((
    int(up_crop_x), int(up_crop_y),
    int(up_crop_x + up_crop_w), int(up_crop_y + up_crop_h)
))

# 최종 출력 크기로 리사이즈
resized = cropped.resize((width, height), Image.LANCZOS)
```

**수정된 함수 호출** (라인 752-753):
```python
clip = VideoClip(
    make_frame_for_scene(upscaled_img, upscaled_w, upscaled_h, img_w, img_h, output_ratio, motion_params, duration, UPSCALE_FACTOR),
    duration=duration
)
```

---

## 3. 변경된 파일

| 파일 | 변경 내용 |
|------|----------|
| `python/motion_generator.py` | 모션 강도 감소 + 2x 업스케일 crop 구현 |
| `docs/SCENE_ANIMATION_SMOOTHNESS_ANALYSIS.md` | 분석 문서 v3.0 업데이트 |

---

## 4. 예상 효과

| 항목 | 이전 | 수정 후 |
|------|------|---------|
| 프레임간 최소 이동 | 1픽셀 | 0.5픽셀 |
| 서브픽셀 정밀도 | 없음 | 2x |
| 체감 떨림 | 심함 | 70-80% 감소 예상 |
| 움직임 느낌 | 과격함 | 부드럽고 영화적 |

---

## 5. 테스트 필요 사항

### 5.1 기능 테스트
```bash
# Python 구문 검증 (완료)
python -m py_compile python/motion_generator.py
```

### 5.2 실제 영상 테스트
1. 앱 실행: `npm run dev`
2. 테스트 프로젝트 생성
3. 여러 모션 타입으로 씬 생성:
   - `zoomIn`, `zoomInSlow`
   - `panLeft`, `panRight`
   - `kenBurnsLeftUp`
4. 영상 인코딩 실행
5. 떨림/끊김 여부 확인

### 5.3 검증 포인트
- [ ] 줌 효과가 부드럽게 적용되는지
- [ ] 패닝 효과에 끊김이 없는지
- [ ] Ken Burns 효과가 자연스러운지
- [ ] 메모리 사용량이 허용 범위 내인지
- [ ] 인코딩 속도가 크게 느려지지 않았는지

---

## 6. 추가 개선 필요 시

### 6.1 여전히 떨림이 있는 경우
**옵션 A: 업스케일 배율 증가**
```python
# motion_generator.py 라인 599
UPSCALE_FACTOR = 4  # 2 → 4로 변경
```
- 장점: 4x 서브픽셀 정밀도
- 단점: 메모리 16배, 속도 저하

**옵션 B: scipy 서브픽셀 보간 추가**
```python
from scipy import ndimage
# affine_transform으로 서브픽셀 crop 구현
```

### 6.2 모션이 너무 약한 경우
`get_motion_params` 함수의 값을 소폭 증가:
```python
'zoomIn': {'start_zoom': 1.0, 'end_zoom': 1.20}  # 1.15 → 1.20
```

---

## 7. 관련 문서

- `docs/SCENE_ANIMATION_SMOOTHNESS_ANALYSIS.md` - 상세 분석 문서
- `docs/MOTION_ANIMATION_ANALYSIS.md` - 이전 FFmpeg 분석
- `docs/MOTION_BUG_ANALYSIS.md` - 이전 버그 분석

---

## 8. 코드 아키텍처 참고

```
[사용자 UI]
     ↓ motionType 선택
[App.tsx:1124]
     ↓ window.electronAPI.encodeVideoMoviePy()
[preload.ts:467]
     ↓ ipcRenderer.invoke('encode-video-moviepy')
[python-handlers.ts:145]
     ↓ pythonService.createBatchMotionVideo()
[PythonService.ts:413]
     ↓ PythonShell.run('motion_generator.py')
[motion_generator.py]
     ├─ get_motion_params(): 모션 파라미터 반환 ← 수정됨
     ├─ process_scenes(): 씬 처리 메인 함수
     │    ├─ 이미지 로드 + 2x 업스케일 ← 추가됨
     │    └─ make_frame_for_scene(): 프레임 생성
     │         └─ 업스케일 좌표로 crop ← 수정됨
     └─ 최종 비디오 출력
```

---

**문서 끝**
