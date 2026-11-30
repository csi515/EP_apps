/**
 * MBO 목표 RPC·의존 계약.
 * 실행: npm run test:mbo-objective-service
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CAPABILITY_DEPENDENCY_GRAPH } from '@/core/capabilities/capabilityDependency';
import { mboCapability } from '../manifest';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../../../..');
const serviceSrc = readFileSync(join(here, 'mboObjectiveService.ts'), 'utf8');
const migration025 = readFileSync(
  join(root, 'migrations/domain/025_mbo_target_text_and_project_memo.sql'),
  'utf8',
);

const deps = mboCapability.definition.dependencies;
assert.deepEqual(
  [...deps],
  [...(CAPABILITY_DEPENDENCY_GRAPH.mbo ?? [])],
  'mbo manifest.dependencies must match capabilityDependency SoT',
);
assert.deepEqual(deps, ['approval_workflow']);

assert.match(serviceSrc, /revise_mbo_goal/);
assert.match(serviceSrc, /soft_delete_mbo_objective/);
assert.ok(
  /if \(error\) throw new Error\(error\.message\)/.test(serviceSrc),
  'RPC wrappers must surface PostgREST error.message (권한·검증 실패 계약)',
);

assert.ok(migration025.includes('revise_mbo_goal'), 'revise_mbo_goal in 025');
assert.ok(migration025.includes('soft_delete_mbo_objective'), 'soft_delete_mbo_objective in 025');

console.log('mboObjectiveService.contract.test.ts: ok');
