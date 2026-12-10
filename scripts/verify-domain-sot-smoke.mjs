/**
 * 도메인 SoT 스모크 (Postgres + PostgREST 필수).
 * PGlite-only 환경에서는 실패한다 — Docker: npm run db:up:stack
 *
 * env:
 *   EP_AUTH_API_BASE=http://127.0.0.1:8787/api/local-auth
 *   EP_POSTGREST_URL=http://127.0.0.1:3001
 *   EP_STAGING_EMAIL / EP_STAGING_PASSWORD
 */
const AUTH = (
  process.env.EP_AUTH_API_BASE || 'http://127.0.0.1:8787/api/local-auth'
).replace(/\/$/, '');
const PGRST = (process.env.EP_POSTGREST_URL || 'http://127.0.0.1:3001').replace(/\/$/, '');
// 059: 관리자 권한은 admin 역할만 — 스모크 기본 계정은 관리자(admin@ep.local). owner(rndceo)는 직급 권한만 가진다.
const email = (process.env.EP_STAGING_EMAIL || 'admin@ep.local').trim().toLowerCase();
const password = process.env.EP_STAGING_PASSWORD || 'EpTest123!';
const anon = process.env.VITE_SUPABASE_ANON_KEY || 'ep-anon';

function fail(msg, detail) {
  console.error(msg, detail ?? '');
  process.exit(1);
}

async function auth(path, init = {}) {
  const res = await fetch(`${AUTH}${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });
  const body = await res.json().catch(() => ({}));
  return { res, body };
}

async function pgrst(path, token, init = {}) {
  const res = await fetch(`${PGRST}${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      apikey: anon,
      Authorization: `Bearer ${token}`,
      Prefer: 'return=representation',
      ...(init.headers || {}),
    },
  });
  const text = await res.text();
  let body = {};
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    body = { raw: text };
  }
  return { res, body };
}

function assertOk(label, result, allowStatuses = [200, 201]) {
  if (!allowStatuses.includes(result.res.status)) {
    fail(`${label} failed`, { status: result.res.status, body: result.body });
  }
  console.info(label, result.res.status);
}

async function loginAs(loginId) {
  const result = await auth('/login', {
    method: 'POST',
    body: JSON.stringify({ email: loginId, password }),
  });
  if (!result.res.ok || !result.body.access_token || !result.body.user?.id) {
    fail(`login failed (${loginId})`, result.body);
  }
  return {
    token: result.body.access_token,
    userId: String(result.body.user.id),
    loginId,
  };
}

const login = await loginAs(email);
const token = login.token;
const userId = login.userId;
console.info('login ok', login.loginId, 'jwt_len=', token.length);

/** SOP 검토자 — 승인자(대표)와 달라야 함 (041 harden) */
const reviewerLogin = await loginAs(process.env.EP_STAGING_REVIEWER || 'rndhead');
const reviewerToken = reviewerLogin.token;
const reviewerUserId = reviewerLogin.userId;
console.info('reviewer login ok', reviewerLogin.loginId);

const memberships = await auth('/memberships', {
  headers: { Authorization: `Bearer ${token}` },
});
const orgId = memberships.body.memberships?.[0]?.organization_id;
if (!orgId) fail('no organization', memberships.body);
console.info('memberships', memberships.body.memberships?.length, 'org=', orgId);

let orgs;
try {
  orgs = await pgrst(`/organizations?id=eq.${orgId}&select=id,name`, token);
} catch (err) {
  fail(
    'PostgREST unreachable — run `npm run db:up:stack` (Postgres+PostgREST). PGlite is not accepted for domain smoke.',
    err instanceof Error ? err.message : err
  );
}
assertOk('postgrest organizations', orgs, [200]);

/** 직책 마스터·배치 position_title 컬럼 (050–052). 마이그레이션 이후 생성 조직은 시드 누락 가능 → 자가치유 upsert */
const POSITION_SEED_ROWS = [
  { name: '대표이사', is_org_leader: true, scope_hint: 'DESCENDANTS', sort_order: 10 },
  { name: '센터장', is_org_leader: true, scope_hint: 'DESCENDANTS', sort_order: 20 },
  { name: '그룹장', is_org_leader: true, scope_hint: 'DESCENDANTS', sort_order: 30 },
  { name: '실장', is_org_leader: true, scope_hint: 'DESCENDANTS', sort_order: 40 },
  { name: '부장', is_org_leader: true, scope_hint: 'DESCENDANTS', sort_order: 50 },
  { name: '팀장', is_org_leader: true, scope_hint: 'DESCENDANTS', sort_order: 60 },
  { name: '파트장', is_org_leader: true, scope_hint: 'DESCENDANTS', sort_order: 70 },
  { name: '사무국장', is_org_leader: true, scope_hint: 'DESCENDANTS', sort_order: 80 },
  { name: '섹션장', is_org_leader: true, scope_hint: 'DESCENDANTS', sort_order: 90 },
  { name: '공장장', is_org_leader: true, scope_hint: 'DESCENDANTS', sort_order: 100 },
  { name: '구성원', is_org_leader: false, scope_hint: 'SELF_ONLY', sort_order: 200 },
  { name: '전사 열람', is_org_leader: false, scope_hint: 'GLOBAL', sort_order: 210 },
];

async function loadPositionTitles() {
  return pgrst(
    `/organization_position_titles?organization_id=eq.${orgId}&select=id,name,scope_hint,is_org_leader,sort_order&order=sort_order.asc&limit=20`,
    token,
  );
}

let positionTitles = await loadPositionTitles();
assertOk('organization_position_titles select', positionTitles, [200]);
let positionRows = Array.isArray(positionTitles.body) ? positionTitles.body : [];
if (positionRows.length === 0) {
  const seedUpsert = await pgrst(
    '/organization_position_titles?on_conflict=organization_id,name',
    token,
    {
      method: 'POST',
      headers: {
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify(
        POSITION_SEED_ROWS.map((row) => ({
          organization_id: orgId,
          ...row,
        })),
      ),
    },
  );
  assertOk('organization_position_titles seed upsert', seedUpsert, [200, 201, 204]);
  positionTitles = await loadPositionTitles();
  assertOk('organization_position_titles re-select', positionTitles, [200]);
  positionRows = Array.isArray(positionTitles.body) ? positionTitles.body : [];
}
if (positionRows.length === 0) {
  fail('organization_position_titles empty after seed upsert', positionTitles.body);
}
const hasMemberTitle = positionRows.some((r) => r?.name === '구성원');
const hasLeaderHint = positionRows.some((r) => r?.scope_hint === 'DESCENDANTS');
if (!hasMemberTitle || !hasLeaderHint) {
  fail('organization_position_titles missing expected seeds', positionRows);
}
console.info('organization_position_titles', positionRows.length);

const deptMembersCol = await pgrst(
  `/department_members?organization_id=eq.${orgId}&select=id,member_id,department_id,position_title,scope_type&limit=5`,
  token,
);
assertOk('department_members position_title select', deptMembersCol, [200]);

/** 직책→scope 동기화 + ACL 직급 불변 (배치가 있을 때만) */
const dmRows = Array.isArray(deptMembersCol.body) ? deptMembersCol.body : [];
const dmTarget = dmRows.find((r) => r?.id && r?.member_id && r?.department_id);
if (dmTarget?.id) {
  const memberBefore = await pgrst(
    `/organization_members?id=eq.${dmTarget.member_id}&select=id,organization_role_id`,
    token,
  );
  assertOk('organization_members before position patch', memberBefore, [200]);
  const roleBefore = Array.isArray(memberBefore.body)
    ? memberBefore.body[0]?.organization_role_id
    : memberBefore.body?.organization_role_id;

  const patchLeader = await pgrst(`/department_members?id=eq.${dmTarget.id}`, token, {
    method: 'PATCH',
    body: JSON.stringify({ position_title: '팀장', scope_type: 'DESCENDANTS' }),
  });
  assertOk('department_members position leader patch', patchLeader, [200, 204]);

  const dmAfterLeader = await pgrst(
    `/department_members?id=eq.${dmTarget.id}&select=id,position_title,scope_type`,
    token,
  );
  assertOk('department_members after leader select', dmAfterLeader, [200]);
  const leaderRow = Array.isArray(dmAfterLeader.body) ? dmAfterLeader.body[0] : dmAfterLeader.body;
  if (leaderRow?.position_title !== '팀장' || leaderRow?.scope_type !== 'DESCENDANTS') {
    fail('position→scope leader sync failed', leaderRow);
  }

  const patchMember = await pgrst(`/department_members?id=eq.${dmTarget.id}`, token, {
    method: 'PATCH',
    body: JSON.stringify({ position_title: '구성원', scope_type: 'SELF_ONLY' }),
  });
  assertOk('department_members position member patch', patchMember, [200, 204]);

  const memberAfter = await pgrst(
    `/organization_members?id=eq.${dmTarget.member_id}&select=id,organization_role_id`,
    token,
  );
  assertOk('organization_members after position patch', memberAfter, [200]);
  const roleAfter = Array.isArray(memberAfter.body)
    ? memberAfter.body[0]?.organization_role_id
    : memberAfter.body?.organization_role_id;
  if (roleBefore !== roleAfter) {
    fail('position patch must not change organization_role_id', { roleBefore, roleAfter });
  }
  console.info('position→scope sync ok; ACL role unchanged');
} else {
  console.info('department_members empty — skip position→scope sync assertion');
}

const meal = await pgrst('/rpc/ensure_meal_survey_settings', token, {
  method: 'POST',
  body: JSON.stringify({ p_org: orgId }),
});
assertOk('meal rpc', meal, [200, 201]);

const approval = await pgrst('/approval_requests', token, {
  method: 'POST',
  body: JSON.stringify({
    organization_id: orgId,
    title: 'domain-smoke-approval',
    requester_id: userId,
    requester_name: 'smoke',
    status: 'draft',
    content: {},
    total_steps: 1,
    current_step_order: 1,
  }),
});
assertOk('approval insert', approval, [200, 201]);

async function insertPendingApprovalWithStep(title) {
  const req = await pgrst('/approval_requests', token, {
    method: 'POST',
    body: JSON.stringify({
      organization_id: orgId,
      title,
      requester_id: userId,
      requester_name: 'smoke',
      status: 'pending',
      content: {},
      total_steps: 1,
      current_step_order: 1,
    }),
  });
  assertOk(`approval pending insert ${title}`, req, [200, 201]);
  const requestId = Array.isArray(req.body) ? req.body[0]?.id : req.body?.id;
  if (!requestId) fail('approval pending id missing', req.body);
  const step = await pgrst('/approval_steps', token, {
    method: 'POST',
    body: JSON.stringify({
      organization_id: orgId,
      request_id: requestId,
      step_order: 1,
      step_type: 'approval',
      approver_id: userId,
      approver_name: 'smoke',
      status: 'pending',
    }),
  });
  assertOk(`approval step insert ${title}`, step, [200, 201]);
  const stepId = Array.isArray(step.body) ? step.body[0]?.id : step.body?.id;
  if (!stepId) fail('approval step id missing', step.body);
  return { requestId, stepId };
}

const approvalPending = await insertPendingApprovalWithStep(
  `domain-smoke-approval-pending-${Date.now().toString().slice(-6)}`,
);
const approvalApprove = await pgrst('/rpc/process_approval_step_atomic', token, {
  method: 'POST',
  body: JSON.stringify({
    p_request_id: approvalPending.requestId,
    p_step_id: approvalPending.stepId,
    p_action: 'approve',
    p_comment: 'domain-smoke approve',
    p_signature_url: null,
  }),
});
assertOk('approval approve rpc', approvalApprove, [200, 201]);

const approvalRejectSeed = await insertPendingApprovalWithStep(
  `domain-smoke-approval-reject-${Date.now().toString().slice(-6)}`,
);
const approvalReject = await pgrst('/rpc/process_approval_step_atomic', token, {
  method: 'POST',
  body: JSON.stringify({
    p_request_id: approvalRejectSeed.requestId,
    p_step_id: approvalRejectSeed.stepId,
    p_action: 'reject',
    p_comment: 'domain-smoke reject',
    p_signature_url: null,
  }),
});
assertOk('approval reject rpc', approvalReject, [200, 201]);

const today = new Date().toISOString().slice(0, 10);
const periodYm = today.slice(0, 7);

// MBO 사이클: 날짜와 무관하게 검증하도록 잠금을 명시적으로 풀고(잠금 전 직접 수정), 끝에 즉시 잠금 → 수정 거부를 확인한다 (056).
const cycleBefore = await pgrst(`/mbo_cycle_settings?organization_id=eq.${orgId}&select=*`, token);
assertOk('mbo cycle settings read', cycleBefore, [200]);
const cycleRowBefore = Array.isArray(cycleBefore.body) ? cycleBefore.body[0] ?? null : null;
async function upsertMboCycle(fields, label) {
  const result = await pgrst('/mbo_cycle_settings?on_conflict=organization_id', token, {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
    body: JSON.stringify({ organization_id: orgId, goal_lock_month: 1, goal_lock_day: 31, ...fields }),
  });
  assertOk(label, result, [200, 201]);
}
await upsertMboCycle({ goal_lock_enabled: false, goal_lock_forced_year: null }, 'mbo cycle unlock (admin)');

const mbo = await pgrst('/mbo_objectives', token, {
  method: 'POST',
  body: JSON.stringify({
    organization_id: orgId,
    owner_name: 'smoke',
    title: 'domain-smoke-mbo',
    start_date: today,
    target_date: today,
    status: 'draft',
    target_value: 100,
  }),
});
assertOk('mbo insert', mbo, [200, 201]);
const objectiveId = Array.isArray(mbo.body) ? mbo.body[0]?.id : mbo.body?.id;
if (!objectiveId) fail('mbo insert missing id', mbo.body);

const mboProject = await pgrst('/mbo_projects', token, {
  method: 'POST',
  body: JSON.stringify({
    organization_id: orgId,
    objective_id: objectiveId,
    title: 'domain-smoke-mbo-project',
    owner_name: 'smoke',
    start_date: today,
    target_date: today,
    baseline_start_date: today,
    baseline_target_date: today,
    status: 'in_progress',
    progress_rate: 0,
  }),
});
assertOk('mbo project insert', mboProject, [200, 201]);
const projectId = Array.isArray(mboProject.body)
  ? mboProject.body[0]?.id
  : mboProject.body?.id;
if (!projectId) fail('mbo project missing id', mboProject.body);

const progressLog = await pgrst('/mbo_progress_logs', token, {
  method: 'POST',
  body: JSON.stringify({
    organization_id: orgId,
    project_id: projectId,
    author_name: 'smoke',
    log_date: today,
    period_ym: periodYm,
    progress_rate: 40,
    achievements: 'domain-smoke monthly checkin',
  }),
});
assertOk('mbo progress_log insert', progressLog, [200, 201]);

const revise = await pgrst('/rpc/revise_mbo_goal', token, {
  method: 'POST',
  body: JSON.stringify({
    p_objective_id: objectiveId,
    p_new_target_value: 90,
    p_new_due_date: today,
    p_unmet_reason: 'smoke unmet',
    p_revision_reason: 'smoke revise',
  }),
});
assertOk('mbo revise rpc', revise, [200, 201]);

const viewerCtx = await pgrst('/rpc/mbo_viewer_context', token, {
  method: 'POST',
  body: JSON.stringify({ p_org: orgId }),
});
assertOk('mbo viewer context rpc', viewerCtx, [200]);
if (viewerCtx.body?.is_admin !== true || viewerCtx.body?.goals_locked !== false) {
  fail('mbo viewer context unexpected (admin, unlocked)', viewerCtx.body);
}
const lockYear = Number(String(viewerCtx.body?.today ?? today).slice(0, 4));
await upsertMboCycle({ goal_lock_enabled: true, goal_lock_forced_year: lockYear }, 'mbo cycle lock now (admin)');
const reviseLocked = await pgrst('/rpc/revise_mbo_goal', token, {
  method: 'POST',
  body: JSON.stringify({
    p_objective_id: objectiveId,
    p_new_target_value: 80,
    p_new_due_date: today,
    p_unmet_reason: 'smoke unmet',
    p_revision_reason: 'smoke revise while locked',
  }),
});
if (reviseLocked.res.status < 400 || !/mbo_goal_locked/.test(JSON.stringify(reviseLocked.body))) {
  fail('mbo revise must be rejected while locked (D3/D8)', {
    status: reviseLocked.res.status,
    body: reviseLocked.body,
  });
}
console.info('mbo revise rejected while locked', reviseLocked.res.status);
if (cycleRowBefore) {
  await upsertMboCycle(
    {
      goal_lock_enabled: cycleRowBefore.goal_lock_enabled,
      goal_lock_month: cycleRowBefore.goal_lock_month,
      goal_lock_day: cycleRowBefore.goal_lock_day,
      goal_lock_forced_year: cycleRowBefore.goal_lock_forced_year ?? null,
    },
    'mbo cycle restore',
  );
} else {
  const cycleDelete = await pgrst(`/mbo_cycle_settings?organization_id=eq.${orgId}`, token, {
    method: 'DELETE',
  });
  assertOk('mbo cycle restore (delete)', cycleDelete, [200, 204]);
}

const evaluation = await pgrst('/mbo_evaluations', token, {
  method: 'POST',
  body: JSON.stringify({
    organization_id: orgId,
    project_id: projectId,
    evaluator_name: 'smoke',
    evaluation_type: 'manager',
    score: 88,
    grade: 'A',
    qualitative_feedback: 'domain-smoke evaluation',
    is_confidential: false,
  }),
});
assertOk('mbo evaluation insert', evaluation, [200, 201]);

const confidentialEval = await pgrst('/mbo_evaluations', token, {
  method: 'POST',
  body: JSON.stringify({
    organization_id: orgId,
    project_id: projectId,
    evaluator_name: 'smoke-confidential',
    evaluation_type: 'manager',
    score: 70,
    grade: 'B',
    qualitative_feedback: 'domain-smoke confidential',
    is_confidential: true,
  }),
});
assertOk('mbo confidential evaluation insert', confidentialEval, [200, 201]);
const confidentialId = Array.isArray(confidentialEval.body)
  ? confidentialEval.body[0]?.id
  : confidentialEval.body?.id;
if (confidentialId) {
  const confList = await pgrst(
    `/mbo_evaluations?id=eq.${confidentialId}&select=id,is_confidential`,
    token
  );
  assertOk('mbo confidential evaluation select (admin JWT)', confList, [200]);
}

const softDelete = await pgrst('/rpc/soft_delete_mbo_objective', token, {
  method: 'POST',
  body: JSON.stringify({
    p_objective_id: objectiveId,
    p_delete_reason: 'domain-smoke soft delete',
  }),
});
assertOk('mbo soft_delete rpc', softDelete, [200, 201, 204]);

const invName = `domain-smoke-item-${Date.now().toString().slice(-6)}`;
const inv = await pgrst('/inventory_items', token, {
  method: 'POST',
  body: JSON.stringify({
    organization_id: orgId,
    name: invName,
    quantity: 10,
    sku: `SMK-${Date.now().toString().slice(-6)}`,
  }),
});
assertOk('inventory insert', inv, [200, 201]);
const invId = Array.isArray(inv.body) ? inv.body[0]?.id : inv.body?.id;
if (!invId) fail('inventory id missing', inv.body);

const invPatch = await pgrst(`/inventory_items?id=eq.${invId}`, token, {
  method: 'PATCH',
  body: JSON.stringify({ quantity: 7 }),
});
assertOk('inventory outbound patch', invPatch, [200, 204]);

const invList = await pgrst(
  `/inventory_items?id=eq.${invId}&select=id,name,quantity`,
  token
);
assertOk('inventory select', invList, [200]);
if (!Array.isArray(invList.body) || invList.body.length < 1) {
  fail('inventory select empty', invList.body);
}
if (Number(invList.body[0]?.quantity) !== 7) {
  fail('inventory quantity mismatch', invList.body[0]);
}

const restockName = `domain-smoke-restock-${Date.now().toString().slice(-6)}`;
const restock = await pgrst('/supply_restock_items', token, {
  method: 'POST',
  body: JSON.stringify({
    organization_id: orgId,
    item_name: restockName,
    category: 'smoke',
    current_quantity: 1,
    safety_threshold: 5,
    optimal_order_quantity: 10,
    unit: 'ea',
    unit_cost: 1000,
    vendor_name: 'smoke-vendor',
    status: 'low',
  }),
});
assertOk('supply restock insert', restock, [200, 201]);
const restockId = Array.isArray(restock.body) ? restock.body[0]?.id : restock.body?.id;
const poNumber = `PO-SMK-${Date.now().toString().slice(-6)}`;
const po = await pgrst('/purchase_orders', token, {
  method: 'POST',
  body: JSON.stringify({
    organization_id: orgId,
    po_number: poNumber,
    vendor_name: 'smoke-vendor',
    order_items: [
      {
        itemId: restockId,
        itemName: restockName,
        orderQuantity: 10,
        unit: 'ea',
        unitCost: 1000,
        subtotal: 10000,
      },
    ],
    total_amount: 10000,
    status: 'draft',
    memo: 'domain-smoke',
  }),
});
assertOk('purchase order insert', po, [200, 201]);
const poId = Array.isArray(po.body) ? po.body[0]?.id : po.body?.id;
if (!poId) fail('purchase order id missing', po.body);
const poSent = await pgrst(`/purchase_orders?id=eq.${poId}`, token, {
  method: 'PATCH',
  body: JSON.stringify({ status: 'sent', sent_at: new Date().toISOString() }),
});
assertOk('purchase order sent', poSent, [200, 204]);

const gr = await pgrst('/anonymous_grievances?select=id&limit=1', token);
assertOk('grievances list', gr, [200]);

const grTicket = `G-SMK-${Date.now().toString().slice(-6)}`;
const grInsert = await pgrst('/anonymous_grievances', token, {
  method: 'POST',
  body: JSON.stringify({
    organization_id: orgId,
    visibility: 'named',
    ticket_code: grTicket,
    category: 'GENERAL_GRIEVANCE',
    subject_title: 'domain-smoke grievance',
    incident_content: 'domain smoke grievance content with enough length.',
    status: 'SUBMITTED',
    author_user_id: userId,
  }),
});
assertOk('grievance insert', grInsert, [200, 201]);
const grId = Array.isArray(grInsert.body) ? grInsert.body[0]?.id : grInsert.body?.id;
if (!grId) fail('grievance id missing', grInsert.body);
// 건의함 처리는 담당 직무(grievances_manage)만 — 관리자(admin)도 직무 없이 처리하지 않는다(055·059)
const grievanceManager = await loginAs(process.env.EP_STAGING_GRIEVANCE_MANAGER || 'grievance@ep.local');
const grInvestigate = await pgrst(`/anonymous_grievances?id=eq.${grId}`, grievanceManager.token, {
  method: 'PATCH',
  body: JSON.stringify({ status: 'UNDER_INVESTIGATION' }),
});
assertOk('grievance investigate', grInvestigate, [200, 204]);
const grResolve = await pgrst(`/anonymous_grievances?id=eq.${grId}`, grievanceManager.token, {
  method: 'PATCH',
  body: JSON.stringify({
    status: 'RESOLVED',
    investigation_feedback: 'domain-smoke resolved',
    resolved_at: new Date().toISOString(),
  }),
});
assertOk('grievance resolve', grResolve, [200, 204]);

// ---------------------------------------------------------------------------
// SOP·위험성평가: 초안 → 검토 → 승인 → 개정 → 재서약
// ---------------------------------------------------------------------------
// 검토자·승인자는 서로 달라야 함. 검토 단계는 검토자 JWT, 승인 단계는 대표 JWT.
const reviewerId = reviewerUserId;
const approverId = userId;

const sopDocNo = `SOP-SMK-${Date.now().toString().slice(-6)}`;
const sopInsert = await pgrst('/risk_assessments', token, {
  method: 'POST',
  body: JSON.stringify({
    organization_id: orgId,
    department_id: null,
    document_no: sopDocNo,
    title: 'domain-smoke-sop',
    process_name: 'domain-smoke-sop',
    current_version: 1,
    status: 'DRAFT',
    created_by: userId,
    snapshot_payload: {
      steps: [
        {
          id: 'step-smoke-1',
          stepNumber: 1,
          actionTitle: '스모크 작업',
          hazardDesc: '스모크 위험',
          hazardCategory: '기타',
          initialFreq: 2,
          initialSev: 2,
          initialScore: 4,
          initialLevel: 'low',
          sopControlMeasure: '보호구 착용',
          requiredPPE: ['안전모'],
          residualFreq: 1,
          residualSev: 1,
          residualScore: 1,
          residualLevel: 'low',
          assignee: 'smoke',
          actionDeadline: '상시',
          isImplemented: true,
        },
      ],
      prohibitedActions: ['보호구 미착용 금지'],
      deptCode: 'SMK',
      deptName: '스모크',
      intendedReviewerId: reviewerId,
      intendedApproverId: approverId,
      rejectionHistory: [],
    },
  }),
});
assertOk('sop risk draft insert', sopInsert, [200, 201]);
const assessmentId = Array.isArray(sopInsert.body)
  ? sopInsert.body[0]?.id
  : sopInsert.body?.id;
if (!assessmentId) fail('sop draft missing id', sopInsert.body);

const sopSubmit = await pgrst('/rpc/submit_risk_assessment_for_review', token, {
  method: 'POST',
  body: JSON.stringify({
    p_assessment_id: assessmentId,
    p_reviewer_id: reviewerId,
  }),
});
assertOk('sop submit for review rpc', sopSubmit, [200, 204]);

const sopApproveReview = await pgrst('/rpc/approve_risk_assessment_step', reviewerToken, {
  method: 'POST',
  body: JSON.stringify({
    p_assessment_id: assessmentId,
    p_step_order: 2,
    p_comment: 'domain-smoke review ok',
    p_signature: 'data:image/png;base64,smoke-review',
    p_next_assignee_id: approverId,
  }),
});
assertOk('sop approve review step rpc', sopApproveReview, [200, 204]);

const sopApproveFinal = await pgrst('/rpc/approve_risk_assessment_step', token, {
  method: 'POST',
  body: JSON.stringify({
    p_assessment_id: assessmentId,
    p_step_order: 3,
    p_comment: 'domain-smoke final ok',
    p_signature: 'data:image/png;base64,smoke-approve',
    p_next_assignee_id: null,
  }),
});
assertOk('sop approve final step rpc', sopApproveFinal, [200, 204]);

const sopApproved = await pgrst(
  `/risk_assessments?id=eq.${assessmentId}&select=id,status,current_version`,
  token
);
assertOk('sop approved status select', sopApproved, [200]);
const approvedRow = Array.isArray(sopApproved.body) ? sopApproved.body[0] : null;
if (!approvedRow || approvedRow.status !== 'APPROVED') {
  fail('sop expected APPROVED', sopApproved.body);
}

const pendingV1 = await pgrst(
  `/risk_assessment_worker_repledges?assessment_id=eq.${assessmentId}&worker_user_id=eq.${userId}&required_version=eq.1&pledged_at=is.null&select=id`,
  token
);
assertOk('sop pending repledge v1 select', pendingV1, [200]);
const repledgeV1Id = Array.isArray(pendingV1.body) ? pendingV1.body[0]?.id : null;
if (!repledgeV1Id) fail('sop pending repledge v1 missing', pendingV1.body);
const sopRepledgeV1 = await pgrst('/rpc/complete_risk_assessment_repledge', token, {
  method: 'POST',
  body: JSON.stringify({
    p_repledge_id: repledgeV1Id,
    p_signature: 'data:image/png;base64,smoke-repledge-v1',
  }),
});
assertOk('sop complete repledge v1 rpc', sopRepledgeV1, [200, 204]);

const sopRevise = await pgrst('/rpc/revise_risk_assessment', token, {
  method: 'POST',
  body: JSON.stringify({
    p_assessment_id: assessmentId,
    p_revision_type: 'PERIODIC',
    p_revision_reason: 'domain-smoke periodic revise',
  }),
});
assertOk('sop revise rpc', sopRevise, [200, 204]);

const sopDraftAgain = await pgrst(
  `/risk_assessments?id=eq.${assessmentId}&select=id,status,current_version`,
  token
);
assertOk('sop revised draft select', sopDraftAgain, [200]);
const revisedRow = Array.isArray(sopDraftAgain.body) ? sopDraftAgain.body[0] : null;
if (!revisedRow || revisedRow.status !== 'DRAFT' || revisedRow.current_version < 2) {
  fail('sop expected DRAFT v2+', sopDraftAgain.body);
}

// 재승인 → 재서약 시드 (부서 없음이면 전사 멤버)
const sopResubmit = await pgrst('/rpc/submit_risk_assessment_for_review', token, {
  method: 'POST',
  body: JSON.stringify({
    p_assessment_id: assessmentId,
    p_reviewer_id: reviewerId,
  }),
});
assertOk('sop resubmit after revise rpc', sopResubmit, [200, 204]);

const sopReApproveReview = await pgrst('/rpc/approve_risk_assessment_step', reviewerToken, {
  method: 'POST',
  body: JSON.stringify({
    p_assessment_id: assessmentId,
    p_step_order: 2,
    p_comment: 'domain-smoke re-review',
    p_signature: 'data:image/png;base64,smoke-review-2',
    p_next_assignee_id: approverId,
  }),
});
assertOk('sop re-approve review rpc', sopReApproveReview, [200, 204]);

const sopReApproveFinal = await pgrst('/rpc/approve_risk_assessment_step', token, {
  method: 'POST',
  body: JSON.stringify({
    p_assessment_id: assessmentId,
    p_step_order: 3,
    p_comment: 'domain-smoke re-final',
    p_signature: 'data:image/png;base64,smoke-approve-2',
    p_next_assignee_id: null,
  }),
});
assertOk('sop re-approve final rpc', sopReApproveFinal, [200, 204]);

const pendingV2 = await pgrst(
  `/risk_assessment_worker_repledges?assessment_id=eq.${assessmentId}&worker_user_id=eq.${userId}&required_version=eq.2&pledged_at=is.null&select=id,required_version`,
  token
);
assertOk('sop pending repledge v2 select', pendingV2, [200]);
const repledgeV2Id = Array.isArray(pendingV2.body) ? pendingV2.body[0]?.id : null;
if (!repledgeV2Id) fail('sop pending repledge v2 missing', pendingV2.body);

const sopRepledgeV2 = await pgrst('/rpc/complete_risk_assessment_repledge', token, {
  method: 'POST',
  body: JSON.stringify({
    p_repledge_id: repledgeV2Id,
    p_signature: 'data:image/png;base64,smoke-repledge-v2',
  }),
});
assertOk('sop complete repledge v2 rpc', sopRepledgeV2, [200, 204]);

await auth('/logout', {
  method: 'POST',
  headers: { Authorization: `Bearer ${token}` },
});

console.info('domain SoT smoke passed (auth+postgrest+sop lifecycle)');
process.exit(0);
