# 작업표준·위험성평가 (`sop_risk`) 기능명세서

> 작성일: 2026-12-10 · 기준 커밋: `2d6c5e5` (main) · 근거: 현행 코드. 확인하지 못한 부분은 **[불확실]** 로 표시한다.

## 1. 목적과 범위

- 공정별 **작업표준(SOP)** 과 **위험성평가**를 하나의 문서로 작성하고, 작성 → 검토 → 승인의 3단계 결재를 거쳐 개정 이력과 함께 관리하는 앱이다. 산업안전보건법 5×5(빈도×강도) 위험도 매트릭스를 쓴다.
- 앱 메타: id `sop_risk`, capability `sop_risk_assessment`, 진입 `/workspace/sop-risk`. `openToAllMembers: true`, `hiddenFromLauncher: true` → **런처 타일은 숨겨져 있고 URL로만 진입**한다(조직 멤버면 통과).
- 범위: 문서 작성(초안), 단계별 위험도·통제 조치·보호구 입력, 검토자·승인자 지정과 결재, 반려, 개정(정기/수시), 개정 이력 열람, 부서별 필터, 문서번호 자동 채번.
- 범위 밖: 작업자 TBM 재서약 화면(테이블·RPC만 존재), 아차사고(`facility_incident_report`) 연동 화면(승인본 배지 로직만), 전자결재(`approval_workflow`) 연동(화면 문구상 "별도 대기함").

## 2. 용어

| 용어 | 뜻 |
|---|---|
| 문서(risk_assessment) | SOP+위험성평가 한 건. 문서번호 `SOP-<부서코드>-<3자리>` |
| 단계 블록(StepHazardBlock) | 작업 단계 1개: 작업 내용, 유해·위험요인, 분류, 초기 빈도·강도·점수, 안전조치, 보호구(PPE), 잔여 빈도·강도·점수, 담당자, 기한, 이행 여부 |
| 위험도 | 빈도(1–5)×강도(1–5). ≥15 critical, ≥10 high, ≥5 medium, 그 외 low |
| 결재선 | `document_approval_lines`의 3행: 1 작성(DRAFT), 2 검토(REVIEW), 3 승인(APPROVE) |
| 개정 | 승인본(APPROVED/LOCKED)에서 새 초안을 여는 동작. 유형 `INITIAL`/`PERIODIC`(정기)/`OCCASIONAL`(수시) |
| WORM 스냅샷 | 승인 시 저장되는 불변 개정본(`risk_assessment_revisions`). UPDATE/DELETE 차단 |
| 재서약(repledge) | 개정 승인 시 해당 부서 작업자별로 생성되는 TBM 재서약 대기 행 |

## 3. 역할과 권한

별도 담당 권한 키는 사실상 쓰이지 않는다. `core.can_manage_risk_assessments`는 활성 조직 멤버면 true(migration 048)이고, 클라이언트 `canManageRiskAssessments`도 `Boolean(member.role)`이다.

| 역할 | 조건 | 할 수 있는 일 |
|---|---|---|
| 조직 멤버(= 관리자) | 활성 멤버 | 문서 생성, 모든 초안 수정·삭제(RLS: `can_manage` 또는 작성자 또는 해당 부서 소속), 개정 시작 |
| 작성자 | `created_by = 나` | 본인 초안 수정·삭제·검토 요청 |
| 부서 협업자 | 문서 `department_id`의 부서 구성원 | 해당 부서 초안 수정(`can_mutate_risk_assessment_draft`) |
| 지정 검토자 | 결재선 2번 `assignee_id = 나` | 검토 승인·반려(서명 필요) |
| 지정 승인자 | 결재선 3번 `assignee_id = 나` | 최종 승인·반려(서명 필요) |
| 앱 이용 | 전원 오픈 | `company_app:sop_risk`로 차단 불가 |

- 결재 권한 판정은 "지정된 담당자 본인"만 가능하다(`canPerformApprovalAction`: `assigneeId === userId` 이고 단계·문서 상태가 일치). 직급과 무관하다.
- `safety:manage`, `rnd_portal:access` 등의 키는 `ROLE_PERMISSION_KEYS`에 있으나 이 앱 판정에는 쓰이지 않는다(048 이후).

## 4. 데이터 모델 요약

| 테이블 | 핵심 컬럼 | 마이그레이션 |
|---|---|---|
| `core.risk_assessments` | `document_no`(조직 내 UNIQUE), `title`, `process_name`(≤64), `department_id`, `current_version`, `status`(CHECK 5종), `created_by`, `snapshot_payload` jsonb(단계·금지사항·지정 결재자·반려 이력), `occasional_review_required` | 003 |
| `core.document_approval_lines` | `assessment_id`, `step_order`(1~3), `step_type`, `assignee_id/name`, `action_status`(WAIT/APPROVED/REJECTED), `comment`, `signature_data`, `action_at` | 003, 037 |
| `core.risk_assessment_revisions` | `version`, `revision_type`, `revision_reason`, `snapshot_payload`, `approved_by`, `approved_at` (UNIQUE 문서+버전, 변경 차단 트리거) | 003, 037 |
| `core.risk_assessment_worker_repledges` | `required_version`, `worker_user_id`, `pledged_at`, `signature_data` | 003, 037 |

- RPC: `submit_risk_assessment_for_review`, `approve_risk_assessment_step`(040/041에서 보강), `reject_risk_assessment_step`, `revise_risk_assessment`, `complete_risk_assessment_repledge`(037), `list_risk_org_members`(040), `seed_risk_assessment_repledges`(037), `can_mutate_risk_assessment_draft`/`is_risk_assessment_dept_member`(040).
- 마이그레이션: 003, 035(안전 담당 위임), 037(RLS·RPC), 038/039(유해물질 MSDS 추가 후 삭제), 040(부서 협업), 041(ISO 문서통제 강화), 048(전원 관리).
- 설정 기본값(`setupSchema.ts`): 중대 위험 기준 15, PPE 체크 필수 true, 정기 평가 주기 12개월.
- 코드: `src/capabilities/sop_risk_assessment/` (`domain/approvalEngine.ts`, `domain/sopStepDocument.ts`, `services/riskAssessmentApprovalService.ts`).

## 5. 상태 전이

```mermaid
stateDiagram-v2
    [*] --> DRAFT: 문서 생성
    DRAFT --> REVIEW_PENDING: 검토 요청 (검토자·승인자 필수, 서로 달라야 함)
    REVIEW_PENDING --> APPROVAL_PENDING: 검토자 승인 (서명)
    APPROVAL_PENDING --> APPROVED: 승인자 승인 (서명) + WORM 스냅샷 + 재서약 대기 생성
    REVIEW_PENDING --> DRAFT: 반려 (사유 필수)
    APPROVAL_PENDING --> DRAFT: 반려 (사유 필수)
    APPROVED --> DRAFT: 개정 시작 (사유 필수)
    LOCKED --> DRAFT: 개정 시작
```

- `LOCKED`는 CHECK·엔진에는 있으나 **어떤 RPC도 `LOCKED`로 전이시키지 않는다**.
- 개정 초안이 진행 중일 때도 화면은 직전 승인본을 읽기 전용으로 보여준다("현장 배포본은 직전 승인본").

## 6. 화면별 기능

셸: `WorkspaceSopRiskPage.tsx`(탭 "문서" / "내 결재").

| 경로 | 컴포넌트 | 기능 |
|---|---|---|
| `/workspace/sop-risk` (`?tab=inbox`는 `/inbox`로 이동) | `DesktopSopRiskMatrixView` | 부서 필터(전체/미지정/부서별 건수), 문서 목록, 새 문서(부서·공정명 입력, 64자 이내), 단계 매트릭스 편집(`SopStepMatrixTable`: 추가·삭제·순서 이동, 위험도 자동 계산, PPE, 담당자·기한), 금지 사항 목록(`SopProhibitedList`), 검토자/승인자 선택, 저장, "검토 요청"/"다시 검토 요청", 초안 삭제, 개정 시작(정기/수시, `SopDocumentModals`), 개정 이력(`RevisionHistoryModal`), 결재 단계 표시(`DocumentApprovalStepper`), 정기 평가 주기 안내 |
| `/workspace/sop-risk/inbox` | `RiskApprovalInboxView` + `ApprovalActionModal` | 내가 처리할 대기 결재 목록, 문서 확인 후 승인(서명 필수)/반려(사유 필수) |

## 7. 사용 흐름

**작성자**: 새 문서(부서·공정명) → 문서번호 자동 부여 → 단계별 작업·위험요인·위험도·안전조치·PPE 입력 → 잔여 위험이 기준(15) 미만인지 확인 → 검토자·최종 승인자 선택 → 검토 요청.

**검토자**: 내 결재에서 문서 확인 → 서명 후 승인(승인자 단계로 이동) 또는 반려(사유 입력 → 초안으로 복귀, 반려 이력이 본문에 쌓임).

**승인자**: 서명 후 최종 승인 → 개정본 스냅샷 저장, 해당 부서 작업자 재서약 대기 행 생성, 현장 배포본이 승인본으로 갱신.

**개정**: 승인본에서 "정기 개정"/"수시 개정" → 사유 입력 → 새 초안 → 위와 같은 결재. 정기 개정은 권장 주기(12개월) 안내 문구로 유도한다.

## 8. 비즈니스 규칙

1. 문서번호는 `SOP-<부서코드>-<3자리 일련번호>`이며 조직 내 UNIQUE다. 부서코드는 부서에서 파생(`deriveDepartmentCode`, 중복 시 `allocateUniqueDepartmentCodes`).
2. 검토 요청 전 검증(`validateDraftForSubmit`): 작업 단계 1개 이상, 각 단계의 작업 내용·유해요인·안전조치 필수, PPE 필수(설정이 true일 때), **잔여 위험 점수가 중대 기준(기본 15) 이상이면 요청 불가**, 검토자·승인자 모두 선택, 두 사람은 달라야 함.
3. 위험도 점수 = 빈도×강도(각 1~5로 클램프). 15 이상 critical, 10 이상 high, 5 이상 medium.
4. 초안(`DRAFT`)만 클라이언트가 수정·삭제할 수 있다. RLS UPDATE는 `status='DRAFT'`일 때만 허용되고, 상태 전이는 SECURITY DEFINER RPC만 수행한다(041).
5. 승인·반려는 결재선의 지정 담당자 본인만, 대기(`WAIT`) 상태일 때만 가능하다. 승인과 반려 모두 서명/사유가 필요하다(`signature required`, `reject reason required`).
6. 최종 승인 시 결재선 정보를 포함한 불변 개정본이 저장되고(`risk_assessment_revisions`), 버전 충돌이 나면 실패한다.
7. 개정은 `APPROVED`/`LOCKED` 문서에서만 시작할 수 있고, 유형은 `INITIAL/PERIODIC/OCCASIONAL`, 사유는 필수(비-INITIAL은 4자 이상, 클라이언트 검증).
8. 승인 후 해당 부서(부서 미지정이면 조직 전체)의 활성 구성원에게 재서약 대기 행이 생성된다(`required_version = current_version`).
9. 승인본은 읽기 전용이며, 개정 초안이 있어도 현장 배포본은 직전 승인본이다.
10. 이 앱의 결재는 전자결재와 별도의 대기함에서 처리한다(화면 안내 문구).

## 9. 알려진 빈틈 및 버그

| # | 구분 | 우선순위 | 내용 |
|---|---|---|---|
| 1 | 코드에서 확인 | P1 | 재서약 대기 행이 생성되지만 이를 보여주고 서명을 받는 화면이 없다(`complete_risk_assessment_repledge` 호출 UI 없음). 법적 근거가 될 수 있는 TBM 재서약이 수집되지 않는다 |
| 2 | 코드에서 확인 | P1 | 앱이 런처에서 숨겨져 있고 배정 UI에서도 제외돼 직원이 URL을 알아야 쓸 수 있다. 결재 대기 알림도 없어 지정 결재자가 내 결재 탭을 열어야 알 수 있다 |
| 3 | 코드에서 확인 | P1 | 활성 멤버 누구나 `can_manage_risk_assessments`(048)이므로 다른 팀 초안도 수정·삭제할 수 있다(RLS: `can_manage OR 작성자 OR 부서 구성원`). 결재선 지정자 외 제한이 초안 단계에는 없다 |
| 4 | 코드에서 확인 | P2 | 문서번호 일련번호를 클라이언트가 로드한 목록으로 계산(`getNextSequenceNumber`)한다. 동시에 두 명이 같은 부서에서 만들면 UNIQUE 위반이 나고, 오류 문구("같은 문서번호가 이미 있습니다")만 안내된다. 서버 채번이 아니다 |
| 5 | 코드에서 확인 | P2 | `LOCKED` 상태는 정의만 있고 전이가 없다. 정기 평가 주기 경과를 자동 감지해 잠그거나 알리는 로직도 없다(안내 문구만) |
| 6 | 코드에서 확인 | P2 | `occasional_review_required`와 `shouldShowOccasionalReviewBadge`(아차사고 연계)는 엔진에 있으나 아차사고 앱(`/workspace` 내 라우트 없음)과 연결되지 않는다 |
| 7 | 코드에서 확인 | P2 | 서명 이미지(`signature_data`)를 텍스트 컬럼에 저장한다. 위변조 방지·검증 수단은 없다 — **[불확실]** 저장 형식(data URL 추정) |
| 8 | 코드에서 확인 | P2 | `PRESET_DEPARTMENTS`가 정비보전팀·생산1팀 등 하드코딩된 예시 부서를 포함한다(실제 부서 트리와 별개) |

## 10. 미결 사항 (오너 확인 필요)

1. 이 앱을 직원에게 공개(런처 노출)할 시점은? 노출 시 작성 권한을 안전관리자 등 일부로 제한할 것인가(현재 `safety:manage` 키는 미사용)?
2. 재서약(TBM) 수집 화면이 필요한가? 필요하면 작업자(현장 직원) 로그인 방식은?
3. 결재를 전자결재(approval_workflow)와 통합할 것인가, 이 앱 안의 3단계 결재를 유지할 것인가?
4. 아차사고 신고와 수시 개정을 연결할 것인가? 시설 사고 앱(`facility_incident_report`)은 앱으로 게시하지 않았다.
5. 문서 잠금(`LOCKED`)과 정기 평가 주기 알림을 어떻게 운영할 것인가?
