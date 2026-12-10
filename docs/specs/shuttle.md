# 통근 셔틀 (`shuttle`) 기능명세서

> 작성일: 2026-12-10 · 기준 커밋: `2d6c5e5` (main) · 근거: 현행 코드. 확인하지 못한 부분은 **[불확실]** 로 표시한다.

## 1. 목적과 범위

- 사내 통근 셔틀의 **노선·정류장·시간표를 관리**하고, 임직원이 본인의 **고정 탑승(승·하차 정류장)을 등록**하며, 담당자가 정류장별 승하차 인원 명부를 **기사에게 전달**할 수 있게 하는 앱이다.
- 앱 메타: id `shuttle`, capability `shuttle_dispatch`, 진입 `/workspace/shuttle/my`. **`hiddenFromLauncher: true`("당분간 런처 비표시")** → 현재 `canAccessCompanyApp('shuttle')`는 모든 역할에 false, 서버 `can_access_company_app`도 false라 **진입할 수 없다**.
- 범위: 노선·정류장 CRUD(시간표형 입력), 본인 탑승 등록(노선별), 탑승 명부(정류장별 승차/하차/차내 잔여 집계), 인쇄.
- 범위 밖: 실시간 위치, 일자별 탑승 체크, 결제·정산, 알림, 결석·임시 불탑승 신고.

## 2. 용어

| 용어 | 뜻 |
|---|---|
| 노선(route) | 이름(회사/노선명), 방향(`TO_WORK` 출근/`FROM_WORK` 퇴근), 출발 시각, 정원, 기사·연락처·차량번호, 퇴근 안내 |
| 정류장(stop) | 노선 내 순번, 이름, 승차/하차 시각, 승차·하차 가능 여부, 비고 |
| 탑승 등록(registration) | 멤버 × 노선 1행. 승차/하차 정류장, 활성 여부 |
| 퇴근은 역순 | 퇴근 노선이 정류장을 역순으로 운행함을 표시(`return_is_reverse`) |
| 명부 | 노선별로 정류장마다 승차·하차 인원과 차내 잔여 인원을 집계한 표 |

## 3. 역할과 권한

| 역할 | 권한 키 / 조건 | 할 수 있는 일 |
|---|---|---|
| 앱 이용자 | 조직 멤버 (현재는 앱이 숨김이라 진입 불가) | 노선 조회, 본인 탑승 등록·변경·해지 |
| 셔틀 담당 | `shuttle:manage`(클라이언트는 `shuttle:routes:manage`, `shuttle:dispatch:operate`도 인정) | 노선·정류장 관리, 탑승 명부, 타인 등록 수정(RLS) |
| 관리자 역할 | admin (059 오너 결정: 관리자 = admin 만, owner·director 는 직급·기능 권한으로만) | 담당과 동일(클라이언트 `canManageShuttle`) |

- 클라이언트 판정: `canManageShuttle`(`domain/shuttleRosterEngine.ts`), 화면 게이트 `ShuttleManageGate`/`useShuttleManageAccess`(`ShuttleAccessGate.tsx`). 서버: `core.can_manage_shuttle(org)`(migration 027: `owner/admin` → 059부터 `admin` 만, `app.is_org_admin_or_owner`, 직급 `shuttle:manage`, 멤버 `feature_permissions['shuttle:manage']`).
- 담당 키 `shuttle:manage` 보유 시 앱 진입도 허용(`COMPANY_APP_LEGACY_MANAGER_FEATURE_KEYS`)하나 앱 숨김 상태가 우선한다.

## 4. 데이터 모델 요약

| 테이블 | 핵심 컬럼 | 마이그레이션 |
|---|---|---|
| `core.shuttle_routes` | `tenant_id`, `name`, `direction`(CHECK), `departure_time`, `capacity`(>0, 기본 45), `is_active`, `driver_name`, `driver_phone`, `vehicle_number`, `return_is_reverse`, `weekday_return_time`, `friday_return_time` | 003, 012 |
| `core.shuttle_stops` | `route_id`, `stop_order`(노선 내 UNIQUE), `stop_name`(≤200), `pickup_time`, `dropoff_time`, `is_pickup`, `is_dropoff`, `remark` | 003, 012 |
| `core.shuttle_registrations` | `tenant_id`, `member_id`, `route_id`, `pickup_stop_id`, `dropoff_stop_id`, `is_active`; UNIQUE(조직, 멤버, 노선) | 003, 018, 027(RLS) |

- RLS: `shuttle_registrations`는 SELECT = 조직 멤버 전체, INSERT/UPDATE/DELETE = **본인 행(`is_own_org_member_row`) 또는 `can_manage_shuttle`**(027). `shuttle_routes`·`shuttle_stops`에는 전용 정책이 없고 004의 일괄 정책(조직 멤버면 `FOR ALL`)이 적용된다.
- 마이그레이션: 003(테이블), 004(기본 RLS), 012(시간표형 컬럼), 018(복수 노선 등록), 027(등록 RLS), 049/053(앱 접근).
- 코드: `src/capabilities/shuttle_dispatch/` (`domain/shuttleRosterEngine.ts`, `ui/ShuttleRoutesPage.tsx`, `ui/ShuttleRegisterView.tsx`, `ui/ShuttleRosterPage.tsx`).

## 5. 상태 전이

노선·등록 모두 `is_active` 토글뿐이며 별도 상태 머신은 없다. (등록: 이용 안 함 ↔ 이용, 노선: 활성 ↔ 비활성.)

## 6. 화면별 기능

셸: `WorkspaceShuttlePage.tsx`(탭 "내 탑승", 담당자에게만 "탑승 명부"·"노선·정류장").

| 경로 | 컴포넌트 | 기능 |
|---|---|---|
| `/workspace/shuttle/my` | `ShuttleRegisterView` (+ `ShuttleRegisterFormCard`, `ShuttleRegisterMyList`, `ShuttleRegisterDriverContacts`) | 노선 선택 → 승·하차 정류장 선택 → "이용" 토글 저장(노선별 upsert), 내 등록 목록, 노선 기사 연락처(전화 링크). 정원 마감 시 저장 거부 |
| `/workspace/shuttle/routes` | `ShuttleRoutesPage` (+ `ShuttleRouteScheduleModal`) | 노선 목록, 새 노선(노선·회사명, 차량번호, 기사·연락처, 방향, 정원, 정류장 시간표, 퇴근 안내·역순), 정류장 편집, 노선 삭제 확인 |
| `/workspace/shuttle/roster` | `ShuttleRosterPage` | "기사 전달용 셔틀 명부": 노선 선택 후 정류장별 승차시각·하차시각·승차/하차 인원·차내 잔여·승하차 위치 안내, 인쇄(`shuttlePrint.css`) |

## 7. 사용 흐름

**담당자**: 노선·정류장 → 새 노선(시간표 행 입력: 시간·정류장명·비고) → 정원·기사 정보 입력 → 저장 → 탑승 명부에서 인원 집계 확인 → 인쇄해 기사에게 전달.

**직원**: 내 탑승 → 이용할 노선 선택 → 승차/하차 정류장 선택 → "이용" 켜고 저장. 출근·퇴근 등 여러 노선을 각각 등록할 수 있다. 해지는 "이용" 해제 후 저장.

## 8. 비즈니스 규칙

1. 노선명은 필수, 출발 시각은 `HH:MM`, 정원은 1 이상의 정수, 방향은 `TO_WORK`/`FROM_WORK`(`validateRouteForm`).
2. 기사 연락처는 숫자·`+`·`-`·공백·괄호만 허용하고, 전화 링크는 숫자 8자리 이상일 때만 만든다.
3. 정류장은 2곳 이상, 순번은 1부터 연속이며 중복 불가, 정류장명 필수. 승차 시각·하차 시각은 이전 정류장보다 빠를 수 없고, 같은 정류장에서 하차가 승차보다 빠를 수 없다(`validateStopsSequence`).
4. 시간표 행 입력은 마지막 행을 하차 전용, 나머지를 승차 전용으로 변환한다(`scheduleRowsToStopDrafts`).
5. 한 멤버는 노선당 1건만 등록할 수 있고(UNIQUE), 노선이 달라지면 복수 등록할 수 있다. 다른 노선 등록은 건드리지 않는다.
6. 이용 등록 시 승·하차 정류장이 모두 필요하다. 해지하면 정류장 지정이 비워진다(`pickup_stop_id`/`dropoff_stop_id` = NULL).
7. 정원 검사(`canActivateShuttleRegistration`): 이미 그 노선에 활성 등록이 있으면 통과, 아니면 활성 인원 < 정원일 때만 신규 활성화.
8. 명부 집계는 활성 등록만 계산하며 정류장 순서대로 승차 인원 − 하차 인원을 누적해 "차내 잔여"를 구한다(`aggregateStopHeadcounts`).

## 9. 알려진 빈틈 및 버그

| # | 구분 | 우선순위 | 내용 |
|---|---|---|---|
| 1 | 코드에서 확인 | P1 | `hiddenFromLauncher`로 현재 모든 사용자 진입이 막혀 있다. 재활성화 전에 아래 항목 정리가 필요하다 |
| 2 | 코드에서 확인 | P1 | `shuttle_routes`·`shuttle_stops`에 전용 RLS가 없어 004의 일괄 정책이 적용된다. **조직 멤버 누구나 노선·정류장을 생성·수정·삭제할 수 있다**(담당자 판정은 화면에서만 적용). 노선 삭제 시 등록의 `route_id`가 NULL이 된다 |
| 3 | 코드에서 확인 | P1 | 정원 검사가 클라이언트(조회한 활성 인원 수)에서만 이뤄지고 DB 제약·RPC가 없다. 동시 신청 시 정원을 초과할 수 있다 |
| 4 | 코드에서 확인 | P2 | 탑승 등록·기사 연락처가 조직 멤버 전체에게 SELECT 가능하다(타인의 등록 정류장 노출). 명부 열람이 담당자 전용이라는 화면 정책과 DB가 다르다 |
| 5 | 코드에서 확인 | P2 | 노선 편집 모달의 플레이스홀더에 실제 인명·전화번호·회사명으로 보이는 예시가 하드코딩돼 있다(`ShuttleRouteScheduleModal.tsx`). 개인정보 노출 여부 확인 필요 |
| 6 | 코드에서 확인 | P2 | 노선 비활성(`is_active=false`) 시 기존 등록 처리 규칙이 없다. 노선 삭제 시 `route_id`가 NULL이 된 고아 등록이 남는다 |
| 7 | 코드에서 확인 | P2 | `weekday_return_time`/`friday_return_time`은 저장되지만 명부·내 탑승 화면에서 쓰이는지 불명확하다 — **[불확실]** |
| 8 | 코드에서 확인 | P2 | 방향이 다른 두 노선(출근/퇴근)의 연동 개념이 없어 사용자가 각각 등록해야 하고, 퇴근 역순은 표시용 플래그일 뿐 시간 자동 계산이 없다 |

## 10. 미결 사항 (오너 확인 필요)

1. 통근 셔틀 앱을 다시 공개할 시점과 대상(전 직원 / 특정 사업장)은?
2. 노선·정류장 관리자를 누구로 제한할 것인가(`shuttle:manage` 담당 지정)? 현재 DB는 모두 열려 있다.
3. 탑승 인원을 일자 단위로 체크(불탑승·임시 탑승)해야 하는가, 고정 등록만으로 충분한가?
4. 기사에게 명부를 인쇄물로 전달하는 방식을 유지할 것인가, 링크·알림으로 전달할 것인가?
5. 정원을 서버에서 강제할 필요가 있는가(대기자 처리 포함)?
