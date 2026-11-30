# EP_apps 운영 체크리스트 (최소 골격)

사내 배포 전·후 확인용. APM·SSO 제품 도입은 후속 범위입니다.

## 필수 인프라

- [ ] PostgreSQL (corp) — Auth(`app`) + Domain(`core`) 동일 인스턴스
- [ ] PostgREST — JWT secret = Auth API `EP_JWT_SECRET`
- [ ] Auth API (`npm run auth:serve` 또는 동등 프로세스)
- [ ] 프론트: `VITE_LOCAL_AUTH=true`, `VITE_CORP_DOMAIN=true`, `VITE_SUPABASE_URL=<PostgREST>`

**금지:** PGlite만으로 “도메인 SoT 통과” 보고. 검증은 `npm run test:domain-smoke`(PostgREST 필수).

## 시크릿·설정 스토어

| 항목 | 보관 |
|------|------|
| `EP_JWT_SECRET` | 시크릿 스토어 (Auth·PostgREST 동일 값) |
| `DATABASE_URL` / `EP_LOCAL_AUTH_DATABASE_URL` | 시크릿 스토어 (`sslmode=require`) |
| owner 부트스트랩 비밀번호 | 1회성·즉시 교체 (`EP_LOCAL_AUTH_SEED_MODE=none`) |

## 로그 위치 (로컬/사내)

| 구성 | 확인 |
|------|------|
| Auth API | 프로세스 stdout / 컨테이너 로그 |
| PostgREST | Docker `ep-apps-postgrest` 로그 |
| Postgres | Docker `postgres` 로그 · slow query 설정은 후속 |
| 프론트 | 브라우저·배포 플랫폼 액세스 로그 |

## 백업

1. **앱 UI:** 조직 설정 → `OrganizationBackupCard` (테넌트 스냅샷 내보내기)
2. **DB:** DOMAIN 런북의 `pg_dump` 절차 — [EP_CORP_PG_DOMAIN_RUNBOOK.md](./EP_CORP_PG_DOMAIN_RUNBOOK.md#백업)

복원 리허설·RPO/RTO 수치는 후속 DR 문서에서 확정합니다.

## SSO / APM (후속)

- [ ] SSO IdP 연동 후보 선정 (본 체크리스트만 유지)
- [ ] APM/메트릭 제품 선정 및 Auth·PostgREST 헬스 엔드포인트 연동

## 배포 전 스모크

```bash
npm run test:local-auth-staging   # Auth
npm run db:migrate:domain         # 도메인 마이그레이션 (소유권 이슈 시 postgres URL)
npm run test:sop-risk-lifecycle-pg # SOP 초안→승인→개정→재서약 (PG 직접, PostgREST 불필요)
npm run test:domain-smoke         # PostgREST + 결재/MBO/재고/SOP수명주기 (대상 env 그린 게이트)
npm run test:e2e:maturity-smoke   # SOP UI (기본 CI/OPS 게이트)
npm run test:e2e:grievance-smoke  # 제보(노경) suite — env/manual
npm run test:e2e                  # 파일럿 UI 여정
```

### 파일럿 수용 서명 (P0)

여정 SoT: [EP_PILOT_ACCEPTANCE.md](./EP_PILOT_ACCEPTANCE.md) (로그인→결재→MBO 월간→재고→로그아웃).

- [ ] `npm run test:domain-smoke` green (PostgREST·Corp SoT, 대상 env)
- [ ] `npm run test:e2e:maturity-smoke` green (스택 healthy 시 SOP 초안까지)
- [ ] 파일럿 수동/UI 여정 합격 (`EP_PILOT_ACCEPTANCE.md` 표 1–6)

## 숨김 Capability 정책 (`personal_plant_ops`)

프리셋 `capabilities[]`에 포함되지만, 초기 `defaultSettings.hidden_capabilities`로 **런처·사이드바에서 기본 비표시**하는 선택 기능입니다. 조직이 명시적으로 켜기 전까지 단순해진 홈 화면을 유지합니다.

| Capability | 숨김 이유 | 활성화 방법 |
|------------|-----------|-------------|
| `recipe_bom` | 레시피/BOM은 소규모 현장 기본 런처 대상 아님. 영속 SoT는 `core.generic_entity_records` (`entity_type=recipe_bom`); 서버 경로에서 빈 DB는 빈 목록(fail-closed), UI 데모 시드·localStorage 폴백은 오프라인 전용 | 설정 → 메뉴 표시 관리에서 표시 / `hidden_capabilities`에서 제거 |
| `rental_equipment` | 장비 대여는 선택 업무(공용자원·예약 중심 배포) | 동일 |
| `safety_consent` | 안전 서약은 SOP·교육 흐름에 묶인 선택 모듈 | 동일 |
| `facility_incident_report` | 시설·안전 사고 보고는 제품 번들에 포함하되 CAPA 전체 연계 전까지 런처 기본 비노출 | 동일. DB `facility_incident_reports`·탭 `facility-incidents`는 capability 활성 시 사용 |
| `seat_room` | 좌석·룸 배정/예약 UX가 W2에서 등록·목록 수준만 제공되어 런처 기본 비노출 (`booking`은 필수 cap으로 유지) | 동일. `seat_rooms`·탭 `seat-rooms`는 capability 활성 시 사용 |

`requiredCapabilities`에 있는 기능은 숨길 수 없습니다. 런처 타일 게이트는 `companyAppLauncherGate.test.ts`에서 검증합니다.

## 유해화학·MSDS (`hazardous_substance_msds`)

제품에서 `hazardous_substance_msds` capability·UI를 제거했습니다. DB에 `038`로 생성된 `core.hazardous_substances`·`chemical_usage_logs`·`can_manage_hazardous_substances`는 **`039_drop_hazardous_substance_msds.sql`로 DROP**합니다. 신규 배포는 MSDS 앱 연동을 전제로 하지 않습니다.

## 통합 리팩토링 웨이브 게이트 (R0–R5)

maturity·architecture 로드맵 통과 기준. R0 계약은 `npm run test:business-invariants`에 포함된다.

| 웨이브 | 게이트 | 확인 |
|--------|--------|------|
| **R0** | 아키텍처·영속 계약 등록 | [x] `test:core-capability-boundary` · `test:dual-persistence-inventory` · `test:refine-resource-alignment` CI green |
| **R1** | Corp SoT | [ ] PostgREST 도메인 스모크 (`test:domain-smoke`) |
| **R2** | Core→Capability import = 0 | [x] `core-capability-boundary-allowlist.json` 비움 · `test:architecture` 위반 0 |
| **R3** | 제품 성숙도 | [~] 숨김 정책·런처 게이트(`companyAppLauncherGate`) 유지 — 필수 capability `basic_ui` 전면 검증은 진행 중 |
| **R4** | 횡단 품질 | [ ] RLS·권한 불변 · 이중 영속 신규 경로 0 · Refine 리소스 정렬 — [x] `test:business-invariants:catalog` (`test:approval-engine` order 정수화) |
| **R5** | `readinessLevel` → `verified` | [~] plant 8축 맵·`assertAllPlantVerified` 완료 · preset은 env 스모크 서명 전 **`basic_ui` 유지** (승급 보류) |

### Plant vs Ops readiness 역할

| 목록 | 용도 |
|------|------|
| `OPS_CAPABILITY_IDS` / `OPS_CAPABILITY_READINESS` | 출석·예약·락커 등 현장 Ops 번들 스냅샷 |
| `PLANT_REQUIRED_CAPABILITY_IDS` / `PLANT_CAPABILITY_READINESS` | `personal_plant_ops` R5 게이트 SoT (필수 8축) |

교집합(`booking`, `sop_risk_assessment`)만으로 plant R5를 통과시키지 않는다. 단위: `npm run test:ops-capability-readiness`.

### R5 컷오버 전제 (PREPARATION — preset `verified` 승급 보류)

`personal_plant_ops.readinessLevel`을 **`verified`**(타입 SoT)로 올리기 전에 아래가 모두 충족되어야 한다. Capability 단위 필드는 `ops_verified`로 유지한다.

- [ ] `npm run test:domain-smoke` green (PostgREST·Corp SoT) — 파일럿 서명과 동일
- [ ] `npm run test:e2e:maturity-smoke` green (대상 env)
- [x] Core→Capability import 위반 0 — R2 (`test:core-capability-boundary` · allowlist 비움)
- [x] `PLANT_CAPABILITY_READINESS` 8축 키·`assertAllPlantVerified` (`test:ops-capability-readiness`)
- [x] `dual-persistence` UX 캐시(`uxPreferencePaths`) 분리 · data SoT 목록화 (`test:dual-persistence-inventory`)

MSDS/038 적용은 R5 전제가 아니다(앱 제거·039 DROP).
