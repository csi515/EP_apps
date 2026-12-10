# 사무용품 취합 (`office_supply`) 기능명세서

> 작성일: 2026-12-10 · 기준 커밋: `2d6c5e5` (main) · 근거: 현행 코드. 확인하지 못한 부분은 **[불확실]** 로 표시한다.

## 1. 목적과 범위

- 매월 사무용품 신청을 **캠페인(월 단위, 마감일 포함)** 으로 받아 직원별 신청 라인을 모으고, 총무 담당자가 **부서별·품목별로 취합**하는 앱이다.
- 앱 메타: id `office_supply`, capability `office_supply_request`, 진입 `/workspace/office-supply`. **`hiddenFromLauncher: true`("추후 개발 예정")** → 현재 모든 역할에서 진입이 막혀 있다(클라이언트·서버).
- 범위: 품목 카탈로그 관리, 월별 캠페인 열기·마감일 변경·마감·재오픈, 직원 신청(품목×수량), 부서별/품목별 취합, 취합 CSV 복사.
- 범위 밖: 구매 요청·발주(안전재고 앱 `supply_restock`과 별개), 재고 불출(앱 설명에는 있으나 화면 없음 — 9장), 결재.

## 2. 용어

| 용어 | 뜻 |
|---|---|
| 카탈로그 품목 | 품명, 단위, 추정 단가, 활성 여부, 정렬 순서 |
| 캠페인 | 대상 월(`YYYY-MM`) 1건. 신청 마감일시, 상태 `open`/`closed`, 안내 메모 |
| 신청 라인 | (캠페인, 멤버, 품목) 1행. 수량 > 0. 신청 시점의 멤버 주 소속 부서가 기록됨 |
| 취합 | 캠페인 내 라인을 부서별·품목별로 합산(수량, 추정 금액) |

## 3. 역할과 권한

| 역할 | 권한 키 / 조건 | 할 수 있는 일 |
|---|---|---|
| 앱 이용자 | 조직 멤버 (현재는 앱 숨김으로 진입 불가) | 열린 캠페인에 본인 신청 입력·수정 |
| 사무용품 담당 | `office_supply_request:manage` (직급 또는 멤버 `feature_permissions`) | 카탈로그 관리, 캠페인 열기·마감·재오픈, 전체 취합 조회 |
| 관리자 역할 | admin (059 오너 결정: 관리자 = admin 만, owner·director 는 직급·기능 권한으로만) | 담당과 동일(클라이언트 `canManageOfficeSupplyRequest`) |

- 서버: `core.can_manage_office_supply_request(org)`(migration 020: `owner/admin` → 059부터 `admin` 만, `app.is_org_admin_or_owner`, 직급·멤버 키). 클라이언트 게이트: `OfficeSupplyAccessGate.tsx`.
- 신청 라인 RLS(027): 본인 행 또는 담당자만 조회·쓰기.

## 4. 데이터 모델 요약

| 테이블 | 핵심 컬럼 | 마이그레이션 |
|---|---|---|
| `core.office_supply_catalog_items` | `name`, `unit`(기본 `개`), `estimated_unit_price`(≥0), `is_active`, `sort_order` | 003 |
| `core.office_supply_campaigns` | `year_month`(형식 CHECK), `deadline_at`, `status`(open/closed), `closed_at`, `note`, UNIQUE(조직, 월) | 003 |
| `core.office_supply_request_lines` | `campaign_id`, `member_id`, `department_id`, `catalog_item_id`, `quantity`(>0), UNIQUE(캠페인, 멤버, 품목) | 003, 027 |

- RPC(020): `upsert_office_supply_campaign`, `close_office_supply_campaign`, `reopen_office_supply_campaign`, `upsert_office_supply_request_lines`, `list_office_supply_dept_aggregate`, `office_supply_campaign_is_writable`, `resolve_member_primary_department`.
- 설정(`setupSchema.ts`/`officeSupplyRequestSettings.ts`): `monthlyCutoffDay`(기본 25, 1~28), `maxMonthlyBudgetPerUser`(기본 없음).
- 마이그레이션: 003, 020, 027, 049/053. 코드: `src/capabilities/office_supply_request/`.

## 5. 상태 전이

```mermaid
stateDiagram-v2
    [*] --> open: 캠페인 열기 (마감일시 필수)
    open --> closed: 담당자 마감
    closed --> open: 담당자 재오픈
    open --> open: 마감일 변경
```

- 신청 가능 조건: `status='open'` **그리고** 현재 시각 < `deadline_at`. 마감일이 지나면 상태가 `open`이어도 신청이 잠긴다(`isCampaignWritable`, RPC `campaign not writable`). 잠금 사유 문구: "관리자가 마감했습니다." / "신청 마감일이 지났습니다."

## 6. 화면별 기능

셸: `WorkspaceOfficeSupplyPage.tsx`.

| 경로 | 컴포넌트 | 기능 |
|---|---|---|
| `/workspace/office-supply` | `OfficeSupplyMyView` | 대상 월 이동(`shiftYearMonth`), 캠페인 상태·마감 안내, 품목별 수량 입력, 추정 합계, 저장(캠페인이 쓰기 가능할 때만) |
| `/workspace/office-supply/manage` | `OfficeSupplyManagePage` | "캠페인 열기 / 마감일 변경"(대상 월·마감일시·안내 메모), 캠페인 목록과 마감/재오픈, "부서별 취합"·"품목 합계" 표, 취합 "CSV 복사" |
| `/workspace/office-supply/catalog` | `OfficeSupplyCatalogPage` | "품목 추가"(품명·단위·추정 단가), 품목 활성/비활성 |

## 7. 사용 흐름

**담당자**: 카탈로그 정비 → 관리에서 대상 월 캠페인 열기(마감일시 지정) → 마감일이 지나거나 수동 마감 → 부서별 취합 확인 → CSV 복사해 구매 처리(앱 밖).

**직원**: 사무용품 취합 → 대상 월 선택 → 품목별 수량 입력 → 저장. 마감 전에는 수정 가능, 수량을 0으로 두면 해당 품목 라인은 삭제된다.

## 8. 비즈니스 규칙

1. 대상 월은 `YYYY-MM` 형식(01~12)이며 조직당 월 1개 캠페인만 존재한다(UNIQUE).
2. 신청 저장 RPC는 캠페인이 쓰기 가능(`open` + 마감 전)이고 활성 멤버일 때만 동작하며, 품목은 같은 조직의 활성 카탈로그 항목이어야 한다(`catalog item not available`).
3. 신청은 (캠페인, 멤버, 품목) 단위 upsert이며, 이번 요청에 없는 기존 라인은 삭제된다(전체 교체 방식).
4. 신청 시 멤버의 주 소속 부서(`department_members`의 가장 오래된 배치, 없으면 `staff.department_id`)가 라인에 저장된다. 이후 부서가 바뀌어도 기존 라인의 부서는 유지된다.
5. 수량은 0보다 커야 한다(0 이하 값은 정규화 단계에서 제거). 품목은 카탈로그에 있어야 한다(`validateRequestLines`).
6. 1인당 월 한도(`maxMonthlyBudgetPerUser`)가 설정돼 있으면 추정 단가×수량 합이 한도를 넘는 신청은 클라이언트에서 거절된다. 설정이 없으면 한도가 없다.
7. 취합은 부서별(품목별 수량·추정 금액)과 품목 합계로 계산하고, 부서가 없는 라인은 "부서 미지정"으로 묶인다. CSV는 부서별/품목합계/총계 구간을 포함한다.
8. 캠페인 열기·마감·재오픈·취합 조회는 담당 권한 보유자만 가능하다(RPC `forbidden`).

## 9. 알려진 빈틈 및 버그

| # | 구분 | 우선순위 | 내용 |
|---|---|---|---|
| 1 | 코드에서 확인 | P1 | `hiddenFromLauncher`로 현재 진입이 막혀 있다. 재활성화 전 아래 정리가 필요하다 |
| 2 | 코드에서 확인 | P1 | `office_supply_catalog_items`·`office_supply_campaigns`에 전용 RLS가 없어 004 일괄 정책(조직 멤버 `FOR ALL`)이 적용된다. 직원이 API로 카탈로그 가격·활성 상태나 캠페인 마감일·상태를 직접 바꿀 수 있다(RPC의 담당자 검사를 우회) |
| 3 | 코드에서 확인 | P1 | 1인당 월 한도 검증은 클라이언트에만 있고 `upsert_office_supply_request_lines` RPC에는 없다. 직접 호출하면 한도를 넘길 수 있다 |
| 4 | 코드에서 확인 | P2 | 설정 `monthlyCutoffDay`는 읽히지만 마감일을 자동 채우는 곳이 화면에 없는 것으로 보인다(관리자가 마감일시를 직접 입력) — **[불확실]** |
| 5 | 코드에서 확인 | P2 | 앱 설명("신청 검토 및 재고 불출")과 달리 재고 불출·검토 기능은 없고 취합·CSV 복사까지만 있다. CSV 파일 다운로드가 아니라 클립보드 복사다 |
| 6 | 코드에서 확인 | P2 | 캠페인 마감 후 신청 수정(담당자 대리 입력) 경로가 없다. 마감 전용 재오픈만 가능하다 |
| 7 | 코드에서 확인 | P2 | 단가는 "추정"이며 확정 구매가·실제 지출 반영 개념이 없다. 품목 삭제는 없고 비활성만 가능(라인이 `ON DELETE RESTRICT`로 참조) |
| 8 | 추정 | P2 | 신청자에게 마감 임박·마감 알림이 없다 |

## 10. 미결 사항 (오너 확인 필요)

1. 사무용품 앱을 공개할 시점은? 담당자(총무)는 누구인가?
2. 취합 이후 구매·불출 과정을 이 앱에서 추적할 것인가(`supply_restock` 앱과의 관계 포함)?
3. 1인·부서별 월 예산 한도를 서버에서 강제해야 하는가?
4. 마감일을 매월 `monthlyCutoffDay`로 자동 생성할 것인가?
5. 카탈로그 외 자유 입력 품목을 허용할 것인가?
