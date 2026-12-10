# 연구소 (`research`) 기능명세서

> 작성일: 2026-12-10 · 기준 커밋: `2d6c5e5` (main) · 근거: 현행 코드. 확인하지 못한 부분은 **[불확실]** 로 표시한다.

## 1. 목적과 범위

- 연구과제를 등록하고 **담당자·예산·산출물·단계 게이트(1~n차 심의)** 를 관리하는 연구소 포털이다. 게이트는 직접 승인하거나 전자결재로 상신해 결과를 동기화한다.
- 앱 메타: id `research`, 이름 "연구소", 진입 `/rnd`, capability `research_project`. **`hiddenFromLauncher: true`("추후 개발 예정")** → 앱 접근 판정(`canAccessCompanyApp`)이 모든 역할을 거부하므로 현재 진입이 막혀 있다.
- 포털은 4개 탭을 갖지만 이 명세서의 핵심은 **연구 프로젝트** 탭이다. 나머지 탭은 다른 capability를 재사용하며 여기서는 소개만 한다.

| 탭 | 경로 | capability | 표시 조건 |
|---|---|---|---|
| 연구 프로젝트 | `/rnd/projects` | `research_project` | 조직 활성 capability에 포함 |
| 연구 장비·예약 | `/rnd/equipment` | `equipment_lifecycle`/`booking`/`seat_room`/`task_pipeline` 중 하나 | 〃 |
| 설비 점검 | `/rnd/maintenance` | `maintenance_checklist` | 〃 |
| 특허 관리 | `/rnd/patents` | `patent_ip_asset` | 〃 |

- 탭 노출은 `rndPortalCapabilities.ts`: (업종 프리셋 capability + 조직 활성 + `custom_addons`) 중 `hidden_capabilities`가 아닌 것(프리셋 필수 capability는 숨김 불가). 하나도 없으면 "연구소 포털 모듈이 활성화되지 않았습니다."
- 범위 밖: 연구 장비·설비 점검·특허 탭의 상세 규칙(각 capability), MBO 평가.

## 2. 용어

| 용어 | 뜻 |
|---|---|
| 연구과제 | 기간·예산·구성원·게이트·산출물을 가진 프로젝트 |
| 게이트 | 단계별 심의 차수(1차, 2차…). 이전 차수가 승인·생략돼야 다음 차수를 심의할 수 있음 |
| 산출물 | 논문·학회발표·학위논문·보고서·특허·코드/데이터·기타. 제목에 유형 태그를 붙여 저장 |
| 관련 자료 | 과제와 연결된 외부 링크(`research_project_links`, http/https만) |
| 칸반 | 기획(초안) / 개발(진행·보류) / 시험(게이트 심의) / 완료(완료·중단) |

## 3. 역할과 권한

| 역할 | 권한 키 | 할 수 있는 일 |
|---|---|---|
| 포털 진입 | `rnd_portal:access` | 포털·과제 조회(서버 `can_read_research`에도 포함) |
| 조회 | `research:read` | 과제 조회 |
| 편집 | `research:write` | 과제 생성·수정·상태 변경·예산 집행·산출물·구성원·게이트 생성/삭제 |
| 게이트 심의 | `research:gate:decide` | 게이트 승인·반려·생략, 결재 상신 |
| 관리자 역할 | admin (059 오너 결정 — owner 는 직급·기능 권한으로만) | 위 전부(서버 `can_read/write_research`·`can_decide_research_gate` 는 059부터 `admin` 만. 클라이언트 `isOwner` 분기는 남아 있음 — §9 #3) |

- 앱 접근 게이트: `canAccessCompanyApp('research', …)` (숨김 앱이라 거부).
- 서버 RLS(034): `research_projects/members/deliverables/links`는 SELECT=`can_read_research`, 쓰기=`can_write_research`. `research_project_gates` UPDATE는 `can_write_research` **또는** `can_decide_research_gate`. 클라이언트 화면: 편집·심의 둘 다 없으면 읽기 전용(`readOnly`).
- 주의: 클라이언트 `canMutate`/`canDecideGate`는 `isAdmin`·`isOwner`와 권한 키만 보며 `director`/`super_admin`은 별도로 허용하지 않는다(서버도 owner/admin만) — `permissions.ts`의 `canWriteResearch`(전권 4역할 허용)와 불일치.

## 4. 데이터 모델 요약

| 테이블 | 핵심 컬럼 | 마이그레이션 |
|---|---|---|
| `core.research_projects` | `code`, `title`, `summary`, `status`, `category_id`, `start_date`/`end_date`(종료≥시작), `budget_planned`, `budget_spent`(≤계획 CHECK), `progress_rate`(0~100) | 003, 034 |
| `core.research_project_members` | `member_id`, `member_name`, `role`(lead/co_lead/member), 과제당 lead 1명(UNIQUE 부분 인덱스) | 003 |
| `core.research_project_deliverables` | `title`, `due_date`, `status`(planned/submitted/accepted/rejected), `evidence_url` | 003 |
| `core.research_project_gates` | `gate_order`(UNIQUE per 과제), `title`, `criteria`, `status`(pending/in_approval/approved/rejected/skipped), `decided_by(_name)`, `decided_at`, `decision_note`, `approval_request_id` | 003, 034 |
| `core.research_project_links` | 연결 URL·제목 | 014, 034 |

- 전자결재 연동: `approval_requests`(`entity_type='research_project_gate'`). 코드: `src/capabilities/research_project/`, 포털 `src/pages/workspace/RndPortalPage.tsx`.
- 설정(`setupSchema.ts`): `default_gate_count`(기본 3, 최대 10), `require_co_lead`(기본 false), `block_overspend`(기본 true).

## 5. 상태 전이

과제 상태:

```mermaid
stateDiagram-v2
    [*] --> draft: 생성
    draft --> active: 진행으로 전환
    active --> gate_review: 게이트 승인/생략/반려 발생
    gate_review --> completed: 모든 게이트 승인 또는 생략
    active --> suspended: 보류
    gate_review --> suspended: 보류
    suspended --> active: 재개
    draft --> canceled: 중단
    active --> canceled: 중단
    gate_review --> canceled: 중단
    suspended --> canceled: 중단
```

게이트 상태:

```mermaid
stateDiagram-v2
    [*] --> pending
    pending --> approved: 직접 승인
    pending --> rejected: 직접 반려
    pending --> skipped: 생략
    pending --> in_approval: 전자결재 상신
    in_approval --> approved: 결재 승인 동기화
    in_approval --> rejected: 결재 반려 동기화
    rejected --> pending: 재오픈(심의 이력 초기화)
```

## 6. 화면별 기능

| 경로 | 컴포넌트 | 기능 |
|---|---|---|
| `/rnd/projects` | `ResearchProjectManagementView` | 칸반/목록 전환, 상태 필터, 연구원별 참여 부하(과제 수), 과제 등록(`ResearchProjectCreateModal`), 수정(`ResearchProjectEditModal`) |
| (우측 패널) | `ResearchProjectDetailPanel` | 구성원·기간·예산(집행 기록), 산출물("신규 산출물 등록", 상태 변경), 게이트(현재 차수 심의, 의견 입력, 직접 승인·반려·생략, "검토자/최종 승인자 선택" 후 결재 상신, 결재 문서 링크, 반려 게이트 재오픈), 관련 자료 링크(`ResearchProjectRelatedLinksSection`) |
| `/rnd/equipment`, `/rnd/maintenance`, `/rnd/patents` | 각 capability 뷰 | 포털에서 재사용 |

## 7. 사용 흐름

1. 편집 권한자가 과제를 등록한다(담당자 1명 필수, 설정 시 부담당 필수). 설정한 개수만큼 게이트가 자동 생성된다. 초안 → "진행"으로 전환.
2. 집행 비용을 기록하고 산출물을 등록·갱신한다.
3. 심의 권한자가 현재 차수 게이트를 직접 승인/반려하거나 검토자·최종 승인자를 지정해 전자결재로 상신한다. 결재 결과가 게이트에 반영된다.
4. 모든 게이트가 승인(또는 생략)되면 과제가 완료되고 진행률이 100%가 된다. 반려된 게이트는 재오픈해 다시 심의한다.

## 8. 비즈니스 규칙

1. 연구 담당자(lead)는 정확히 1명이며 구성원 이름은 비울 수 없다. `require_co_lead`가 켜지면 부담당(co_lead)이 필요하다.
2. 종료일은 시작일 이후여야 하고 기간은 필수다.
3. 예산: 계획·집행은 0 이상. 집행 기록 시 `block_overspend`(기본 켬)이면 집행액이 계획을 넘는 기록은 거절된다.
4. 게이트 차수는 1부터 연속이며, N차는 이전 모든 차수가 승인 또는 생략이어야 심의할 수 있다.
5. 전자결재가 연결된 게이트는 직접 결정할 수 없고(생략 제외) 결재함에서 처리한 뒤 동기화해야 한다. 결재 상신은 `pending` 게이트만, 결재 문서가 없는 경우만 가능하며 전자결재 capability가 켜져 있어야 한다.
6. 결재 상태가 `approved`/`rejected`가 되면 게이트에 반영한다(승인 동기화는 `in_approval` 상태이고 결재 문서가 연결된 게이트만).
7. 과제 상태: 승인·생략·반려가 발생하면 `gate_review`, 전 게이트 승인/생략이면 `completed`(+진행률 100). 진행률 = (승인+생략)/전체 게이트. 보류는 진행·심의 중 과제만, 재개는 보류·초안만, 중단은 완료·중단 외 모든 상태에서 가능.
8. 과제 메타(제목·기간 등) 수정은 초안·진행·심의·보류 상태에서만 가능하다(`EDITABLE_META_STATUSES`).
9. 관련 자료 URL은 http/https만 허용한다.
10. 산출물 유형은 제목에 태그로 인코딩되어 저장된다(별도 컬럼 없음).

## 9. 알려진 빈틈 및 버그

| # | 구분 | 우선순위 | 내용 |
|---|---|---|---|
| 1 | 코드에서 확인 | P1 | `hiddenFromLauncher`로 현재 진입이 막혀 있다. 재활성화 전 아래 항목 정리 필요 |
| 2 | 코드에서 확인 | P1 | 게이트 결재 결과 동기화는 **과제 화면을 여는 클라이언트**(`useResearchProjectWorkspace`)에서 일어난다. 결재 승인만으로는 게이트·과제 상태가 갱신되지 않고, 화면을 연 사람이 `research:gate:decide`/`write` 권한이 없으면 RLS로 갱신이 실패할 수 있다(추정). 다른 결재 연동(예: 자원 예약·구매요청)은 `syncApprovalLinkedEntity`에서 처리하는 것과 방식이 다르다 |
| 3 | 코드에서 확인 | P1 | 클라이언트 권한(`isAdmin||isOwner||권한키`)과 `canWriteResearch`(전권 4역할)·서버 RLS(owner/admin)가 서로 다르다. `director`/`super_admin`은 판정이 갈린다 |
| 4 | 코드에서 확인 | P2 | `block_overspend=false`로 설정해도 DB CHECK(`budget_spent <= budget_planned`)가 있어 초과 집행 저장이 거절된다 — 설정이 실질적으로 무효 |
| 5 | 코드에서 확인 | P2 | `decideGate`의 `approvalRequestId` 삼항식은 양쪽이 동일해 의미가 없고, 직접 승인/반려 시 이전 결재 연결을 유지한다 |
| 6 | 코드에서 확인 | P2 | 구성원은 `member_name` 텍스트이며 `member_id`는 선택이다. 이름 변경·퇴사와 연동되지 않는다 |
| 7 | 코드에서 확인 | P2 | 직원용 조회 전용 화면이 없고 `rnd_portal:access`만 있어도 과제 전체가 조회된다(과제 단위 접근 제한 없음) |
| 8 | 코드에서 확인 | P2 | 과제 삭제 UI는 확인되지 않았다(RLS DELETE는 `can_write_research`) — **[불확실]** |

## 10. 미결 사항 (오너 확인 필요)

1. 연구소 앱을 공개할 시점은? 현재 프리셋(`personal_plant_ops`)에서 연구소 capability를 쓸 계획이 있는가?
2. 게이트 결재 동기화를 서버(결재 처리 시점)로 옮길 것인가?
3. 연구원의 과제 조회 범위(전체 vs 본인 참여 과제)는?
4. 연구 장비·설비 점검·특허 탭을 별도 앱으로 분리할 것인가?
5. 초과 집행을 허용하는 정책이 필요한가(DB CHECK 변경 포함)?
