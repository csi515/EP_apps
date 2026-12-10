# 교육관리 (`training`) 기능명세서

> 작성일: 2026-12-10 · 기준 커밋: `2d6c5e5` (main) · 근거: 현행 코드. 확인하지 못한 부분은 **[불확실]** 로 표시한다.

## 1. 목적과 범위

- 사내 교육을 **게시·배정하고 이수 확인**을 받는 기능(교육 게시)과, 실제로 진행한 교육을 **실시 기록(교육일지)으로 남기고 출석·결재·증빙을 관리**하는 기능(실시 기록)을 한 앱으로 제공한다.
- 앱 메타: id `training`, capability `training_ack`, 진입 `/workspace/training`. `openToAllMembers: true`(조직 멤버 누구나 라우트·DB 관리 RPC 통과) 이면서 `hiddenFromLauncher: true`(런처 타일은 숨김). 따라서 **URL로만 진입**한다.
- 범위 밖: 교육 콘텐츠(영상·시험), 이수율 대시보드, 알림, 외부 교육기관 연동, 연 단위 교육계획.

## 2. 용어

| 용어 | 뜻 |
|---|---|
| 교육(course) | 게시용 교육 문서(제목·본문·배정). 상태 `draft/published/closed`, `revision`(개정 번호) |
| 배정(assignee) | 부서 단위 또는 개인 단위 대상. 한 행에 부서 또는 개인 중 하나만 지정 |
| 이수 확인(acknowledgment) | 배정된 멤버가 게시된 교육을 확인(클릭)한 기록. 개정 번호를 함께 저장 |
| 재이수 | 교육 개정 번호가 올라가 기존 이수가 유효하지 않게 된 상태 |
| 실시 기록(session) | 실제 진행한 교육 1건(주제·일시·강사·장소·연결 교육)과 출석·증빙 |
| 지명(nominee) | 실시 기록의 참석 대상자. 출석 행(`training_attendance`)으로 저장 |
| 참석 확인 | 지명된 본인이 직접 클릭해 참석을 확인하는 동작(서명 대체) |

## 3. 역할과 권한

이 앱에는 별도 담당 권한 키가 없다. **활성 조직 멤버 전원이 관리자**이다(`core.can_manage_training_ack` = 활성 멤버면 true, migration 048; 클라이언트 `canManageTrainingAck` = `Boolean(member.role)`).

| 역할 | 조건 | 할 수 있는 일 |
|---|---|---|
| 조직 멤버(= 관리자) | 활성 멤버 | 교육 작성·배정·게시·종료, 실시 기록 작성·수정(초안)·삭제, 지명, 출석 처리(결석·공결), 증빙 첨부, 결재 승인·반려(검토자/승인자 지정과 무관하게 가능), 이수 확인·참석 확인(본인) |
| 지명된 검토자/승인자 | `intended_reviewer_member_id` / `intended_approver_member_id` | 해당 단계 결재(관리 권한이 없어도 가능하도록 설계) |
| 지명된 참석자 | `training_attendance` 행 보유 | 본인 참석 확인 |
| 배정 대상자 | `training_assignees`에 개인 또는 소속 부서로 포함 | 게시된 교육 이수 확인 |
| 앱 이용 차단 | — | 전원 오픈 앱이라 `company_app:training`으로 차단할 수 없다 |

## 4. 데이터 모델 요약

| 테이블 | 핵심 컬럼 | 마이그레이션 |
|---|---|---|
| `core.training_courses` | `title`, `body`, `status`(CHECK), `revision`(≥1), `created_by`, `published_at` | 030 |
| `core.training_assignees` | `course_id`, `department_id` XOR `member_id` (CHECK) | 030 |
| `core.training_acknowledgments` | `course_id`, `member_id`, `course_revision`, `acked_at`, `user_agent` | 030 |
| `core.training_sessions` | `title`, `held_at`, `course_id`, `instructor_member_id/name`, `location`, `status`, `intended_reviewer/approver_member_id`, `submitted_at`, `approved_at`, `decision_comment` | 042, 043 |
| `core.training_attendance` | `session_id`, `member_id`(UNIQUE 쌍), `status`(PRESENT/ABSENT/EXCUSED), `confirmed_at`, `confirmed_by_member_id`, `confirm_user_agent` | 042, 044 |
| `core.training_session_attachments` | `kind`(PHOTO/MATERIAL), `file_name`, `mime_type`, `byte_size`(≤15 MiB), `content`(base64 텍스트) | 046 |

- RPC: `acknowledge_training_course`, `replace_training_assignees`(031); `replace_training_attendance`, `replace_training_session_nominees`(042~044); `submit_training_session`, `decide_training_session`(043); `confirm_training_session_attendance`, `set_training_attendance_outcome`(044); `add_training_session_nominees`(045); `can_manage_training_ack`(031→048), `can_mutate_training_session_draft`(043).
- 코드: `src/capabilities/training_ack/` (`trainingAckService.ts`, `trainingSessionService.ts`, `domain/trainingAckEngine.ts`).

## 5. 상태 전이

교육(course):

```mermaid
stateDiagram-v2
    [*] --> draft: 새 교육
    draft --> published: 게시 (배정 1건 이상 필요)
    published --> closed: 종료
    published --> published: 내용 수정 시 revision+1 (재이수 필요)
```

실시 기록(session):

```mermaid
stateDiagram-v2
    [*] --> DRAFT: 등록
    DRAFT --> APPROVED: 확정 요청 (검토자·승인자 모두 미지정 = 즉시 확정)
    DRAFT --> REVIEW_PENDING: 확정 요청 (검토자 지정)
    DRAFT --> APPROVAL_PENDING: 확정 요청 (승인자만 지정)
    REVIEW_PENDING --> APPROVAL_PENDING: 검토 승인 (승인자 있음)
    REVIEW_PENDING --> APPROVED: 검토 승인 (승인자 없음)
    APPROVAL_PENDING --> APPROVED: 승인
    REVIEW_PENDING --> DRAFT: 반려
    APPROVAL_PENDING --> DRAFT: 반려
```

- 초안(`DRAFT`)만 수정 가능하다(`updateTrainingSession`은 `status='DRAFT'` 조건). 확정·결재 중에는 "누락 인원 추가"(INSERT 전용)만 가능하다(`add_training_session_nominees`).
- 반려하면 초안으로 돌아가고 `decision_comment`가 남는다. 확정 이후 되돌리는 경로는 없다.

## 6. 화면별 기능

셸: `WorkspaceTrainingPage.tsx`(탭 "내 교육" / "교육 관리").

| 경로 | 컴포넌트 | 기능 |
|---|---|---|
| `/workspace/training` | `TrainingMyView` | 내게 배정된 게시 교육 목록, 이수 확인/재이수 확인 버튼(이수 시각 표시), "참석 확인 대기" 목록(지명된 실시 기록에 대한 참석 확인), "내 출석 이력" |
| `/workspace/training/manage` | `TrainingManagePage` | 모드 전환 "교육 게시"(`courses`) / "실시 기록"(`sessions`). 교육 게시: 목록·새 교육·제목/본문 편집·부서/개인 배정(`TrainingAssigneeEditor`)·임시저장·게시·종료·이수 기록 표(`TrainingAckLogTable`). 실시 기록: `TrainingSessionsPanel` — 기간/검색/강사 필터, 등록·수정(`TrainingSessionFormModal`), 지명(조직도 선택, 누락 인원 추가), 출석 결과 처리(결석/공결), 증빙 첨부(`TrainingSessionAttachmentsPanel`, 사진 최대 2장·교안), 확정 요청/승인/반려, 교육일지 출력(`TrainingSessionPrintView`, PDF 저장), 삭제 |

## 7. 사용 흐름

**교육 게시**: 멤버 A가 새 교육 작성 → 제목·내용 입력, 부서/개인 배정 → 게시 → 배정 대상자의 "내 교육"에 표시 → 대상자가 이수 확인 → 관리 화면의 이수 기록 표에 반영. 게시 후 내용을 고치면 개정 번호가 올라가 기존 이수자는 재이수 대상이 된다.

**실시 기록**: 멤버 A가 실시 기록 등록(주제·일시·강사·장소, 선택적으로 교육 연결) → 지명 → (선택) 검토자·승인자 지정 → "확정 요청" → 검토자/승인자가 승인(또는 반려해 초안으로 복귀) → 확정. 지명된 참석자는 "내 교육"의 참석 확인 대기에서 클릭해 참석을 확인한다. 결석·공결은 관리 권한자가 처리한다. 확정 후 교육일지를 출력한다.

## 8. 비즈니스 규칙

1. 교육 제목·본문은 비어 있을 수 없다. 게시하려면 배정이 1건 이상이어야 하고, 각 배정은 부서 또는 개인 중 정확히 하나여야 한다.
2. 이수 확인은 게시된 교육 + 본인에게 배정(개인 또는 소속 부서) + 아직 현재 개정 번호로 이수하지 않은 경우에만 가능하다(RPC가 `not published`/`not assigned`/`already acknowledged`로 거절).
3. 게시 상태에서 제목·본문이 바뀌면 `revision`이 1 증가하고, 이수 번호가 더 낮은 사람은 재이수가 필요하다. 배정만 바뀌는 경우는 증가하지 않는다.
4. 실시 기록은 주제 필수, 실시 일시는 유효해야 한다. 참석 대상자는 1명 이상이어야 저장된다("참석 대상자를 1명 이상 선택").
5. 검토자와 승인자는 같은 사람일 수 없다. 둘 다 없으면 제출 즉시 `APPROVED`가 된다.
6. 결재 단계 승인은 해당 단계의 지명자 또는 관리 권한자(=조직 멤버 전원)가 할 수 있다. 반려는 `DRAFT`로 되돌린다.
7. 참석 확인은 본인 지명 건만, 이미 확인하지 않았을 때만 가능하다. 결석·공결 처리는 관리 권한자만, 이미 확인된 건은 변경 불가(`already confirmed`).
8. 지명 전체 교체는 초안에서만 가능하다. 초안이 아닌 기록에는 누락 인원만 추가할 수 있다.
9. 증빙 첨부: 파일당 최대 15 MiB(DB CHECK), 사진 최대 2장, 교안은 PDF·PPTX 등. 파일은 base64 텍스트로 DB 테이블에 저장한다(오브젝트 스토리지 미사용).
10. 실시 기록은 작성자 또는 관리 권한자만 수정·삭제 UI가 노출된다(`selected.created_by === memberId`).

## 9. 알려진 빈틈 및 버그

| # | 구분 | 우선순위 | 내용 |
|---|---|---|---|
| 1 | 코드에서 확인 | P1 | 활성 멤버 누구나 교육 작성·게시·종료, 실시 기록 삭제·결재 승인·출석 처리를 할 수 있다(`can_manage_training_ack`=활성 멤버). 일반 직원이 타인의 실시 기록을 승인하거나 지명자의 결석 처리를 할 수 있어 교육일지의 신뢰성이 낮다. 화면 문구 `coursesManageOnly`("담당자만")와도 맞지 않는다 |
| 2 | 코드에서 확인 | P1 | 결재 직무 분리가 없다. 작성자 본인이 승인자로 지정되거나 관리 권한자(전원)로서 자기 기록을 승인할 수 있다(`decide_training_session`에 작성자 제외 조건 없음) |
| 3 | 코드에서 확인 | P1 | 접근 경로: 런처 타일이 숨겨져 있고 앱 이용 배정 UI에서도 제외돼 URL(`/workspace/training`)을 직접 입력해야 진입한다. 직원에게 노출되지 않는다 |
| 4 | 코드에서 확인 | P2 | 개정 번호 증가가 클라이언트의 읽기-수정-쓰기(`row.revision + 1`)라 동시 편집 시 개정이 누락될 수 있다. 서버 RPC로 원자화되지 않았다 |
| 5 | 코드에서 확인 | P2 | 증빙 파일을 DB에 base64로 저장한다. 파일이 많아지면 DB·응답 크기가 커진다(주석에도 오브젝트 스토리지 이전 예정으로 적힘) |
| 6 | 코드에서 확인 | P2 | 교육을 종료(`closed`)한 뒤 다시 게시하는 경로, 이수 기록 삭제·초기화 경로가 없다. 확정된 실시 기록의 정정·재오픈 경로도 없다 |
| 7 | 코드에서 확인 | P2 | 알림이 없다(배정, 참석 확인 대기, 결재 요청 모두 앱에 들어가 봐야 확인 가능). 이수 기한·미이수자 독촉 개념 없음 |
| 8 | 추정 | P2 | 교육 삭제 UI가 없다. 잘못 만든 draft 교육은 남는다 — **[불확실]**: RLS에는 delete 정책이 있음 |

## 10. 미결 사항 (오너 확인 필요)

1. 교육 게시·결재·출석 처리를 모든 멤버에게 열어 두는 것이 의도인가, 담당 키(예: `training_ack:manage`)를 쓰는 담당자 제한으로 바꿀 것인가? (`training_ack:manage` 키는 `ROLE_PERMISSION_KEYS`에 있으나 판정에 쓰이지 않는다.)
2. 이 앱을 런처에 다시 노출할 것인가? 노출 시 대상 직원 범위는?
3. 검토·승인 결재를 전자결재(approval)와 통합할 것인가, 이 앱 안의 간이 결재로 유지할 것인가?
4. 법정 교육(안전보건 등) 이수 기한·이수율 보고가 필요한가?
5. 증빙 파일 저장소를 별도 스토리지로 옮길 것인가?
