# 조직 관리 (`org_admin`) 기능명세서

> 작성일: 2026-12-10 · 기준 커밋: `2d6c5e5` (main) · 근거: 현행 코드. 확인하지 못한 부분은 **[불확실]** 로 표시한다.
> 보조 문서: [`docs/ORG_ADMIN_PERMISSIONS.md`](../ORG_ADMIN_PERMISSIONS.md) (개념·서버 SoT). 이 명세서는 코드 기준 현행 동작을 정리하며, 두 문서가 다르면 코드를 기준으로 본 문서를 고친다.

## 1. 목적과 범위

- 임직원 계정 발급·관리, 조직도(부서 트리와 인원 배치), 직급 템플릿, 앱 이용·담당(duty) 배정을 한곳에서 처리하는 관리자 앱이다. 런처에는 별도 타일("조직 관리")로 나온다.
- 앱 메타: id `org_admin`, capability `approval_workflow`(게이트에 쓰는 capability), 진입 `/workspace/org-admin`. 다른 게시 앱과 달리 **관리자(`admin`) 또는 위임자**(`members:manage`·`roles:assign`·`org_structure:manage` 보유)만 진입할 수 있다.
- 범위: 임직원 목록/등록/비활성/삭제/비밀번호 재설정, 직급 부여·회수, 부서 트리 CRUD·이동, 부서 인원 배치와 배치 역할(scope), 직책 마스터, 직급 템플릿(권한 매트릭스·순위), 앱 이용·담당 배정, 내 권한 조회.
- 범위 밖: 가입 신청 승인 UI(`JoinRequestsPanel` 등 코드는 있으나 이 앱 경로에 연결되지 않음 — **[불확실]**), 소유권 이전(제품에서 제거됨, `canTransferOwnership`은 항상 false), SuperAdmin 테넌트 화면(`/admin/tenants`, 별도).

## 2. 용어

| 용어 | 뜻 |
|---|---|
| 기본 역할(role) | `organization_members.role`. DB enum은 `owner/admin/manager/staff`. 클라이언트는 `director`, `super_admin` 등도 다룬다 |
| 관리자 역할 | **`admin` 만** (오너 결정, migration 059). 클라이언트 `isOrgAdministratorRole`(=`isOmnipotentOrgRole`, 레거시 문자열 `super_admin` 포함)·SQL `core.is_org_administrator_role`. 모든 권한 키를 보유한 것으로 본다. `owner`(대표)·`director`·`manager`는 **직원과 같다** — 직급·기능 권한·배치로만 권한을 얻는다. 플랫폼 `super_admin`(`isSuperAdmin`)은 조직 역할이 아니며 플랫폼 콘솔 권한만 그대로 |
| 직급(organization_role) | `core.organization_roles`의 권한 템플릿(`permissions` JSONB, `rank_order`). 멤버의 `organization_role_id`로 지정 |
| 담당(duty) | 앱 운영 위임 키(`resources:manage`, `grievances_manage` 등). 직급 템플릿 또는 멤버 `feature_permissions`에 둔다. 해당 앱 진입도 함의 |
| 앱 이용 | 멤버 `feature_permissions`의 `company_app:<id>`. 기본 허용이고 명시 `false`만 차단 |
| 배치 | `core.department_members` 행. 부서 소속과 배치 역할(`scope_type`: `SELF_ONLY`/`DESCENDANTS`/`GLOBAL`) |
| 직책 | `core.organization_position_titles`(센터장·팀장 등). `is_org_leader`이면 부여 시 `DESCENDANTS` |

## 3. 역할과 권한

| 기능 | 클라이언트 판정 | 필요한 키/역할 | 서버(DB) 판정 |
|---|---|---|---|
| 앱 진입 | `canAccessCompanyApp('org_admin')` → `canEnterOrgAdminApp` | 관리자(`admin`) 또는 위임 키(`members:manage`·`roles:assign`·`org_structure:manage`, 직급+개인 권한 병합). `owner`·`manager` 역할만으로는 불가 | `core.can_access_company_app('org_admin')`도 관리자 OR 위임 키(059, 이전 문서의 "멤버면 true"는 오기 — 053 이후 admin 전용이었다). 쓰기는 각 RPC·RLS가 판정 |
| 임직원 탭 | `canManageRoles` 또는 `canManageOrgStructure` | `roles:assign`(`roles_assign`,`roles:manage`) / `org_structure:manage` / role=`manager` | — |
| 조직도 탭 | `canManageOrgStructure` | `org_structure:manage`, role=`manager`, 관리자 | `move_department`, `bulk_reassign_department_members`는 `app.is_org_member`만 확인 |
| 직급 템플릿(직급·직책 탭) 편집 | 관리자만 | admin | `organization_roles` 직접 쓰기는 RLS로 admin만(057→059) |
| 직급 부여·앱·담당 권한(임직원 행) | `canManageRoles` | `roles:assign` 또는 관리자 | `core.assign_or_revoke_member_role`, `core.grant_member_feature_permission` (권한 상승 방지·대상 제한 포함) |
| 임직원 등록/비밀번호 재설정/비활성/삭제 | `canManage` (`MemberList`) | `members:manage`(`members_manage`) 또는 관리자 | `core.caller_can_manage_members`: role `admin` 또는 `members:manage`(기능 권한·직급) |
| 내 권한 (`/my`) | 모든 진입자(위임자 포함) | — | — |

- 권한 키 카탈로그: `src/domain/permissions.ts`의 `ROLE_PERMISSION_KEYS` (아래 앱별 명세서가 쓰는 키 포함: `members:manage`, `roles:assign`, `org_structure:manage`, `resources:manage`, `grievances_manage`/`feedbacks:read_all`, `shuttle:manage`, `volunteer:manage`, `meal_survey:manage`, `office_supply_request:manage`, `supply_restock:manage`, `training_ack:manage`, `safety:manage`, `rnd_portal:access`, `research:read|write|gate:decide`, `mbo:goals:read|write`, `mbo:evaluations:read_all|approve`).
- 권한 병합: 직급 권한 + 멤버 `feature_permissions`의 true 키를 합친다(`mergeManagePermissionFlags`). 쌍 키(`members:manage`↔`members_manage`, `grievances_manage`↔`feedbacks:read_all`, `resources:manage`↔`resources_manage`)는 동치로 취급한다.
- 앱 이용 판정 순서(`canAccessCompanyApp`): ① 입력 없음 → 거부 ② `org_admin` → 관리자 또는 위임자(`canEnterOrgAdminApp`) ③ `openToAllMembers`(training, sop_risk) → 허용 ④ `hiddenFromLauncher` → **관리자도 거부** ⑤ 관리자(admin) → 허용 ⑥ `company_app:<id>` 명시 false → 거부 ⑦ 그 외 허용.
- 현재 런처 노출·배정 가능한 앱은 `mbo`, `grievances` 두 개뿐이다(나머지는 숨김 또는 전원 오픈이라 배정 UI에서 제외).

### 시범 운영 범위

> 상세: [../PILOT_SCOPE.md](../PILOT_SCOPE.md)

- 조직 관리는 시범 운영 대상 앱이며, 관리자(`admin`)와 위임자(`members:manage`·`roles:assign`·`org_structure:manage` 보유) 홈 런처에만 타일이 나온다. `org_admin`은 범위 설정과 무관하게 항상 켜진다(잠금 방지).
- 앱 배정 화면·"내 앱" 화면·앱 담당 옵션에는 범위 안 앱만 나온다(시범 기본값에서는 `mbo`, `grievances`). 위 판정 순서의 ④ "숨김 앱"은 이제 "운영 범위 밖 앱"을 뜻하며, 범위 확인이 다른 규칙보다 먼저 적용돼 `openToAllMembers`(교육관리·작업표준)도 범위 밖이면 거부된다.
- 조직 관리 앱 밖의 플랫폼 화면인 사업장 설정(`/workspace/settings`)과 초기 설정 마법사(`/workspace/setup-wizard`, `/onboarding/ep-setup`)는 시범 운영 동안 **관리자(`admin`)만** — 대표(owner)·director 도 직원처럼 홈으로(059) 들어갈 수 있다(`OrgAdminOnlyRoute`). 그 외 사용자는 홈으로 돌아간다.

## 4. 데이터 모델 요약

| 테이블 | 핵심 컬럼 | 마이그레이션 |
|---|---|---|
| `core.organization_members` | `role`(enum), `organization_role_id`, `feature_permissions` jsonb, `is_active`, `deleted_at`, `token_version` | 002, 054 |
| `core.organization_roles` | `tenant_id`, `name`, `permissions` jsonb, `is_system`, `rank_order` | 002, 049 |
| `core.departments` | `parent_id`, `path`, `depth`, `unit_kind`, `code` | 002, 003, 010 |
| `core.department_members` | `department_id`, `member_id`, `custom_role_id`, `scope_type`, `position_title` | 002, 050 |
| `core.organization_position_titles` | `name`, `is_org_leader`, `scope_hint`, `sort_order` | 051, 052 |
| `core.staff` | 임직원 프로필(이름, `department_id`) | 002 |
| `app.users`, `app.auth_audit_log` | 로그인 계정, 감사 로그 | 001, 005, 022 |

- RPC: `admin_provision_member`(022), `admin_reset_member_password`(022), `admin_deactivate_member`(022→054), `admin_delete_member`(054, 소프트 삭제), `caller_can_manage_members`(022), `assign_or_revoke_member_role`·`grant_member_feature_permission`·`can_access_company_app`(049→053), `move_department`(010), `bulk_reassign_department_members`(029).
- 클라이언트 서비스: `src/core/organizations/services/` (`orgMemberAdminService`, `dynamicRoleService`, `organizationTreeService`, `organizationPositionService`).

## 5. 상태 전이

임직원 계정 상태만 해당한다.

```mermaid
stateDiagram-v2
    [*] --> 활성: admin_provision_member (must_change_password=true)
    활성 --> 비활성: admin_deactivate_member(false)
    비활성 --> 활성: admin_deactivate_member(true)
    활성 --> 삭제됨: admin_delete_member (is_active=false, deleted_at=now)
    비활성 --> 삭제됨: admin_delete_member
```

- 본인 계정과 조직의 **마지막 활성 관리자(admin)** 는 비활성화·삭제·강등할 수 없다(059, 이전에는 owner 보호). owner(대표)는 관리자가 일반 멤버처럼 관리한다. 비활성화 시 세션 파기(`token_version` 증가 — 054 주석 기준, **[불확실]**: 본문 일부만 확인).

## 6. 화면별 기능

셸: `WorkspaceStaffAccessPage.tsx` (`WorkspaceStaffAccessLayoutPage`, `WorkAppShell`).

| 경로 | 컴포넌트 | 기능 |
|---|---|---|
| `/workspace/org-admin` | `OrgAdminIndexRedirect` | 관리 권한 있으면 `members`, 없으면 `my`로 이동 |
| `/workspace/org-admin/members` | `MemberList` | 임직원 목록(부서·직급·앱 이용 칩·상태), 검색, 상태 필터(전체/재직/비활성), 등록(`MemberProvisionModal`), 엑셀 내보내기, 직급 부여·변경·회수, 직책 설정, 앱 권한 시트, 비밀번호 재설정, 비활성/삭제, 최근 직급 부여·회수 이력 |
| `/workspace/org-admin/organization` | `OrganizationTreePage` | 구조 트리, 보드/조직도 보기 전환, 조직 추가·이름 변경·이동(드래그)·삭제, 인원 배치(드래그, 다중 이동 `OrgBulkMoveBar`), 미배치 인원 서랍, 리더 미지정 경고, 실행 취소, 직책 마스터(`OrganizationPositionTitlesPanel`), 조직 현황 엑셀 |
| `/workspace/org-admin/roles` | `DynamicRoleSettingsPage` | 직급 템플릿 목록·추가·수정·삭제(시스템 직급은 삭제 불가), 순위(`rank_order`) 위/아래 이동, 권한 매트릭스. 권한 없으면 `AccessDeniedBanner` |
| `/workspace/org-admin/access?mode=apps\|duties` | `OrgAdminAccessPage`/`StaffAccessAppHomeView` | 앱별·담당별 일괄 배정, 멤버 시트(`StaffAccessMemberSheet`)로 개인별 편집. 쿼리 `app`, `member`, `duty`, `intent=grant` |
| `/workspace/org-admin/my` | `WorkspaceStaffAccessMyPage` | 내 앱 이용·담당 요약(`StaffAccessMyLauncherView`) |
| `app-access`, `app-access/assign`, `app-access/duties`, `/workspace/{members,organization,app-access,settings/roles}` | 리다이렉트 | 구 경로 호환 |

## 7. 사용 흐름

**관리자(admin)**: 런처 → 조직 관리 → 임직원 → "등록"(아이디·초기 비밀번호 8자 이상·이름·기본 역할·직급·부서) → 신규자는 첫 로그인 때 비밀번호 변경 강제(`must_change_password`) → 조직도에서 부서 배치·직책 지정 → 앱·담당에서 `company_app:*`/담당 키 배정.

**직급 정비**: 직급·권한 탭에서 직급 추가 → 권한 키 체크 → 순위 조정 → 임직원 탭에서 직급 부여(자신이 보유하지 않은 권한을 담은 직급은 부여 불가).

**퇴사 처리**: 임직원 목록 → 비활성(복구 가능) 또는 삭제(소프트 삭제, 부서 배치 제거).

**위임자**: `members:manage`/`roles:assign`/`org_structure:manage`를 가진 직원은 런처 타일과 라우트로 들어와 가진 권한에 해당하는 탭·행 액션만 본다(임직원: members/roles/structure 중 하나, 조직도: structure, 직급·직책 탭: 관리자만). 위임 키가 없는 일반 멤버는 들어올 수 없다.

## 8. 비즈니스 규칙

1. 조직 관리 앱에는 관리자(`admin`) 또는 위임자(`members:manage`·`roles:assign`·`org_structure:manage`, 직급·개인 권한 병합)만 진입한다. `owner`·`manager` 역할만으로는 진입할 수 없고, 위임자는 가진 권한의 화면·행 액션만 본다. 직급 템플릿 편집·사업장 설정·초기 설정 마법사는 관리자 전용이다.
2. 앱 이용은 기본 허용이며 `company_app:<id>=false`일 때만 차단된다. 허용 처리는 키를 삭제하고, 차단 처리는 `false`를 저장한다(담당 키는 허용=true, 회수=키 삭제).
3. 담당 키(`resources:manage` 등)를 가진 멤버는 해당 앱 이용 명시 차단이 없으면 진입 가능하다.
4. 숨김 앱(`hiddenFromLauncher`)은 관리자도 진입 불가, 배정 UI에서도 숨긴다. 전원 오픈 앱(`training`, `sop_risk`)은 조직 멤버면 통과하며 배정 대상이 아니다.
5. 직급 부여·회수(`assign_or_revoke_member_role`)와 기능 권한 변경(`grant_member_feature_permission`)은 `roles:assign`(직급 포함) 또는 관리자만 가능하고, staff 가 아닌 대상(admin·manager·owner)은 관리자만 바꾸며, 위임자는 자신이 미보유한 권한이 담긴 직급·기능 권한을 줄 수 없으며(권한 상승 방지) 규칙 11의 대상 제한을 따른다.
6. 임직원 등록 시 아이디 2자 이상·중복 불가, 비밀번호 8자 이상, owner 역할 발급 불가, 직급·부서는 같은 조직 소속이어야 한다. 초기 비밀번호는 변경 강제. 위임자(`members:manage`, owner 포함)는 기본 역할 `staff`·배치 `SELF_ONLY`·본인 보유 권한 이내 직급으로만 발급할 수 있다(`admin`/`manager`·조직장 배치 발급은 관리자만).
7. 본인 계정은 비활성화·삭제할 수 없고, 마지막 활성 관리자는 비활성화·삭제·강등할 수 없다(059, 규칙 13). owner 는 보호 대상이 아니다 — 관리자가 비밀번호 재설정·비활성·삭제할 수 있다. 그 밖의 대상 제한은 규칙 11.
8. 조직도의 "직급"은 ACL(`organization_role_id`), "배치 역할"은 열람 범위(`scope_type`)이며 서로 다른 개념이다. 조직장 직책(`is_org_leader`)을 부여하면 `DESCENDANTS` 범위가 연동된다.
9. 부서는 `path`/`depth`를 가지며 이동은 서버 RPC(`move_department`)가 처리하고 실패 시 클라이언트 측 이동으로 폴백한다(`moveDepartmentClientSide`).
10. 직급 템플릿은 `rank_order`로 정렬하며 시스템 직급은 삭제할 수 없다.
11. **위임자 대상 제한(권한 상승 방지, migration 057)** — 관리자(`admin`)가 아닌 위임자(직급으로 권한을 가진 owner 포함)(`members:manage`·`roles:assign`)는 비밀번호 재설정·활성/비활성·삭제·직급 변경·기능 권한 변경을 **본인과 같거나 낮은 권한의 일반 직원**에게만 할 수 있다. 즉 대상이 ① 기본 역할 `staff`이고 ② 실효 권한 키(`company_app:*` 제외, 별칭 정규화)가 위임자 보유 키의 부분집합이며 ③ 조직장(`DESCENDANTS`/`GLOBAL`) 배치면 위임자도 조직장 배치여야 한다. `admin`·`manager`·owner 및 위임자보다 넓은 권한을 가진 직원은 관리자만 관리한다. 서버 SoT는 `core.member_admin_actor_can_target`·`core.member_admin_actor_can_grant_keys`(화면용 `core.caller_can_admin_member`), 같은 규칙을 local-auth 경로와 화면(`src/domain/memberAdminPrivilege.ts`)이 쓴다. 서버 게이트 `caller_can_manage_members`는 관리자(admin)를 클라이언트와 같게 본다(059).
12. **직접 쓰기 차단(057 RLS)** — `organization_members`·`organization_roles`는 읽기만 조직 멤버 전체에 열리고, INSERT/UPDATE/DELETE는 admin 만 직접 할 수 있다(059: owner 제외)(이전에는 조직 멤버 누구나 PostgREST로 자기 `role`·`feature_permissions`·직급 권한을 바꿔 관리자 권한을 얻을 수 있었다). 위임자의 변경은 규칙 11이 적용되는 SECURITY DEFINER RPC·local-auth 경로로만 일어난다.
13. **관리자 = admin 만 · 마지막 관리자 보호(오너 결정, migration 059)** — 관리자 권한(사업장 설정·마법사·직급 템플릿·임직원 직접 쓰기·모든 멤버 관리)은 조직 역할 `admin` 만 가진다. `owner`(대표)·`director` 는 직원과 같이 직급·기능 권한·배치로만 권한을 얻고 자동 통과가 없다(`core.member_has_feature_grant` 의 owner 자동 통과 제거, MBO·결재·자원 등 `can_manage_*` 도 admin 만). 조직의 마지막 활성 `admin` 은 강등·비활성·삭제할 수 없다(RPC·트리거 `organization_members_last_admin_guard`·local-auth 409·화면 표시). 조직 생성자·법인 부트스트랩 계정은 `admin` 이 된다. 059 는 관리자 없는 기존 조직을 `core.orgs_without_active_admin()` 로 보고(WARNING)만 하고 자동 승격하지 않는다.

## 9. 알려진 빈틈 및 버그

| # | 구분 | 우선순위 | 내용 |
|---|---|---|---|
| 1 | ✅ 해결 (057) | ~~P0~~ | 위임자는 규칙 11 대상만 재설정 가능(서버 RPC·local-auth·화면). 원래 내용: `core.admin_reset_member_password`는 `members:manage` 보유자(비전권 위임자 포함)에게 **owner 외 모든 멤버(admin 포함)** 의 비밀번호 재설정을 허용한다. 위임자가 관리자 계정을 탈취할 수 있다. 직급 부여 RPC(049)와 달리 상대 권한 비교가 없다 |
| 2 | ✅ 해결 (057) | ~~P0~~ | 위임자 발급은 staff·SELF_ONLY·보유 권한 이내 직급만, 비활성·삭제·직급·기능 권한 변경도 규칙 11 대상만. 원래 내용: `core.admin_provision_member`는 `p_base_role`이 owner만 아니면 `admin`/`manager`도 허용하고 `p_organization_role_id`에 권한 상승 검사가 없다. `members:manage` 위임자가 전권 계정을 만들 수 있다. `admin_deactivate_member`/`admin_delete_member`도 admin 대상 제한이 없다 |
| 3 | ✅ 해결 (057 → 059) | ~~P1~~ | `caller_can_manage_members`·049/053 RPC가 `core.is_full_member_admin_role`로 통일, 059에서 관리자 = admin 만으로 재정의. enum에 `director`/`super_admin`이 없는 점은 그대로(판정만 정합). 원래 내용: 위 RPC들의 서버 게이트(`caller_can_manage_members`)는 role `owner`/`admin`만 보고 `director`/`super_admin`은 보지 않아, 클라이언트(전권 4종)와 판정이 다르다. 또 DB enum은 `owner/admin/manager/staff`뿐이라 `director`·`super_admin`이 실제로 존재하는지 **[불확실]** |
| 4 | ✅ 해결 (057 + 앱 게이트 개방) | ~~P1~~ | 오너 결정(§10-1)에 따라 위임자도 앱에 진입한다(`canEnterOrgAdminApp`: 런처 타일·라우트 게이트·`describeAppPermissionEffectiveState`). 화면은 `resolveOrgAdminDelegation`으로 탭·행 액션을 가진 권한만 보이고, 직급 템플릿 탭은 관리자 전용, 사업장 설정·마법사는 `OrgAdminOnlyRoute`로 관리자 전용 유지, 서버는 규칙 11·12. 원래 내용: 앱 게이트는 전권만 통과시키는데 화면은 `roles:assign`/`org_structure:manage`/`members:manage` 위임자와 일반 멤버(`/my`)를 전제로 설계돼 있다. 위임자는 이 앱에 들어올 수 없어 위임 권한이 UI에서 사실상 쓸모없고, `/my`와 `org_structure:manage` 분기는 도달 불가 코드다 |
| 4-1 | ✅ 해결 (057) | ~~P0~~ | (구현 중 추가 발견) `organization_members`·`organization_roles`의 `tenant_isolation`(ALL, `is_org_member`) 때문에 **조직 멤버 누구나** PostgREST로 자기 `role`을 admin으로, `feature_permissions`·직급 `permissions`를 전권으로 직접 바꿀 수 있어 위 RPC 가드가 우회됐다(rnd01로 재현). 읽기만 멤버에 남기고 쓰기는 owner/admin으로 제한(규칙 12, 059에서 admin 만). `departments`·`department_members`·`staff`는 여전히 멤버 전체 쓰기(#6) |
| 5 | 코드에서 확인 | P1 | `assignDepartmentScope`가 호출하는 RPC `assign_department_member_role`, 가입 신청 RPC(`submit_join_request`, `approve_join_request` 등)의 정의가 `migrations/domain`에 없다(타입 파일에만 존재). 직급 포함 배치를 실행하면 실패할 수 있다 — **[불확실]**: 다른 경로(local-auth 서버)에서 제공하는지 미확인 |
| 6 | 코드에서 확인 | P1 | `move_department`와 `bulk_reassign_department_members`는 `app.is_org_member`만 확인한다. 조직 멤버라면 누구나(일반 직원 포함) 부서 이동·일괄 재배치 RPC를 직접 호출할 수 있다. 부서·부서 인원 테이블의 RLS도 조직 멤버 단위로 보인다(**[불확실]**: `004_core_rls.sql` 전체 미확인) |
| 7 | 코드에서 확인 | P2 | `ROLE_PERMISSION_KEYS`·시드 대표이사 직급에 `ownership:transfer`가 남아 있으나 기능은 제거됐다(059 이후 `owner` 역할도 표시용 라벨). 레거시 키(`billing_invoices`, `passes` 등 학원 시절)도 `EMPTY_ROLE_PERMISSIONS`에 남아 있다 |
| 8 | 추정 | P2 | 비밀번호 재설정이 `app.users`(전역 계정)를 갱신한다. 한 계정이 여러 조직에 속할 수 있다면 한 조직 관리자가 다른 조직에도 영향을 주는 비밀번호를 바꿀 수 있다 |

## 10. 미결 사항 (오너 확인 필요)

1. ~~비전권 위임자가 조직 관리 앱을 쓰게 할 것인가?~~ → **쓰게 한다(오너 결정 2026-12-10)**: 위임자(`members:manage`·`roles:assign`·`org_structure:manage`)는 앱에 진입해 가진 권한의 화면·행 액션만 쓴다. 직급 템플릿 편집·사업장 설정·마법사는 관리자 전용, 서버는 규칙 11·12.
2. ~~위임자가 관리자 계정에 대해 할 수 있는 일의 범위~~ → 규칙 11로 확정(057): 위임자는 본인 이하 일반 직원만, 관리자·팀장·owner는 관리자(admin)만.
3. 가입 신청(`JoinRequestsPanel`) 흐름을 사용할 것인가, 관리자 발급(아이디·초기 비밀번호) 방식만 쓸 것인가?
4. 직급(ACL)·직책·배치 역할의 3중 구조를 유지할 것인가?
5. 퇴사자의 데이터(작성 건의, MBO 목표 등) 처리 방침은? 현재는 소프트 삭제만 한다.
6. ~~누가 관리자인가?~~ → **조직 역할 `admin` 만(오너 결정 2026-12-10, migration 059)**. owner·director 는 직원과 같이 직급·기능 권한으로만 일한다. 관리자 없는 기존 조직은 운영자가 직접 admin 을 지정한다(자동 승격 없음).
