/**
 * 노경 건의함 P0 — 접수 전용 권한이 담당자 권한으로 번지지 않는지, 일반 직원이 타인 건의·작성자를 못 보는지 PG 직접 검증.
 * docs/specs/grievances.md §8 규칙 5·6·10, §9 해결된 빈틈 (migration 058 + 직급 시드 매핑 수정).
 *
 *   npm run test:grievances-p0-pg
 *
 * 호출마다 `SET LOCAL ROLE app_user` + `app.user_id` 로 실제 사용자 권한(RLS)을 검증하고, 마지막에 ROLLBACK 한다.
 * 시드 계정: rnd01·rnd02(사원 직급·일반), rndceo(owner, 담당 키 없음), grievance@ep.local(담당 feature 배정)
 */
import assert from 'node:assert/strict';
import pg from 'pg';

const url =
  process.env.EP_GRIEVANCES_P0_DATABASE_URL?.trim() ||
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

import fs from 'node:fs';

const migration058 = fs.readFileSync(
  new URL('../migrations/domain/058_grievance_create_only_not_manager.sql', import.meta.url),
  'utf8',
);

try {
  await client.query('BEGIN');
  await asSystem();

  const rnd01 = await userIdOf('rnd01');
  const rnd02 = await userIdOf('rnd02');
  const ceo = await userIdOf('rndceo');
  const duty = await userIdOf('grievance@ep.local');
  const orgId = String(
    await scalar(
      `SELECT organization_id FROM core.organization_members WHERE user_id = $1 AND is_active AND deleted_at IS NULL LIMIT 1`,
      [rnd01],
    ),
  );

  // ── 직급 데이터: 접수 전용 직급은 담당자 권한이 없어야 한다(시드 매핑 수정 + 058) ─────────────
  const memberRole = (
    await client.query(`SELECT permissions FROM core.organization_roles WHERE tenant_id = $1 AND name = '사원'`, [orgId])
  ).rows[0]?.permissions;
  assert.ok(memberRole, '사원 직급 시드 필요');
  assert.notEqual(memberRole.grievances_manage, true, '사원 직급에 grievances_manage 가 켜져 있으면 안 된다');
  assert.notEqual(memberRole['feedbacks:read_all'], true, '사원 직급에 feedbacks:read_all 이 켜져 있으면 안 된다');
  ok('시드된 사원(접수 전용) 직급에 노경 담당 권한 없음');

  const canManage = async (uid) =>
    (await run(uid, `SELECT app.can_manage_grievances($1) AS v`, [orgId])).rows[0].v;
  assert.equal(await canManage(rnd01), false, '사원은 담당자가 아님');
  assert.equal(await canManage(ceo), true, '`*` 직급(대표이사)은 manage 토큰 포함 → 담당 가능(정당)');
  assert.equal(await canManage(duty), true, '담당 feature 배정자는 담당자');
  ok('app.can_manage_grievances — 사원 false, `*` 직급·담당자 true');

  // ── 058 데이터 마이그레이션: 정확히 접수 전용 직급만 회수, 멱등 ────────────────────────────
  const GM = { grievances_manage: true, 'feedbacks:read_all': true };
  // 다른 직급이 있는 조직에서 재현하기 위해 임시 조직을 만든다(이름 '사원' 중복 방지)
  const tmpOrg = String(
    (await client.query(`INSERT INTO core.organizations (name, slug) VALUES ('p0-tmp-org', 'p0-tmp-' || substr(gen_random_uuid()::text, 1, 8)) RETURNING id`)).rows[0].id,
  );
  const mkTmpRole = async (name, perms) =>
    String(
      (
        await client.query(
          `INSERT INTO core.organization_roles (tenant_id, name, permissions, rank_order)
           VALUES ($1, $2, $3::jsonb, 900) RETURNING id`,
          [tmpOrg, name, JSON.stringify(perms)],
        )
      ).rows[0].id,
    );
  const buggyMember = await mkTmpRole('사원', { passes: true, attendance: true, booking: true, 'rnd_portal:access': true, ...GM });
  const fullPower = await mkTmpRole('대표이사', { passes: true, booking: true, 'roles:assign': true, 'members:manage': true, ...GM });
  const dutyRole = await mkTmpRole('노경 담당', { attendance: true, ...GM });
  const tmpOrg2 = String(
    (await client.query(`INSERT INTO core.organizations (name, slug) VALUES ('p0-tmp-org2', 'p0-tmp2-' || substr(gen_random_uuid()::text, 1, 8)) RETURNING id`)).rows[0].id,
  );
  const memberWithAdmin = String(
    (
      await client.query(
        `INSERT INTO core.organization_roles (tenant_id, name, permissions, rank_order)
         VALUES ($1, '사원', $2::jsonb, 900) RETURNING id`,
        [tmpOrg2, JSON.stringify({ booking: true, 'members:manage': true, ...GM })],
      )
    ).rows[0].id,
  );
  const permsOf = async (id) =>
    (await client.query(`SELECT permissions FROM core.organization_roles WHERE id = $1`, [id])).rows[0].permissions;

  await client.query(migration058);
  assert.equal((await permsOf(buggyMember)).grievances_manage, false, '접수 전용 사원 직급에서 회수');
  assert.equal((await permsOf(buggyMember))['feedbacks:read_all'], false);
  assert.equal((await permsOf(buggyMember)).booking, true, '다른 권한은 유지');
  assert.equal((await permsOf(fullPower)).grievances_manage, true, '전권/위임 직급은 유지');
  assert.equal((await permsOf(dutyRole)).grievances_manage, true, '업무형 담당 직급은 유지');
  assert.equal((await permsOf(memberWithAdmin)).grievances_manage, true, 'members:manage 보유 사원은 유지');
  const snapshot = JSON.stringify([await permsOf(buggyMember), await permsOf(fullPower), await permsOf(dutyRole)]);
  await client.query(migration058);
  assert.equal(
    JSON.stringify([await permsOf(buggyMember), await permsOf(fullPower), await permsOf(dutyRole)]),
    snapshot,
    '재실행해도 결과 동일(멱등)',
  );
  ok('058 — 접수 전용 직급만 회수, 전권·업무형·위임 직급 유지, 멱등');

  // ── 데이터: 사원 2명 기명 + 익명 1건 + 타 조직 1건 ───────────────────────────────────────
  const insertGrievance = async (org, author, visibility, ticket, pinHash = null) =>
    String(
      (
        await client.query(
          `INSERT INTO core.anonymous_grievances
             (organization_id, author_user_id, visibility, ticket_code, access_pin_hash, subject_title, incident_content)
           VALUES ($1, $2, $3, $4, $5, 'p0 제목', 'p0 내용 열 글자 이상입니다') RETURNING id`,
          [org, author, visibility, ticket, pinHash],
        )
      ).rows[0].id,
    );
  const g1 = await insertGrievance(orgId, rnd01, 'named', 'P0-0001');
  const g2 = await insertGrievance(orgId, rnd02, 'named', 'P0-0002');
  const gAnon = await insertGrievance(orgId, null, 'anonymous', 'P0-0003', 'x');
  const gOther = await insertGrievance(tmpOrg, null, 'anonymous', 'P0-0004', 'x');
  const idsOf = async (uid, extraWhere = '') =>
    (await run(uid, `SELECT id FROM core.anonymous_grievances WHERE ticket_code LIKE 'P0-%' ${extraWhere}`)).rows.map((r) => String(r.id));

  // ── 일반 직원: 본인 건만 ─────────────────────────────────────────────────────────────────
  assert.deepEqual(await idsOf(rnd01), [g1], 'rnd01 은 본인 건만(타인·익명·타 조직 불가)');
  assert.deepEqual(await idsOf(rnd02), [g2], 'rnd02 는 본인 건만');
  ok('일반 직원은 본인 기명 건의만 조회 — 타인·익명·타 조직 건의 불가');

  const own = await run(rnd01, `SELECT author_user_id FROM core.anonymous_grievances WHERE id = $1`, [g1]);
  assert.equal(String(own.rows[0].author_user_id), rnd01);
  assert.equal((await run(rnd01, `SELECT author_user_id FROM core.anonymous_grievances WHERE id = $1`, [g2])).rowCount, 0, '타인 건의의 author_user_id 조회 불가');
  assert.equal((await run(rnd01, `SELECT author_user_id FROM core.anonymous_grievances WHERE author_user_id = $1`, [rnd02])).rowCount, 0, '작성자 값으로 타인 건 탐색 불가');
  ok('타인 건의의 작성자(author_user_id)를 조회·탐색할 수 없다');

  await expectRows('일반 직원은 타인 건의 수정 불가', rnd01, `UPDATE core.anonymous_grievances SET investigation_feedback = 'x' WHERE id = $1`, [g2], 0);
  await expectRows('일반 직원은 타인 건의 삭제 불가', rnd01, `DELETE FROM core.anonymous_grievances WHERE id = $1`, [g2], 0);
  await expectRows('일반 직원은 익명 건의 수정 불가', rnd01, `UPDATE core.anonymous_grievances SET status = 'DISMISSED' WHERE id = $1`, [gAnon], 0);
  await expectError(
    '일반 직원은 타인 명의로 접수 불가',
    rnd01,
    `INSERT INTO core.anonymous_grievances (organization_id, author_user_id, visibility, ticket_code, subject_title, incident_content)
     VALUES ($1, $2, 'named', 'P0-9999', 't', '내용 열 글자 이상입니다 확인')`,
    [orgId, rnd02],
    /row-level security|policy/i,
  );
  const inq = (uid, id) =>
    run(uid, `SELECT core.inquire_anonymous_grievance($1, $2, NULL) AS r`, [orgId, id]).then((r) => r.rows[0].r);
  assert.equal((await inq(rnd01, 'P0-0002')).error, 'FORBIDDEN', '접수코드 조회로도 타인 기명 건 열람 불가');
  assert.equal((await inq(rnd01, 'P0-0001')).ok, true, '본인 기명 건은 접수코드 조회 가능');
  ok('타인 건 수정·삭제·사칭 접수·접수코드 조회 모두 거부');

  // ── 전권(owner) 담당 키 없음: 열람 불가 (규칙 6) ────────────────────────────────────────
  await client.query(
    `UPDATE core.organization_members SET organization_role_id = NULL WHERE user_id = $1 AND organization_id = $2`,
    [ceo, orgId],
  );
  assert.equal(await canManage(ceo), false, 'owner 도 담당 키가 없으면 담당자가 아님');
  assert.deepEqual(await idsOf(ceo), [], 'owner 도 담당 키가 없으면 0건');
  ok('전권(owner)도 담당 키 없이는 건의 열람 불가');

  // ── 담당자: 같은 조직 전체 + 작성자, 타 조직은 불가 ─────────────────────────────────────
  const mgrIds = (await idsOf(duty)).sort();
  assert.deepEqual(mgrIds, [g1, g2, gAnon].sort(), '담당자는 조직 내 전체(기명·익명) 건의');
  const mgrAuthors = (await run(duty, `SELECT author_user_id FROM core.anonymous_grievances WHERE id = ANY($1::uuid[])`, [[g1, g2]])).rows.map((r) => String(r.author_user_id)).sort();
  assert.deepEqual(mgrAuthors, [rnd01, rnd02].sort(), '담당자는 기명 건의 작성자를 본다');
  assert.ok(!(await idsOf(duty)).includes(gOther), '담당자도 타 조직 건의는 불가');
  await expectRows('담당자는 회신(수정) 가능', duty, `UPDATE core.anonymous_grievances SET investigation_feedback = '회신', status = 'RESOLVED' WHERE id = $1`, [g1], 1);
  assert.equal((await inq(duty, 'P0-0002')).ok, true, '담당자는 접수코드 조회로 기명 건 상세 열람');
  ok('담당자는 조직 내 전체·작성자 열람과 회신 가능, 타 조직은 불가');

  await client.query('ROLLBACK');
  console.info(`verify-grievances-p0-pg: ok (${passed} checks)`);
} catch (err) {
  await client.query('ROLLBACK').catch(() => undefined);
  console.error('verify-grievances-p0-pg: FAIL', err);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
