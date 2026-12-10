/**
 * 조직 관리(org_admin) P0 — 임직원 관리 위임자 권한 상승 방지 PG 직접 검증.
 * docs/specs/org_admin.md §8 규칙 5·7·8, §9 P0 #1·#2 (migration 057).
 *
 *   npm run test:org-admin-p0-pg
 *
 * 실제 사용자 권한으로 검증하기 위해 호출마다 `SET LOCAL ROLE app_user` + `app.user_id` 를 바꾼다.
 * 모든 변경은 마지막에 ROLLBACK 되므로 DB에 남지 않는다.
 *
 * 059 이후: 관리자 = admin 만. owner(rndceo·ceo@ep.local)는 직급 권한만 가진다 — rndceo 의 대표이사 직급은
 *           members:manage·roles:assign 을 가져 '위임자'로 동작한다.
 * 시드 계정: rndceo(owner·대표이사 직급), pmcmadmin(admin), ga@ep.local(admin), rndhead(manager·DESCENDANTS),
 *           rnd01~03(staff·사원), member@ep.local(staff·사원 → 테스트에서 members:manage·roles:assign 위임 부여)
 */
import assert from 'node:assert/strict';
import pg from 'pg';

const url =
  process.env.EP_ORG_ADMIN_P0_DATABASE_URL?.trim() ||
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

/** 실행 결과 rowCount (에러는 그대로 throw) */
async function run(userId, sql, params = []) {
  await client.query('SAVEPOINT s');
  try {
    await as(userId);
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
  if (pattern) {
    assert.match(String(error.message), pattern, `${label}: unexpected error ${error.message}`);
  }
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

const DENY = /권한 상승 방지/;

try {
  await client.query('BEGIN');
  await asSystem();

  // ── 시드 사용자·조직 ────────────────────────────────────────────────────
  const owner = await userIdOf('rndceo');
  const admin = await userIdOf('pmcmadmin');
  const delegate = await userIdOf('member@ep.local');
  const plain = await userIdOf('rnd03');
  const orgId = String(
    await scalar(
      `SELECT organization_id FROM core.organization_members WHERE user_id = $1 AND is_active AND deleted_at IS NULL LIMIT 1`,
      [owner],
    ),
  );
  const memberIdOf = async (loginId) => {
    const uid = await userIdOf(loginId);
    const id = await scalar(
      `SELECT id FROM core.organization_members WHERE user_id = $1 AND organization_id = $2 AND deleted_at IS NULL LIMIT 1`,
      [uid, orgId],
    );
    assert.ok(id, `member missing: ${loginId}`);
    return String(id);
  };
  const mOwner = await memberIdOf('ceo@ep.local');
  const mAdminGa = await memberIdOf('ga@ep.local');
  const mManager = await memberIdOf('rndhead');
  const mStaff1 = await memberIdOf('rnd01');
  const mStaff2 = await memberIdOf('rnd02');
  const mStaff3 = await memberIdOf('rnd03');
  const mStaffPlain = await memberIdOf('staff@ep.local');
  const mDelegate = await memberIdOf('member@ep.local');

  // 위임자: 일반 직원(staff·사원) + members:manage·roles:assign 기능 위임
  await client.query(
    `UPDATE core.organization_members
       SET feature_permissions = COALESCE(feature_permissions, '{}'::jsonb)
         || '{"members:manage": true, "roles:assign": true}'::jsonb
     WHERE id = $1`,
    [mDelegate],
  );
  // 위임자에게 없는 권한을 가진 일반 직원(rnd02: mbo:goals:write)
  await client.query(
    `UPDATE core.organization_members
       SET feature_permissions = COALESCE(feature_permissions, '{}'::jsonb) || '{"mbo:goals:write": true}'::jsonb
     WHERE id = $1`,
    [mStaff2],
  );
  const roleOf = async (name) =>
    String(await scalar(`SELECT id FROM core.organization_roles WHERE tenant_id = $1 AND name = $2 LIMIT 1`, [orgId, name]));
  const roleStaff = await roleOf('사원');
  const roleBujang = await roleOf('부장');
  const deptId = String(
    await scalar(`SELECT department_id FROM core.department_members WHERE member_id = $1 LIMIT 1`, [mManager]),
  );

  // ── 순수 헬퍼 ───────────────────────────────────────────────────────────
  assert.deepEqual(
    (await scalar(
      `SELECT core.member_privilege_keys('{"members_manage": true, "company_app:mbo": true, "x": false}'::jsonb, '{"roles:manage": true}'::jsonb)`,
    )).sort(),
    ['members:manage', 'roles:assign'],
  );
  // 059: 관리자 = admin 만 (super_admin 은 조직 역할 enum 에 없는 플랫폼 운영자 값 — 조직 관리자로 보지 않는다)
  assert.equal(await scalar(`SELECT core.is_full_member_admin_role('admin')`), true);
  assert.equal(await scalar(`SELECT core.is_full_member_admin_role('owner')`), false);
  assert.equal(await scalar(`SELECT core.is_full_member_admin_role('director')`), false);
  assert.equal(await scalar(`SELECT core.is_full_member_admin_role('super_admin')`), false);
  assert.equal(await scalar(`SELECT core.is_full_member_admin_role('manager')`), false);
  ok('core.member_privilege_keys / is_full_member_admin_role — 별칭 정규화·company_app 제외');

  // ── caller_can_admin_member (UI 게이트) ─────────────────────────────────
  const canAdmin = async (actor, target) =>
    (await run(actor, `SELECT core.caller_can_admin_member($1, $2) AS v`, [orgId, target])).rows[0].v;
  assert.equal(await canAdmin(delegate, mStaff1), true, '위임자 → 동급 사원');
  assert.equal(await canAdmin(delegate, mAdminGa), false, '위임자 → 관리자');
  assert.equal(await canAdmin(delegate, mManager), false, '위임자 → 팀장(manager·DESCENDANTS)');
  assert.equal(await canAdmin(delegate, mOwner), false, '위임자 → 대표');
  assert.equal(await canAdmin(delegate, mStaff2), false, '위임자 → 미보유 권한 보유 직원');
  assert.equal(await canAdmin(admin, mAdminGa), true, '전권 관리자 → 관리자');
  assert.equal(await canAdmin(admin, mManager), true, '전권 관리자 → 팀장');
  assert.equal(await canAdmin(admin, mOwner), true, '관리자 → owner 멤버 허용(059: owner = 일반 멤버)');
  assert.equal(await canAdmin(owner, mAdminGa), false, 'owner(직급 위임자) → 관리자 금지(059)');
  ok('core.caller_can_admin_member — 위임자(owner 포함)는 staff·권한 부분집합만, 관리자(admin)는 전부');

  // ── P0 #1 비밀번호 재설정 ───────────────────────────────────────────────
  const reset = (actor, target) =>
    run(actor, `SELECT core.admin_reset_member_password($1, $2, 'NewPass!234')`, [orgId, target]);
  await expectError('위임자 → 관리자(ga) 비밀번호 재설정 거부', delegate, `SELECT core.admin_reset_member_password($1, $2, 'NewPass!234')`, [orgId, mAdminGa], DENY);
  await expectError('위임자 → 팀장(manager) 비밀번호 재설정 거부', delegate, `SELECT core.admin_reset_member_password($1, $2, 'NewPass!234')`, [orgId, mManager], DENY);
  await expectError('위임자 → 미보유 권한 직원 비밀번호 재설정 거부', delegate, `SELECT core.admin_reset_member_password($1, $2, 'NewPass!234')`, [orgId, mStaff2], DENY);
  await expectError('위임자 → 대표 비밀번호 재설정 거부', delegate, `SELECT core.admin_reset_member_password($1, $2, 'NewPass!234')`, [orgId, mOwner], DENY);
  await expectError('권한 없는 직원 비밀번호 재설정 거부', plain, `SELECT core.admin_reset_member_password($1, $2, 'NewPass!234')`, [orgId, mStaff1], /권한이 없습니다/);
  await reset(delegate, mStaff1);
  ok('위임자 → 동급 사원(rnd01) 비밀번호 재설정 허용');
  await reset(admin, mAdminGa);
  await reset(admin, mManager);
  ok('관리자(admin) → 관리자·팀장 비밀번호 재설정 허용');
  await expectError('owner(직급 위임자) → 관리자 비밀번호 재설정 거부(059)', owner, `SELECT core.admin_reset_member_password($1, $2, 'NewPass!234')`, [orgId, mAdminGa], DENY);

  // ── P0 #2 발급(provision) ───────────────────────────────────────────────
  const provisionSql = `SELECT core.admin_provision_member($1, $2, 'InitPass!234', $3, $4::core.member_role, $5::uuid, $6::uuid, $7)`;
  await expectError('위임자 admin 계정 발급 거부', delegate, provisionSql, [orgId, 'p0.dg.admin', 'p0', 'admin', null, null, 'SELF_ONLY'], DENY);
  await expectError('위임자 manager 계정 발급 거부', delegate, provisionSql, [orgId, 'p0.dg.mgr', 'p0', 'manager', null, null, 'SELF_ONLY'], DENY);
  await expectError('위임자 조직장(DESCENDANTS) 배치 발급 거부', delegate, provisionSql, [orgId, 'p0.dg.lead', 'p0', 'staff', null, deptId, 'DESCENDANTS'], DENY);
  await expectError('위임자 미보유 권한 직급(부장) 발급 거부', delegate, provisionSql, [orgId, 'p0.dg.bujang', 'p0', 'staff', roleBujang, null, 'SELF_ONLY'], DENY);
  await expectError('owner 발급은 누구도 불가', admin, provisionSql, [orgId, 'p0.ad.owner', 'p0', 'owner', null, null, 'SELF_ONLY'], /대표이사/);
  const dgStaff = await run(delegate, provisionSql, [orgId, 'p0.dg.staff', 'p0', 'staff', roleStaff, deptId, 'SELF_ONLY']);
  assert.equal(dgStaff.rowCount, 1);
  ok('위임자 → staff·사원·SELF_ONLY 발급 허용');
  await run(admin, provisionSql, [orgId, 'p0.ad.mgr', 'p0', 'manager', roleBujang, deptId, 'DESCENDANTS']);
  await run(admin, provisionSql, [orgId, 'p0.ad.admin', 'p0', 'admin', null, null, 'SELF_ONLY']);
  ok('관리자 → manager(조직장)·admin 발급 허용');
  await expectError('owner(직급 위임자) admin 계정 발급 거부(059)', owner, provisionSql, [orgId, 'p0.ow.admin', 'p0', 'admin', null, null, 'SELF_ONLY'], DENY);

  // ── 054 비활성·삭제 ─────────────────────────────────────────────────────
  await expectError('위임자 → 관리자 비활성 거부', delegate, `SELECT core.admin_deactivate_member($1, $2, false)`, [orgId, mAdminGa], DENY);
  await expectError('위임자 → 팀장 삭제 거부', delegate, `SELECT core.admin_delete_member($1, $2)`, [orgId, mManager], DENY);
  await expectError('위임자 → 관리자 삭제 거부', delegate, `SELECT core.admin_delete_member($1, $2)`, [orgId, mAdminGa], DENY);
  await run(delegate, `SELECT core.admin_deactivate_member($1, $2, false)`, [orgId, mStaff3]);
  await run(delegate, `SELECT core.admin_deactivate_member($1, $2, true)`, [orgId, mStaff3]);
  await run(delegate, `SELECT core.admin_delete_member($1, $2)`, [orgId, mStaffPlain]);
  ok('위임자 → 일반 직원 비활성·재활성·삭제 허용');
  await run(admin, `SELECT core.admin_deactivate_member($1, $2, false)`, [orgId, mAdminGa]);
  ok('관리자 → 다른 관리자 비활성 허용(관리자가 남아 있음)');
  await run(admin, `SELECT core.admin_deactivate_member($1, $2, false)`, [orgId, mOwner]);
  await run(admin, `SELECT core.admin_deactivate_member($1, $2, true)`, [orgId, mOwner]);
  ok('관리자 → owner 멤버 비활성·재활성 허용(059: owner = 일반 멤버)');

  // ── 049 직급 부여 / 053 기능 권한 ──────────────────────────────────────
  await expectError('위임자 → 팀장 직급 변경 거부', delegate, `SELECT core.assign_or_revoke_member_role($1, $2, 'p0')`, [mManager, roleStaff], DENY);
  await expectError('위임자 → 미보유 권한 직급(부장) 부여 거부', delegate, `SELECT core.assign_or_revoke_member_role($1, $2, 'p0')`, [mStaff1, roleBujang], DENY);
  await run(delegate, `SELECT core.assign_or_revoke_member_role($1, $2, 'p0')`, [mStaff1, roleStaff]);
  ok('위임자 → 동급 사원 직급(사원) 부여 허용');
  await expectError('위임자 → 관리자 기능 권한 변경 거부', delegate, `SELECT core.grant_member_feature_permission($1, 'company_app:mbo', false)`, [mAdminGa], DENY);
  await expectError('위임자 → 미보유 기능 권한(mbo:goals:write) 부여 거부', delegate, `SELECT core.grant_member_feature_permission($1, 'mbo:goals:write', true)`, [mStaff1], DENY);
  await run(delegate, `SELECT core.grant_member_feature_permission($1, 'company_app:mbo', false)`, [mStaff1]);
  await run(delegate, `SELECT core.grant_member_feature_permission($1, 'members:manage', true)`, [mStaff1]);
  ok('위임자 → 동급 직원 앱 차단·보유 권한(members:manage) 부여 허용');
  await run(admin, `SELECT core.grant_member_feature_permission($1, 'mbo:goals:write', true)`, [mManager]);
  ok('전권 → 팀장 기능 권한 부여 허용');

  // ── caller_can_manage_members (P1 #3 정합) ─────────────────────────────
  assert.equal((await run(delegate, `SELECT core.caller_can_manage_members($1) AS v`, [orgId])).rows[0].v, true);
  assert.equal((await run(plain, `SELECT core.caller_can_manage_members($1) AS v`, [orgId])).rows[0].v, false);
  ok('core.caller_can_manage_members — 위임자 true, 일반 직원 false');

  // ── 직접 쓰기 차단(057 RLS): 멤버가 PostgREST 로 스스로 전권을 얻을 수 없다 ───────────────
  await expectRows('일반 직원: 본인 role 직접 UPDATE 불가', plain, `UPDATE core.organization_members SET role = 'admin' WHERE user_id = $1`, [plain], 0);
  await expectRows('일반 직원: 본인 feature_permissions 직접 UPDATE 불가', plain, `UPDATE core.organization_members SET feature_permissions = '{"members:manage": true}' WHERE user_id = $1`, [plain], 0);
  await expectRows('위임자: 타인 role 직접 UPDATE 불가', delegate, `UPDATE core.organization_members SET role = 'admin' WHERE id = $1`, [mStaff1], 0);
  await expectRows('위임자: 본인 role 직접 UPDATE 불가', delegate, `UPDATE core.organization_members SET role = 'admin' WHERE id = $1`, [mDelegate], 0);
  await expectRows('위임자: 멤버 직접 DELETE 불가', delegate, `DELETE FROM core.organization_members WHERE id = $1`, [mStaff1], 0);
  await expectError(
    '일반 직원: 멤버 직접 INSERT 불가',
    plain,
    `INSERT INTO core.organization_members (organization_id, user_id, role) VALUES ($1, $2, 'admin')`,
    [orgId, owner],
    /row-level security|policy|duplicate/i,
  );
  await expectRows('일반 직원: 직급 템플릿 permissions 직접 UPDATE 불가', plain, `UPDATE core.organization_roles SET permissions = permissions || '{"roles:assign": true}'::jsonb WHERE id = $1`, [roleStaff], 0);
  await expectRows('위임자: 직급 템플릿 직접 UPDATE 불가', delegate, `UPDATE core.organization_roles SET permissions = permissions || '{"roles:assign": true}'::jsonb WHERE id = $1`, [roleStaff], 0);
  await expectError(
    '위임자: 직급 템플릿 직접 INSERT 불가',
    delegate,
    `INSERT INTO core.organization_roles (tenant_id, name, permissions, rank_order) VALUES ($1, 'p0-root', '{"roles:assign": true}'::jsonb, 1)`,
    [orgId],
    /row-level security|policy/i,
  );
  assert.ok((await run(plain, `SELECT 1 FROM core.organization_members WHERE organization_id = $1`, [orgId])).rowCount > 1, '읽기는 멤버 전체 유지');
  assert.ok((await run(plain, `SELECT 1 FROM core.organization_roles WHERE tenant_id = $1`, [orgId])).rowCount > 1, '직급 목록 읽기 유지');
  await expectRows('전권(admin): 직급 템플릿 직접 UPDATE 허용', admin, `UPDATE core.organization_roles SET description = 'p0' WHERE id = $1`, [roleStaff], 1);
  await expectRows('관리자(admin): 멤버 직접 UPDATE 허용', admin, `UPDATE core.organization_members SET updated_at = now() WHERE id = $1`, [mStaff1], 1);
  await expectRows('owner: 멤버 직접 UPDATE 불가(059)', owner, `UPDATE core.organization_members SET updated_at = now() WHERE id = $1`, [mStaff1], 0);
  await expectRows('owner: 직급 템플릿 직접 UPDATE 불가(059)', owner, `UPDATE core.organization_roles SET description = 'p0' WHERE id = $1`, [roleStaff], 0);
  ok('organization_members / organization_roles 직접 쓰기는 관리자(admin)만, 읽기는 멤버 전체');

  await client.query('ROLLBACK');
  console.info(`verify-org-admin-p0-pg: ok (${passed} checks)`);
} catch (err) {
  await client.query('ROLLBACK').catch(() => undefined);
  console.error('verify-org-admin-p0-pg: FAIL', err);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
