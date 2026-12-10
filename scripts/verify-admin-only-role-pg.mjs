/**
 * 관리자 = admin 역할만 (오너 결정, migration 059) — PG 직접 검증.
 *
 *   npm run test:admin-only-role-pg
 *
 * 실제 사용자 권한으로 검증하기 위해 호출마다 `SET LOCAL ROLE app_user` + `app.user_id` 를 바꾼다.
 * 모든 변경은 마지막에 ROLLBACK 되므로 DB에 남지 않는다.
 *
 * 시드 계정: admin@ep.local·pmcmadmin·ga@ep.local(admin), rndceo(owner·대표이사 직급·본사 DESCENDANTS),
 *           ceo@ep.local(owner·임원 직급), rnd01(staff·사원), grievance@ep.local(staff·건의함 담당)
 */
import assert from 'node:assert/strict';
import pg from 'pg';

const url =
  process.env.EP_ADMIN_ONLY_DATABASE_URL?.trim() ||
  process.env.EP_LOCAL_AUTH_DATABASE_URL?.trim() ||
  process.env.DATABASE_URL?.trim() ||
  'postgresql://ep:ep@127.0.0.1:54329/ep_local';

const pool = new pg.Pool({ connectionString: url, max: 1 });
const client = await pool.connect();
let passed = 0;

function ok(label) {
  passed += 1;
  console.info(`  ok - ${label}`);
}

async function asSystem() {
  await client.query('RESET ROLE');
  await client.query(`SELECT set_config('app.user_id', '', true)`);
}

async function as(userId) {
  await client.query('RESET ROLE');
  await client.query(`SELECT set_config('app.user_id', $1, true)`, [userId]);
  await client.query('SET LOCAL ROLE app_user');
}

async function run(userId, sql, params = []) {
  await client.query('SAVEPOINT s');
  try {
    if (userId) await as(userId);
    const res = await client.query(sql, params);
    await client.query('RELEASE SAVEPOINT s');
    return res;
  } catch (err) {
    await client.query('ROLLBACK TO SAVEPOINT s');
    throw err;
  } finally {
    await asSystem();
  }
}

async function val(userId, sql, params = []) {
  const res = await run(userId, sql, params);
  return Object.values(res.rows[0] ?? {})[0];
}

async function expectRows(label, userId, sql, params, expected) {
  const res = await run(userId, sql, params);
  assert.equal(res.rowCount, expected, `${label}: rowCount ${res.rowCount} != ${expected}`);
  ok(label);
}

async function expectError(label, userId, sql, params, pattern) {
  let error = null;
  try {
    await run(userId, sql, params);
  } catch (err) {
    error = err;
  }
  assert.ok(error, `${label}: expected error`);
  if (pattern) assert.match(String(error.message), pattern, `${label}: unexpected error ${error.message}`);
  ok(`${label} (거부: ${String(error.message).slice(0, 60)})`);
}

async function scalar(sql, params = []) {
  const res = await client.query(sql, params);
  return Object.values(res.rows[0] ?? {})[0];
}

async function userIdOf(loginId) {
  const id = await scalar(
    `SELECT id FROM app.users WHERE lower(coalesce(login_id, email)) = $1 OR lower(email) = $1 LIMIT 1`,
    [loginId],
  );
  assert.ok(id, `seed user missing: ${loginId}`);
  return String(id);
}

const LAST_ADMIN = /마지막 관리자/;

try {
  await client.query('BEGIN');
  await asSystem();

  const admin = await userIdOf('admin@ep.local');
  const adminPmcm = await userIdOf('pmcmadmin');
  const adminGa = await userIdOf('ga@ep.local');
  const ownerCeo = await userIdOf('rndceo'); // 대표이사 직급(members:manage·roles:assign) + 본사 DESCENDANTS
  const ownerBare = await userIdOf('ceo@ep.local'); // 테스트에서 직급 제거 → 직급·기능 권한 없는 owner
  const staff = await userIdOf('rnd01');
  const grievanceDuty = await userIdOf('grievance@ep.local');
  const orgId = String(
    await scalar(`SELECT organization_id FROM core.organization_members WHERE user_id = $1 AND deleted_at IS NULL LIMIT 1`, [admin]),
  );
  const memberIdOf = async (uid, org = orgId) =>
    String(await scalar(`SELECT id FROM core.organization_members WHERE user_id = $1 AND organization_id = $2 AND deleted_at IS NULL`, [uid, org]));
  const mAdmin = await memberIdOf(admin);
  const mAdminPmcm = await memberIdOf(adminPmcm);
  const mAdminGa = await memberIdOf(adminGa);
  const mOwnerBare = await memberIdOf(ownerBare);
  const mStaff = await memberIdOf(staff);
  const roleStaff = String(await scalar(`SELECT id FROM core.organization_roles WHERE tenant_id = $1 AND name = '사원'`, [orgId]));
  await client.query(`UPDATE core.organization_members SET organization_role_id = NULL, feature_permissions = '{}'::jsonb WHERE id = $1`, [mOwnerBare]);

  // ── SoT 헬퍼 ─────────────────────────────────────────────────────────────
  for (const [role, expected] of [['admin', true], ['owner', false], ['director', false], ['manager', false], ['staff', false], ['super_admin', false]]) {
    assert.equal(await scalar(`SELECT core.is_org_administrator_role($1)`, [role]), expected, role);
  }
  assert.equal(await val(admin, `SELECT app.is_org_administrator($1)`, [orgId]), true);
  assert.equal(await val(ownerCeo, `SELECT app.is_org_administrator($1)`, [orgId]), false);
  assert.equal(await val(ownerCeo, `SELECT app.is_org_admin_or_owner($1)`, [orgId]), false, '호환 이름도 admin 만');
  ok('core.is_org_administrator_role / app.is_org_administrator — admin 만 (owner·director·super_admin 아님)');

  // ── owner 는 관리자 화면·쓰기 불가 ─────────────────────────────────────────
  // 사업장 설정 저장(organizations UPDATE) = 설정 화면의 서버 경계
  await expectRows('owner: 사업장 설정(organizations) 수정 불가', ownerCeo, `UPDATE core.organizations SET updated_at = now() WHERE id = $1`, [orgId], 0);
  await expectRows('admin: 사업장 설정(organizations) 수정 허용', admin, `UPDATE core.organizations SET updated_at = now() WHERE id = $1`, [orgId], 1);
  await expectRows('owner: 직급 템플릿(organization_roles) 직접 수정 불가', ownerCeo, `UPDATE core.organization_roles SET description = 'x' WHERE id = $1`, [roleStaff], 0);
  await expectError(
    'owner: 직급 템플릿 직접 추가 불가',
    ownerCeo,
    `INSERT INTO core.organization_roles (tenant_id, name, permissions, rank_order) VALUES ($1, 'adm-only-x', '{}'::jsonb, 950)`,
    [orgId],
    /row-level security|policy/i,
  );
  await expectRows('admin: 직급 템플릿 직접 수정 허용', admin, `UPDATE core.organization_roles SET description = 'x' WHERE id = $1`, [roleStaff], 1);
  await expectRows('owner: 멤버(organization_members) 직접 수정 불가', ownerCeo, `UPDATE core.organization_members SET role = 'admin' WHERE id = $1`, [mStaff], 0);
  await expectRows('owner: 본인을 admin 으로 직접 승격 불가', ownerBare, `UPDATE core.organization_members SET role = 'admin' WHERE id = $1`, [mOwnerBare], 0);

  // 비밀번호 재설정: 직급 없는 owner 는 불가, 직급 위임 owner 는 사원만(규칙 11), admin 은 관리자 대상도 가능
  await expectError('직급 없는 owner: 사원 비밀번호 재설정 불가', ownerBare, `SELECT core.admin_reset_member_password($1, $2, 'NewPass!234')`, [orgId, mStaff], /권한이 없습니다/);
  await expectError('직급 위임 owner(rndceo): 관리자 비밀번호 재설정 불가', ownerCeo, `SELECT core.admin_reset_member_password($1, $2, 'NewPass!234')`, [orgId, mAdminGa], /권한 상승 방지/);
  await run(ownerCeo, `SELECT core.admin_reset_member_password($1, $2, 'NewPass!234')`, [orgId, mStaff]);
  ok('직급 위임 owner(rndceo): 사원 비밀번호 재설정은 직급 권한으로 허용');
  await run(admin, `SELECT core.admin_reset_member_password($1, $2, 'NewPass!234')`, [orgId, mAdminGa]);
  await run(admin, `SELECT core.admin_reset_member_password($1, $2, 'NewPass!234')`, [orgId, mOwnerBare]);
  ok('admin: 다른 관리자·owner 비밀번호 재설정 허용(owner = 일반 멤버)');
  assert.equal(await val(ownerBare, `SELECT core.caller_can_manage_members($1)`, [orgId]), false);
  assert.equal(await val(admin, `SELECT core.caller_can_manage_members($1)`, [orgId]), true);
  ok('core.caller_can_manage_members — 직급 없는 owner false, admin true');

  // 발급: owner 는 admin 계정을 만들 수 없다
  const provisionSql = `SELECT core.admin_provision_member($1, $2, 'InitPass!234', $3, $4::core.member_role, NULL, NULL, 'SELF_ONLY')`;
  await expectError('직급 위임 owner: admin 계정 발급 불가', ownerCeo, provisionSql, [orgId, 'adm.only.ow', 'x', 'admin'], /권한 상승 방지/);
  await expectError('owner 역할 발급은 누구도 불가', admin, provisionSql, [orgId, 'adm.only.own', 'x', 'owner'], /대표이사/);
  await run(admin, provisionSql, [orgId, 'adm.only.ad', 'x', 'admin']);
  ok('admin: admin 계정 발급 허용');

  // ── 앱·기능 접근 ───────────────────────────────────────────────────────────
  assert.equal(await val(ownerBare, `SELECT core.can_access_company_app($1, 'org_admin')`, [orgId]), false);
  assert.equal(await val(ownerCeo, `SELECT core.can_access_company_app($1, 'org_admin')`, [orgId]), true, '직급 위임 키(members:manage)');
  assert.equal(await val(admin, `SELECT core.can_access_company_app($1, 'org_admin')`, [orgId]), true);
  assert.equal(await val(staff, `SELECT core.can_access_company_app($1, 'org_admin')`, [orgId]), false);
  assert.equal(await val(ownerBare, `SELECT core.can_access_company_app($1, 'mbo')`, [orgId]), true, 'MBO 는 직원처럼 기본 허용');
  ok('core.can_access_company_app — org_admin 은 admin·위임자만, owner 는 직원과 같다');

  assert.equal(await val(ownerBare, `SELECT core.can_write_mbo_goals($1)`, [orgId]), false);
  assert.equal(await val(admin, `SELECT core.can_write_mbo_goals($1)`, [orgId]), true);
  assert.equal(await val(ownerCeo, `SELECT (core.mbo_viewer_context($1)->>'is_admin')::boolean`, [orgId]), false);
  assert.equal(await val(admin, `SELECT (core.mbo_viewer_context($1)->>'is_admin')::boolean`, [orgId]), true);
  ok('MBO 관리자 판정 — admin 만 (owner 는 직급·조직도 배치로만)');

  assert.equal(await val(ownerBare, `SELECT core.can_manage_approvals($1)`, [orgId]), false);
  assert.equal(await val(admin, `SELECT core.can_manage_approvals($1)`, [orgId]), true);
  assert.equal(await val(ownerBare, `SELECT core.member_has_feature_grant($1, 'shuttle:manage')`, [orgId]), false);
  assert.equal(await val(ownerCeo, `SELECT core.member_has_feature_grant($1, 'shuttle:manage')`, [orgId]), true, '직급 권한');
  assert.equal(await val(ownerBare, `SELECT app.can_manage_grievances($1)`, [orgId]), false);
  assert.equal(await val(admin, `SELECT app.can_manage_grievances($1)`, [orgId]), false, '건의함은 직무만(055) — admin 도 직무 없이는 아님');
  assert.equal(await val(grievanceDuty, `SELECT app.can_manage_grievances($1)`, [orgId]), true);
  ok('결재·기능 권한·건의함 담당 — owner 자동 통과 없음');

  // ── 잠금 방지: 마지막 활성 관리자 ──────────────────────────────────────────
  // 관리자 3명 → admin@ep.local 이 pmcmadmin 비활성 → ga 강등(직접 UPDATE, 시스템) → admin@ep.local 이 마지막
  await run(admin, `SELECT core.admin_deactivate_member($1, $2, false)`, [orgId, mAdminPmcm]);
  await run(null, `UPDATE core.organization_members SET role = 'staff' WHERE id = $1`, [mAdminGa]);
  // 위 단계에서 발급한 adm.only.ad 관리자도 비활성
  const mProvAdmin = String(await scalar(`SELECT m.id FROM core.organization_members m JOIN app.users u ON u.id = m.user_id WHERE u.login_id = 'adm.only.ad'`));
  await run(admin, `SELECT core.admin_deactivate_member($1, $2, false)`, [orgId, mProvAdmin]);
  assert.equal(await scalar(`SELECT core.member_is_last_active_admin($1, $2)`, [orgId, mAdmin]), true);
  ok('관리자가 남아 있으면 다른 관리자 비활성·강등 허용 → admin@ep.local 이 마지막 관리자');

  await expectError('마지막 관리자 강등(role 변경) 불가 — 트리거', null, `UPDATE core.organization_members SET role = 'staff' WHERE id = $1`, [mAdmin], LAST_ADMIN);
  await expectError('마지막 관리자 비활성 불가 — 트리거', null, `UPDATE core.organization_members SET is_active = false WHERE id = $1`, [mAdmin], LAST_ADMIN);
  await expectError('마지막 관리자 소프트 삭제 불가 — 트리거', null, `UPDATE core.organization_members SET deleted_at = now() WHERE id = $1`, [mAdmin], LAST_ADMIN);
  await expectError('마지막 관리자 행 DELETE 불가 — 트리거', null, `DELETE FROM core.organization_members WHERE id = $1`, [mAdmin], LAST_ADMIN);
  await expectError('마지막 관리자 본인 직접 강등 불가 (PostgREST 경로)', admin, `UPDATE core.organization_members SET role = 'staff' WHERE id = $1`, [mAdmin], LAST_ADMIN);
  // RPC: 위임자(rndceo)가 시도해도 마지막 관리자 메시지가 먼저
  await expectError('RPC admin_deactivate_member: 마지막 관리자 비활성 불가', ownerCeo, `SELECT core.admin_deactivate_member($1, $2, false)`, [orgId, mAdmin], LAST_ADMIN);
  await expectError('RPC admin_delete_member: 마지막 관리자 삭제 불가', ownerCeo, `SELECT core.admin_delete_member($1, $2)`, [orgId, mAdmin], LAST_ADMIN);
  // 다른 관리자를 다시 세우면 강등 가능
  await run(admin, `SELECT core.admin_deactivate_member($1, $2, true)`, [orgId, mAdminPmcm]);
  await expectRows('관리자가 둘이면 직접 강등 허용', null, `UPDATE core.organization_members SET role = 'staff' WHERE id = $1`, [mAdmin], 1);
  ok('잠금 방지 — 마지막 활성 관리자는 강등·비활성·삭제 불가(RPC·트리거), 다른 관리자가 있으면 허용');

  // 조직 삭제(cascade)는 막지 않는다
  const tmpOrg = String(await scalar(`INSERT INTO core.organizations (name, industry_type, slug, settings, is_active, public_code) VALUES ('adm-only-tmp', 'personal_plant_ops', 'adm-only-tmp', '{}'::jsonb, true, '') RETURNING id`));
  await client.query(`INSERT INTO core.organization_members (organization_id, user_id, role, is_active) VALUES ($1, $2, 'admin', true)`, [tmpOrg, staff]);
  await expectRows('관리자 1명뿐인 조직 삭제(ON DELETE CASCADE)는 허용', null, `DELETE FROM core.organizations WHERE id = $1`, [tmpOrg], 1);

  // ── 관리자 없는 조직 보고(승격 없음) ────────────────────────────────────────
  const ownerOnlyOrg = String(await scalar(`INSERT INTO core.organizations (name, industry_type, slug, settings, is_active, public_code) VALUES ('adm-only-owner-only', 'personal_plant_ops', 'adm-only-oo', '{}'::jsonb, true, '') RETURNING id`));
  await client.query(`INSERT INTO core.organization_members (organization_id, user_id, role, is_active) VALUES ($1, $2, 'owner', true)`, [ownerOnlyOrg, ownerBare]);
  const report = await client.query(`SELECT organization_id::text, owner_members FROM core.orgs_without_active_admin()`);
  const row = report.rows.find((r) => r.organization_id === ownerOnlyOrg);
  assert.ok(row, 'owner-only org reported');
  assert.equal(Number(row.owner_members), 1);
  assert.ok(!report.rows.some((r) => r.organization_id === orgId), '시드 조직은 관리자 있음');
  assert.equal(await scalar(`SELECT role::text FROM core.organization_members WHERE organization_id = $1`, [ownerOnlyOrg]), 'owner', '자동 승격 없음');
  await expectError('core.orgs_without_active_admin 은 운영자 전용(app_user 실행 불가)', staff, `SELECT * FROM core.orgs_without_active_admin()`, [], /permission denied/);
  ok('core.orgs_without_active_admin — 관리자 없는 조직 보고, 자동 승격 없음');

  // ── 조직 생성자는 admin ───────────────────────────────────────────────────
  const created = String(
    await val(staff, `SELECT core.create_organization('adm-only-new', '000-00-00000', '홍길동', NULL, '서울', '제조')`),
  );
  const creatorRole = await scalar(
    `SELECT role::text FROM core.organization_members WHERE organization_id = (SELECT id FROM core.organizations WHERE name = 'adm-only-new' ORDER BY created_at DESC LIMIT 1) AND user_id = $1`,
    [staff],
  );
  assert.ok(created);
  assert.equal(creatorRole, 'admin');
  ok('core.create_organization — 생성자는 admin(관리자 없는 조직 방지)');

  await client.query('ROLLBACK');
  console.info(`verify-admin-only-role-pg: ok (${passed} checks)`);
} catch (err) {
  await client.query('ROLLBACK').catch(() => {});
  console.error('verify-admin-only-role-pg: FAIL', err);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
