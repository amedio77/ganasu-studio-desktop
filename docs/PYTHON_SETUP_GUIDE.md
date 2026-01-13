# Python 환경 설정 가이드

Ganasu Studio의 **MoviePy 비디오 인코딩** 기능을 사용하기 위한 Python 환경 설정 가이드입니다.

## 왜 Python이 필요한가요?

Ganasu Studio는 두 가지 비디오 인코딩 방식을 지원합니다:

1. **FFmpeg 경로** (기본): FFmpeg만 사용하여 비디오 생성
2. **MoviePy 경로** (권장): Python + MoviePy를 사용하여 **부드러운 Ken Burns 효과** 생성

MoviePy 경로는 PIL의 LANCZOS 서브픽셀 보간을 사용하여 FFmpeg의 정수 픽셀 제한을 극복하고, 더 부드러운 줌/팬 애니메이션을 만들어냅니다.

---

## 1단계: Python 설치

### Windows

1. [Python 공식 사이트](https://www.python.org/downloads/)에서 Python 3.9 이상 다운로드
2. 설치 시 **"Add Python to PATH"** 옵션을 반드시 체크!
3. 설치 완료 후 명령 프롬프트에서 확인:

```cmd
python --version
```

### 설치 확인

명령 프롬프트(CMD) 또는 PowerShell에서:

```cmd
python --version
# 출력 예: Python 3.11.5
```

---

## 2단계: Python 패키지 설치

### 자동 설치 (권장)

Ganasu Studio 앱 내에서:
1. 설정 > Python 환경 설정 열기
2. "자동 설치" 버튼 클릭

### 수동 설치

명령 프롬프트에서 다음 명령어 실행:

```cmd
pip install moviepy Pillow numpy
```

또는 requirements.txt 사용:

```cmd
pip install -r python/requirements.txt
```

### 패키지 설명

| 패키지 | 버전 | 용도 |
|--------|------|------|
| moviepy | >=1.0.3 | 비디오 편집 및 생성 |
| Pillow | >=9.0.0 | 이미지 처리, LANCZOS 보간 |
| numpy | >=1.21.0 | 수치 연산 (MoviePy 의존성) |

---

## 3단계: 환경 확인

### 앱에서 확인

1. Ganasu Studio 실행
2. 설정 > Python 환경 설정
3. 모든 항목이 녹색 체크 표시인지 확인

### 명령줄에서 확인

```cmd
python -c "import moviepy; print(f'MoviePy {moviepy.__version__}')"
python -c "import PIL; print(f'Pillow {PIL.__version__}')"
python -c "import numpy; print(f'NumPy {numpy.__version__}')"
```

---

## 문제 해결

### "Python을 찾을 수 없습니다"

**원인**: Python이 PATH에 추가되지 않았습니다.

**해결 방법**:
1. Python 재설치 시 "Add Python to PATH" 체크
2. 또는 수동으로 환경 변수에 Python 경로 추가

### "pip: 명령을 찾을 수 없습니다"

**해결 방법**:
```cmd
python -m pip install moviepy Pillow numpy
```

### "moviepy 설치 실패"

**해결 방법**:
1. pip 업그레이드:
   ```cmd
   python -m pip install --upgrade pip
   ```
2. 다시 시도:
   ```cmd
   pip install moviepy
   ```

### "권한 오류"

**해결 방법**:
```cmd
pip install --user moviepy Pillow numpy
```

---

## GPU 가속 (선택 사항)

NVIDIA GPU가 있는 경우, NVENC를 사용하여 인코딩 속도를 높일 수 있습니다.

### 요구 사항

- NVIDIA GPU (GTX 10xx 이상)
- 최신 NVIDIA 드라이버
- CUDA 지원 FFmpeg (앱에 내장됨)

### 확인 방법

앱의 Python 환경 설정에서 "NVIDIA GPU (NVENC)" 항목이 녹색인지 확인하세요.

GPU가 감지되면 자동으로 GPU 가속이 활성화됩니다.

---

## FAQ

### Q: FFmpeg도 별도로 설치해야 하나요?

**A**: 아니요. FFmpeg는 Ganasu Studio에 **내장**되어 있어 별도 설치가 필요 없습니다.

### Q: Python 버전은 어떤 것을 사용해야 하나요?

**A**: Python 3.9 이상을 권장합니다. 3.11 또는 3.12 버전이 가장 안정적입니다.

### Q: MoviePy 없이도 비디오를 만들 수 있나요?

**A**: 네, FFmpeg만으로도 기본 비디오 생성이 가능합니다. 단, Ken Burns 효과의 부드러움이 다소 떨어질 수 있습니다.

### Q: 가상 환경을 사용해도 되나요?

**A**: 네, 가상 환경(venv, conda)을 사용할 수 있습니다. 단, Ganasu Studio가 해당 Python 경로를 찾을 수 있어야 합니다.

---

## 지원 및 문의

문제가 지속되면:
1. GitHub Issues에 문의
2. 로그 파일 첨부 (`%APPDATA%/ganasu-studio/logs`)

---

*최종 업데이트: 2026-01-11*
