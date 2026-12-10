# 공용 자원 (`resources`) 기능명세서

> 작성일: 2026-12-10 · 기준 커밋: `2d6c5e5` (main) · 근거: 현행 코드. 확인하지 못한 부분은 **[불확실]** 로 표시한다.

## 1. 목적과 범위

- 법인 차량, 회의실, 건강관리실, 디스플레이 등 **공용 자원을 등록하고 직원이 예약**하는 앱이다. 승인이 필요한 자원은 전자결재 결재선을 거쳐 예약이 확정된다.
- 앱 메타: id `resources`, capabilities `booking`·`seat_room`(하나라도 켜져 있으면 표시), 진입 `/workspace/resources`. **`hiddenFromLauncher: true`("추후 개발 예정")** 이므로 현재 `canAccessCompanyApp('resources')`는 모든 역할(전권 포함)에게 false를 반환하고, 서버 `can_access_company_app`도 false다 → **현재 사용자가 진입할 수 없다**. 이 명세서는 코드에 구현된 동작을 기록한다.
- 범위: 자원 종류(`resource_types`)·인스턴스(`bookable_resources`) 관리, 차량/건강관리실 예약(달력·타임테이블), 승인함, 예약 취소.
- 범위 밖: 정기 예약, 대기열(웨이트리스트 코드는 `booking` capability에 있으나 이 앱 화면에 연결되지 않음 — **[불확실]**), 차량 운행일지 화면(`equipmentLogbookEngine`은 순수 도메인만 존재).

## 2. 용어

| 용어 | 뜻 |
|---|---|
| 자원 종류(resource_type) | 예약 대상 분류. `category` EQUIPMENT/SPACE, `kind_slug`, `requires_approval`, `spec_schema.booking_category` |
| 인스턴스(bookable_resource) | 실제 예약 대상(법인차 1대, 회의실 A). `kind`, `name`, `capacity`, `open_time`/`close_time`, `metadata` |
| 예약(room_reservation) | 자원 점유 기간. 상태 `pending/approved/cancelled/rejected/completed` |
| 자원 카테고리 | `vehicle`, `meeting_room`, `health_room`, `display`, `other`(`metadata.category`) |
| 승인 필요 | `metadata.require_approval = true` → 예약이 `pending`으로 생성되고 결재선이 만들어짐 |

## 3. 역할과 권한

| 역할 | 권한 키 / 조건 | 할 수 있는 일 |
|---|---|---|
| 앱 이용자 | 조직 멤버 (현재는 앱이 숨김이라 진입 불가) | 예약 달력 조회, 예약 신청, 본인 예약 취소 |
| 자원 담당 | `resources:manage`(`resources_manage`) — 직급 또는 멤버 `feature_permissions`. 서버는 `owner/admin`도 허용 | 자원 종류·인스턴스 등록·수정·비활성, 예약 승인/반려 |
| 지정 승인자 | 자원 `metadata.approver_type`(`staff`/`role`)·`approver_id` | 클라이언트 `canUserApproveReservation`에서 승인 권한으로 인정 |

- 서버 판정: `core.can_manage_resources(org)` (migration 033). 클라이언트 판정: `canManageResourceCatalog`(`src/domain/permissions.ts`)와 `WorkspaceResourcesPage`의 `useCanManageResources`.
- 앱 접근: `COMPANY_APP_LEGACY_MANAGER_FEATURE_KEYS.resources = 'resources:manage'`(담당 키가 있으면 진입 허용 규칙이나, 숨김 앱이라 적용되지 않음).

## 4. 데이터 모델 요약

| 테이블 | 핵심 컬럼 | 마이그레이션 |
|---|---|---|
| `core.resource_types` | `name`, `category`, `kind_slug`, `requires_approval`, `spec_schema`, `department_id` | 003, 033(RLS) |
| `core.bookable_resources` | `kind`(소문자 식별자 CHECK), `name`, `capacity`, `open_time`/`close_time`, `is_active`, `metadata` jsonb, UNIQUE(조직, kind, name) | 003 |
| `core.room_reservations` | `room_id`→bookable_resources, `customer_id`(NULL 허용으로 변경), `requested_by`, `starts_at`/`ends_at`(같은 날, KST), `status`, `reviewed_by/at`, `memo`, `time_slot` | 003 |

- 중복 방지: `no_double_booking` EXCLUDE 제약(같은 `room_id`에서 `time_slot` 겹침 금지, `pending`/`approved` 대상).
- RPC(033): `list_org_bookable_resources`, `upsert_bookable_resource`, `set_bookable_resource_active`, `upsert_practice_room`(레거시), `list_org_room_reservations`, `request_room_reservation`(고객용 레거시), `request_member_room_reservation`(직원용), `create_staff_room_reservation`, `cancel_my_room_reservation`, `review_room_reservation`.
- 마이그레이션: 003, 033. 코드: `src/capabilities/resources/`. `src/core/resources/`에 같은 이름의 서비스 복제본이 있다.

## 5. 상태 전이

```mermaid
stateDiagram-v2
    [*] --> approved: 예약 (승인 불필요 자원)
    [*] --> pending: 예약 (승인 필요 자원) + 전자결재 요청 생성
    pending --> approved: 승인 (승인함 또는 전자결재 연동)
    pending --> rejected: 반려
    pending --> cancelled: 본인 취소
    approved --> cancelled: 본인 취소
    approved --> completed: [불확실] 코드 내 전이 경로 없음
```

- 클라이언트 판정(`resourceReservationTransitions.ts`)은 `pending`만 검토 가능하도록 정의하지만, 서버 RPC `review_room_reservation`은 현재 상태를 확인하지 않는다(9장).

## 6. 화면별 기능

셸: `WorkspaceResourcesPage.tsx`(`ResourcesAppShell`: "예약·현황", 담당자에게만 "자원 종류"·"인스턴스").

| 경로 | 화면 | 기능 |
|---|---|---|
| `/workspace/resources` | 예약·현황 | 예약 유형 카드 선택("차량 예약", "건강관리실 예약") → `UniversalResourceCalendarView`(월 달력 + "주간 타임테이블 뷰", 예약 상세) → `ResourceReservationRequestModal`(날짜·시작/종료 시간·사용 목적·동승자·요청사항, 승인 필요 자원은 검토자·최종 승인자 선택) |
| `/workspace/resources/catalog` | 자원 종류 | 종류 목록, 명칭·예약 카테고리·승인 필요 여부로 종류 추가(담당자만). 부서 범위(`filterRowsByMemberDepartmentScope`) 적용 |
| `/workspace/resources/instances` | 인스턴스 | 종류별 실물 등록·수정(`ResourceMasterSettingsModal`: 차량 번호·유종·주유카드, 회의실 장비, 보건실 슬롯 등 메타데이터), 활성/비활성 |
| (컴포넌트) | `ResourceApprovalInboxView`, `SharedVehicleCatalogView` | 승인 대기 목록과 승인/반려(사유), 공용차량 카탈로그. 현재 페이지에서 `hideApprovalInbox`로 숨기고 있어 노출 여부 **[불확실]** |

## 7. 사용 흐름

**직원**: 예약·현황 → "차량 예약" → 달력에서 날짜 선택 → 신청서 작성(승인 필요 자원이면 검토자·승인자 지정) → 즉시 확정(승인 불필요) 또는 승인 대기 → 필요 시 본인 취소.

**자원 담당**: 자원 종류 추가 → 인스턴스(차량·회의실) 등록 → 승인 필요 자원은 승인함에서 승인/반려.

**전자결재 연동**: 승인 필요 예약은 예약(`pending`)과 함께 `entity_type='resource_reservation'` 결재 건이 만들어지고, 결재가 끝나면 `syncApprovalLinkedEntity`가 `review_room_reservation`을 호출해 예약 상태를 맞춘다.

## 8. 비즈니스 규칙

1. 예약 시간은 종료가 시작보다 뒤여야 하고, 같은 날(KST) 안에 있어야 한다(DB CHECK).
2. 같은 자원의 `pending`/`approved` 예약은 시간이 겹칠 수 없다(EXCLUDE 제약 + 클라이언트 사전 검증 `resourceRangesOverlap`).
3. 직원 예약(`request_member_room_reservation`)은 자원 `metadata.require_approval`이 true면 `pending`, 아니면 `approved`로 생성한다. 비활성 자원은 예약할 수 없다.
4. 승인 필요 예약은 서로 다른 검토자·최종 승인자를 지정해야 전자결재 건이 생성된다(`reviewerId !== approverId`).
5. 예약 승인/반려(`review_room_reservation`)는 `can_manage_resources` 보유자만 호출할 수 있고, `reviewed_by/at`을 기록한다.
6. 본인 예약 취소(`cancel_my_room_reservation`)는 요청자 본인(또는 관리자)만 가능하며 상태를 `cancelled`로 바꾼다.
7. 자원 `kind`는 `^[a-z][a-z0-9_]*$` 형식(2~40자)이고 조직 내 `kind+name`이 유일하다.
8. 자원 등록 화면은 담당 권한이 있어야 노출되며, 종류·인스턴스 목록은 사용자의 부서 범위로 필터링된다.

## 9. 알려진 빈틈 및 버그

| # | 구분 | 우선순위 | 내용 |
|---|---|---|---|
| 1 | 코드에서 확인 | P1 | `hiddenFromLauncher`로 전원(전권 포함) 진입이 막혀 있어 구현된 기능을 쓸 수 없다. 재활성화 전 아래 항목 정리가 필요하다 |
| 2 | 코드에서 확인 | P1 | `room_reservations` RLS UPDATE가 "요청자 본인 또는 담당자"에게 모든 컬럼 수정을 허용한다. 요청자가 PostgREST로 `status`를 `approved`로 직접 바꿔 승인 절차를 우회할 수 있다. INSERT 정책도 `status`를 제한하지 않아 직접 `approved`로 삽입할 수 있다 |
| 3 | 코드에서 확인 | P1 | `review_room_reservation`이 현재 상태를 검사하지 않는다. 이미 `approved`/`cancelled`인 예약도 반려·재승인할 수 있다(클라이언트 `evaluateResourceReservationReview`는 `pending`만 허용). 취소된 예약을 승인으로 되살릴 수도 있다 |
| 4 | 코드에서 확인 | P1 | 전자결재가 최종 승인되면 클라이언트가 `review_room_reservation`을 호출하는데, 이 RPC는 `can_manage_resources`를 요구한다. 최종 승인자가 자원 담당이 아니면 `forbidden`이 나 결재는 승인인데 예약은 `pending`으로 남을 수 있다 — **[불확실]** (동기화 실패 처리 방식 미확인) |
| 5 | 코드에서 확인 | P1 | 담당자 판정이 클라이언트마다 다르다. `WorkspaceResourcesPage.useCanManageResources`는 `role==='owner'`만 owner로 보고 그 외는 `staff`로 취급하며 `feature_permissions`(멤버 단위 `resources:manage`)를 읽지 않는다. 반면 서버는 `owner/admin`과 멤버 `feature_permissions`를 허용한다. 담당 키를 멤버에게 배정해도 "자원 종류/인스턴스" 탭이 보이지 않는다 |
| 6 | 코드에서 확인 | P2 | `room_reservations` SELECT가 조직 멤버 전원에게 열려 있어 다른 직원의 예약 메모(목적·동승자 등)가 모두 보인다 |
| 7 | 코드에서 확인 | P2 | 예약은 하루 안으로만 가능(CHECK `same_day`)해 숙박 출장 차량 등 며칠 사용 예약을 만들 수 없다 |
| 8 | 코드에서 확인 | P2 | `completed` 상태로 바꾸는 코드 경로가 없다. 운행일지(`equipmentLogbookEngine`)·반납 주행거리 기록 UI도 없다 |
| 9 | 코드에서 확인 | P2 | `src/core/resources/`와 `src/capabilities/resources/`에 서비스·capability 코드가 중복돼 있어 한쪽만 고치면 어긋난다 |
| 10 | 코드에서 확인 | P2 | 레거시 연습실·고객 예약 경로(`upsert_practice_room`, `request_room_reservation`, 학원 `customer_id` 개념)가 남아 있다 |

## 10. 미결 사항 (오너 확인 필요)

1. 공용 자원 앱을 언제 공개하는가? 공개 범위(전 직원)와 담당자(총무)는 누구인가?
2. 예약 대상은 차량·건강관리실만인가, 회의실·장비도 포함하는가(현재 UI 진입 카드는 2종)?
3. 승인 필요 자원의 승인은 이 앱의 승인함과 전자결재 중 어느 쪽을 기준으로 할 것인가?
4. 다일(복수 일자) 예약과 반복 예약을 지원할 것인가?
5. 차량 운행일지·주유·반납 점검을 이 앱에서 관리할 것인가?
