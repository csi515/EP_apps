# Domain migrations (SoT)

사내/로컬 PostgreSQL의 **유일한** 스키마·RPC 적용 경로입니다.

```bash
npm run db:migrate:domain:strict   # 운영·검증 (권장)
npm run db:migrate:domain          # soft skip (임베디드/개발 폴백)
```

- 추적 테이블: `app.schema_migrations` (version = 파일명에서 `.sql` 제거)
- 스키마: `app` (인증·세션), `core` (테넌트·업무)
- 적용기: `server/local-auth/domainMigrate.ts`

`db/postgres/` 및 `migrations/local-auth/`는 **레거시**입니다. 새 DDL/RPC는 이 디렉터리에만 추가하세요.

| 구간 | 내용 |
|------|------|
| 001–005 | app 로그인, core 테넌트, EP 테이블, RLS, auth bridge |
| 006–013 | inventory, 도메인 RPC 골격, MBO, shuttle, meal closed days |
| 014–018 | research links, approval atomic, grievance, volunteer capacity, shuttle multi-route |
| 019–021 | meal response/overview, office supply campaign, volunteer checkin + project categories |
| 022–029 | admin login_id, MBO dept/dates/memo/cells, grievance author, bulk dept reassign |
| 030–031 | training_ack 테이블·초기 RLS(030), can_manage + RLS 강화 + acknowledge/replace RPC(031) |
| 032–034 | supply_restock manage RLS(032), resources can_manage+예약 RPC SoT(033), research read/write/gate RLS(034) |
| 035–036 | sop safety:manage 위임(035), mbo goals:write 쓰기 RLS(036) |
| 037 | SOP·위험성평가 자식 RLS + WORM + 결재/개정/재서약 RPC |
| 038 | 유해화학 MSDS `hazardous_substances`·`chemical_usage_logs` + safety:manage RLS (히스토리 유지) |
| 039 | MSDS 앱 제거: `hazardous_substances`·`chemical_usage_logs`·`can_manage_hazardous_substances` DROP |
| 048 | training/SOP can_manage_* 를 활성 조직 멤버 전원으로 정렬 (openToAllMembers) |
| 049 | assign_or_revoke_member_role / grant_member_feature_permission RPC + can_access_company_app + MBO company_app:mbo |
| 056 | MBO P0: 목표 쓰기 권한(can_write_mbo_goal / can_manage_mbo_goal_record), 잠금 판정 SoT(mbo_goals_locked_on/now, goal_lock_forced_year), 가드 트리거(잠금 중 내용 수정·등록 제한), mbo_viewer_context, 사이클 설정·공유 RLS |
| 057 | 조직 관리 P0: 위임자 대상 제한(member_admin_actor_can_target·can_grant_keys, 규칙 11), organization_members·organization_roles 직접 쓰기 RLS 제한(규칙 12), 발급·비활성·삭제·비밀번호 재설정 게이트 |
| 058 | 노경 건의함 P0: 접수 전용 '사원' 직급의 grievances_manage·feedbacks:read_all 회수(멱등), 직급 시드 매핑 정정 |
| 059 | 관리자 = admin 만(오너 결정): core.is_org_administrator_role·app.is_org_administrator SoT, owner 자동 통과 제거(member_has_feature_grant·can_manage_*·MBO·org_admin 앱), 마지막 활성 관리자 보호 트리거·RPC, 관리자 없는 조직 보고(core.orgs_without_active_admin, 자동 승격 없음), create_organization 생성자 = admin |

032+ 적용 후 PostgREST 스키마 캐시 리로드: `NOTIFY pgrst, 'reload schema';` (또는 postgrest 재시작).
로컬 테이블 소유자가 `postgres`이면 `postgresql://postgres:…` 로 적용한다.

검증: `npm run check:migration-syntax`
