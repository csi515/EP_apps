# 시범 운영 범위 (Pilot Scope)

> 기준: 2026-12-10 · 시범 운영 대상 앱은 **MBO · 조직 관리 · 노경 건의함** 세 개뿐이다.
> 나머지 앱은 코드를 지우지 않고 **설정만으로 닫아 두었고**, 같은 설정으로 다시 연다.

## 1. 무엇이 열려 있나

| 앱 | 카탈로그 id | 경로 |
|----|-------------|------|
| MBO | `mbo` | `/workspace/mbo` |
| 노경 건의함 | `grievances` | `/workspace/grievances` |
| 조직 관리 | `org_admin` | `/workspace/org-admin` (전권 역할만) |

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

주의:

- `research` · `resources` · `supply_restock` · `office_supply`는 "추후 개발 예정"으로 분류돼 있던 앱이다. 다시 켜기 전에 준비 상태를 확인할 것.
- `research`는 런처 타일이 없다(원래 설계). 켜도 `/rnd` URL로만 들어간다.
- 앱 접근은 UI·라우트 차단이다. **PostgREST/DB 데이터 접근은 이 설정과 무관**하다(RLS가 최종 방어선).

## 3. 일반 직원·관리자에게 보이는 것

로컬 스택에서 시드 계정(직원 `staff@ep.local`, 대표 `rndceo`)으로 확인한 결과.

### 앱

| | 홈 런처 타일 |
|---|---|
| 일반 직원 | MBO, 노경 건의함 (2개) |
| 관리자(owner/admin 등 전권 역할) | MBO, 노경 건의함, 조직 관리 (3개) |

### 메뉴로 닿는 플랫폼 기능

사이드바는 없다. 메뉴 진입점은 **헤더**(로고 → 홈, 계정 메뉴: 내 계정·로그아웃)와 **홈 런처**(앱 타일, 결재 대기 알림)뿐이다.

| 기능 | 직원 | 관리자 | 어디서 닿는가 |
|------|------|--------|---------------|
| 전자결재 `/workspace/approvals` | O | O | 홈 "결재 대기" 알림 모달의 링크, MBO 계획 결재 상신, URL |
| 재고 `/workspace/inventory` | O | O | URL만 (메뉴 없음) |
| 사내 업무 허브 `/workspace/intranet` | O | O | URL — 위 앱 타일만 보인다 |
| Zero-Setup 마법사 `/workspace/setup-wizard`, `/onboarding/ep-setup` | O | O | URL만 |
| 내 계정 `/workspace/account` | O | O | 헤더 계정 메뉴 |
| 사업장 설정 `/workspace/settings` | O | O | URL만 |
| 예약 캘린더 `/bookings` | 오류 화면 | 오류 화면 | URL만 — 모듈 오류 경계가 뜬다(범위와 무관한 기존 문제) |
| 공간·좌석 `/seat-rooms`, 파이프라인 `/pipelines`, 안전 동의서 `/consents` | 홈으로 돌려보냄 | O | URL만 |
| 레시피 BOM · 설비 수명주기 · 시설 사고 · 급식 설문 | 닿지 않음 | 닿지 않음 | 숨김 capability이거나 라우트 없음 |
| 조직 관리 `/workspace/org-admin` | 권한 없음 안내 | O | 홈 런처 타일 |
| SuperAdmin `/admin/tenants` | — | 슈퍼관리자만 | 별도 가드 |

> 전자결재·재고 등 앱에 종속되지 않은 플랫폼 기능은 **숨기지 않았다.** 노출 여부는 소유자가 결정한다.
> MBO 계획 승인은 MBO 화면 안에서 처리하는 것이 결정 사항이며, 전자결재 상신 경로는 그대로 두었다.

## 4. 테스트

- `npm run test:company-app-scope` — env 파서, 런처 타일 게이트, 라우트·셸 탭 게이트, `VITE_ENABLED_COMPANY_APPS`로 재활성화(별도 프로세스로 모듈 재로드).
- `npm run test:published-company-apps` — 카탈로그·앱별 계약(범위 반영).
- e2e `tests/e2e/pilot-scope-smoke.spec.ts` — 런처 타일 3개만, 닫힌 URL이 앱을 렌더하지 않음.
- e2e `tests/e2e/sop-risk-smoke.spec.ts` — SOP 재활성화 회귀. 기본 범위에서는 건너뛰고, CI가 `VITE_ENABLED_COMPANY_APPS=all`로 별도 스텝에서 실행한다.
