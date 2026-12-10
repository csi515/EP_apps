# 시범 운영 범위 (Pilot Scope)

> 기준: 2026-12-10 · 시범 운영 대상 앱은 **MBO · 조직 관리 · 노경 건의함** 세 개뿐이다.
> 나머지 앱은 코드를 지우지 않고 **설정만으로 닫아 두었고**, 같은 설정으로 다시 연다.

## 1. 무엇이 열려 있나

| 앱 | 카탈로그 id | 경로 |
|----|-------------|------|
| MBO | `mbo` | `/workspace/mbo` |
| 노경 건의함 | `grievances` | `/workspace/grievances` |
| 조직 관리 | `org_admin` | `/workspace/org-admin` (관리자 `admin` + 위임자: `members:manage`·`roles:assign`·`org_structure:manage`) |

닫힌 앱(8개): `research`(연구소) · `shuttle`(통근 셔틀) · `resources`(공용 자원) · `sop_risk`(작업표준·위험성평가) · `volunteer`(봉사활동) · `office_supply`(사무용품) · `supply_restock`(소모품 안전재고) · `training`(교육관리).

닫힌 앱에서 일어나는 일:

- 홈 런처·사내 업무 허브 타일에 나오지 않는다.
- 조직 관리의 앱·담당 배정 화면, "내 앱" 화면, 앱 담당(duty) 옵션에도 나오지 않는다.
- 전용 URL(`/workspace/sop-risk`, `/workspace/training`, `/rnd` …)과 셸 탭 URL(`/sop-risk`, `/patents`, `/supply-restock` …)로 들어가도 **앱 화면은 렌더되지 않고** "시범 운영 범위 밖입니다" 안내만 나온다(셸 탭 중 일부는 기존 역할 가드가 홈으로 돌려보낸다).
- 소유자·관리자·`openToAllMembers`(교육관리·작업표준) 여부와 무관하게 접근 불가 — 범위가 최우선이다. (이전에는 교육관리·작업표준이 런처에서만 숨겨지고 URL로는 열려 있었다.)
- 홈 브리핑의 "SOP 결재 대기" 조회도 하지 않는다.

## 2. 설정 방법 (단일 소스)

- 코드: [`src/pages/workspace/companyAppScope.ts`](../src/pages/workspace/companyAppScope.ts) — 기본값 `PILOT_ENABLED_COMPANY_APPS = ['mbo', 'org_admin', 'grievances']`.
- 판정 함수: `isCompanyAppEnabled(id)` ([`publishedCompanyApps.ts`](../src/pages/workspace/publishedCompanyApps.ts)) — 런처 · 배정 UI · `canAccessCompanyApp` · `CompanyAppAccessGate`(라우트) · `GenericIndustryShell`(셸 탭)이 모두 이 한 곳을 본다.
- 환경변수 `VITE_ENABLED_COMPANY_APPS`로 코드 수정 없이 덮어쓴다. **빌드 시점 값**이므로 바꾸면 다시 빌드·배포해야 한다.

| 값 | 의미 |
|----|------|
| (미설정 / 빈 값) | 시범 운영 기본값 — `mbo`, `org_admin`, `grievances` |
| `all` 또는 `*` | 카탈로그의 모든 앱 |
| `mbo,org_admin,grievances,training` | 나열한 앱만 (쉼표·공백 구분) |

규칙: `org_admin`은 항상 켜진다(조직 관리가 막히면 앱 배정·복구가 불가능해지는 잠금 방지). 알 수 없는 id는 무시하고 콘솔 경고를 남기며, 유효한 id가 하나도 없으면 기본값으로 되돌린다(오타 한 번에 전 앱이 열리지 않도록).

### 다시 켜는 방법

1. 로컬: `.env.local`에 `VITE_ENABLED_COMPANY_APPS=mbo,org_admin,grievances,training` 후 `npm run dev` 재시작.
2. 배포: GitHub 저장소 변수 `VITE_ENABLED_COMPANY_APPS`를 설정하고 main에서 재빌드(`.github/workflows/ci-cd.yml`의 Build 스텝이 이 변수를 주입한다).
3. 영구 변경: `PILOT_ENABLED_COMPANY_APPS` 기본값 수정 + 이 문서와 `catalog.contract.test.ts` 갱신.

### 플랫폼 기능 범위 (전자결재 · 재고)

앱 카탈로그 밖의 플랫폼 기능도 같은 파일(`companyAppScope.ts`)에서 별도 env로 다룬다.

- 환경변수 `VITE_ENABLED_PLATFORM_FEATURES` (빌드 시점 값)

| 값 | 의미 |
|----|------|
| (미설정 / 빈 값) 또는 `none` | 시범 운영 기본값 — **전자결재·재고 모두 닫힘** |
| `all` 또는 `*` | 전자결재·재고 모두 |
| `e_approval` / `inventory` / `e_approval,inventory` | 나열한 기능만 |

| 기능 | id | 닫히는 경로 |
|------|----|-------------|
| 전자결재 | `e_approval` | `/workspace/approvals`, `/approvals`, `/approval-workflow`, 홈 "결재 대기" 알림(조회·표시), MBO 계획 결재 상신 모달 |
| 재고 | `inventory` | `/workspace/inventory`, `/inventory` |

닫힌 기능은 전용 라우트 게이트(`PilotPlatformFeatureGate`)와 셸 탭에서 "시범 운영 범위 밖입니다" 안내만 보여 주고 화면을 렌더하지 않는다(셸 탭 중 일부는 기존 역할 가드가 홈으로 돌려보낸다). 판정 함수는 `isPlatformFeatureEnabled(id)`다. 다시 켜려면 저장소 변수 `VITE_ENABLED_PLATFORM_FEATURES`를 설정하고 재빌드한다.

주의:

- `research` · `resources` · `supply_restock` · `office_supply`는 "추후 개발 예정"으로 분류돼 있던 앱이다. 다시 켜기 전에 준비 상태를 확인할 것.
- `research`는 런처 타일이 없다(원래 설계). 켜도 `/rnd` URL로만 들어간다.
- 앱 접근은 UI·라우트 차단이다. **PostgREST/DB 데이터 접근은 이 설정과 무관**하다(RLS가 최종 방어선).

## 3. 일반 직원·관리자에게 보이는 것

로컬 스택에서 시드 계정(직원 `staff@ep.local`, 관리자 `admin@ep.local`, 대표 `rndceo`)으로 확인한 결과. 대표(owner)는 059 이후 관리자가 아니다 — 직급(대표이사 = 위임 키) 덕에 위임자 칸에 해당한다.

### 앱

| | 홈 런처 타일 |
|---|---|
| 일반 직원 | MBO, 노경 건의함 (2개) |
| 위임자(members:manage·roles:assign·org_structure:manage 보유) | MBO, 노경 건의함, 조직 관리 (3개) — 조직 관리에서는 가진 권한의 화면만 |
| 관리자(`admin`) | MBO, 노경 건의함, 조직 관리 (3개) |

### 플랫폼 기능

사이드바는 없다. 메뉴 진입점은 **헤더**(로고 → 홈, 계정 메뉴: 내 계정·로그아웃)와 **홈 런처**(앱 타일)뿐이다.

| 기능 | 직원 | 관리자 | 비고 |
|------|------|--------|------|
| 전자결재 `/workspace/approvals` | 닫힘 | 닫힘 | 소유자 결정 — "시범 운영 범위 밖" 안내. 홈 "결재 대기" 알림도 숨김 |
| 재고 `/workspace/inventory` | 닫힘 | 닫힘 | 소유자 결정 — "시범 운영 범위 밖" 안내 |
| 사업장 설정 `/workspace/settings` | 홈으로 돌려보냄 | O | **관리자 전용** — 라우트 가드(`OrgAdminOnlyRoute`) |
| Zero-Setup 마법사 `/workspace/setup-wizard`, `/onboarding/ep-setup` | 홈으로 돌려보냄 | O | **관리자 전용** — 라우트 가드 |
| 사내 업무 허브 `/workspace/intranet` | O | O | URL — 위 앱 타일만 보인다 |
| 내 계정 `/workspace/account` | O | O | 헤더 계정 메뉴 |
| 예약 캘린더 `/bookings` | 오류 화면 | 오류 화면 | URL만 — 모듈 오류 경계가 뜬다(범위와 무관한 기존 문제) |
| 공간·좌석 `/seat-rooms`, 파이프라인 `/pipelines`, 안전 동의서 `/consents` | 홈으로 돌려보냄 | O | URL만 |
| 레시피 BOM · 설비 수명주기 · 시설 사고 · 급식 설문 | 닿지 않음 | 닿지 않음 | 숨김 capability이거나 라우트 없음 |
| 조직 관리 `/workspace/org-admin` | 권한 없음 안내(위임 키가 있으면 O — 가진 권한의 화면만) | O | 홈 런처 타일. 직급 템플릿 탭은 관리자 전용 |
| SuperAdmin `/admin/tenants` | — | 슈퍼관리자만 | 별도 가드 |

관리자 = 조직 역할 `admin` 만(오너 결정, migration 059). owner(대표)·director 는 직원과 같이 직급·기능 권한으로만 일한다. 플랫폼 SuperAdmin 은 별도 가드(`isSuperAdmin`). 조직 관리 앱 자체는 위임자도 들어오지만(오너 결정, `canEnterOrgAdminApp`), 사업장 설정·마법사·직급 템플릿 편집은 관리자 전용이다. 관리자 전용은 범위 설정이 아니라 **역할 기반 라우트 가드**라서 env로 풀 수 없다(역할을 바꾸거나 코드를 되돌려야 한다).

### MBO 승인 (전자결재 없이)

전자결재가 범위 밖이면 목표 상세의 **승인 요청**은 전자결재 상신 모달(`MboPlanApprovalModal`)을 열지 않고 목표를 바로 `submitted`(승인 대기)로 바꾼다. 이전에는 "계획 승인 필수인데 전자결재가 꺼져 있다"는 경고만 뜨고 막혔다. 승인·반려는 MBO 목표 상세의 **승인 / 반려** 버튼으로 처리한다(관리자·담당 상급자). 전자결재를 다시 켜면(`VITE_ENABLED_PLATFORM_FEATURES=e_approval`) 기존 전자결재 상신 경로로 돌아간다. 판정은 `resolveMboPlanApprovalRequestRoute()` (`src/capabilities/mbo/domain/mboPlanApproval.ts`).

## 4. 테스트

- `npm run test:company-app-scope` — env 파서, 런처 타일 게이트, 라우트·셸 탭 게이트, `VITE_ENABLED_COMPANY_APPS`로 재활성화(별도 프로세스로 모듈 재로드).
- `npm run test:published-company-apps` — 카탈로그·앱별 계약(범위 반영).
- e2e `tests/e2e/pilot-scope-smoke.spec.ts` — 런처 타일 3개만, 닫힌 URL이 앱을 렌더하지 않음.
- e2e `tests/e2e/sop-risk-smoke.spec.ts` · `approval-smoke` · `inventory-smoke` — 재활성화 회귀. 기본 범위에서는 건너뛰고, CI가 `VITE_ENABLED_COMPANY_APPS=all` + `VITE_ENABLED_PLATFORM_FEATURES=all`로 별도 스텝에서 실행한다.
- e2e `tests/e2e/pilot-scope-smoke.spec.ts` — 전자결재·재고 닫힘(대표 계정 포함), 사업장 설정·Zero-Setup 마법사 관리자 전용(admin 은 진입, 직원·대표(owner)는 홈으로 — 059) 추가 검증.
- e2e `tests/e2e/mbo-approval-pilot.spec.ts` — 전자결재 없이 승인 요청 → 승인 / 반려.
- `test:mbo-plan-approval` — `resolveMboPlanApprovalRequestRoute` 단위 검증.
