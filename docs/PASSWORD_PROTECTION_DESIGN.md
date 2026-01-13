# 비밀번호 보호 시스템 설계

## 1. 요구사항 분석

### 1.1 기능 요구사항
| ID | 요구사항 | 우선순위 |
|----|---------|---------|
| R1 | 앱 실행 시 비밀번호 입력 필수 | 필수 |
| R2 | 비밀번호는 GitHub 파일에서 관리 | 필수 |
| R3 | GitHub 파일 변경 시 비밀번호 즉시 반영 | 필수 |
| R4 | 인터넷 연결 없으면 앱 실행 차단 | 필수 |
| R5 | 초기 비밀번호: 5005 | 필수 |

### 1.2 비기능 요구사항
- **보안**: 비밀번호는 해시로 저장 (SHA-256)
- **UX**: 비밀번호 입력 실패 시 명확한 오류 메시지
- **성능**: 인터넷 체크 및 비밀번호 검증 3초 이내
- **안정성**: 네트워크 타임아웃 처리

## 2. 시스템 아키텍처

### 2.1 흐름도
```
┌─────────────────────────────────────────────────────────────┐
│                        앱 시작                               │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                   인터넷 연결 확인                            │
│              (GitHub API ping 또는 DNS 확인)                  │
└─────────────────────────────────────────────────────────────┘
                              │
              ┌───────────────┴───────────────┐
              │                               │
              ▼                               ▼
        ┌──────────┐                   ┌──────────────┐
        │ 연결 성공 │                   │   연결 실패   │
        └──────────┘                   └──────────────┘
              │                               │
              ▼                               ▼
┌─────────────────────────┐         ┌─────────────────────────┐
│  GitHub에서 password.json│         │   오류 다이얼로그 표시   │
│       파일 fetch         │         │  "인터넷 연결 필요"      │
└─────────────────────────┘         │       앱 종료            │
              │                     └─────────────────────────┘
              ▼
┌─────────────────────────────────────────────────────────────┐
│                  비밀번호 입력 모달 표시                       │
│                 (렌더러 프로세스에서 처리)                     │
└─────────────────────────────────────────────────────────────┘
              │
              ▼
┌─────────────────────────────────────────────────────────────┐
│              입력된 비밀번호 해시 → 서버 해시 비교              │
└─────────────────────────────────────────────────────────────┘
              │
    ┌─────────┴─────────┐
    │                   │
    ▼                   ▼
┌────────┐         ┌────────────┐
│ 일치   │         │  불일치     │
└────────┘         └────────────┘
    │                   │
    ▼                   ▼
┌────────────┐    ┌─────────────────┐
│  앱 진입   │    │ 오류 메시지 표시 │
│ (메인 화면)│    │   재입력 요청    │
└────────────┘    │  3회 실패 → 종료 │
                  └─────────────────┘
```

### 2.2 컴포넌트 구조
```
electron/
├── services/
│   └── AuthService.ts      # 새로 생성 - 인증 로직
│
├── main.ts                 # 수정 - AuthService 통합
│
└── preload.ts              # 수정 - IPC 핸들러 추가

src/
├── components/
│   └── PasswordModal.tsx   # 새로 생성 - 비밀번호 입력 UI
│
└── App.tsx                 # 수정 - 인증 상태 관리

GitHub Repository (password.json):
{
  "hash": "5994471abb01112afcc18159f6cc74b4f511b99806da59b3caf5a9c173cacfc5",
  "version": 1,
  "updatedAt": "2024-01-13"
}
```

## 3. 상세 설계

### 3.1 비밀번호 파일 (GitHub)

**파일 위치**: `https://raw.githubusercontent.com/amedio77/ganasu-studio-desktop/main/auth/password.json`

**파일 구조**:
```json
{
  "hash": "5994471abb01112afcc18159f6cc74b4f511b99806da59b3caf5a9c173cacfc5",
  "version": 1,
  "updatedAt": "2024-01-13",
  "minAppVersion": "1.1.0"
}
```

**해시 생성 방법** (5005의 SHA-256):
```bash
echo -n "5005" | sha256sum
# 결과: 5994471abb01112afcc18159f6cc74b4f511b99806da59b3caf5a9c173cacfc5
```

### 3.2 AuthService (electron/services/AuthService.ts)

```typescript
interface PasswordConfig {
  hash: string;
  version: number;
  updatedAt: string;
  minAppVersion?: string;
}

class AuthService {
  private passwordUrl: string;
  private mainWindow: BrowserWindow | null;

  // 인터넷 연결 확인
  async checkInternetConnection(): Promise<boolean>

  // GitHub에서 비밀번호 설정 fetch
  async fetchPasswordConfig(): Promise<PasswordConfig | null>

  // 비밀번호 검증 (SHA-256 해시 비교)
  verifyPassword(input: string, hash: string): boolean

  // 전체 인증 플로우
  async authenticate(): Promise<boolean>
}
```

### 3.3 PasswordModal (src/components/PasswordModal.tsx)

```typescript
interface PasswordModalProps {
  isOpen: boolean;
  onSuccess: () => void;
  onCancel: () => void;
  maxAttempts?: number;  // 기본값: 3
}

// 기능:
// - 비밀번호 입력 필드
// - 남은 시도 횟수 표시
// - 에러 메시지 표시
// - 숫자 키패드 (선택적)
```

### 3.4 IPC 통신

**Main → Renderer**:
```typescript
// 인증 필요 알림
'auth:required' → { }

// 인증 결과
'auth:result' → { success: boolean, error?: string }
```

**Renderer → Main**:
```typescript
// 비밀번호 검증 요청
'auth:verify' → { password: string } → { success: boolean, attemptsLeft: number }

// 앱 종료 요청
'auth:exit' → { }
```

## 4. 보안 고려사항

### 4.1 비밀번호 저장
- **평문 저장 금지**: SHA-256 해시만 저장
- **솔트 고려**: 추후 보안 강화 시 솔트 추가 가능

### 4.2 전송 보안
- **HTTPS 사용**: GitHub raw 파일은 HTTPS로 제공
- **캐시 방지**: 항상 최신 파일 fetch (cache-control: no-cache)

### 4.3 우회 방지
- **Main 프로세스 검증**: 렌더러에서 우회 불가
- **앱 시작 시 필수**: 인증 전 메인 화면 접근 차단

### 4.4 제한사항 (알려진 취약점)
- 소스코드 수정으로 우회 가능 (오픈소스 한계)
- 네트워크 스니핑으로 해시 노출 가능
- **목적**: 간단한 접근 제어용, 강력한 보안 아님

## 5. 구현 계획

### Phase 1: 기반 구조 (우선 구현)
1. `auth/password.json` 파일 생성 및 GitHub 업로드
2. `AuthService.ts` 생성
3. `main.ts`에 인증 플로우 통합

### Phase 2: UI 구현
4. `PasswordModal.tsx` 컴포넌트 생성
5. `App.tsx`에 인증 상태 관리 추가
6. 스타일링

### Phase 3: 테스트 및 개선
7. 인터넷 끊김 테스트
8. 잘못된 비밀번호 테스트
9. 비밀번호 변경 테스트

## 6. 파일 변경 목록

| 파일 | 작업 | 설명 |
|------|------|------|
| `auth/password.json` | 생성 | 비밀번호 해시 저장 |
| `electron/services/AuthService.ts` | 생성 | 인증 서비스 |
| `electron/main.ts` | 수정 | AuthService 통합 |
| `electron/preload.ts` | 수정 | IPC 핸들러 추가 |
| `src/components/PasswordModal.tsx` | 생성 | 비밀번호 입력 UI |
| `src/App.tsx` | 수정 | 인증 상태 관리 |
| `src/mocks/mockElectronAPI.ts` | 수정 | 개발용 mock 추가 |

## 7. 예상 이슈 및 해결책

| 이슈 | 해결책 |
|------|--------|
| GitHub API 레이트 리밋 | raw.githubusercontent.com 사용 (제한 없음) |
| 느린 네트워크 | 타임아웃 5초, 로딩 인디케이터 표시 |
| 오프라인 사용 요청 | 정책 결정 필요 (현재: 차단) |
| 비밀번호 분실 | GitHub 파일 수정으로 리셋 |

## 8. 향후 확장 가능성

- 사용자별 라이선스 키
- 만료일 설정
- 기기 등록 제한
- 관리자 대시보드
