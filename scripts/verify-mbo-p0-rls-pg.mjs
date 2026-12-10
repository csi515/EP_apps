/**
 * MBO P0 권한·잠금 PG 직접 검증 (RLS + 트리거 + RPC). docs/specs/mbo.md §9 규칙 8·9·12·14·19, G1·G2·G4·G5·G6·G18.
 *
 *   npm run test:mbo-p0-rls-pg
 *
 * 실제 사용자 권한으로 검증하기 위해 트랜잭션마다 `SET LOCAL ROLE app_user` + `app.user_id` 를 바꾼다.
 * 모든 변경은 마지막에 ROLLBACK 되므로 DB에 남지 않는다.
 *
 * env: DATABASE_URL / EP_LOCAL_AUTH_DATABASE_URL (시드 적용 DB, superuser 또는 app_user 멤버 역할)
 * 시드 계정: rndceo(owner), rndhead(연구개발그룹 DESCENDANTS), rndlead(연구개발1팀 DESCENDANTS),
 *           rnd01·rnd02(연구개발1팀 SELF_ONLY), member@ep.local(일반), mbo@ep.local(mbo:goals:write 위임, manager)
 */
import assert from 'node:assert/strict';
import pg from 'pg';

const url =
  process.env.EP_MBO_P0_DATABASE_URL?.trim() ||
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

try {
  await client.query('BEGIN');
  await asSystem();

  // ── 순수 잠금 판정 (G6, 규칙 12·13) ─────────────────────────────────────
  const lockedOn = (enabled, m, d, forced, on) =>
    scalar(`SELECT core.mbo_goals_locked_on($1, $2, $3, $4, $5::date)`, [enabled, m, d, forced, on]);
  assert.equal(await lockedOn(true, 1, 31, null, '2026-01-31'), false);
  assert.equal(await lockedOn(true, 1, 31, null, '2026-02-01'), true);
  assert.equal(await lockedOn(false, 1, 31, null, '2026-06-01'), false);
  assert.equal(await lockedOn(true, 2, 31, null, '2026-02-28'), false, '월말 보정(2/31 → 2/28)');
  assert.equal(await lockedOn(true, 2, 31, null, '2026-03-01'), true);
  assert.equal(await lockedOn(true, 1, 31, 2027, '2027-01-01'), true, '1월 1일 즉시 잠금');
  assert.equal(await lockedOn(true, 1, 31, 2026, '2027-01-01'), false, '전년도 즉시 잠금은 다음 해 목표 설정 기간을 막지 않음');
  assert.equal(await lockedOn(false, 1, 31, 2027, '2027-01-01'), false, '해제(잠금 꺼짐)가 우선');
  ok('core.mbo_goals_locked_on — 잠금일·월말 보정·1월 1일 즉시 잠금');

  // ── 시드 사용자·조직 ────────────────────────────────────────────────────
  const ceo = await userIdOf('rndceo');
  const head = await userIdOf('rndhead');
  const lead = await userIdOf('rndlead');
  const m1 = await userIdOf('rnd01');
  const m2 = await userIdOf('rnd02');
  const plain = await userIdOf('member@ep.local');
  const delegate = await userIdOf('mbo@ep.local');
  const orgId = String(
    await scalar(
      `SELECT organization_id FROM core.organization_members WHERE user_id = $1 AND is_active AND deleted_at IS NULL LIMIT 1`,
      [ceo],
    ),
  );

  const setCycle = async ({ enabled, forcedYear }) => {
    await client.query(
      `INSERT INTO core.mbo_cycle_settings (organization_id, goal_lock_enabled, goal_lock_month, goal_lock_day, goal_lock_forced_year)
       VALUES ($1, $2, 1, 31, $3)
       ON CONFLICT (organization_id) DO UPDATE
         SET goal_lock_enabled = EXCLUDED.goal_lock_enabled,
             goal_lock_month = 1, goal_lock_day = 31,
             goal_lock_forced_year = EXCLUDED.goal_lock_forced_year`,
      [orgId, enabled, forcedYear],
    );
  };

  const insertGoal = async (ownerId, title, visibility = 'PRIVATE') => {
    const res = await client.query(
      `INSERT INTO core.mbo_objectives (organization_id, owner_id, owner_name, title, success_criteria, target_value,
         start_date, target_date, status, weight, visibility_type)
       VALUES ($1, $2, 'p0', $3, 'kpi', '목표치 10건', current_date, current_date, 'draft', 40, $4)
       RETURNING id`,
      [orgId, ownerId, title, visibility],
    );
    return String(res.rows[0].id);
  };

  // ── 잠금 해제 상태: 쓰기 권한 (G1·G2) ──────────────────────────────────
  await setCycle({ enabled: false, forcedYear: null });
  assert.equal(await scalar(`SELECT core.mbo_goals_locked_now($1)`, [orgId]), false);
  const g1 = await insertGoal(m1, 'p0-member-goal');
  const updTitle = `UPDATE core.mbo_objectives SET title = title || '!' WHERE id = $1`;
  const updStatus = `UPDATE core.mbo_objectives SET status = 'submitted' WHERE id = $1`;

  await expectRows('G1: 같은 팀 동료는 남의 목표를 수정할 수 없음', m2, updTitle, [g1], 0);
  await expectRows('G1: 조직도 밖 일반 멤버도 수정할 수 없음', plain, updTitle, [g1], 0);
  await expectRows('담당자 본인은 잠금 전 수정 가능', m1, updTitle, [g1], 1);
  await expectRows('담당 팀장(DESCENDANTS)은 팀원 목표 상태 변경 가능(승인 경로)', lead, updStatus, [g1], 1);
  await expectRows('상위 조직장(그룹장)도 하위 팀원 목표 쓰기 가능', head, updTitle, [g1], 1);
  // 위임자는 SELECT 정책상 볼 수 있는 목표만 대상이 된다(PRIVATE 남의 목표는 보이지도 않음)
  const gPublic = await insertGoal(m1, 'p0-member-public-goal', 'PUBLIC');
  await expectRows('mbo:goals:write 위임자는 (볼 수 있는) 남의 목표 쓰기 가능', delegate, updTitle, [gPublic], 1);
  await expectRows('일반 멤버는 공개 목표라도 남의 목표는 수정 불가', plain, updTitle, [gPublic], 0);
  await expectRows('admin/owner 는 쓰기 가능', ceo, updTitle, [g1], 1);

  await expectError(
    'G2: 팀장도 공개 범위는 바꿀 수 없음',
    lead,
    `UPDATE core.mbo_objectives SET visibility_type = 'PUBLIC' WHERE id = $1`,
    [g1],
    /forbidden/,
  );
  await expectRows(
    'G2: 담당자 본인은 공개 범위 변경 가능',
    m1,
    `UPDATE core.mbo_objectives SET visibility_type = 'PARTIAL' WHERE id = $1`,
    [g1],
    1,
  );
  const m2Member = String(
    await scalar(`SELECT id FROM core.organization_members WHERE user_id = $1 AND organization_id = $2`, [m2, orgId]),
  );
  const insShare = `INSERT INTO core.mbo_objective_shares (organization_id, objective_id, shared_with_member_id) VALUES ($1, $2, $3)`;
  await expectError('G2: 남이 공유 대상을 추가할 수 없음', m2, insShare, [orgId, g1, m2Member], /row-level security/);
  await expectRows('G2: 담당자는 공유 대상 추가 가능', m1, insShare, [orgId, g1, m2Member], 1);

  const softDelete = `SELECT core.soft_delete_mbo_objective($1, 'p0 삭제')`;
  await expectError('G2: 동료는 삭제 RPC 거부', m2, softDelete, [g1], /forbidden/);
  await expectError('G2: 팀장도 삭제 RPC 거부(담당자·관리자만)', lead, softDelete, [g1], /forbidden/);
  await expectError(
    'G2: 직접 UPDATE 로 deleted_at 설정도 거부',
    lead,
    `UPDATE core.mbo_objectives SET deleted_at = now() WHERE id = $1`,
    [g1],
    /forbidden/,
  );

  const revise = `SELECT core.revise_mbo_goal($1, '목표치 12건', current_date, '미달', '정정')`;
  await expectError('G5: 동료는 revise RPC 거부', m2, revise, [g1], /forbidden/);
  await expectRows('잠금 전 담당자 revise RPC 허용', m1, revise, [g1], 1);

  const insOther = `INSERT INTO core.mbo_objectives (organization_id, owner_id, owner_name, title, start_date, target_date)
                    VALUES ($1, $2, 'x', 'p0-other', current_date, current_date)`;
  await expectError('G1: 동료 명의로 목표 생성 불가', m2, insOther, [orgId, m1], /row-level security/);
  await expectRows('잠금 전 멤버 본인 목표 생성 가능', m1, insOther, [orgId, m1], 1);

  await expectRows(
    '일반 멤버는 사이클 설정(잠금 토글)을 바꿀 수 없음',
    m1,
    `UPDATE core.mbo_cycle_settings SET goal_lock_enabled = true WHERE organization_id = $1`,
    [orgId],
    0,
  );
  await expectRows(
    '조직장은 사이클 설정 변경 가능(D8)',
    lead,
    `UPDATE core.mbo_cycle_settings SET goal_lock_enabled = false WHERE organization_id = $1`,
    [orgId],
    1,
  );

  // ── 잠금 상태 (G4·G5·G18, D3·D8·D11) ──────────────────────────────────
  const year = Number(await scalar(`SELECT EXTRACT(YEAR FROM core.mbo_today())::int`));
  await setCycle({ enabled: true, forcedYear: year });
  assert.equal(await scalar(`SELECT core.mbo_goals_locked_now($1)`, [orgId]), true);
  ok('즉시 잠금 연도 = 올해 → 지금 잠금 (G6)');

  const lockedPattern = /mbo_goal_locked/;
  await expectError('D3: 잠금 중 담당자 본인 내용 수정 거부', m1, updTitle, [g1], lockedPattern);
  await expectError(
    'D8: 잠금 중 팀장의 팀원 목표 비중 수정 거부',
    lead,
    `UPDATE core.mbo_objectives SET weight = 50 WHERE id = $1`,
    [g1],
    lockedPattern,
  );
  await expectError('D8: 잠금 중 owner/admin 도 내용 수정 거부', ceo, updTitle, [g1], lockedPattern);
  await expectError(
    'D8: 잠금 중 target_value 직접 수정 거부',
    delegate,
    `UPDATE core.mbo_objectives SET target_value = 'x' WHERE id = $1`,
    [gPublic],
    lockedPattern,
  );
  await expectError('G5: 잠금 중 revise RPC 거부(담당자)', m1, revise, [g1], lockedPattern);
  await expectError('G5: 잠금 중 revise RPC 거부(admin)', ceo, revise, [g1], lockedPattern);
  await expectRows(
    '잠금 중에도 상태·진척(내용 아님)은 변경 가능',
    m1,
    `UPDATE core.mbo_objectives SET status = 'submitted', progress_rate = 30 WHERE id = $1`,
    [g1],
    1,
  );

  const insOwn = (uid) => [
    `INSERT INTO core.mbo_objectives (organization_id, owner_id, owner_name, title, start_date, target_date)
     VALUES ($1, $2, 'x', 'p0-locked-create', current_date, current_date)`,
    [orgId, uid],
  ];
  await expectError('D11: 잠금 중 일반 멤버 목표 등록 거부', m1, ...insOwn(m1), /mbo_goal_locked_create|row-level security/);
  await expectError(
    'D11: 잠금 중 위임자(manager, 조직장 아님)도 등록 거부',
    delegate,
    ...insOwn(delegate),
    /mbo_goal_locked_create|row-level security/,
  );
  await expectRows('D11: 잠금 중 조직장(팀장) 등록 허용', lead, ...insOwn(lead), 1);
  await expectRows('D11: 잠금 중 조직장(그룹장) 등록 허용', head, ...insOwn(head), 1);
  await expectRows('D11: 잠금 중 owner/admin 등록 허용', ceo, ...insOwn(ceo), 1);

  const ctx = async (uid) => (await run(uid, `SELECT core.mbo_viewer_context($1) AS c`, [orgId])).rows[0].c;
  const memberCtx = await ctx(m1);
  assert.equal(memberCtx.goals_locked, true);
  assert.equal(memberCtx.can_create_goal_now, false);
  assert.equal(memberCtx.is_org_head, false);
  const leadCtx = await ctx(lead);
  assert.equal(leadCtx.is_org_head, true);
  assert.equal(leadCtx.can_create_goal_now, true);
  const delegateCtx = await ctx(delegate);
  assert.equal(delegateCtx.has_goals_write, true);
  assert.equal(delegateCtx.is_admin, false);
  assert.equal(delegateCtx.can_create_goal_now, false);
  ok('core.mbo_viewer_context — 화면 게이트가 서버 판정과 같음');

  // 기본 정책(설정 행 없음) = 켜짐 1/31
  await client.query(`DELETE FROM core.mbo_cycle_settings WHERE organization_id = $1`, [orgId]);
  const expectedDefault = await scalar(
    `SELECT core.mbo_goals_locked_on(true, 1, 31, NULL, core.mbo_today())`,
  );
  assert.equal(await scalar(`SELECT core.mbo_goals_locked_now($1)`, [orgId]), expectedDefault);
  ok('설정 행이 없으면 기본 잠금일(1/31) 규칙');

  await client.query('ROLLBACK');
  console.info(`verify-mbo-p0-rls-pg: ok (${passed} checks)`);
} catch (err) {
  await client.query('ROLLBACK').catch(() => undefined);
  console.error('verify-mbo-p0-rls-pg: FAIL', err);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
