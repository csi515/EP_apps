# 앱 기능명세서 인덱스

> 작성일: 2026-12-10 · 기준 커밋: `2d6c5e5` (main)

EP_apps에 **게시된 앱**(`src/pages/workspace/publishedCompanyApps.ts`)마다 기능명세서를 한 파일씩 둔다. 명세서는 **현재 코드가 하는 일**을 기준으로 쓰고, 코드에서 확인하지 못한 부분은 **[불확실]** 로 표시한다. 바뀌어야 할 일(결정이 필요한 항목)은 각 문서 10장 "미결 사항"에 모은다.

## 게시 앱

"런처 노출"은 `hiddenFromLauncher` 기준이다. 숨김 앱은 `canAccessCompanyApp`이 모든 역할을 거부하므로 현재 접근할 수 없다(교육관리·작업표준은 `openToAllMembers`라 URL로는 진입 가능).

| id | 앱 | 진입 경로 | 런처 노출 | 명세서 | 한 줄 목적 |
|---|---|---|---|---|---|
| `mbo` | MBO | `/workspace/mbo` | 노출 | [mbo.md](mbo.md) (별도 PR) | 목표 과제 관리와 승인·잠금 |
| `grievances` | 노경 건의함 | `/workspace/grievances` | 노출 | [grievances.md](grievances.md) | 실명 건의 접수와 담당자 회신 |
| `org_admin` | 조직 관리 | `/workspace/org-admin` | 노출 | [org_admin.md](org_admin.md) | 구성원·조직도·직급·담당·앱 이용 권한 관리 |
| `training` | 교육관리 | `/workspace/training` | 숨김 | [training.md](training.md) | 교육 공지·수강 확인과 교육 실시 기록 |
| `sop_risk` | 작업표준·위험성평가 | `/workspace/sop-risk` | 숨김 | [sop_risk.md](sop_risk.md) | 작업표준서·위험성평가 작성과 3단계 승인 |
| `resources` | 공용 자원 | `/workspace/resources` | 숨김 | [resources.md](resources.md) | 회의실 등 공용 자원 예약과 승인 |
| `shuttle` | 통근 셔틀 | `/workspace/shuttle/my` | 숨김 | [shuttle.md](shuttle.md) | 셔틀 노선·정류장 관리와 탑승 신청 |
| `volunteer` | 봉사활동 | `/workspace/volunteer` | 숨김 | [volunteer.md](volunteer.md) | 봉사활동 모집·신청·출석 체크 |
| `office_supply` | 사무용품 취합 | `/workspace/office-supply` | 숨김 | [office_supply.md](office_supply.md) | 월별 사무용품 신청 취합 |
| `supply_restock` | 소모품 안전재고 | `/workspace/supply-restock` | 숨김 | [supply_restock.md](supply_restock.md) | 안전재고 감지와 발주서·구매요청 |
| `research` | 연구소 | `/rnd` | 숨김 | [research.md](research.md) | 연구과제·게이트 심의·산출물 관리 |

> MBO 명세서는 다른 작업에서 작성해 별도 PR로 올라온다. 그 PR이 머지되기 전에는 `mbo.md` 링크가 열리지 않는다.

## 플랫폼 기능 (게시 앱이 아님)

게시 앱 목록에는 없지만 제품에서 쓰는 기능이다. 별도 명세서는 아직 없으며, 필요하면 같은 템플릿으로 `docs/specs/`에 추가한다.

| 기능 | 위치 | 참고 |
|---|---|---|
| 전자결재 | `/workspace/approvals` (`approval_workflow`) | 자원 예약·MBO 계획·연구 게이트·구매요청 등이 연동 |
| 재고 | `/workspace/inventory` (`inventory`) | 소모품 안전재고 앱과 별개 |
| 인트라넷 허브 | `/workspace/intranet` | |
| 식수조사 | `/workspace/meal-survey` (`meal_survey`) | 권한 키 `meal_survey:manage` |
| 시설사고 신고 | `facility_incident_report` | `WorkspaceFacilityIncidentPage` |
| 설정 마법사 | `/workspace/setup-wizard`, `/onboarding/ep-setup` | |
| 예약 달력 | `/booking/week` (`booking`) | |
| SuperAdmin | `/admin/tenants` | 테넌트 관리 |
| 연구소 하위 탭 | `/rnd/equipment`, `/rnd/maintenance`, `/rnd/patents` | [research.md](research.md)에 소개만 포함 |

## 명세서 작성 규칙

1. **파일**: `docs/specs/<app-id>.md`. 한국어로 쓴다.
2. **머리말**: `> 작성일: YYYY-MM-DD · 기준 커밋: <short sha> (main) · 근거: …`
3. **절 구성**(해당 없는 절은 "해당 없음"으로 남긴다):
   1. 목적과 범위 · 2. 용어 · 3. 역할과 권한(권한 키 표) · 4. 데이터 모델 요약(테이블·마이그레이션) · 5. 상태 전이(상태가 있으면 mermaid) · 6. 화면별 기능(경로·컴포넌트) · 7. 사용 흐름(역할별) · 8. 비즈니스 규칙(번호) · 9. 알려진 빈틈 및 버그 · 10. 미결 사항
4. **9장 표**: 항목마다 "코드에서 확인"/"추정" 구분과 우선순위(P0 즉시 위험·데이터/보안, P1 기능 결함·운영 영향, P2 개선)를 적는다.
5. **사실 기준**: 코드·마이그레이션에서 확인한 내용만 사실로 쓴다. 확인하지 못한 것은 **[불확실]**.
6. **갱신 규칙**: 앱의 동작(권한, 상태, 규칙, 화면)을 바꾸는 PR은 **같은 PR에서** 해당 명세서도 고친다. 새 게시 앱을 추가하면 명세서와 이 인덱스 행을 함께 추가한다.
