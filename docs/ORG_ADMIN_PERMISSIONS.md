# 조직 관리 · 권한 개념

런처 앱 **조직 관리** (`org_admin`, `/workspace/org-admin`)가 임직원·조직도·직급·앱/담당 배정의 SoT입니다.

## 셸 IA (4탭)

| 탭 | 경로 | SoT |
|----|------|-----|
| 임직원 | `/workspace/org-admin/members` | 목록·등록·개인 직급/앱 시트 |
| 조직도 | `/workspace/org-admin/organization` | 부서·인원 배치 + 보드에서 ACL 직급 부여 |
| 직급·권한 | `/workspace/org-admin/roles` | 직급 템플릿(`rank_order`·권한 매트릭스) |
| 앱·담당 | `/workspace/org-admin/access?mode=apps\|duties` | 앱/duty 일괄 배정 |

기본 진입: 관리자·위임자(`canManageRoles` \| `canManageOrgStructure`) → `members`. 일반 멤버만 셸 진입 시 → `/my`(내 권한, 사이드바 비표시). 구 `app-access/assign|duties`는 `/access?mode=`로 redirect.

「내 권한」(`/my`)은 사이드바에 두지 않고 **커맨드 팔레트·내 계정** CTA로 연다. 개인 앱·담당 편집 SoT는 `/access`의 멤버 시트이며, 임직원 목록은 `/access?mode=apps&member=` deep-link만 제공한다.

### 직급 템플릿 vs 사람 배정

| 단계 | 경로 | 저장 |
|------|------|------|
| 직급 구조 설정 | `/roles` | `organization_roles` (이름·`rank_order`·permissions) |
| 사람별 직급 | `/members` 및 조직도 보드 | `organization_members.organization_role_id` |

조직도 보드의「직급」셀렉트는 ACL(`organization_role_id`)이다. 배치 테이블 `department_members.custom_role_id`와 혼동하지 않는다. 보드「배치 역할」은 `scope_type`(구성원/리더/전사 열람)만 담당한다.

## 세 개념

| 개념 | 저장 | 의미 |
|------|------|------|
| **직급** | `organization_roles` + 멤버 `organization_role_id` | 등급 템플릿 ACL (`roles:assign` 등) |
| **담당** | 멤버 `feature_permissions` 또는 직급 맵의 manage 키 | 업무 운영 위임; 해당 앱 진입 함의 |
| **앱 이용** | 멤버 `feature_permissions`의 `company_app:*` | 런처·라우트 entitlement (기본 허용, 명시 `false`만 차단) |

조직 멤버는 게시 앱을 기본 이용 가능. `company_app:* = false`로만 개별 차단. **조직 관리(`org_admin`)** 는 관리자(`admin`) 또는 위임자(`members:manage`·`roles:assign`·`org_structure:manage` 보유 — 기능 권한 또는 직급)만 — 클라이언트 `canEnterOrgAdminApp`, 서버 `can_access_company_app('org_admin')`(059: 관리자 OR 위임 키) 동일. 실제 쓰기 제한은 각 RPC·RLS(규칙 11·12)가 건다.

## 관리자 정의 (오너 결정 · migration 059)

**관리자 권한은 조직 역할 `admin` 만 가진다.**

| 역할 | 권한 |
|------|------|
| `admin` | 관리자 — 사업장 설정·마법사·직급 템플릿·임직원 직접 쓰기·모든 멤버(대표 포함) 관리 |
| `owner`(대표) · `director` | **직원과 같다** — 직급(`organization_roles.permissions`)·기능 권한(`feature_permissions`)·조직도 배치로만 권한을 얻는다. 자동 통과 없음 |
| `manager` | 직원과 같다(직급·배치로 권한). UX 탭 일부(`isOrgAdmin`)만 관리자처럼 보인다 |
| 플랫폼 `super_admin` | 조직 역할이 아니다(`core.member_role` enum 에 없음). `isSuperAdmin(user)`(app_metadata/email) → `SuperAdminGuard` 플랫폼 콘솔 권한은 그대로. 클라이언트의 레거시 문자열 `'super_admin'` 은 관리자로 취급하나 SQL 에서는 관리자가 아니다 |

- SoT: 클라이언트 `isOrgAdministratorRole` / `ORG_ADMINISTRATOR_ROLES` (`src/core/auth/permissionsRole.ts`), SQL `core.is_org_administrator_role(text)`·`app.is_org_administrator(org)`. 호환 이름 `app.is_org_admin_or_owner`·`core.is_full_member_admin_role` 은 이 둘에 위임한다(이름과 달리 owner 는 false).
- 대표 계정은 직급으로 일한다: 시드 `rndceo`(대표이사 직급 = `members:manage`·`roles:assign` 등, 본사 DESCENDANTS)는 **위임자**로서 staff 만 관리(규칙 11)하고, MBO 최상위 임원 판정은 `rank_order`·조직장 판정은 DESCENDANTS 배치로 한다.
- `owner` 는 표시용 라벨로 남는다: 발급(`admin_provision_member`)으로 부여 불가, 소유권 이전(`transfer_ownership`)은 제거된 상태. 대표이사 직급의 `ownership:transfer` 키는 의미가 없다(후속 정리).
- 새 조직 생성자(`create_organization`)·법인 부트스트랩 계정은 `admin` 으로 들어간다.

### 잠금 방지 — 마지막 활성 관리자

- 조직의 마지막 활성 `admin` 은 강등·비활성·삭제할 수 없다: RPC(`admin_deactivate_member`·`admin_delete_member`), 트리거 `core.organization_members_last_admin_guard`(직접 UPDATE·DELETE 포함, 조직 삭제 cascade 는 허용), 로컬 인증(409), UI(임직원 목록 "마지막 관리자" 표시).
- 059 는 관리자 없는 조직을 `core.orgs_without_active_admin()`(운영자 전용)로 **보고만** 한다(WARNING). 누구도 자동 승격하지 않는다 — 운영자가 직접 `admin` 을 지정해야 한다.

## 전원 오픈 앱

`training` · `sop_risk`는 `openToAllMembers` — 조직 멤버면 런처·게이트·(DB) 관리 RPC 허용. 배정 UI에서 제외.

## 서버 SoT (P0 · migration 049)

| 객체 | 역할 |
|------|------|
| `core.assign_or_revoke_member_role(p_target_member_id, p_new_role_id, p_reason)` | 멤버 `organization_role_id` 부여/회수. `roles:assign`·관리자(admin) 게이트 + 위임·상승 방지(staff 가 아닌 대상은 관리자만) |
| `core.grant_member_feature_permission(p_target_member_id, p_feature_key, p_enabled)` | `feature_permissions` 키 부여(true) / 회수(키 삭제). 관리자·`roles:assign` 게이트 |
| `core.can_access_company_app(p_org_id, p_app_id text)` | 클라이언트 `canAccessCompanyApp` 골격(기본 허용 · `company_app:*` 명시 false 차단 · `org_admin` 은 관리자 OR 위임 키(059) — 서버 RPC·RLS가 실제 쓰기 제한) |
| `core.can_write_mbo_goals` | 기존 `mbo:goals:write` **OR** `company_app:mbo`(및 `can_access_company_app(..., 'mbo')`) |

클라이언트는 PostgREST 경로에서 위 RPC를 호출하고, 로컬 인증에서는 `server/local-auth`가 동일 게이트를 유지한다. `organization_roles.rank_order`는 005에서 도입·049에서 `IF NOT EXISTS` 보강.

앱 배정 UI(`StaffAccessAppHomeView`) KPI·칩·필터는 **실효 접근** 기준이며, 토글은 명시 `company_app:*`만 켜고 끈다. 직급/담당으로만 허용이면 토글 비활성.

## 후속 (미구현)

- 나머지 capability RLS에 `can_access_company_app` 전면 연동
- capability 매니페스트 SSOT로 시드·카탈로그·배정 옵션 생성
- 단일 access evaluator로 `canManage*` 통합
- staffAccess 경로 rename·설정 마법사·팔레트 전면 재설계
