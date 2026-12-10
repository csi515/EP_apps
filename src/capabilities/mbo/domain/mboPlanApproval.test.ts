import assert from 'node:assert/strict';
import {
  buildMboPlanApprovalContent,
  canSubmitMboPlanToApprovalWorkflow,
  readMboRequirePlanApproval,
  resolveMboPlanApprovalRequestRoute,
} from './mboPlanApproval';

assert.equal(readMboRequirePlanApproval(null), true);
assert.equal(readMboRequirePlanApproval({ require_plan_approval: false }), false);
assert.equal(readMboRequirePlanApproval({ mbo: { require_plan_approval: true } }), true);

assert.equal(
  canSubmitMboPlanToApprovalWorkflow({
    requirePlanApproval: true,
    hasApprovalWorkflow: true,
    objectiveStatus: 'draft',
  }).allowed,
  true
);
assert.equal(
  canSubmitMboPlanToApprovalWorkflow({
    requirePlanApproval: true,
    hasApprovalWorkflow: false,
    objectiveStatus: 'draft',
  }).allowed,
  false
);
assert.equal(
  canSubmitMboPlanToApprovalWorkflow({
    requirePlanApproval: false,
    hasApprovalWorkflow: false,
    objectiveStatus: 'draft',
  }).allowed,
  true
);

const content = buildMboPlanApprovalContent({
  title: 'Q2 목표',
  description: '설명',
  successCriteria: '지표',
  ownerName: '김팀장',
});
assert.equal(content.kind, 'mbo_plan');
assert.equal(content.title, 'Q2 목표');


// ── 시범 운영: 전자결재가 범위 밖이면 "승인 요청"은 MBO 안에서 바로 submitted ──

for (const requirePlanApproval of [true, false]) {
  for (const hasApprovalWorkflow of [true, false]) {
    assert.equal(
      resolveMboPlanApprovalRequestRoute({
        requirePlanApproval,
        hasApprovalWorkflow,
        eApprovalInScope: false,
      }),
      'mbo_submit',
      `e-approval out of scope → direct MBO submit (require=${requirePlanApproval}, workflow=${hasApprovalWorkflow})`,
    );
  }
}
assert.equal(
  resolveMboPlanApprovalRequestRoute({ requirePlanApproval: true, hasApprovalWorkflow: true, eApprovalInScope: true }),
  'e_approval',
  'e-approval in scope + required → e-approval modal (unchanged)',
);
assert.equal(
  resolveMboPlanApprovalRequestRoute({ requirePlanApproval: true, hasApprovalWorkflow: false, eApprovalInScope: true }),
  'blocked_warning',
  'e-approval in scope but capability off → existing warning (unchanged)',
);
assert.equal(
  resolveMboPlanApprovalRequestRoute({ requirePlanApproval: false, hasApprovalWorkflow: true, eApprovalInScope: true }),
  'mbo_submit',
);

// 정적: 오버레이가 resolver를 쓰고, 범위 밖이면 전자결재 모달을 렌더하지 않는다
{
  const { readFileSync } = await import('node:fs');
  const overlay = readFileSync(
    new URL('../ui/MboManagementOverlayStack.tsx', import.meta.url),
    'utf8',
  );
  assert.match(overlay, /resolveMboPlanApprovalRequestRoute\(\{/);
  assert.match(overlay, /route === 'e_approval'/);
  assert.match(overlay, /route === 'blocked_warning'/);
  assert.match(overlay, /w\.handleTransitionStatus\(id, 'submitted'\)/);
  assert.match(overlay, /w\.planApprovalObjectiveId && isPlatformFeatureEnabled\('e_approval'\)/);
}

console.log('mboPlanApproval.test.ts: ok');
