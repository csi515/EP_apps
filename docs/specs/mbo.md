# MBO(목표관리) 기능 명세서

- 대상: 사내 운영 포털(`personal_plant_ops`)의 MBO 앱 — `/workspace/mbo`
- 기준 코드: `origin/main` `2d6c5e5`
- 상태: 오너 결정 반영 초안 (문서만, 코드 변경 없음)
- 관련 문서: [MBO_READINESS_CHECKLIST.md](../MBO_READINESS_CHECKLIST.md), [ORG_ADMIN_PERMISSIONS.md](../ORG_ADMIN_PERMISSIONS.md)

## 0. 오너 결정 사항

| # | 결정 |
|---|------|
| D1 | **목표를 승인받아야만 확정되고 실행할 수 있다.** 승인 전에는 그 목표의 실행 과제와 월간 계획·실적을 편집할 수 없다. |
| D2 | **평가는 MBO 밖 별도 프로그램에서 한다.** MBO는 목표·과제 관리 도구다. 평가 기능은 범위 밖이며, 기존 평가 테이블·함수·평가 기간은 **폐기 예정**으로 표시한다. |
| D3 | **잠금 후에는 담당자 본인도 자기 목표를 고칠 수 없다.** 변경은 변경 승인 요청으로만 한다. |
| D4 | 전사 → 조직 단위 → 개인 목표 **연결은 선택**이다. |
| D5 | **멤버도 회사·팀 목표를 볼 수 있어야 한다** (공개 범위 규칙에 따라 공개된 것). |
| D6 | **"이번 달 보고 완료"는 월 칸의 월간 실적 기준으로 판단한다.** `mbo_progress_logs`는 기준으로 쓰지 않는다. |
| 미결 | 목표 비중이 집계 진척에 영향을 주는지 (→ [12. 미결 사항](#12-미결-사항)) |

---

## 1. 목적과 범위

### 1.1 목적

MBO는 조직의 **목표를 세우고, 승인으로 확정하고, 목표를 실행할 과제의 일정과 월별 계획·실적을 관리**하는 도구다.

흐름은 다음과 같다.
1. 목표 등록
2. 승인 요청
3. 승인(= 확정)
4. 실행 과제 수행
5. 매월 계획·실적 기록
6. (연간 잠금 이후에는) 변경 승인 요청을 거쳐 목표 변경

### 1.2 범위 안

- 목표(전사 / 조직 단위 / 개인) 등록, 수정, 소프트 삭제, 개정 이력
- 목표 승인 흐름: 승인 요청, 승인, 반려, 재제출, 회수
- 잠금 이후 변경 승인 요청
- 목표에 딸린 실행 과제: 일정(최초/현재), 메모, 진척률, 실행 상태
- 실행 과제별 월간 계획·실적(월 칸) 입력과 조회
- 공개 범위(비공개 / 전체 공개 / 선택 공개)와 조직 계층 기반 열람
- 연간 목표 잠금(사이클)

### 1.3 범위 밖

- **평가(자기·동료·상사 평가, 점수, 등급, 다면평가 가중합)**: 별도 프로그램에서 한다 (D2).
- 급여·승진 연계: `domain/mboCycle.ts` 머리말에도 "급여·승진과 연결하지 않는다"고 적혀 있다.
- 알림·리마인더: 현재 구현이 없고 이번 결정에도 포함되지 않았다.

### 1.4 폐기 예정 (D2)

아래 항목은 평가용이다. 새 기능에서 쓰지 않으며, 정리 PR에서 제거를 검토한다.

| 대상 | 위치 | 비고 |
|------|------|------|
| `core.mbo_evaluations` | `migrations/domain/003_ep_apps_tables.sql`, RLS `009`, `010` | 점수·등급·평가 유형(self/peer/manager/final)·기밀 여부·`workflow_status` |
| `core.mbo_evaluation_history` | `migrations/domain/003_ep_apps_tables.sql` | 평가 이력 |
| `core.mbo_feedback_comments` | `migrations/domain/003_ep_apps_tables.sql` | 상사 피드백 코멘트. 화면 없음 |
| `mboProgressEvaluationService`의 `listEvaluations` / `createEvaluation` | `src/capabilities/mbo/services/mboProgressEvaluationService.ts` | `createEvaluation`은 평가 기간 밖이면 거부 |
| `calculateMultiStageMboEvaluationScore`, `evaluateMboDistributionCompliance`, `canAccessEvaluation`, `validateEvaluationPayload`, `calculateGradeFromScore` | `src/capabilities/mbo/domain/mboEngine.ts` | 3단계 다면평가(본인 20 / 팀장 50 / 임원 30) 등 |
| `mbo_cycle_settings.review_start_*`, `review_end_*` | `migrations/domain/003_ep_apps_tables.sql` | 평가 기간. `isReviewWindowOpen`(`domain/mboCycle.ts`), 사이클 바의 "평가 m/d ~ m/d" 표시(`ui/MboCycleStatusBar.tsx`) |
| 권한 키 `mbo:evaluations:approve`, `mbo:evaluations:read_all` | `src/core/authorization/standardPermissionKeys.ts`, `manifest.ts` | |
| Refine 리소스 `mbo_evaluations` | `src/capabilities/mbo/resources.ts` | |

`core.mbo_goals`(레거시 목표), `mbo_goal_revisions`, `mbo_goal_shares`도 앱 코드에서 쓰지 않는다. 함께 정리 대상이다.

`mbo_progress_logs`(월별 진척 보고)는 평가용이 아니다. 다만 **이번 달 보고 완료 판단 기준에서 빠진다**(D6). 이 테이블을 계속 둘지는 [12. 미결 사항](#12-미결-사항)에서 정한다.

---

## 2. 용어 정의

화면과 코드에 섞여 있는 말을 아래 표준 용어로 통일한다.

| 표준 용어 | 정의 | 폐기할 동의어·혼용 표현 |
|-----------|------|--------------------------|
| **목표** | 달성하려는 결과. `mbo_objectives` 한 행. 단계는 전사 / 조직 단위 / 개인 | 개인 KPI, 내 KPI, KPI(목표를 뜻할 때). "핵심 성공 기준"은 목표의 측정 기준을 적은 칸이므로 그대로 둔다 |
| **목표 단계** | 전사 목표 / 조직 단위 목표(실·그룹·팀) / 개인 목표 | "목표 구분", "레벨" |
| **실행 과제** | 목표를 실행하는 단위. `mbo_projects` 한 행 | 프로젝트, 실행 프로젝트, 과제, 업무명 |
| **월간 계획** | 실행 과제의 그 달 계획. 월 칸의 `plan_text` | 계획 행 |
| **월간 실적** | 실행 과제의 그 달 실제 수행 내용. 월 칸의 `actual_text` | 진척 보고, 월별 체크인, 분기 리뷰 |
| **월 칸** | 실행 과제 × 연·월 단위의 계획·실적 저장 단위. `mbo_project_month_cells` | 월별 셀 |
| **이번 달 보고 완료** | 해당 월의 **월간 실적**이 비어 있지 않음 (D6) | 진척 보고 있음(`mbo_progress_logs` 기준) |
| **승인 요청** | 작성자가 목표를 승인자에게 올리는 행위, 그리고 그 상태 | 상신, 계획 결재 상신 |
| **확정** | **승인되어 실행할 수 있는 목표 상태** (D1) | 승인 완료 |
| **잠금** | 연간 **목표 수정 마감일** 이후 목표 내용(문구·목표치·비중·기간·상위 연결)을 직접 고칠 수 없는 상태 | "목표 확정"(잠금 표시 라벨 `goalLockStatusLabel`의 `LOCKED`), 목표 수정 마감 |
| **변경 승인 요청** | 잠금 이후 목표 내용을 바꾸려고 승인자에게 올리는 요청 | 목표 변경 승인 요청, 변경 요청 |
| **공개 범위** | 비공개 / 전체 공개 / 선택 공개 | 공개범위, visibility |

"확정"과 "잠금"은 서로 다른 개념이다.
- **확정**: 승인의 결과다. 확정된 목표만 실행할 수 있다.
- **잠금**: 날짜에 따른 수정 제한이다. 잠금은 확정 여부와 별개로 걸린다.

현재 코드의 `goalLockStatusLabel`은 잠금 상태를 "목표 확정"으로 표시해서 두 개념이 섞인다.

---

## 3. 역할과 권한

역할 판정 근거는 다음과 같다.
- 조직 멤버 역할(`organization_members.role`)
- 조직도 배치 `department_members.scope_type = 'DESCENDANTS'`(리더)
- 직급 `organization_roles.rank_order`

`isManager` = 조직 admin/owner 또는 DESCENDANTS 리더 (`hooks/useMboManagementWorkspaceState.ts`).

| 역할 | 판정 | 목표 등록 | 승인·반려 | 잠금 후 목표 변경 | 실행 과제·월 칸 편집 | 잠금 토글 |
|------|------|-----------|-----------|-------------------|----------------------|-----------|
| **멤버** | 리더가 아닌 조직 멤버 | 개인 목표 | 불가 | 본인 목표도 직접 수정 불가 → 변경 승인 요청만 (D3) | **확정된** 본인 담당 과제만 (D1) | 불가 |
| **팀장·조직 리더** | DESCENDANTS 배치 | 개인 + 맡은 조직의 조직 단위 목표 | 관리 범위 안 팀원 목표 | 본인 목표: 불가(D3). 관리 범위 안 **타인** 목표: 현재 직접 수정 가능 → [미결](#12-미결-사항) | 본인 담당 과제만(현재) | 가능 |
| **최상위 경영자** | owner, 대표이사 등 직급명, `rank_order ≤ 100` | 전사 목표 포함 모든 단계 | 조직 admin이면 전체 | 위와 같음 | 본인 담당 과제만 | 조직 admin이면 가능 |
| **조직 admin/owner** | `role IN ('owner','admin')` | 모든 단계 | 전체 | 본인 목표: 불가(D3). 타인 목표: [미결](#12-미결-사항) | 본인 담당 과제만(현재) | 가능 |

**열람 (D5):**
- 본인 목표는 항상 볼 수 있다.
- **전체 공개(PUBLIC)** 목표는 모든 멤버가 볼 수 있다.
- **선택 공개(PARTIAL)** 목표는 공유받은 멤버만 볼 수 있다.
- **비공개(PRIVATE)** 목표는 본인, admin, 그 사람의 하위 리더만 볼 수 있다.
- 근거: DB `migrations/domain/011_mbo_visibility_audit.sql`의 `mbo_objectives_select`, 클라이언트 `domain/mboVisibilityEngine.ts`의 `canViewMboGoal`.

**쓰기 (서버 SoT):**
- 목표 수정은 본인, `mbo:goals:write` 보유자, admin만 할 수 있어야 한다.
- 현재 DB 함수 `core.can_write_mbo_goals`(049)는 `core.can_access_company_app('mbo')`를 포함한다. 이 함수는 053부터 **기본 허용**이다.
- 따라서 지금은 MBO를 명시적으로 차단당하지 않은 멤버도 남의 목표를 수정할 수 있다 (→ G1).

---

## 4. 사이클 (연간 잠금)

### 4.1 현재 구현

- 설정은 조직당 한 행(`core.mbo_cycle_settings`)이다. 연도 칸이 없고 월/일만 저장하므로 매년 같은 규칙이 반복된다.
- 기본값은 `DEFAULT_MBO_CYCLE`이다.
  - 잠금 켜짐, 잠금일 **1월 31일**
  - 평가 기간 12월 1일~31일 (**폐기 예정**, D2)
- **잠금 판정** `areGoalsLocked`: 잠금이 켜져 있고 "오늘 > 올해의 잠금일"이면 잠금이다. 기본값이면 매년 **2월 1일~12월 31일 잠금**, **1월 1일~31일 해제**다. 1월 1일에 자동으로 풀리는 셈이다.
- **즉시 잠금 토글** `ui/MboGoalLockToggleButton.tsx`(관리자만 표시):
  - 잠금: `withGoalsForceLocked`가 잠금일을 **어제**로 저장한다.
  - 해제: `goal_lock_enabled = false`로 저장한다.
- **평가 기간 설정 모달** `ui/MboCycleSettingsModal.tsx`는 어느 화면에도 붙어 있지 않다.

### 4.2 목표 동작

1. 연간 사이클은 **목표 설정 기간(잠금 전)**과 **실행 기간(잠금 후)**으로 나뉜다.
2. 잠금 전에는 담당자가 본인 목표의 내용을 직접 고칠 수 있다. 개정은 이력에 남는다.
3. **잠금 후에는 담당자 본인도 목표 내용을 직접 고칠 수 없다 (D3).** 변경은 변경 승인 요청으로만 한다.
4. 잠금은 목표 내용에만 적용된다. 확정된 목표의 실행 과제 일정·메모·진척과 월 칸은 잠금과 관계없이 담당자가 편집할 수 있다. 단, 승인 전 목표는 편집할 수 없다(D1).
5. 연초에 잠금이 풀리면 다음 연도 목표 설정 기간이 시작된다. 연도별 사이클 기록은 현재 없다.

### 4.3 알려진 결함

- **1월 1일 즉시 잠금 버그:** 1월 1일에 "목표 잠금"을 누르면 어제가 전년도 12월 31일이라 잠금일이 12/31로 저장된다. 판정은 올해 12/31과 비교하므로 잠기지 않는다.
- **평가 기간 판정:** `isReviewWindowOpen`은 같은 해 안의 구간만 비교한다. 해를 넘기는 기간은 설정해도 열리지 않는다. 폐기 예정이므로 고치지 않는다.

---

## 5. 데이터 모델 요약

| 테이블 | 역할 | 주요 칸 |
|--------|------|---------|
| `core.mbo_objectives` | **목표** | `level`(company/department/individual/project), `parent_id`(상위 목표, 선택 — D4), `department_id`(023), `owner_id`/`owner_name`, `title`, `success_criteria`, `target_value`(목표치, 자유 텍스트 — 025), `weight`, `progress_rate`, `status`, `rejection_reason`, `approved_by`/`approved_at`, `visibility_type`(011), `deleted_at`(소프트 삭제) |
| `core.mbo_projects` | **실행 과제** | `objective_id`, `owner_id`, `status`, `start_date`/`target_date`(현재 일정), `baseline_start_date`/`baseline_target_date`(최초 일정 — 024), `owner_memo`(025), `progress_rate`, `category_id`, `evaluation_period`(기본 `'2026-Q1'`, 미사용) |
| `core.mbo_project_month_cells` | **월 칸** (028) | `project_id`, `year`, `month`, `plan_text`/`plan_status`, `actual_text`/`actual_status`. 상태값: normal / highlighted / changed_or_delayed. (과제, 연, 월) 유일 |
| `core.mbo_objective_revisions` | 목표 개정·삭제 이력 (008, 011) | `change_kind`(revise/delete/field), 이전 목표치·기한·제목, 미달 사유, 수정 사유, `revised_by` |
| `core.mbo_objective_shares` | 선택 공개 대상 (011) | `objective_id`, `shared_with_member_id` |
| `core.mbo_cycle_settings` | 연간 잠금 설정 | `goal_lock_enabled`, `goal_lock_month/day`, 평가 기간 칸(**폐기 예정**) |
| `core.mbo_progress_logs` | 월별 진척 보고 (008) | 화면 없음. **이번 달 보고 완료 기준 아님** (D6) |
| 평가 관련 테이블 | §1.4 참고 | **폐기 예정** (D2) |

**필요해질 데이터 (설계 제안):** 변경 승인 요청의 **제안 값**을 저장할 곳이 필요하다. 현재 변경 요청은 사유만 `rejection_reason`에 넣는다 (→ G10).

---

## 6. 상태 전이

### 6.1 목표 상태

목표 상태값은 DB `mbo_objectives.status`를 따른다: `draft`, `submitted`, `approved`, `rejected`, `in_progress`, `completed`, `canceled`.

목표 상태의 표시 용어는 다음과 같이 정리한다.

| DB 값 | 표시 용어 | 의미 |
|-------|-----------|------|
| `draft` | 작성 중 | 등록 직후. 실행 불가 |
| `submitted` | 승인 요청 | 승인 대기. 실행 불가 |
| `approved` | **확정** | 승인됨. 실행 가능 |
| `rejected` | 반려 | 사유 표시. 수정 후 재제출 가능 |
| `in_progress` / `completed` | (목표에서는 쓰지 않음) | 실행 진행은 실행 과제 상태로 표현 |
| `canceled` | 취소 | 종료 |

**변경 승인 요청**은 목표 상태를 바꾸지 않는다. 별도의 요청으로 다룬다. 현재는 변경 요청이 목표를 `submitted`로 바꿔서 승인 요청과 섞인다 (→ G10).

```mermaid
stateDiagram-v2
    [*] --> 작성중: 목표 등록
    작성중 --> 승인요청: 승인 요청 (담당자)
    승인요청 --> 작성중: 회수 (담당자)
    승인요청 --> 확정: 승인 (승인자)
    승인요청 --> 반려: 반려 (승인자, 사유 필수)
    반려 --> 승인요청: 재제출 (담당자)
    작성중 --> 취소: 취소
    반려 --> 취소: 취소
    확정 --> 확정: 변경 승인 요청 (담당자, 잠금 후)\n변경 승인 시 제안 값 반영\n변경 반려 시 기존 내용 유지
    확정 --> [*]
    취소 --> [*]

    note right of 작성중
        실행 과제·월 칸 편집 불가 (D1)
    end note
    note right of 확정
        실행 과제·월 칸 편집 가능 (D1)
        잠금 후 내용 직접 수정 불가 (D3)
    end note
```

### 6.2 전이별 주체와 현재 구현

| 전이 | 주체 | 현재 화면 |
|------|------|-----------|
| 작성 중 → 승인 요청 | 담당자 | 목표 상세 "승인 요청" (`ui/MboObjectiveDetailModal.tsx`). 계획 승인 필수(기본 true)이고 전자결재가 켜져 있으면 결재 상신 모달(`ui/MboPlanApprovalModal.tsx`)을 거친다 |
| 승인 요청 → 작성 중 (회수) | 담당자 | **버튼 없음** |
| 승인 요청 → 확정 | 승인자(관리자, 관리 범위 리더) | 목표 상세 "승인" |
| 승인 요청 → 반려 | 승인자 | 목표 상세 "반려" → 반려 사유 모달 |
| 반려 → 승인 요청 (재제출) | 담당자 | **버튼 없음** (도메인 규칙은 허용: `canSubmitMboPlanToApprovalWorkflow`는 rejected도 허용) |
| 확정 상태 유지 + 변경 승인 요청 | 담당자 | 잠금 표시일 때 "목표 변경 승인 요청". 현재는 목표를 `submitted`로 바꾸고 사유를 `rejection_reason`에 저장 |

전이 규칙은 `domain/mboEngine.ts`의 `canTransitionMboStatus`에 있다.

**전자결재 연동:** 결재 문서(`entity_type = 'mbo_plan'`)를 결재함(`/workspace/approvals`)에서 승인하거나 반려해도 목표 상태는 바뀌지 않는다. 결재함은 `mbo_objectives` 목록을 새로 고칠 뿐이다 (`src/capabilities/approval_workflow/ui/useApprovalInboxActions.ts`).

### 6.3 실행 과제 상태

- UI 상태는 진행예정 / 진행 중 / 완료 세 가지이고, 서로 자유롭게 바꿀 수 있다. 취소된 과제는 바꿀 수 없다 (`canTransitionProjectExecutionStatus`).
- 목표 등록 시 자동 생성되는 실행 과제는 `in_progress`로 만들어진다 (`services/mboProjectService.ts`).

---

## 7. 화면별 기능

셸은 `src/pages/workspace/WorkspaceMboPage.tsx`이고, 경로는 `src/App.tsx`의 `/workspace/mbo`다. 탭은 두 개다.
- **실행 과제** `/workspace/mbo/projects`
- **월간 계획·실적** `/workspace/mbo/matrix`

`/workspace/mbo`로 들어오면 실행 과제로 리다이렉트된다.

### 7.1 실행 과제 (`ui/MboProjectsView.tsx`)

| 영역 | 현재 | 목표 |
|------|------|------|
| 페이지 제목 | 멤버 "내 목표" / 관리자 "팀 목표 관리" | 유지 가능 |
| 오른쪽 위 | 잠금 토글(관리자), "새 목표 등록" | 유지 |
| 사용 순서 안내 | 목표가 하나도 없을 때만: 목표 등록 → 실행 과제 | 목표 등록 → **승인** → 실행 과제 순으로 안내 |
| 사이클 상태 바 | 잠금 상태, 평가 기간 표시 | 평가 기간 표시 제거 (D2) |
| 아코디언 "전사·팀 목표 현황" | 전사 / 조직·팀 / 내 KPI 세 칸. 데이터가 `listScope='team'`으로 걸러져 멤버에게는 다른 사람의 공개 목표가 빠질 수 있음 | 공개 범위 규칙(`visible`)에 따라 **멤버도 공개된 전사·팀 목표를 본다** (D5) |
| 본문 | 실행 과제 표 또는 간트. 필터: 진행 중/완료/전체, 사람 칩(관리자), 담당자 검색 | 승인 전 목표의 과제는 "승인 대기"로 표시하고 편집을 막는다 (D1) |

### 7.2 월간 계획·실적 (`ui/MboMatrixView.tsx`, `ui/MboPlanActualMatrixGrid.tsx`)

- 실행 과제마다 계획 행과 실적 행이 있고, 1~12월 칸이 있다.
- 오른쪽 열은 두 개다.
  - "연간 입력": 기간 안 월 중 채워진 칸 수
  - "달성률": 실적 행에 과제 진척률 표시
- 도구: 연도 선택(작년 / 올해 / 내년), "계획 행 숨기기".
- 편집은 **담당자 본인만** 할 수 있다 (`editableProjectIds`). DB도 담당자, goals:write, admin을 허용한다(047).
- 과제 일정 밖의 달은 "기간 밖"으로 입력할 수 없다.
- **목표:**
  - 승인 전 목표의 과제는 월 칸을 편집할 수 없다 (D1).
  - "이번 달 보고 완료"는 해당 월 **월간 실적**이 비어 있지 않은지로 판단한다 (D6).

### 7.3 목표 등록 모달 (`ui/MboCreateObjectiveModal.tsx`, `ui/MboCreateObjectiveSteps.tsx`)

- 3단계로 구성된다.
  1. 기본: 제목, 핵심 성공 기준, 비중, 시작일, 종료일
  2. 단계·비중: 목표 단계, 상위 목표(선택 — D4), 대상 조직
  3. 담당·공개: 책임 담당자, 공개 범위
- 개인 목표만 만들 수 있는 사람은 1단계에서 바로 등록할 수 있다.
- 맨 위에 "내 상급자" 막대가 있다.
- 등록하면 목표는 `draft`가 되고 실행 과제가 자동으로 생긴다. 이어서 과제 시트가 열린다.
- **목표:** 등록 결과는 "작성 중"이다. 다음은 승인 요청이라는 안내를 보여 준다.
- **결함:** 등록 시 `target_value = String(newWeight)`로 저장된다 (→ G3).

### 7.4 목표 상세 (`ui/MboObjectiveDetailModal.tsx`)

- 표시 내용: 목표 단계, 상태, 핵심 성공 기준, 기한, 상위 목표 연결 여부, 반려 사유
- 동작:
  - 승인 요청 (draft일 때만)
  - 승인 / 반려 (submitted이고 승인 권한이 있을 때)
  - 공개 범위 선택
  - 목표 수정 또는 목표 변경 승인 요청 (잠금 표시에 따라)
  - 이력
  - 삭제
- 진입 경로: 아코디언 "전사·팀 목표 현황"의 칸 모달(`ui/MboAlignmentSlotModal.tsx`). 간트의 목표 행에서도 열 수 있지만, 실행 과제 화면은 간트 행을 과제만 남기도록 걸러서 사실상 아코디언 경로만 남는다.
- **목표:**
  - 반려 상태에서 **재제출**, 승인 요청 상태에서 **회수** 버튼을 둔다.
  - 삭제·공개 범위 변경은 담당자 본인과 관리자만 할 수 있게 한다.

### 7.5 실행 과제 시트 (`ui/MboProjectSheetModal.tsx`)

- 최초 일정 / 현재 일정, 실행 상태(진행예정 / 진행 중 / 완료), 진척률, 메모장을 편집한다.
- 담당자 본인만 편집할 수 있다.
- **목표:** 연결된 목표가 확정되지 않았으면 읽기 전용이다 (D1).

### 7.6 기타 모달

- **정정** `ui/MboReviseGoalModal.tsx`: 신규 목표치, 비중, 변경 마감일, 상위 목표, 미달 사유(필수), 수정 사유(필수). `revise_mbo_goal` RPC를 호출한다.
- **변경 승인 요청** `ui/MboGoalChangeRequestModal.tsx`: 사유만 받는다. **제안 값은 받지 않는다.**
- **이력** `ui/MboRevisionTimelineModal.tsx`: 개정·삭제 이력.
- **삭제** `ui/MboObjectiveDeleteModal.tsx`: 삭제 사유 필수, 소프트 삭제.
- **계획 결재 상신** `ui/MboPlanApprovalModal.tsx`: 검토자와 최종 승인자를 골라 전자결재를 만든다.

### 7.7 전자결재함 (`/workspace/approvals`)

- MBO 계획 결재 문서를 검토하고 승인한다.
- 결과는 목표 상태에 반영되지 않는다 (→ G8).

---

## 8. 역할별 사용 흐름

### 8.1 멤버

1. 실행 과제 탭에서 "새 목표 등록"을 누른다. 개인 목표를 만들고, 상위 목표는 선택이다(D4).
2. 목표는 **작성 중**이다. 이 단계에서는 실행 과제와 월 칸을 편집할 수 없다(D1).
3. 목표 상세에서 **승인 요청**을 누른다.
4. 승인자가 승인하면 **확정**된다. 반려되면 사유를 확인하고 고친 뒤 **재제출**한다. 승인 요청 중에는 **회수**할 수 있다.
5. 확정 후 실행 과제 시트에서 일정·진척·메모를 관리하고, 월간 계획·실적에서 매월 계획과 실적을 적는다.
6. 잠금 후 목표를 바꾸려면 **변경 승인 요청**을 보낸다. 제안 값과 사유를 함께 낸다(D3).
7. 아코디언 "전사·팀 목표 현황"에서 공개된 전사·팀 목표를 본다(D5).

### 8.2 팀장·조직 리더 / 최상위 경영자 / admin

1. 조직 단위 목표(리더), 전사 목표(최상위 경영자)를 등록하고 승인 요청한다.
2. 관리 범위 안 팀원의 **승인 요청**과 **변경 승인 요청**을 승인하거나 반려한다.
3. 필요하면 잠금 토글로 목표 수정을 잠그거나 푼다.
4. 팀원의 실행 과제와 월간 실적을 조회한다. 편집은 담당자 본인만 한다.

```mermaid
flowchart TD
    A[목표 등록<br/>상위 목표 연결은 선택 D4] --> B[작성 중]
    B -->|승인 요청| C[승인 요청]
    C -->|회수| B
    C -->|반려| R[반려]
    R -->|재제출| C
    C -->|승인| D[확정]
    D --> E[실행 과제 수행<br/>일정·진척·메모]
    E --> F[매월 월간 계획·실적 입력]
    F --> G{이번 달 월간 실적 있음?}
    G -->|예| H[이번 달 보고 완료 D6]
    G -->|아니오| I[이번 달 미보고]
    D --> L{잠금 후인가?}
    L -->|아니오| M[담당자 직접 수정<br/>이력 기록]
    L -->|예| N[변경 승인 요청<br/>제안 값 + 사유 D3]
    N -->|승인| O[제안 값 반영]
    N -->|반려| P[기존 내용 유지]

    S[승인자: 팀장·리더·admin] -.-> C
    S -.-> N
    V[멤버도 공개된 전사·팀 목표 열람 D5]
```

---

## 9. 비즈니스 규칙 (테스트 가능)

**승인 관문 (D1)**
1. 목표 상태가 `approved`(확정)가 아니면, 그 목표에 연결된 실행 과제의 일정·메모·진척·상태와 월 칸을 저장할 수 없다. 서버에서도 거부한다.
2. 새 목표는 항상 `draft`(작성 중)로 만들어진다.
3. `draft` 또는 `rejected` 목표만 승인 요청할 수 있다.
4. 승인 요청을 `approved` 또는 `rejected`로 바꾸는 것은 승인자만 할 수 있다. 승인자는 조직 admin이거나 담당자를 관리하는 리더다. 담당자 본인은 자기 목표를 승인할 수 없다. (현재는 리더·admin이 본인 목표도 승인할 수 있다. `canManageObjectiveOwner`가 본인이면 true를 돌려주기 때문이다.)
5. 반려에는 사유가 필수다.
6. `rejected` 목표는 담당자가 재제출할 수 있고, `submitted` 목표는 담당자가 회수해 `draft`로 돌릴 수 있다.
7. 전자결재로 계획 결재가 끝나면 그 결과(승인/반려)가 목표 상태에 반영된다.

**잠금 (D3)**
8. 잠금 중에는 담당자 본인도 본인 목표의 내용(제목, 핵심 성공 기준, 목표치, 비중, 기간, 상위 목표)을 직접 수정할 수 없다.
9. 잠금 중 목표 내용 변경은 변경 승인 요청을 통해서만 반영된다. `revise_mbo_goal` RPC도 잠금과 권한을 서버에서 확인한다.
10. 잠금은 확정된 목표의 실행 과제와 월 칸 편집을 막지 않는다. 단, 규칙 1이 우선한다.
11. 관리자가 "목표 잠금"을 누르면 누른 날짜와 관계없이(1월 1일 포함) 즉시 잠금 상태가 된다.
12. 잠금 판정은 "오늘 > 올해의 잠금일"이다. 기본 잠금일은 1월 31일이다.

**연결·열람 (D4, D5)**
13. 상위 목표 연결은 선택이다. 상위 목표가 없어도 하위 단계 목표를 등록할 수 있다. 연결한다면 부모는 반드시 더 상위 단계여야 하고, 개인 목표는 조직 단위 목표 아래에만, 조직 단위 목표는 전사 목표 아래에만 연결한다.
14. 멤버는 전체 공개(PUBLIC) 목표를 볼 수 있다. 선택 공개(PARTIAL) 목표는 공유 대상만, 비공개(PRIVATE) 목표는 본인·admin·하위 리더만 볼 수 있다. 화면 필터는 DB 조회 정책과 같은 결과를 낸다.

**월간 보고 (D6)**
15. 실행 과제의 "이번 달 보고 완료"는 해당 연·월 월 칸의 `actual_text`가 공백을 제외하고 비어 있지 않을 때다. `mbo_progress_logs`는 판단에 쓰지 않는다.
16. 과제 일정 밖의 달은 "이번 달 보고" 대상에서 제외한다.

**권한**
17. 목표 수정·삭제·공개 범위 변경은 담당자 본인, `mbo:goals:write` 보유자, admin만 할 수 있다. 서버(RLS·RPC)에서 강제한다.
18. 월 칸 쓰기는 과제 담당자, `mbo:goals:write` 보유자, admin만 할 수 있다 (047과 동일).

**평가 (D2)**
19. MBO 화면에는 평가 입력·점수·등급·평가 기간 표시가 없다.

**데이터**
20. 목표를 등록할 때 `target_value`(목표치)에 비중 값이 들어가지 않는다.

---

## 10. 현재 구현과의 차이 (갭 목록)

경로는 `src/capabilities/mbo/` 기준이다. 마이그레이션은 `migrations/domain/`이다.

### P0 — 보안·버그

| ID | 갭 | 근거 (코드) | 관련 결정 | 목표 동작 |
|----|----|-------------|-----------|-----------|
| G1 | **멤버가 남의 목표를 쓸 수 있는 구멍.** `core.can_write_mbo_goals`가 `can_access_company_app('mbo')`를 포함하고, 이 함수는 053부터 기본 허용이다. 그래서 목표 UPDATE 정책(`036`)이 일반 멤버에게도 열린다 | `049_org_admin_member_rpcs.sql`, `053_company_app_default_allow.sql`, `036_mbo_write_rls.sql` | 권한 (§3) | 본인, `mbo:goals:write`, admin만 수정 (규칙 17) |
| G2 | **삭제·공개 범위 버튼이 모든 사용자에게 보임.** 목표 상세는 조건 없이 두 동작을 넘긴다. 소프트 삭제 RPC와 공개 범위 변경도 조직 멤버인지만 확인한다 | `ui/MboManagementOverlayStack.tsx:184-188`, `hooks/useMboManagementGoalLifecycleActions.ts`, `011_mbo_visibility_audit.sql` (`soft_delete_mbo_objective`, SECURITY DEFINER) | 권한 (§3) | 담당자 본인·관리자만 (규칙 17) |
| G3 | **목표치에 비중 저장.** 목표 등록 시 `target_value = String(newWeight)`. 정정 모달의 "신규 목표치"에 비중 숫자가 미리 채워진다 | `hooks/useMboManagementGoalCreateActions.ts:186`, `ui/MboManagementOverlayStack.tsx:196` | 데이터 정확성 | 목표치와 비중을 분리 (규칙 20) |
| G4 | **잠금 후 본인 목표 수정 가능.** `canManageObjectiveOwner`가 본인이면 true를 돌려주고, 이 값이 잠금 우회(`canOverrideGoalLockForOwner`)에 쓰인다. 그래서 잠금 중에도 본인에게 "목표 수정"이 보인다 | `services/mboOrgScopeService.ts:170-180`, `hooks/useMboManagementDashboardDerived.ts:202-209`, `domain/mboTwoTierLockEngine.ts` | **D3** | 본인도 잠금 후 직접 수정 불가 (규칙 8) |
| G5 | **개정 RPC가 잠금을 확인하지 않음.** `core.revise_mbo_goal`은 조직 멤버 여부와 개정 사유만 확인한다 | `025_mbo_target_text_and_project_memo.sql`, `008`, `011` | **D3** | 서버에서 잠금·권한 확인 (규칙 9) |
| G6 | **1월 1일 즉시 잠금 버그.** 잠금일을 어제로 저장하는데 어제가 전년도 12/31이면, 판정은 올해 12/31과 비교하므로 잠기지 않는다 | `domain/mboCycle.ts` (`withGoalsForceLocked`, `areGoalsLocked`) | 사이클 (§4) | 즉시 잠금은 날짜와 무관하게 적용 (규칙 11) |

### P1 — 흐름

| ID | 갭 | 근거 (코드) | 관련 결정 | 목표 동작 |
|----|----|-------------|-----------|-----------|
| G7 | **승인 관문 없음.** 승인 전(draft/submitted/rejected)에도 실행 과제와 월 칸을 편집할 수 있다. 자동 생성 과제는 처음부터 `in_progress`다 | `services/mboProjectService.ts:91`, `ui/MboProjectSheetModal.tsx`, `ui/MboMatrixView.tsx` | **D1** | 확정 전 편집 불가 (규칙 1) |
| G8 | **전자결재 결과 미반영.** 결재함에서 `mbo_plan` 문서를 승인·반려해도 목표 상태는 바뀌지 않는다 | `src/capabilities/approval_workflow/ui/useApprovalInboxActions.ts:67` | **D1** | 결재 결과를 목표 상태에 반영 (규칙 7) |
| G9 | **재제출·회수 버튼 없음.** 반려 후 재제출과 승인 요청 회수는 도메인 규칙상 허용되지만 화면에 버튼이 없다 | `domain/mboEngine.ts`, `domain/mboPlanApproval.ts`, `ui/MboObjectiveDetailModal.tsx` | **D1** | 재제출·회수 버튼 (규칙 6) |
| G10 | **변경 승인 요청이 제안 값을 저장하지 않음.** 사유만 받아 목표를 `submitted`로 바꾸고 사유를 `rejection_reason`에 넣는다. 승인하면 `rejection_reason`이 비워진다. 승인 요청과 변경 요청이 같은 상태를 쓴다 | `hooks/useMboManagementGoalLifecycleActions.ts:43-64, 113` | **D3** | 제안 값 + 사유를 별도 요청으로 저장, 승인 시 반영 |
| G11 | **팀·공개 보기 상실.** `listScope`가 항상 `'team'`이다. 그래서 멤버 화면에서는 다른 사람의 PUBLIC 목표가 빠지고, 아코디언 "전사·팀 목표 현황"이 비어 보일 수 있다 | `hooks/useMboManagementWorkspaceState.ts:112,154,159`, `domain/mboVisibilityEngine.ts` (`filterObjectivesForViewer`) | **D5** | 공개 범위 규칙대로 멤버도 공개된 전사·팀 목표 열람 (규칙 14) |
| G12 | **이번 달 보고 기준이 빈 데이터.** "이번 달 미보고"는 `mbo_progress_logs`로 계산하는데 이 로그를 쓰는 화면이 없다. 담당자 칩 툴팁에 항상 "이번 달 미보고"가 뜰 수 있다 | `hooks/useMboManagementObjectivesDerived.ts:213-228`, `domain/mboMonthlyCheckin.ts`, `domain/mboManagerDashboardEngine.ts:212` | **D6** | 월 칸 월간 실적 기준 (규칙 15) |

### P2 — 정리

| ID | 갭 | 근거 (코드) | 관련 결정 |
|----|----|-------------|-----------|-----------|
| G13 | **화면에 붙어 있지 않은 컴포넌트.** `MboCycleSettingsModal`, `MboManagerKpiStrip`, `MboHubSummaryCards`, `MboGoalsPanelChrome`, `MboQuarterlyReviewForm`, `MboOverviewView`, `ProjectCategoryManager`. 미보고 필터·"첫 미보고 작성" 함수도 화면에서 부르는 곳이 없다 | 각 파일, `index.ts` re-export만 존재 | 정리 |
| G14 | **평가 기능 제거.** §1.4의 평가 테이블·함수·평가 기간·권한 키·리소스 | §1.4 | **D2** |
| G15 | **용어 혼용.** 개인 KPI / 내 KPI, 프로젝트 / 과제 / 업무명, 진척 보고 / 실적, 잠금 라벨 "목표 확정" | `ui/mboUiCopy.ts`, `domain/mboTwoTierLockEngine.ts` (`goalLockStatusLabel`) | 용어 (§2) |
| G16 | **문서 불일치.** 체크리스트는 "상위 없으면 하위 생성 실패가 정상"이라고 적었지만, 코드는 상위 연결을 선택으로 둔다 | `docs/MBO_READINESS_CHECKLIST.md` §2, `domain/mboGoalHierarchy.ts` | **D4** (코드가 결정과 일치, 문서 수정 필요) |

---

## 11. 구현 우선순위 제안

1. **P0:** G1, G2 (서버 권한) → G4, G5 (잠금) → G3, G6
2. **P1:** G7 (승인 관문) → G8, G9 → G10 (변경 요청 데이터) → G11 → G12
3. **P2:** G14, G13, G15, G16

---

## 12. 미결 사항

1. **목표 비중이 집계 진척에 영향을 주는가?** (오너 미결정)
   - 현재 동작은 섞여 있다.
     - 화면 표시: 목표와 하위 목표에 연결된 실행 과제를 **같은 가중치**로 평균한다 (`domain/mboProgressSyncEngine.ts`).
     - DB 저장: 상위 목표로 올릴 때 **하위 목표의 비중**을 가중치로 쓴다 (`services/mboProjectService.ts`의 `rollupAncestorObjectivesFromChildren`).
2. **잠금 중 관리자·리더가 관리 범위 안 타인 목표를 직접 고칠 수 있는가?** D3는 담당자 본인만 다룬다. 현재는 직접 수정이 가능하고, 안내 문구도 "부서장은 잠금 중에도 팀원 목표를 수정할 수 있습니다"다.
3. **승인 경로를 무엇으로 통일할 것인가?** 전자결재(`approval_workflow`)와 MBO 상세의 승인/반려 버튼 두 경로가 있다. 계획 승인 필수 설정(`require_plan_approval`)을 끌 수 있게 둘지도 정해야 한다. D1은 승인을 필수로 한다.
4. **확정 후 실행 진행 상태를 목표에 둘 것인가?** 현재 DB에는 목표 상태로 `in_progress`/`completed`가 있지만 화면에서 바꾸지 않는다. 실행 상태(진행예정 / 진행 중 / 완료)는 실행 과제가 가지고 있다.
5. **`mbo_progress_logs`와 레거시 `mbo_goals` 계열을 제거할지, 보관할지.**
6. **연도별 사이클 기록**(연도마다 목표 설정 기간과 실행 기간을 기록)이 필요한가? 현재 설정에는 연도 칸이 없다.
