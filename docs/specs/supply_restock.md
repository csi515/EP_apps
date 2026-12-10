# 소모품 안전재고 (`supply_restock`) 기능명세서

> 작성일: 2026-12-10 · 기준 커밋: `2d6c5e5` (main) · 근거: 현행 코드. 확인하지 못한 부분은 **[불확실]** 로 표시한다.

## 1. 목적과 범위

- 소모품·비품의 **안전재고 기준을 등록**해 미달 품목을 감지하고, 공급처별 **간이 발주서(PO) 텍스트**를 만들어 공유(Web Share/클립보드)하며, 구매요청서(PR)를 작성해 **전자결재로 상신**하고 공급업체 견적을 채택하는 앱이다.
- 앱 메타: id `supply_restock`, capability `supply_restock`, 진입 `/workspace/supply-restock`. **`hiddenFromLauncher: true`("추후 개발 예정")** → 현재 모든 역할에서 진입이 막혀 있다. 또한 페이지 자체가 `SupplyRestockManageGate`(담당자 전용)로 감싸여 있어 **직원용 화면이 없다**.
- 범위: 품목 등록·조회, 안전재고 미달 표시, 공급처별 발주서 조립·공유, PR 기안, PR→전자결재 상신, 견적 채택.
- 범위 밖: 재고 증감 입력(입출고), 실제 구매·입고 처리, 예산 통제 화면. `inventory`(재고) capability와 `/workspace/inventory`는 별개 플랫폼 기능이다.
- 이 capability에는 구매 파이프라인 도메인(`procurementPipelineEngine.ts`)과 화면(`ProcurementPipelineView`, `ProcurementVettingQueueView`, `PurchaseContractPackageModal`, `PurchaseOrderDocumentView`, `PurchaseRequisitionFormModal`)이 있으나 **어떤 라우트에도 연결돼 있지 않다**(`index.ts` export만 존재).

## 2. 용어

| 용어 | 뜻 |
|---|---|
| 안전재고 | 이 수량 이하로 떨어지면 발주 대상으로 보는 기준(`safety_threshold`) |
| 권장 발주 수량 | 미달 시 발주서에 넣을 수량(`optimal_order_quantity`) |
| PR(구매요청서) | 필요 물품·사유·금액을 적은 구매 요청(`purchase_requisitions`) |
| PO(발주서) | 공급처별 품목·수량·금액을 묶은 텍스트(`PO-YYYYMMDD-NNN`) |
| 견적(vendor_quote) | PR에 연결된 공급업체 견적. 채택 시 `is_selected=true` |

## 3. 역할과 권한

| 역할 | 권한 키 / 조건 | 할 수 있는 일 |
|---|---|---|
| 소모품 담당 | `supply_restock:manage` (직급 또는 멤버 `feature_permissions`) | 페이지 전체(품목 등록, PO 생성, PR 기안, 결재 상신, 견적 채택) |
| 관리자 역할 | admin (059 오너 결정: 관리자 = admin 만, owner·director 는 직급·기능 권한으로만) | 담당과 동일(클라이언트 `canManageSupplyRestock`) |
| 일반 멤버 | — | 페이지 게이트(`AccessDeniedBanner`)에서 차단 |

- 서버: `core.can_manage_supply_restock(org)`(migration 032: `owner/admin` → 059부터 `admin` 만, 직급·멤버 `supply_restock:manage`). `inventory_items`, `supply_restock_items`, `purchase_orders`에 담당자 전용 쓰기 RLS(032).
- 앱 접근: `COMPANY_APP_LEGACY_MANAGER_FEATURE_KEYS.supply_restock = 'supply_restock:manage'`(숨김 앱이라 적용되지 않음).

## 4. 데이터 모델 요약

| 테이블 | 핵심 컬럼 | 마이그레이션 |
|---|---|---|
| `core.supply_restock_items` | `item_name`, `category`, `current_quantity`, `safety_threshold`, `optimal_order_quantity`, `unit`, `unit_cost`, `vendor_name`, `vendor_contact`, `status` | 006, 032 |
| `core.purchase_orders` | `po_number`(조직 내 UNIQUE), `vendor_name`, `order_items` jsonb, `total_amount`, `status`(기본 draft), `sent_at`, `received_at` | 006, 032 |
| `core.purchase_requisitions` | (화면이 쓰는 컬럼) `pr_number`, `title`, `requester_name`, `status`, `total_estimated_amount`, `justification`, `items`, `approval_request_id` | **마이그레이션 없음** |
| `core.vendor_quotes` | (화면이 쓰는 컬럼) `is_selected` 등 | **마이그레이션 없음** |

- `purchase_requisitions`와 `vendor_quotes`는 `src/providers/dataProvider.ts`의 허용 리소스 목록과 `database.types.ts`에는 있으나 `migrations/domain/*.sql`에 `CREATE TABLE`이 없다(9장).
- 코드: `src/capabilities/supply_restock/` (`domain/supplyRestockEngine.ts`, `domain/procurementPipelineEngine.ts`, `ui/SupplyRestockView.tsx`).

## 5. 상태 전이

화면에 연결된 부분(`SupplyRestockView`)의 상태:

```mermaid
stateDiagram-v2
    [*] --> sufficient: 품목 등록 (현재수량 > 안전재고)
    [*] --> restock_needed: 품목 등록 (현재수량 <= 안전재고)
```

구매요청서(PR): 생성 시 `draft` → 전자결재 상신 → 결재 결과에 따라 `approved`/`rejected`(`syncApprovalLinkedEntity`가 `purchase_requisitions.status`를 갱신).

연결되지 않은 구매 파이프라인 도메인(`RequisitionStatus`)은 다음 흐름을 정의한다(화면 미연결):

```mermaid
stateDiagram-v2
    [*] --> draft
    draft --> submitted
    submitted --> vetted_approved: 검수 승인
    submitted --> rejected: 검수 반려(사유 필수)
    vetted_approved --> contract_packaged: 계약 패키지
    contract_packaged --> po_issued: 발주 발행
```

## 6. 화면별 기능

| 경로 | 컴포넌트 | 기능 |
|---|---|---|
| `/workspace/supply-restock` | `SupplyRestockView` (게이트 `SupplyRestockManageGate`) | 탭 `restock_po`("소모품·발주"): "품목 등록", 안전재고 대비 현재 재고 표, 미달 품목 공급처별 "발주서 생성 및 전송"(공유/클립보드 복사). 탭 `pr_quotes`("구매요청·견적"): "신규 PR 기안", PR 목록, "전자결재 상신"(검토자·최종 승인자 선택), 견적 목록과 "채택됨" 표시 |

## 7. 사용 흐름

**담당자**: 품목 등록(현재 수량·안전재고·권장 발주·단가·공급처) → 미달 품목이 표에 표시 → 공급처별 "발주서 생성" → 텍스트를 카카오톡·문자로 공유 → (고가 구매) PR 기안 → 전자결재 상신 → 결재 결과가 PR 상태에 반영 → 견적 채택.

## 8. 비즈니스 규칙

1. 미달 판정: `current_quantity <= safety_threshold`(같으면 미달). 입력 검증: 현재·안전재고·단가는 0 이상의 유효 숫자, 권장 발주 수량은 0보다 커야 한다.
2. 발주서는 안전재고 충족 품목을 포함할 수 없고(`assemblePurchaseOrder`), 공급처명이 필요하다. 금액 = 권장 발주 수량 × 단가. 번호는 `PO-<YYYYMMDD>-<3자리 순번>`.
3. PR 작성 가능 조건: 미달이고 공급처가 있으며 권장 발주 수량이 유효할 것(`isPurchaseRequisitionEligible`).
4. PR 상신 시 검토자·최종 승인자를 서로 다른 사람으로 선택해야 한다.
5. 전자결재 결과는 `entity_type='purchase_requisition'` 결재 건을 통해 PR의 `status`(`approved`/`rejected`)와 `approval_request_id`에 반영된다.
6. 품목·발주 테이블 쓰기는 담당자만 가능하다(RLS 032).

## 9. 알려진 빈틈 및 버그

| # | 구분 | 우선순위 | 내용 |
|---|---|---|---|
| 1 | 코드에서 확인 | P0 | `purchase_requisitions`, `vendor_quotes` 테이블을 만드는 마이그레이션이 저장소에 없다. 코드·결재 연동(`syncApprovalLinkedEntity`)은 이 테이블을 읽고 쓰므로 "구매요청·견적" 탭은 사내 PG 환경에서 조회·저장 오류가 날 가능성이 높다 — **[불확실]**: 저장소 밖(수동 DB 작업)에서 만들었을 수 있음 |
| 2 | 코드에서 확인 | P1 | `hiddenFromLauncher`로 현재 진입이 막혀 있다. 재활성화 전에 아래 정리가 필요하다 |
| 3 | 코드에서 확인 | P1 | 발주서(PO)는 화면에서 조립해 클립보드·공유로 내보낼 뿐 `purchase_orders`에 저장하지 않는다. 순번이 항상 1로 고정(`PO-YYYYMMDD-001`)돼 같은 날 여러 발주서의 번호가 겹친다 |
| 4 | 코드에서 확인 | P1 | 재고 수량을 갱신하는 수단이 없다(품목 등록만 있고 수정·입출고 UI 없음). 미달 판정은 등록 시점 수량에 고정되며 `status`도 등록 시 한 번만 계산된다. DB 기본값 `'ok'`와 화면 값(`restock_needed`/`sufficient`)도 다르다 |
| 5 | 코드에서 확인 | P1 | 구매 파이프라인(검수·계약 패키지·수의계약 사유·부서 예산 한도·재고 사전 확인·입고 연동) 화면과 도메인이 어떤 라우트에도 연결돼 있지 않고, 샘플 데이터(`INITIAL_REQUISITIONS`)로 상태만 메모리에 저장한다. 서버 영속화가 없다 |
| 6 | 코드에서 확인 | P2 | PR 기안 시 요청자가 고정 문자열 '현장 담당자'이고, PR 번호가 난수(`PR-YYMMDD-NNN`)라 중복될 수 있다 |
| 7 | 코드에서 확인 | P2 | 직원이 부족한 소모품을 알리는 경로가 없다(담당자 전용 페이지). 사무용품 취합 앱(`office_supply`)과 역할이 겹친다 |
| 8 | 코드에서 확인 | P2 | 앱 설명의 "간이 발주"는 텍스트 공유에 한정되며 공급처 전송 연동(이메일·문자 API)이 없다 |

## 10. 미결 사항 (오너 확인 필요)

1. 이 앱의 범위를 "안전재고 감지 + 간이 발주"로 한정할 것인가, 구매 파이프라인(검수·계약·예산 통제)까지 포함할 것인가?
2. `purchase_requisitions`/`vendor_quotes`의 스키마 SoT를 어디에 둘 것인가(마이그레이션 추가 필요)?
3. 재고 증감은 `inventory` capability와 연동할 것인가?
4. 사무용품 취합(`office_supply`)과 하나의 앱으로 통합할 것인가?
5. 앱 공개 시기와 담당자는?
