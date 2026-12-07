# EP_apps Architecture Boundaries

> 최종 개정일: 2026-12-07 (EP 기준 예시·표 정리)  
> 기준: EP_apps Core–Capability–Preset 아키텍처 원칙 개정  
> 기준 브랜치: `main`  
> 검증: `npm run lint` 통과, `npm run test:architecture` 통과

---

## 목적

EP_apps의 확장을 위해 **Core – Capability – Preset** 3계층 아키텍처 원칙을 엄격하게 수립한다.  
새로운 업종(사업종류)이나 기능을 추가하더라도 기존 Core, 기존 Capability에 **연쇄 변경이 발생하지 않는** 견고한 경계를 유지한다.

**별도의 Domain Capability 계층은 만들지 않는다.**

이 문서는 각 레이어의 책임 경계, import 규칙, 금지 패턴, 신규 Capability 생성 승인 규칙, Preset 조합 원칙, 그리고 향후 개발 시 자동 검사 및 코드 리뷰 기준을 정의한다.

---

## 레이어 구조 개요 (Core – Capability – Preset)

```
┌─────────────────────────────────────────────────────────┐
│  Refine (dataProvider / authProvider / accessControl)   │
├─────────────────────────────────────────────────────────┤
│  1. Core                                                │
│  src/core/  +  src/providers/                           │
│  (인증, 테넌트 격리, 공통 권한 기반, 공통 설정, 확장 인터페이스) │
├─────────────────────────────────────────────────────────┤
│  2. Capability                                          │
│  src/capabilities/                                      │
│  (독립 업무 영역, 업종 중립적 재사용 도메인 로직)             │
├─────────────────────────────────────────────────────────┤
│  3. Preset                                              │
│  src/app/presets/  (+ core/presets/presetAssembler.ts)  │
│  (Capability + 설정 조합 — personal_plant_ops 단일 프리셋) │
├─────────────────────────────────────────────────────────┤
│  Shared  (src/shared/)                                  │
├─────────────────────────────────────────────────────────┤
│  Infrastructure                                         │
│  src/lib/supabase/  src/services/  src/services/storage │
├─────────────────────────────────────────────────────────┤
│  Supabase (PostgreSQL / RLS / RPC)                      │
└─────────────────────────────────────────────────────────┘
```

> **[!IMPORTANT]**  
> EP_apps의 최종 구조는 **1. Core, 2. Capability, 3. Preset** 3가지뿐이다.  
> 불필요한 계층 복잡성을 초래하는 "Domain Capability" 같은 중간 계층은 일절 생성하지 않는다.

---

## 1. Refine (Application Framework Layer)

### 책임

| 항목 | 내용 |
|------|------|
| 표준 CRUD | list / show / create / edit / delete 폼 및 테이블 UI |
| 상태 관리 | form state, loading/error state |
| 서버 통신 | server query/cache (TanStack Query 위임) |
| 라우팅 | resource routing, URL sync |
| 어댑터 | auth adapter, access control adapter |

### 실제 위치

```
src/providers/authProvider.ts          ← Refine AuthProvider 구현
src/providers/accessControlProvider.ts ← Refine AccessControlProvider 구현
src/providers/dataProvider.ts          ← Refine DataProvider 구현
src/App.tsx                            ← <Refine> 선언 및 resource 목록
```

### Import 규칙

| 허용 | 금지 |
|------|------|
| `@refinedev/core`, `@refinedev/react-router` | 업종 고유 로직 직접 참조 |
| `src/core/auth`, `src/core/organizations` | 개별 업종 폴더 직접 import |
| `src/core/authorization` | |
| `src/lib/supabase` | |
| `src/services/storage` (StorageService) | |

### 경계 규칙

- **Refine은 EP_apps의 업무 규칙을 결정하지 않는다.**
- `accessControlProvider`는 `Core 권한 엔진(authorizationApi)`에 위임하며, 자체적인 역할별 조건문을 갖지 않는다.
- `authProvider`는 Supabase 세션과 StorageService를 통해 role을 읽으며, 조직/역할 계산 로직을 직접 소유하지 않는다.

---

## 2. Core

### 책임

Core는 플랫폼의 근간이 되는 기반 기능을 담당한다.

| 항목 | 경로 |
|------|------|
| 인증 통합 | `src/core/auth/` |
| 조직/멤버십/테넌트 격리 | `src/core/organizations/` |
| 공통 권한 기반 (인가 엔진) | `src/core/authorization/` |
| 사업장 등록·온보딩 기반 | `src/core/accounts/`, `src/core/organizations/` |
| 공통 설정 및 플랫폼 인터페이스 | `src/core/platform/`, `src/core/locations/` |
| 확장 인터페이스 및 플러그인 계약 | `src/core/industry/pluginTypes.ts`, `pluginHost.ts` |
| 프리셋 인터페이스/엔진 | `src/core/presets/types.ts`, `presetAssembler.ts` |

### Core 핵심 규칙

1. **Core는 특정 업종과 개별 Capability의 업무 의미를 몰라야 한다.**
2. Core는 인증, 테넌트 격리, 공통 권한 기반, 공통 설정, 확장 인터페이스 등 기반 기능만을 담당한다.
3. **Core가 `mbo`, `training_ack`, `approval_workflow` 같은 개별 Capability를 직접 참조하는 구조를 새로 만들지 않는다.**
4. 단, Capability를 등록하고 실행하기 위한 **일반적인 인터페이스(Generic Interface, Dynamic Registry, Injection Slot)**는 허용한다.

### Import 규칙

| 허용 | 금지 |
|------|------|
| `src/shared/*` | ❌ `src/capabilities/*` 구체 구현체 직접 import |
| `src/lib/supabase/*` | ❌ `src/industries/*` 직접 import |
| `src/services/*` | ❌ 특정 업종 고유 비즈니스 로직 포함 |
| 내부 `src/core/*` | ❌ 개별 Capability의 업무 도메인 로직 포함 |

### 금지 패턴

```typescript
// ❌ Core에서 특정 업종이나 개별 Capability 의미를 직접 분기하지 않는다
if (industry === 'personal_plant_ops') { /* ... */ }
if (capability === 'mbo') { /* ... */ }

// ✅ 일반적인 인터페이스(플러그인/슬롯/동적 레지스트리)로 위임한다
const extension = getRegisteredExtension(slotId);
extension.execute();
```

---

## 3. Capability

### 책임

Capability는 **독립적인 업무 영역**을 담당하며, 특정 업종에 종속되지 않는 재사용 가능한 비즈니스 단위다.

| Capability (예시) | 경로 | 설명 |
|-------------------|------|------|
| approval_workflow | `src/capabilities/approval_workflow/` | 전자결재 상신·다단계 승인·반려 |
| mbo | `src/capabilities/mbo/` | 목표·실행 과제·월별 체크인·평가 |
| training_ack | `src/capabilities/training_ack/` | 교육 차수·대상자·이수 확인 |
| sop_risk_assessment | `src/capabilities/sop_risk_assessment/` | 작업표준·위험성평가 작성·결재·개정 |
| shuttle_dispatch | `src/capabilities/shuttle_dispatch/` | 통근 셔틀 노선·신청·배차 |
| whistleblower_grievance | `src/capabilities/whistleblower_grievance/` | 노경 건의·익명 고충 접수·답변 |
| volunteer_activity | `src/capabilities/volunteer_activity/` | 봉사 프로그램 개설·신청·체크인 |
| office_supply_request | `src/capabilities/office_supply_request/` | 사무용품 월별 신청·취합 |
| inventory | `src/capabilities/inventory/` | 현장 자재 입출고·재고 |
| resources | `src/capabilities/resources/` | 회의실·업무차량 등 공용자원 예약 |

전체 목록(25개)은 `src/capabilities/` 디렉터리를 기준으로 한다.

### Capability 핵심 규칙

1. **Capability는 독립적인 업무 영역을 담당한다.**
2. **여러 업종에서 같은 본질의 업무가 필요하면 하나의 Capability를 재사용한다.**
3. **업종 이름만 달라졌다는 이유로 새로운 Capability를 만들지 않는다.**
4. 업종별 차이는 기존 Capability의 설정(setupSchema), 옵션(options), 정책(policy), 업무 규칙(business rules)으로 표현할 수 있는지 먼저 검토한다.
5. Capability 내부에서 업종에 따른 분기(`if (industry === '...')`)를 누적하지 않는다.

### 새로운 Capability 생성 승인 규칙 (6단계 필수 검증)

새 Capability를 만들기 전에 반드시 다음 6단계를 검토하고 확인해야 한다.

```mermaid
flowchart TD
    Q1{"1. 기존 Capability로\n해결 가능한가?"} -->|Yes| Reuse["기존 Capability 재사용"]
    Q1 -->|No| Q2{"2. 기존 데이터 모델과\n설정으로 표현 가능한가?"}
    Q2 -->|Yes| Config["기존 설정(Config) 활용"]
    Q2 -->|No| Q3{"3. 옵션이나 업무 규칙\n(Rule)으로 해결 가능한가?"}
    Q3 -->|Yes| Policy["옵션/정책 추가"]
    Q3 -->|No| Q4{"4. 기존 Capability들을\n조합하면 해결 가능한가?"}
    Q4 -->|Yes| Compose["Capability 조합 활용"]
    Q4 -->|No| Q5{"5. 기존 기능을 확장하면\n해결 가능한가?"}
    Q5 -->|Yes| Extend["기존 기능 확장"]
    Q5 -->|No| Q6{"6. 독립된 데이터와\n업무 흐름이 실제로 존재하는가?"}
    Q6 -->|Yes| Create["새 Capability 승인"]
    Q6 -->|No| Reject["생성 반려"]
```

1. **기존 Capability로 해결 가능한가?**
2. **기존 데이터 모델과 설정으로 표현 가능한가?**
3. **옵션이나 업무 규칙으로 해결 가능한가?**
4. **기존 Capability를 조합하면 해결 가능한가?**
5. **기존 기능을 확장하면 해결 가능한가?**
6. **그래도 해결할 수 없다면 독립된 데이터와 업무 흐름이 실제로 존재하는가?**

> **[!CAUTION]**  
> - 기존 기능을 확장하는 것보다 새 Capability를 만드는 것이 **명확하게 유리한 경우에만** 추가한다.  
> - 단순한 필드, 버튼, 검색, 알림, 바코드, 통계 같은 요소를 그 자체로 독립 Capability로 만들지 않는다.  
> - 단, 이러한 기능도 독립된 업무 생명주기와 책임이 명확하다면 별도로 검토할 수 있다.

### Import 규칙

| 허용 | 금지 |
|------|------|
| `src/core/*` (공통 기반 및 계약 인터페이스) | ❌ `src/industries/*` 직접 import |
| `src/shared/*` | ❌ 특정 업종 전용 업무 규칙 포함 |
| `src/lib/supabase/*` | ❌ 업종명 기반 `if (industry === ...)` 조건문 |
| `src/services/*` | |
| 다른 Capability (명시적 의존성) | |

---

## 4. Preset

### 책임

Preset은 **필요한 Capability와 설정을 조합해 사내 업무 프로그램을 구성**하는 선언적 조립 단위다. EP_apps는 `personal_plant_ops` 단일 프리셋만 사용한다.

| 항목 | 내용 |
|------|------|
| Capability 조합 선언 | `capabilities: ['approval_workflow', 'mbo', 'training_ack', ...]` |
| 온보딩 설정 스키마 통합 | 각 Capability의 `setupSchema` 취합 |
| 프레임워크 리소스 맵 통합 | 각 Capability의 Refine `resources` 취합 |
| 어휘 및 레이블 매핑 | 현장 용어(예: inventory →「현장 자재」) 매핑 |

### Preset 핵심 규칙

1. **Preset 자체에 중복된 업무 로직을 구현하지 않는다.**
2. **업종별 애플리케이션을 복제하지 않는다.**
3. 모든 비즈니스 실행은 결합된 Capability의 도메인 로직에 위임한다.
4. 기능 확장 시 새로운 애플리케이션 코드를 복제 작성하는 것이 아니라, 기존 Capability와 설정을 조합하는 `personal_plant_ops` 프리셋 정의(`src/app/presets/presetRegistry.ts`)만 갱신한다.
5. **프리셋-런타임 매핑 단일 진실 공급원(SSOT)**: 업종별 기능 활성화(`hasIndustryCapability`)는 `presetRegistry`의 선언적 정의를 직접 조회하여 판정하며, 수동 플래그 맵을 임의 작성하지 않는다.
6. **Core Compatibility Shim 동결**: Core(`src/core/`) 내부의 `@/capabilities` 참조 Shim 파일들은 기존 하위 호환을 위해 동결되며, 신규 Shim 생성을 영구 금지한다.

### Industry 코드와의 관계 (EP_apps)

- EP_apps는 **`src/industries/*` 전용 업종 모듈을 제품 경로에 포함하지 않는다.** (학원/학부모·Moa 다업종 카탈로그 제외)
- 런타임 셸은 `GenericIndustryShell` + `personal_plant_ops` Preset Capability만 사용한다.
- 신규 확장은 개별 앱 복제가 아니라 **Preset + Capability 조립**만 허용한다.
- 과거 Moa 서술 문서는 `docs/archive/`에 보관한다.

---

## 5. Supabase & Infrastructure

### 책임

| 항목 | 내용 |
|------|------|
| 데이터 저장 | PostgreSQL |
| 테넌트 격리 | RLS (Row Level Security) |
| 원자 트랜잭션 | RPC (Stored Procedure) |
| 오프라인 연속성 | StorageService (인메모리 캐시 + 오프라인 스냅샷 + Outbox) |

### 프론트엔드 vs DB 보안 경계

- 프론트엔드 권한 체크(`accessControlProvider`, `useCan`)는 **UX 편의(화면 제어)** 목적이다.
- 실제 데이터 무결성과 멀티테넌트 격리는 **Supabase RLS와 원자적 RPC**가 절대적으로 보증한다.

---

## 6. 현재 코드베이스 상태 및 격리 영역

### ✅ 확립된 격리 영역
1. **Industry 카탈로그 단일화**: `definitions.ts`가 단일 원천이며, capability 조합이 분리됨.
2. **권한 엔진 캡슐화**: `authorizationApi`를 통해서만 인가 판정 수행.
3. **스토리지 어댑터 정규화**: StorageService가 개별 업종 이름 분기 없이 capability 단위로 동작.
4. **`src/core/academy` 제거**: 과거 academy 코드는 완전히 제거되었다. 전용 CI 규칙은 없으며, 재도입 금지는 코드 리뷰 기준(본 문서 7절)으로 유지한다.
5. **Core–Capability 정적 참조 완전 분리 (`CAP-001`)**: 프리셋 번들 레지스트리를 Composition 계층(`src/app/presets/presetRegistry.ts`)으로 이전하고, `src/core/presets/presetAssembler.ts`는 Capability를 알지 않는 순수 조립 엔진으로 단일화.
6. **학부모 포털 제거 (`ARCH-001`)**: 학부모 포털(`src/modules/parent`)은 제품 범위에서 제외되어 제거되었다.
7. **Refine vs StorageService 양방향 캐시 브리지 (`DATA-001`)**: `crossCacheBridge.ts`를 통해 Refine 데이터 변이 시 StorageService 알림 발행 및 StorageService 변경 시 Refine QueryClient 자동 무효화 양방향 동기화 구축.

### ⚠️ 코드 리뷰 및 커밋 전 필수 점검 기준

| 항목 | 현황 및 규칙 | 검증 방안 |
|------|-------------|-----------|
| **새 Capability 승인 6단계 게이트** | 새 Capability 디렉터리 생성 전 6단계 질문 검토 필수 | PR 제출 및 코드 리뷰 시 6단계 질문 체크리스트 필수 작성 |
| **업종별 앱 복제 차단** | `src/industries/<new>` 복제 금지, 오직 Preset 조합으로만 확장 | Preset 정의(`src/app/presets/presetRegistry.ts`)에만 추가 |
| **원스톱 무결성 검증** | 린트, 아키텍처, CI 구조, 비즈니스 불변식 테스트 일괄 확인 | 커밋 전 `npm run check:all` 전수 통과 필수 |

---

## 7. 향후 개발 체크리스트 & 코드 리뷰 기준

### 새로운 기능 요구사항 발생 시
- [ ] 1. 기존 Capability로 해결 가능한가?
- [ ] 2. 기존 데이터 모델과 설정으로 표현 가능한가?
- [ ] 3. 옵션이나 업무 규칙으로 해결 가능한가?
- [ ] 4. 기존 Capability를 조합하면 해결 가능한가?
- [ ] 5. 기존 기능을 확장하면 해결 가능한가?
- [ ] 6. 그래도 해결할 수 없다면 독립된 데이터와 업무 흐름이 실제로 존재하는가?
- [ ] 단순 UI 요소(버튼, 검색, 통계 등)를 독립 Capability로 만들지 않았는가?

### 신규 업종 지원 요구사항 발생 시
- [ ] 애플리케이션 코드를 복제하지 않았는가? (`src/industries/` 신규 앱 복제 금지)
- [ ] 필요한 Capability들의 조합으로 Preset(`INDUSTRY_PRESETS`)을 정의했는가?
- [ ] Preset 내부에 별도 비즈니스 로직을 중복 구현하지 않았는가?

### 코드 리뷰 기준
- [ ] **Core가 Capability를 아는가?**: Core에 특정 Capability 이름이나 import가 추가되지 않았는가?
- [ ] **Core에 업종 분기가 있는가?**: Core에 `if (industry === '...')` 패턴이 추가되지 않았는가?
- [ ] **Capability에 업종 분기가 있는가?**: Capability에 `if (industry === '...')` 패턴이 추가되지 않았는가?
- [ ] **별도의 Domain Capability 계층이 만들어지지 않았는가?**: 오직 Core, Capability, Preset 3계층만 존재하는가?
