/**
 * MBO 목표 권한·잠금 게이트 (docs/specs/mbo.md 규칙 8·14·19·22, G1·G2·G3·G4·G18).
 * 실행: npm run test:mbo-goal-permissions
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  canCreateMboGoalNow,
  canDirectlyEditMboGoalContent,
  canManageMboGoalRecord,
  canWriteMboGoal,
  isMboOrgAdminRole,
  resolveCreateTargetValue,
  type MboGoalActor,
} from './mboGoalPermissions';
import { parseMboViewerContext } from '../services/mboCycleService';

const ME = 'u-me';
const PEER = 'u-peer';
const TEAM = 'u-team';

const actor = (over: Partial<MboGoalActor> = {}): MboGoalActor => ({
  viewerUserId: ME,
  isAdmin: false,
  hasGoalsWrite: false,
  managesUser: () => false,
  ...over,
});

const member = actor();
const leader = actor({ managesUser: (id) => id === TEAM });
const admin = actor({ isAdmin: true });
const delegate = actor({ hasGoalsWrite: true });

// G1: 일반 멤버는 남의 목표를 쓸 수 없다
assert.equal(canWriteMboGoal(member, ME), true);
assert.equal(canWriteMboGoal(member, PEER), false);
assert.equal(canWriteMboGoal(member, null), false);
// 조직장은 관리 범위 안 팀원만
assert.equal(canWriteMboGoal(leader, TEAM), true);
assert.equal(canWriteMboGoal(leader, PEER), false);
assert.equal(canWriteMboGoal(admin, PEER), true);
assert.equal(canWriteMboGoal(delegate, PEER), true);

// G2: 삭제·공개 범위 = 담당자 본인 · admin · 위임자 (조직장은 불가)
assert.equal(canManageMboGoalRecord(member, ME), true);
assert.equal(canManageMboGoalRecord(member, PEER), false);
assert.equal(canManageMboGoalRecord(leader, TEAM), false);
assert.equal(canManageMboGoalRecord(admin, TEAM), true);
assert.equal(canManageMboGoalRecord(delegate, TEAM), true);
assert.equal(canManageMboGoalRecord(actor({ viewerUserId: null }), null), false);

// G4 (D3·D8): 잠금 중에는 누구도 직접 수정 불가
for (const who of [member, leader, admin, delegate]) {
  assert.equal(canDirectlyEditMboGoalContent(who, ME, true), false);
  assert.equal(canDirectlyEditMboGoalContent(who, TEAM, true), false);
}
assert.equal(canDirectlyEditMboGoalContent(member, ME, false), true);
assert.equal(canDirectlyEditMboGoalContent(member, PEER, false), false);
assert.equal(canDirectlyEditMboGoalContent(leader, TEAM, false), true);

// G18 (D11): 잠금 중 등록 = 관리자(admin) · 조직장
assert.equal(canCreateMboGoalNow({ goalsLocked: false, isAdmin: false, isOrgHead: false }), true);
assert.equal(canCreateMboGoalNow({ goalsLocked: true, isAdmin: false, isOrgHead: false }), false);
assert.equal(canCreateMboGoalNow({ goalsLocked: true, isAdmin: true, isOrgHead: false }), true);
assert.equal(canCreateMboGoalNow({ goalsLocked: true, isAdmin: false, isOrgHead: true }), true);

// MBO 관리자 = admin 만 (059 오너 결정: owner 는 직급·조직도 배치로만 — manager 는 조직장 배치가 있어야 조직장)
assert.equal(isMboOrgAdminRole('owner'), false);
assert.equal(isMboOrgAdminRole('director'), false);
assert.equal(isMboOrgAdminRole('admin'), true);
assert.equal(isMboOrgAdminRole('manager'), false);
assert.equal(isMboOrgAdminRole('staff'), false);
assert.equal(isMboOrgAdminRole(null), false);

// G3: 목표치에 비중이 들어가지 않는다
assert.equal(resolveCreateTargetValue('매출 10% 증가'), '매출 10% 증가');
assert.equal(resolveCreateTargetValue('  '), null);
assert.equal(resolveCreateTargetValue(undefined), null);

// 서버 판정 파싱
assert.deepEqual(
  parseMboViewerContext({
    goals_locked: true,
    is_admin: false,
    is_org_head: true,
    has_goals_write: false,
    can_create_goal_now: true,
    today: '2027-01-01',
  }),
  {
    goalsLocked: true,
    isAdmin: false,
    isOrgHead: true,
    hasGoalsWrite: false,
    canCreateGoalNow: true,
    today: '2027-01-01',
  },
);
assert.equal(parseMboViewerContext(null), null);
assert.equal(parseMboViewerContext({}), null);

// 소스 계약: 우회 옵션·비중→목표치 저장이 다시 들어오지 않는다
const here = dirname(fileURLToPath(import.meta.url));
const mboRoot = join(here, '..');
const read = (rel: string) => readFileSync(join(mboRoot, rel), 'utf8');
for (const rel of [
  'services/mboObjectiveService.ts',
  'ui/MboManagementOverlayStack.tsx',
  'ui/MboReviseGoalModal.tsx',
  'hooks/useMboManagementDashboardDerived.ts',
  'domain/mboTwoTierLockEngine.ts',
]) {
  const src = read(rel);
  assert.ok(!/bypassGoalCycleLock|canOverrideGoalLock|canManagerOverrideCycleGoalLock/.test(src), `${rel}: 잠금 우회 금지 (D8)`);
}
assert.ok(
  !/target_value:\s*String\((newWeight|weight)\)/.test(read('hooks/useMboManagementGoalCreateActions.ts')),
  'G3: 등록 시 target_value 에 비중 저장 금지',
);
assert.ok(
  !/target_value:\s*String\(weight\)/.test(read('ui/MboManagementOverlayStack.tsx')),
  'G3: 비중 저장 시 target_value 덮어쓰기 금지',
);
const migration056 = readFileSync(join(mboRoot, '../../../migrations/domain/056_mbo_p0_write_lock.sql'), 'utf8');
for (const fn of [
  'core.mbo_goals_locked_on',
  'core.mbo_goals_locked_now',
  'core.can_write_mbo_goal',
  'core.can_manage_mbo_goal_record',
  'core.can_create_mbo_goal_now',
  'core.mbo_viewer_context',
  'core.mbo_objectives_guard',
]) {
  assert.ok(migration056.includes(fn), `056 must define ${fn}`);
}
assert.ok(
  !/can_access_company_app\(p_org, 'mbo'\)/.test(migration056.split('can_write_mbo_goals(p_org uuid)')[1]?.split('$$;')[0] ?? ''),
  'G1: can_write_mbo_goals 는 기본 허용 앱 접근을 쓰기 권한으로 보지 않는다',
);

console.log('mboGoalPermissions.test.ts: ok');
