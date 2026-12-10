# 조직 관리 · 권한 개념

런처 앱 **조직 관리** (`org_admin`, `/workspace/org-admin`)가 임직원·조직도·직급·앱/담당 배정의 SoT입니다.

## 셸 IA (4탭)

| 탭 | 경로 | SoT |
|----|------|-----|
| 임직원 | `/workspace/org-admin/members` | 목록·등록·개인 직급/앱 시트 |
| 조직도 | `/workspace/org-admin/organization` | 부서·인원 배치 + 보드에서 ACL 직급 부여 |
| 직급·권한 | `/workspace/org-admin/roles` | 직급 템플릿(`rank_order`·권한 매트릭스) |
| 앱·담당 | `/workspace/org-admin/access?mode=apps\|duties` | 앱/duty 일괄 배정 |

기본 진입: 관리자(`canManageRoles` \| `canManageOrgStructure`) → `members`. 일반 멤버만 셸 진입 시 → `/my`(내 권한, 사이드바 비표시). 구 `app-access/assign|duties`는 `/access?mode=`로 redirect.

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

조직 멤버는 게시 앱을 기본 이용 가능. `company_app:* = false`로만 개별 차단. **조직 관리(`org_admin`)** 는 전권(`owner`/`admin`/`director`/`super_admin`) 또는 위임자(`members:manage`·`roles:assign`·`org_structure:manage` 보유)만 — 클라이언트 `canEnterOrgAdminApp`. 서버 `can_access_company_app('org_admin')`은 멤버면 true이고 실제 제한은 각 RPC·RLS(규칙 11·12)가 건다.

## 전원 오픈 앱

`training` · `sop_risk`는 `openToAllMembers` — 조직 멤버면 런처·게이트·(DB) 관리 RPC 허용. 배정 UI에서 제외.

## 서버 SoT (P0 · migration 049)

| 객체 | 역할 |
|------|------|
| `core.assign_or_revoke_member_role(p_target_member_id, p_new_role_id, p_reason)` | 멤버 `organization_role_id` 부여/회수. `roles:assign`·전권 게이트 + 위임·상승 방지 |
| `core.grant_member_feature_permission(p_target_member_id, p_feature_key, p_enabled)` | `feature_permissions` 키 부여(true) / 회수(키 삭제). 관리자·`roles:assign` 게이트 |
| `core.can_access_company_app(p_org_id, p_app_id text)` | 클라이언트 `canAccessCompanyApp` 골격(기본 허용 · `company_app:*` 명시 false 차단 · `org_admin` 은 멤버 true — 클라이언트 게이트는 전권+위임자, 서버 RPC·RLS가 실제 제한) |
| `core.can_write_mbo_goals` | 기존 `mbo:goals:write` **OR** `company_app:mbo`(및 `can_access_company_app(..., 'mbo')`) |

클라이언트는 PostgREST 경로에서 위 RPC를 호출하고, 로컬 인증에서는 `server/local-auth`가 동일 게이트를 유지한다. `organization_roles.rank_order`는 005에서 도입·049에서 `IF NOT EXISTS` 보강.

앱 배정 UI(`StaffAccessAppHomeView`) KPI·칩·필터는 **실효 접근** 기준이며, 토글은 명시 `company_app:*`만 켜고 끈다. 직급/담당으로만 허용이면 토글 비활성.

## 후속 (미구현)

- 나머지 capability RLS에 `can_access_company_app` 전면 연동
- capability 매니페스트 SSOT로 시드·카탈로그·배정 옵션 생성
- 단일 access evaluator로 `canManage*` 통합
- staffAccess 경로 rename·설정 마법사·팔레트 전면 재설계
