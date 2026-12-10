# 노경 건의함 (`grievances`) 기능명세서

> 작성일: 2026-12-10 · 기준 커밋: `2d6c5e5` (main) · 근거: 현행 코드. 확인하지 못한 부분은 **[불확실]** 로 표시한다.

## 1. 목적과 범위

- 임직원이 사내 고충·건의를 **기명**으로 접수하고, 지정된 담당자(노경 담당)가 열람·회신하는 앱이다.
- 범위: 건의 작성/수정/삭제(본인, 접수 대기 한정), 접수코드 조회, 담당자 접수함·회신, 엑셀 내보내기.
- 범위 밖: 익명 제보 화면(스키마와 도메인 함수는 남아 있으나 UI에서 쓰지 않음), 파일 첨부, 알림, 급여·승진 연동(화면 문구상 "연결되지 않음").
- 앱 메타: `src/pages/workspace/publishedCompanyApps.ts` — id `grievances`, capability `whistleblower_grievance`, 런처 노출(`hiddenFromLauncher` 아님), `openToAllMembers` 아님.

## 2. 용어

| 용어 | 뜻 |
|---|---|
| 접수코드(ticket_code) | `G-0001` 형식. 조직별 순번(`core.grievance_ticket_counters`)으로 RPC가 발급 |
| 기명(named) | 작성자 `author_user_id`가 저장되는 건의. 현재 UI가 만드는 유일한 형태 |
| 익명(anonymous) | `visibility='anonymous'`, 작성자 NULL + PIN 해시. 스키마·RPC·도메인 함수에만 존재 |
| 노경 담당 | `grievances_manage` 또는 `feedbacks:read_all` 을 가진 멤버. 접수함 열람·회신 권한 |
| 회신 | 담당자가 `investigation_feedback`를 입력하고 상태를 `RESOLVED`로 바꾸는 동작 |

## 3. 역할과 권한

| 역할 | 권한 키 / 조건 | 할 수 있는 일 |
|---|---|---|
| 앱 이용자 | 조직 멤버이고 `company_app:grievances` 가 명시 `false`가 아님 (기본 허용) | 건의 작성, 본인 건의 목록, 접수코드 조회, 엑셀 내보내기(본인분) |
| 작성자(본인) | `author_user_id = 현재 사용자` 이고 `status='SUBMITTED'` | 본인 건의 수정·삭제 |
| 노경 담당 | `grievances_manage` / `feedbacks:read_all` (직급 `organization_roles.permissions` 또는 멤버 `feature_permissions`) | 접수함(`/manage`) 전체 열람, 회신, 엑셀 내보내기(전체) |
| 관리자(`admin`, 059) | 앱 접근은 자동 허용. owner·director 는 직원과 같다(직급 키로만). **건의 열람·회신은 자동 허용되지 않음** (migration 055) | 담당 키를 별도로 받아야 접수함 사용 가능 |

- 앱 접근 게이트: `CompanyAppAccessGate appId="grievances"`. 담당 키 `grievances_manage`를 가진 멤버는 `company_app:grievances=false`가 아니면 진입 허용(`COMPANY_APP_LEGACY_MANAGER_FEATURE_KEYS`).
- 접수 전용 직급('사원' 등 `whistleblower_grievance:create`)은 담당 권한이 없다(규칙 10). `*` 토큰 직급(대표이사 등)은 담당 키를 포함해 받는다.
- 클라이언트 판정: `canReadAllFeedbacks` (`src/domain/permissions.ts`). 서버 판정: `app.can_manage_grievances(org)` (migration 055).
- `mergeManagePermissionFlags`에서 `grievances_manage` ↔ `feedbacks:read_all`은 서로 동치로 병합된다.

## 4. 데이터 모델 요약

테이블 `core.anonymous_grievances` (migration 003, RLS 016·026·055).

| 컬럼 | 설명 |
|---|---|
| `id`, `organization_id` | PK, 조직(CASCADE) |
| `author_user_id` | 작성자. 익명이면 NULL |
| `visibility` | `named` \| `anonymous` (기본 `named`) |
| `ticket_code` | 조직 내 UNIQUE |
| `access_pin_hash` | 익명용 SHA-256(`ep_grievance_v1:` + PIN). 기명은 NULL |
| `category` | 기본 `GENERAL_GRIEVANCE` (CHECK 없음) |
| `subject_title`, `incident_content` | 제목·내용 |
| `evidence_attached` | 항상 false로 저장(첨부 기능 없음) |
| `status` | `SUBMITTED`/`UNDER_INVESTIGATION`/`RESOLVED`/`DISMISSED` (CHECK) |
| `investigation_feedback`, `resolved_at` | 회신문, 종결 시각 |
| `submitted_at`, `created_at`, `updated_at` | 시각 |

- 보조: `core.grievance_ticket_counters(organization_id, next_val)`.
- RPC: `core.next_grievance_ticket_code(p_org)`(조직 멤버), `core.inquire_anonymous_grievance(org, ticket, pin)`, `core.grievance_pin_hash(pin)`.
- RLS(`app_user`): SELECT = 담당자 또는 본인 기명 건. INSERT = 본인 기명(`author=나`) 또는 익명(`author IS NULL`). UPDATE/DELETE = 담당자 또는 본인 기명 + `status='SUBMITTED'`.
- 마이그레이션: 003(테이블), 016(RLS·채번·조회 RPC), 026(작성자 수정·삭제), 049(앱 이용 권한 RPC), 053(앱 기본 허용), 055(전권 역할 자동 허용 제거), 059(관리자 = admin 만).

## 5. 상태 전이

```mermaid
stateDiagram-v2
    [*] --> SUBMITTED: 작성(UI)
    SUBMITTED --> UNDER_INVESTIGATION: 도메인 규칙만 존재(UI 미사용)
    SUBMITTED --> DISMISSED: 도메인 규칙만 존재(UI 미사용)
    UNDER_INVESTIGATION --> RESOLVED: 도메인 규칙만 존재
    UNDER_INVESTIGATION --> DISMISSED: 도메인 규칙만 존재
    SUBMITTED --> RESOLVED: 담당자 "회신" (UI 실제 경로)
    RESOLVED --> RESOLVED: 회신문 재수정(UI 허용)
```

- 도메인 함수 `transitionGrievanceStatus`(`domain/grievanceEngine.ts`)는 위 전이표와 "종결·기각은 피드백 필수"를 정의하지만 **UI·서버 어디에서도 호출되지 않는다**(테스트에서만 사용). 실제 화면은 `SUBMITTED`(또는 임의 상태) → `RESOLVED`로 직접 갱신한다.

## 6. 화면별 기능

셸: `WorkspaceFeedbacksPage.tsx`(`WorkAppShell`, 탭 "내 건의" / "접수·회신"(담당자만 표시)). 본문: `GrievanceListPage.tsx`(`mode="mine" | "manage"`).

| 경로 | 화면 | 기능 |
|---|---|---|
| `/workspace/grievances` (별칭 `/workspace/feedbacks`) | 내 건의함 | 본인 기명 건 목록(접수번호·제목·접수일·상태·회신), 새 건의(분류·제목·내용 10자 이상), 수정·삭제(접수 대기만), 접수 조회(접수코드 모달), 엑셀 내보내기 |
| `/workspace/grievances/manage` | 노경 건의 접수함 | 전체 건 목록(작성자명 포함), "회신" 모달(회신문 필수)로 `RESOLVED` 처리, 엑셀 내보내기. 담당 권한이 없으면 `AccessDeniedBanner` |

- 목록은 `useList(anonymous_grievances, schema core, 접수일 desc, pageSize 200)` 후 클라이언트에서 페이지네이션(기본 20).
- 분류(`WORKPLACE_HARASSMENT`, `SEXUAL_HARASSMENT`, `FRAUD_EMBEZZLEMENT`, `SAFETY_VIOLATION`, `GENERAL_GRIEVANCE`)는 작성 폼에서 선택. 기본값 `GENERAL_GRIEVANCE`.
- 엑셀: `exportGrievancesXlsx` (접수코드·작성자·제목·내용·접수일·상태·회신·종결일).

## 7. 사용 흐름

**일반 멤버**: 런처 → 노경 건의함 → "새 건의" → 분류·제목·내용 입력 → 접수코드 발급(`G-000N`) → 목록에서 상태 확인. 접수 대기인 동안 수정·삭제 가능. 담당자가 회신하면 목록에 "조치 완료"와 회신 요약이 표시된다.

**노경 담당**: 접수·회신 탭 → 목록에서 건 선택 → "회신" → 회신문 입력·저장 → 상태 "조치 완료". 필요 시 엑셀로 내보낸다.

**관리자(조직 관리)**: 멤버 시트 또는 앱·담당 화면에서 `grievances_manage`를 배정/회수한다.

## 8. 비즈니스 규칙

1. 건의는 기명으로만 작성된다(`visibility='named'`, `author_user_id`=현재 사용자, PIN 없음).
2. 제목은 필수, 내용은 10자 이상이어야 한다(`validateGrievanceSubmission`).
3. 접수코드는 조직별 순번 `G-` + 4자리 0채움이며 서버 RPC가 원자적으로 증가시킨다.
4. 작성자는 본인 기명 건이 `SUBMITTED`인 동안에만 수정·삭제할 수 있다(UI `canAuthorMutateGrievance` + RLS 이중 적용).
5. 담당자만 전체 건을 SELECT/UPDATE/DELETE 할 수 있다. 일반 멤버는 본인 기명 건만 읽을 수 있다.
6. 관리자(admin)도 담당 키 없이는 건의 내용을 열람할 수 없다(055). owner 는 059 이후 관리자가 아니며 직급(예: 대표이사 `*`·`grievances_manage`)으로만 담당이 된다.
7. 회신은 회신문이 비어 있으면 저장되지 않고, 저장 시 `status='RESOLVED'`, `resolved_at=now`가 설정된다.
8. 접수코드 조회(RPC)는 기명 건이면 작성자 본인 또는 담당자에게만 상세를 반환하고, 그 외에는 `FORBIDDEN`을 반환한다. 조직 비멤버도 `FORBIDDEN`.
9. 건의 화면 문구는 "급여·승진과 연결되지 않습니다"를 명시한다.
10. **접수 권한과 담당 권한은 분리된다(058).** 프리셋 토큰 `whistleblower_grievance:create`는 접수 전용이며 `grievances_manage`/`feedbacks:read_all`로 매핑되지 않는다. 담당 권한은 `whistleblower_grievance:manage`·`:read_all`·`:*`, `feedbacks:*`·`feedbacks:read_all`, `*` 토큰(직급 시드: `epRoleSeed.ts`·`server/local-auth/permissionProfiles.ts`) 또는 임직원 개인 `feature_permissions`의 명시 배정으로만 생긴다.
11. 일반 멤버(담당 권한 없음)는 SELECT 결과에 본인 기명 건만 나오므로 타인 건의·익명 건·타 조직 건의, 그리고 타인 건의의 `author_user_id`를 조회하거나 탐색할 수 없고(RLS), 접수코드 RPC도 `FORBIDDEN`을 반환한다(`test:grievances-p0-pg`).

## 9. 알려진 빈틈 및 버그

| # | 구분 | 우선순위 | 내용 |
|---|---|---|---|
| 0 | ✅ 해결 (058) | ~~P0~~ | 직급 시드가 `whistleblower_grievance:` 접두사를 모두 `grievances_manage`+`feedbacks:read_all`로 매핑해, 프리셋 '사원'(접수 전용 `:create`)이 모든 건의와 작성자(`author_user_id`)를 열람할 수 있었다(`app.can_manage_grievances`가 이 키를 본다). 매핑을 manage/read_all/`*` 토큰으로 한정하고, 058이 기존 '사원' 접수 전용 직급에서 두 키를 회수한다(전권·`*`·위임·업무형 직급은 유지, 멱등). 이를 정답으로 고정하던 테스트(`epRoleSeed.test.ts`, `loginToDelegation.flow.test.ts`)는 `false`를 기대하도록 바로잡았다. RLS 자체는 누수가 없음을 PG로 확인 |
| 1 | 코드에서 확인 | P1 | 상태 전이 규칙(`transitionGrievanceStatus`)이 UI·DB에 연결돼 있지 않다. 담당자는 "회신" 한 가지로 바로 `RESOLVED` 처리하며 `UNDER_INVESTIGATION`/`DISMISSED`로 보낼 방법이 없다. 이미 종결된 건도 다시 회신(덮어쓰기)할 수 있다 |
| 2 | 코드에서 확인 | P1 | UPDATE RLS가 컬럼 제한이 없다. 작성자는 `SUBMITTED` 동안 `investigation_feedback`·`author_user_id`·`visibility` 등 임의 컬럼을, 담당자는 모든 컬럼(본문 포함)을 직접 수정할 수 있다. 담당자 DELETE도 DB에서는 허용되나 UI에는 삭제 버튼이 없다 |
| 3 | 코드에서 확인 | P2 | 목록 조회가 `pageSize: 200` 고정이라 200건을 넘는 건은 접수함에 나타나지 않는다 |
| 4 | 코드에서 확인 | P2 | 익명 제보(PIN, 블라인드 토큰 등)용 도메인·RPC는 남아 있으나 UI에 진입점이 없다. "접수 조회" 모달은 PIN 없이 호출하므로 익명 건은 조회 불가 |
| 5 | 코드에서 확인 | P2 | `evidence_attached` 컬럼은 있으나 첨부 UI가 없다. 담당자 알림·SLA·기한 개념 없음 |
| 6 | 코드에서 확인 | P2 | `category` 컬럼에 DB CHECK가 없고, 목록 화면에는 분류가 표시되지 않는다(엑셀 열에도 없음) |
| 7 | 추정 | P2 | 담당 키가 아무에게도 없으면 접수함을 볼 사람이 없다(관리자도 불가). 최초 배정 절차가 문서화돼 있지 않다 |

## 10. 미결 사항 (오너 확인 필요)

1. 익명 제보를 다시 열 것인가, 기명 전용으로 확정하고 관련 코드를 정리할 것인가?
2. 처리 단계(조사 중·기각)를 UI에 노출할 것인가? 회신 없이 기각이 가능해야 하는가?
3. 관리자가 담당 키 없이 열람할 수 없는 현 정책(055)을 유지하는가? 담당자 공백 시 대응은?
4. 접수·회신 시 작성자에게 알림을 보낼 것인가? 분류별 담당자를 나눌 것인가?
5. 첨부 파일, 처리 기한(SLA), 건수 많은 경우의 서버 페이지네이션이 필요한가?
