# Archived docs

현행 SoT가 아닌 기록용 문서를 보관합니다. 현행 문서 목록은 [`docs/README.md`](../README.md)를 따릅니다.

## Moa / pre-EP

EP_apps 제품 범위 이전의 Moa·다업종 서술 문서입니다.

- `EP_FOUNDATION_AUDIT.md` — Project Moa v2 Foundation 감사 (참고용)
- `EP_ENTERPRISE_DEVELOPMENT_PLAN.md` — Moa 엔터프라이즈 확장 계획 (참고용)

## 구현 로그 (2026-10)

`personal_plant_ops` 초기 구현 당시의 조치 기록입니다.

- `EP_PERSONAL_PLANT_OPS_RESOLUTION.md` — Phase 0~3 조치 로그
- `EP_PERSONAL_PLANT_OPS_GAP_WAVES.md` — Gap Wave 1~4 요약
- `EP_PERSONAL_PLANT_OPS_GAP_WAVE1.md` — 셔틀·R&D 포털 게이트
- `EP_OFFICE_SUPPLY_REQUEST_RESOLUTION.md` — 사무용품 취합 MVP 범위

이 문서들의 런처 노출·readiness 값은 당시 기준입니다. 현행 값은 [`src/pages/workspace/publishedCompanyApps.ts`](../../src/pages/workspace/publishedCompanyApps.ts)의 `hiddenFromLauncher`·`openToAllMembers`와 [`src/app/presets/presetRegistry.ts`](../../src/app/presets/presetRegistry.ts)의 `readinessLevel: 'basic_ui'`를 따릅니다.
