# Windows 설치 프로그램 분석 및 개선 설계서

**작성일**: 2026-01-11
**버전**: 1.1.1
**분석 범위**: Windows 설치 프로그램, Python 환경, 의존성 관리

---

## 1. 현재 상태 분석

### 1.1 빌드 시스템 구성

```yaml
빌드 도구: electron-builder v24.9.1
설치 형식: NSIS (Nullsoft Scriptable Install System)
대상 아키텍처: x64
출력 위치: release/
```

**package.json 빌드 설정 요약:**
```json
{
  "build": {
    "appId": "com.ganasu.studio",
    "productName": "Ganasu Studio",
    "win": { "target": "nsis", "arch": ["x64"] },
    "nsis": { "oneClick": false, "allowToChangeInstallationDirectory": true },
    "extraResources": [
      { "from": "python/", "to": "python/" }
    ]
  }
}
```

### 1.2 현재 번들 구조

```
release/win-unpacked/
├── Ganasu Studio.exe          # 메인 실행 파일
├── ffmpeg.dll                 # Chromium 내장 FFmpeg
├── resources/
│   ├── app.asar               # 앱 코드 (압축)
│   ├── python/
│   │   └── motion_generator.py  # Python 스크립트만 포함
│   └── resources/             # 아이콘 등
└── [Electron 런타임 파일들]
```

### 1.3 의존성 분석

#### 1.3.1 Node.js 의존성 (자동 번들링)

| 패키지 | 버전 | 번들 상태 | 비고 |
|--------|------|-----------|------|
| @ffmpeg-installer/ffmpeg | ^1.1.0 | ✅ 자동 번들 | FFmpeg 바이너리 포함 |
| python-shell | ^5.0.0 | ✅ 자동 번들 | Python 호출용 |
| fluent-ffmpeg | ^2.1.3 | ✅ 자동 번들 | FFmpeg wrapper |
| electron-store | ^8.1.0 | ✅ 자동 번들 | 설정 저장 |

#### 1.3.2 Python 의존성 (미번들 - 문제점)

| 패키지 | 필요 버전 | 번들 상태 | 용도 |
|--------|-----------|-----------|------|
| Python | 3.9-3.13 | ❌ 미번들 | 런타임 |
| moviepy | latest | ❌ 미번들 | 비디오 생성 |
| Pillow (PIL) | latest | ❌ 미번들 | 이미지 처리 |
| numpy | latest | ❌ 미번들 | 수치 연산 |

#### 1.3.3 외부 의존성

| 프로그램 | 필요 여부 | 현재 처리 |
|----------|-----------|-----------|
| FFmpeg | 필수 | ✅ @ffmpeg-installer로 자동 포함 |
| Python 3.x | 필수 (MoviePy용) | ❌ 사용자가 직접 설치 필요 |
| NVIDIA 드라이버 | 선택 (GPU 가속) | ⚠️ 없으면 CPU 폴백 |

### 1.4 Python 경로 탐색 로직

현재 `PythonService.ts`에서 다음 순서로 Python을 찾음:

```typescript
1. 'where python' 명령 결과
2. 'py' (Python Launcher)
3. %LOCALAPPDATA%\Programs\Python\Python3XX\python.exe
4. C:\Python3XX\python.exe
5. C:\Program Files\Python3XX\python.exe
6. Microsoft Store Python
```

**문제점**: Python이 설치되어 있어도 MoviePy가 없으면 실패

---

## 2. 문제점 식별

### 2.1 사용자 경험 문제

| 문제 | 심각도 | 영향 |
|------|--------|------|
| Python 미설치 시 기능 불가 | 🔴 높음 | MoviePy 모션 효과 사용 불가 |
| MoviePy 미설치 시 에러 | 🔴 높음 | 설치 방법 안내 부족 |
| requirements.txt 부재 | 🟡 중간 | 의존성 설치 어려움 |
| 첫 실행 시 환경 체크 없음 | 🟡 중간 | 사용 중 에러 발생 |
| 에러 메시지 불친절 | 🟡 중간 | 문제 해결 어려움 |

### 2.2 기술적 문제

```
1. Python 런타임 미번들
   - 사용자가 Python 3.x를 별도 설치해야 함
   - 버전 호환성 문제 가능성

2. Python 패키지 미번들
   - pip install moviepy pillow numpy 필요
   - 네트워크 연결 필요
   - 설치 실패 가능성

3. 환경 변수 의존
   - PATH에 Python이 없으면 탐색 실패 가능
   - 다중 Python 버전 충돌 가능

4. 크로스 플랫폼 이슈
   - Windows/Mac/Linux 각각 다른 Python 경로
   - 가상환경(venv) 지원 미흡
```

### 2.3 설치 프로그램 문제

```
현재 NSIS 설정:
- oneClick: false (설치 경로 선택 가능)
- 커스텀 스크립트: 없음
- 사전 조건 체크: 없음
- 사후 설정: 없음
```

---

## 3. 개선 옵션 분석

### 3.1 옵션 A: 임베디드 Python 번들링

**개요**: Python 런타임과 모든 의존성을 앱에 포함

```
장점:
✅ 사용자 설치 불필요 (완전 독립형)
✅ 버전 충돌 없음
✅ 오프라인 설치 가능
✅ 최고의 사용자 경험

단점:
❌ 설치 파일 크기 증가 (+150-300MB)
❌ 빌드 복잡도 증가
❌ 업데이트 시 전체 재다운로드
❌ 라이선스 관리 필요
```

**구현 방법**:
```bash
# 1. Python embeddable 패키지 다운로드
# 2. pip로 의존성 설치
# 3. electron-builder extraResources로 포함
```

**예상 크기**: 현재 ~200MB → ~400-500MB

### 3.2 옵션 B: 첫 실행 시 자동 설정

**개요**: 앱 첫 실행 시 Python 환경 자동 구성

```
장점:
✅ 설치 파일 크기 유지
✅ 점진적 설정 가능
✅ 최신 패키지 사용

단점:
❌ 첫 실행 시 시간 소요 (1-5분)
❌ 인터넷 연결 필요
❌ 설치 실패 가능성
❌ 관리자 권한 필요할 수 있음
```

**구현 방법**:
```javascript
// 앱 시작 시
1. Python 설치 확인
2. 미설치 → Python 다운로드 및 설치 안내
3. MoviePy 확인
4. 미설치 → pip install 자동 실행
5. 완료 → 정상 시작
```

### 3.3 옵션 C: 가이드 설치 위저드

**개요**: 설치 중 Python 환경 설정 안내

```
장점:
✅ 사용자 통제 유지
✅ 설치 파일 크기 유지
✅ 구현 간단

단점:
❌ 사용자 작업 필요
❌ 설치 포기 가능성
❌ 기술적 장벽
```

**구현 방법**:
```
NSIS 커스텀 페이지:
1. Python 설치 확인
2. 미설치 → 다운로드 링크 제공
3. MoviePy 설치 명령어 안내
4. 설치 완료 확인
```

### 3.4 옵션 D: Pure FFmpeg 솔루션

**개요**: Python 의존성 제거, FFmpeg만 사용

```
장점:
✅ 의존성 최소화
✅ 설치 간단
✅ 빠른 시작

단점:
❌ MoviePy 기능 포기 (Ken Burns 부드러움 감소)
❌ 기존 기능 제거/재구현 필요
❌ 개발 시간 소요
```

---

## 4. 권장 솔루션: 하이브리드 접근

### 4.1 단계별 구현 계획

```
Phase 1: 즉시 개선 (1-2일)
├── requirements.txt 생성
├── 첫 실행 환경 체크 UI
├── 설치 가이드 문서 작성
└── 에러 메시지 개선

Phase 2: 설치 프로그램 개선 (3-5일)
├── NSIS 커스텀 스크립트 작성
├── Python 체크 페이지 추가
├── 설치 후 설정 스크립트
└── 언인스톨러 개선

Phase 3: 자동화 (5-7일)
├── 첫 실행 시 Python 패키지 자동 설치
├── 진행률 UI
├── 오류 복구 로직
└── 오프라인 폴백

Phase 4: 임베디드 Python (선택, 7-14일)
├── Python embeddable 패키지 통합
├── 빌드 파이프라인 수정
├── 자동 업데이트 연동
└── 테스트 및 최적화
```

### 4.2 Phase 1 상세 설계

#### 4.2.1 requirements.txt 생성

```
# python/requirements.txt
moviepy>=1.0.3
Pillow>=9.0.0
numpy>=1.21.0
```

#### 4.2.2 첫 실행 환경 체크 UI

```typescript
// src/components/SetupWizard.tsx

interface EnvironmentStatus {
  pythonInstalled: boolean;
  pythonVersion?: string;
  moviepyInstalled: boolean;
  pillowInstalled: boolean;
  numpyInstalled: boolean;
  ffmpegAvailable: boolean;
  nvencAvailable: boolean;
}

// 앱 시작 시 체크
// 문제 발견 시 설정 위저드 표시
```

#### 4.2.3 설치 가이드 문서

```markdown
## Python 환경 설정 가이드

### 1. Python 설치
1. https://www.python.org/downloads/ 방문
2. Python 3.10 이상 다운로드
3. 설치 시 "Add Python to PATH" 체크

### 2. 패키지 설치
명령 프롬프트에서:
pip install moviepy pillow numpy

### 3. 설치 확인
python --version
pip list | findstr moviepy
```

### 4.3 Phase 2 상세 설계: NSIS 커스텀 스크립트

```nsis
; installer.nsh - NSIS 커스텀 스크립트

!macro customHeader
  ; Python 체크 함수
  Function CheckPython
    nsExec::ExecToStack 'py --version'
    Pop $0
    Pop $1
    ${If} $0 != 0
      MessageBox MB_YESNO "Python이 설치되어 있지 않습니다.$\n$\n\
        Python을 설치하시겠습니까?" IDYES installPython IDNO skipPython
      installPython:
        ExecShell "open" "https://www.python.org/downloads/"
      skipPython:
    ${EndIf}
  FunctionEnd
!macroend

!macro customInstall
  ; 설치 후 Python 패키지 설치 제안
  MessageBox MB_YESNO "MoviePy 패키지를 설치하시겠습니까?$\n$\n\
    (부드러운 Ken Burns 효과에 필요)" IDYES installMoviePy IDNO done
  installMoviePy:
    nsExec::ExecToLog 'pip install moviepy pillow numpy'
  done:
!macroend
```

---

## 5. 파일 구조 변경 계획

### 5.1 현재 구조
```
ganasu-studio-desktop/
├── python/
│   └── motion_generator.py
├── resources/
│   └── [icons]
└── build/
    └── entitlements.mac.plist
```

### 5.2 개선 후 구조
```
ganasu-studio-desktop/
├── python/
│   ├── motion_generator.py
│   └── requirements.txt          # [신규]
├── resources/
│   └── [icons]
├── build/
│   ├── entitlements.mac.plist
│   ├── installer.nsh             # [신규] NSIS 커스텀 스크립트
│   └── afterInstall.bat          # [신규] 설치 후 스크립트
├── src/
│   └── components/
│       └── SetupWizard.tsx       # [신규] 환경 설정 UI
└── docs/
    └── PYTHON_SETUP_GUIDE.md     # [신규] 설치 가이드
```

---

## 6. 구현 우선순위

### 6.1 즉시 구현 (P0)

| 작업 | 예상 시간 | 효과 |
|------|-----------|------|
| requirements.txt 생성 | 10분 | 패키지 설치 간소화 |
| 에러 메시지 개선 | 30분 | 사용자 경험 향상 |
| 설치 가이드 문서 | 1시간 | 자가 해결 가능 |

### 6.2 단기 구현 (P1)

| 작업 | 예상 시간 | 효과 |
|------|-----------|------|
| 첫 실행 환경 체크 UI | 4시간 | 문제 사전 발견 |
| NSIS 커스텀 스크립트 | 4시간 | 설치 경험 개선 |
| 자동 pip install | 2시간 | 설정 자동화 |

### 6.3 중기 구현 (P2)

| 작업 | 예상 시간 | 효과 |
|------|-----------|------|
| 임베디드 Python 옵션 | 2-3일 | 완전 독립형 배포 |
| 포터블 버전 | 1일 | USB 설치 가능 |

---

## 7. 리스크 및 완화 방안

### 7.1 기술적 리스크

| 리스크 | 확률 | 영향 | 완화 방안 |
|--------|------|------|-----------|
| Python 버전 호환성 | 중간 | 높음 | 지원 버전 명시, 테스트 |
| pip 설치 실패 | 낮음 | 중간 | 오프라인 whl 제공 |
| 관리자 권한 필요 | 중간 | 중간 | 사용자 폴더 설치 안내 |
| 바이러스 백신 차단 | 낮음 | 높음 | 코드 서명 적용 |

### 7.2 사용자 경험 리스크

| 리스크 | 확률 | 영향 | 완화 방안 |
|--------|------|------|-----------|
| 설치 포기 | 중간 | 높음 | 설치 간소화, 명확한 안내 |
| 혼란스러운 에러 | 높음 | 중간 | 에러 메시지 개선 |
| 느린 첫 실행 | 중간 | 낮음 | 진행률 표시, 사전 안내 |

---

## 8. 테스트 계획

### 8.1 테스트 환경

```
- Windows 10 (21H2, 22H2)
- Windows 11 (22H2, 23H2)
- Python 미설치 환경
- Python 3.9, 3.10, 3.11, 3.12, 3.13
- 관리자/일반 사용자 권한
```

### 8.2 테스트 시나리오

```
TC-001: 클린 Windows에 설치
TC-002: Python 있지만 MoviePy 없는 환경
TC-003: 모든 의존성 있는 환경
TC-004: 네트워크 없는 환경
TC-005: 제한된 사용자 권한
TC-006: 업그레이드 설치
TC-007: 언인스톨 후 재설치
```

---

## 9. 결론 및 권장 사항

### 9.1 단기 권장 (1주 내)

1. **requirements.txt 추가** - 즉시 구현 가능
2. **에러 메시지 개선** - 사용자 자가 해결 지원
3. **설치 가이드 문서 작성** - README에 포함
4. **첫 실행 환경 체크 UI** - 문제 사전 발견

### 9.2 중기 권장 (1개월 내)

1. **NSIS 커스텀 스크립트** - 설치 중 Python 체크
2. **자동 pip install** - 사용자 편의성 향상
3. **코드 서명** - 보안 경고 방지

### 9.3 장기 권장 (분기 내)

1. **임베디드 Python 번들** - 완전 독립형 배포
2. **자동 업데이트 개선** - electron-updater 활용
3. **MSI 설치 옵션** - 기업 환경 지원

---

## 10. 부록

### 10.1 Python Embeddable 패키지 구성

```bash
# Windows embeddable Python 다운로드
# https://www.python.org/downloads/windows/
# python-3.11.x-embed-amd64.zip

# 폴더 구조
python-embedded/
├── python.exe
├── python311.dll
├── python311.zip        # 표준 라이브러리
├── Lib/
│   └── site-packages/   # pip 설치 패키지
└── Scripts/
    └── pip.exe
```

### 10.2 예상 설치 파일 크기

| 구성 | 예상 크기 |
|------|-----------|
| 현재 (Python 미포함) | ~200 MB |
| + Python embeddable | +40 MB |
| + MoviePy + 의존성 | +100 MB |
| + NumPy | +30 MB |
| **총 (임베디드 버전)** | **~370 MB** |

### 10.3 관련 참고 자료

- [Electron Builder 문서](https://www.electron.build/)
- [NSIS 스크립팅 가이드](https://nsis.sourceforge.io/Docs/)
- [Python Embeddable 가이드](https://docs.python.org/3/using/windows.html#the-embeddable-package)
- [python-shell 패키지](https://github.com/extrabacon/python-shell)
