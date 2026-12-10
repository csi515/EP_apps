# 봉사활동 (`volunteer`) 기능명세서

> 작성일: 2026-12-10 · 기준 커밋: `2d6c5e5` (main) · 근거: 현행 코드. 확인하지 못한 부분은 **[불확실]** 로 표시한다.

## 1. 목적과 범위

- 사내 봉사활동을 게시하고 직원이 참여를 신청·취소하며, 담당자가 신청자 명단과 **현장 참석 체크인**을 관리하는 앱이다.
- 앱 메타: id `volunteer`, capability `volunteer_activity`, 진입 `/workspace/volunteer`. **`hiddenFromLauncher: true`("당분간 런처 비표시")** → 현재 모든 역할에서 진입이 막혀 있다(클라이언트·서버 모두).
- 범위: 활동 게시(제목·종류·설명·모집 인원·활동일), 참여 신청/취소, 모집 마감·취소, 신청자 명단, 체크인.
- 범위 밖: 봉사 시간 집계·인증서, 예산·비용, 외부 기관 연동, 알림.

## 2. 용어

| 용어 | 뜻 |
|---|---|
| 활동(volunteer_activity) | 모집 단위. 상태 `open`(모집 중)/`closed`(마감)/`cancelled`(취소) |
| 신청(signup) | 멤버가 활동에 참여 신청한 행. (활동, 멤버) 유일 |
| 체크인 | 담당자가 신청자의 현장 참석을 기록(`checked_in_at`) |
| 담당 | `volunteer:manage` 보유자 |

## 3. 역할과 권한

| 역할 | 권한 키 / 조건 | 할 수 있는 일 |
|---|---|---|
| 앱 이용자 | 조직 멤버 (현재는 앱 숨김으로 진입 불가) | 활동 목록 조회, 참여 신청·취소 |
| 봉사 담당 | `volunteer:manage` (직급 또는 멤버 `feature_permissions`) | 활동 게시, 상태 변경(마감·취소·재오픈), 신청자 명단, 체크인 |
| 관리자 역할 | admin (059 오너 결정: 관리자 = admin 만, owner·director 는 직급·기능 권한으로만) | 담당과 동일(클라이언트 `canManageVolunteerActivity`) |

- 서버: `core.can_manage_volunteer(org)`(migration 021: `owner/admin` → 059부터 `admin` 만, `app.is_org_admin_or_owner`, 직급·멤버 `volunteer:manage`). 클라이언트: `useVolunteerManageAccess`(`VolunteerAccessGate.tsx`), 탭 "게시·관리"는 담당자에게만 표시.

## 4. 데이터 모델 요약

| 테이블 | 핵심 컬럼 | 마이그레이션 |
|---|---|---|
| `core.volunteer_activities` | `title`(≤120, 공백 불가), `activity_type`(≤64, 기본 `general`), `description`, `capacity`(>0), `event_date`, `status`(CHECK), `created_by_member_id` | 003 |
| `core.volunteer_signups` | `activity_id`, `member_id`(UNIQUE 쌍), `checked_in_at` | 003, 021 |

- RPC: `join_volunteer_activity`(007 → 017에서 정원·상태 검증으로 교체), `cancel_volunteer_signup`(017, 인자 `p_activity_id`), `set_volunteer_signup_checkin`(021, `can_manage_volunteer` 필요).
- RLS: `volunteer_signups` SELECT = 조직 멤버 전체, INSERT/UPDATE/DELETE = 본인 행 또는 담당자(027). `volunteer_activities`에는 전용 정책이 없고 004의 일괄 정책(조직 멤버 `FOR ALL`)이 적용된다.
- 마이그레이션: 003, 007, 017, 021, 027, 049/053(앱 접근). 코드: `src/capabilities/volunteer_activity/`.

## 5. 상태 전이

```mermaid
stateDiagram-v2
    [*] --> open: 게시
    open --> closed: 정원 도달(참여 RPC 자동) 또는 담당자 마감
    closed --> open: 신청 취소로 정원 미만이 되면 자동 / 담당자 재오픈
    open --> cancelled: 담당자 취소
    closed --> cancelled: 담당자 취소
    cancelled --> cancelled: 신청 취소·참여 모두 상태 유지
```

- 자동 전환 규칙은 `deriveVolunteerStatusAfterCount`와 RPC가 동일: `cancelled`는 유지, 신청 수 ≥ 정원이면 `closed`, 아니면 `open`.

## 6. 화면별 기능

셸: `WorkspaceVolunteerPage.tsx`(탭 "참여 목록", 담당자에게만 "게시·관리").

| 경로 | 컴포넌트 | 기능 |
|---|---|---|
| `/workspace/volunteer` | `VolunteerListView` | 활동 카드 목록(종류·설명·활동일·모집 현황·남은 자리), "참여 신청"/"취소", 낙관적 상태 갱신 후 재조회 |
| `/workspace/volunteer/manage` | `VolunteerManagePage` | "새 봉사활동 게시"(제목·종류·설명·모집 인원·활동일), 활동별 상태 변경(마감/취소/재오픈), 신청자 명단과 체크인 토글, 신청자가 없을 때 안내 |

## 7. 사용 흐름

**담당자**: 게시·관리 → 새 활동 입력 → 게시 → 신청 현황 확인 → 활동 당일 체크인 → 필요 시 마감/취소.

**직원**: 참여 목록 → 활동 선택 → 참여 신청(정원 찬 활동은 신청 불가) → 일정 변경 시 신청 취소.

## 8. 비즈니스 규칙

1. 활동 제목·종류는 필수이고 모집 인원은 1 이상의 정수여야 한다(`validateVolunteerActivityDraft`). 종류를 비우면 서비스가 `general`로 저장하나 화면 검증은 비어 있으면 거절한다.
2. 참여는 상태가 `open`이고 신청 수가 정원 미만일 때만 가능하다. 서버가 활동 행을 잠그고(`FOR UPDATE`) 검사하므로 정원 초과가 없다.
3. 이미 신청한 멤버가 다시 신청하면 정원 검사 없이 성공(멱등)으로 처리한다.
4. 신청 취소는 본인 신청을 삭제하고, 취소 후 상태를 규칙 5로 재계산한다. 신청이 없으면 `signup not found`.
5. 정원에 도달하면 자동으로 `closed`, 취소된 활동은 항상 `cancelled`.
6. 체크인은 담당자만 할 수 있고 `checked_in_at`을 최초 시각으로 기록하며 해제하면 비운다(`COALESCE(checked_in_at, now())`).
7. 신청자는 멤버 단위(활성 멤버 1명)이며 한 활동에 한 번만 신청할 수 있다.

## 9. 알려진 빈틈 및 버그

| # | 구분 | 우선순위 | 내용 |
|---|---|---|---|
| 1 | 코드에서 확인 | P1 | `hiddenFromLauncher`로 현재 진입이 막혀 있다. 재활성화 전에 아래 항목을 정리해야 한다 |
| 2 | 코드에서 확인 | P1 | `volunteer_activities`에 전용 RLS가 없어 004의 일괄 정책이 적용된다. **조직 멤버 누구나 활동을 만들고 수정·삭제할 수 있다**(담당자 판정은 화면에서만). `updateVolunteerActivityStatus`·`createVolunteerActivity`는 RPC 없이 테이블에 직접 쓴다 |
| 3 | 코드에서 확인 | P2 | 담당자가 수동으로 `closed`로 마감한 활동도, 누군가 신청을 취소하면 `cancel_volunteer_signup`이 정원 미만이라는 이유로 `open`으로 되돌린다(수동 마감과 정원 마감을 구분하지 못함) |
| 4 | 코드에서 확인 | P2 | 활동일이 지난 활동의 자동 마감·정리가 없다. 정렬만 활동일 순이다 |
| 5 | 코드에서 확인 | P2 | 신청 이력(`volunteer_signups`)과 체크인 외에 봉사 시간·참여 실적 집계가 없다 |
| 6 | 코드에서 확인 | P2 | 신청자 명단은 SELECT RLS상 조직 멤버 전체에게 열려 있다(정원 표시용 의도). 화면은 목록에 수만 보여 주지만 API로는 명단 조회가 가능하다 |
| 7 | 코드에서 확인 | P2 | 활동 삭제 UI가 없고, 취소된 활동도 목록에 남는다 — **[불확실]** 목록 필터 여부 |

## 10. 미결 사항 (오너 확인 필요)

1. 봉사활동을 직원에게 공개할 시점과 담당 부서는?
2. 봉사 시간·실적을 인사 평가나 포상과 연결할 것인가?
3. 정원 초과 신청자를 대기열로 받을 것인가?
4. 참여자에게 알림(활동 임박, 취소)이 필요한가?
