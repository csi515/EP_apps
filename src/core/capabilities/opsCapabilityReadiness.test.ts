import assert from 'node:assert/strict';
import { getIndustryPreset } from '@/app/presets/presetRegistry';
import {
  OPS_CAPABILITY_IDS,
  OPS_CAPABILITY_READINESS,
  PLANT_CAPABILITY_READINESS,
  PLANT_REQUIRED_CAPABILITY_IDS,
  assertAllOpsVerified,
  assertAllPlantVerified,
  isOpsVerified,
  isPlantVerified,
  plantRequiredInOpsSnapshot,
  resourceHiddenByCapabilities,
} from './opsCapabilityReadiness';

assert.equal(OPS_CAPABILITY_IDS.length, 11);

for (const id of OPS_CAPABILITY_IDS) {
  const meta = OPS_CAPABILITY_READINESS[id];
  assert.ok(meta.refineResource.length > 0, `${id} refineResource`);
  assert.ok(['supabase', 'local', 'hybrid'].includes(meta.persistence), `${id} persistence`);
  assert.ok(['demo', 'basic_ui', 'ops_verified'].includes(meta.opsReadiness), `${id} opsReadiness`);
  assert.equal(isOpsVerified(id), true, `${id} must be ops_verified with supabase`);
}

assertAllOpsVerified();

assert.equal(PLANT_REQUIRED_CAPABILITY_IDS.length, 8);
const plantPreset = getIndustryPreset('personal_plant_ops');
assert.deepEqual(
  [...PLANT_REQUIRED_CAPABILITY_IDS],
  [...(plantPreset?.requiredCapabilities ?? [])],
  'PLANT_REQUIRED_CAPABILITY_IDS must mirror preset requiredCapabilities',
);

for (const id of PLANT_REQUIRED_CAPABILITY_IDS) {
  const meta = PLANT_CAPABILITY_READINESS[id];
  assert.ok(meta, `PLANT_CAPABILITY_READINESS missing key: ${id}`);
  assert.ok(['supabase', 'local', 'hybrid'].includes(meta.persistence), `${id} persistence`);
  assert.ok(['demo', 'basic_ui', 'ops_verified'].includes(meta.opsReadiness), `${id} opsReadiness`);
}

const plantReadinessKeys = Object.keys(PLANT_CAPABILITY_READINESS).sort();
assert.deepEqual(
  plantReadinessKeys,
  [...PLANT_REQUIRED_CAPABILITY_IDS].sort(),
  'PLANT_CAPABILITY_READINESS keys must equal PLANT_REQUIRED_CAPABILITY_IDS',
);

const opsSet = new Set<string>(OPS_CAPABILITY_IDS);
const notInOps = PLANT_REQUIRED_CAPABILITY_IDS.filter((id) => !opsSet.has(id));
assert.ok(
  notInOps.length > 0,
  'OPS vs plant list mismatch is intentional — OPS snapshot is not the plant R5 SoT',
);
assert.deepEqual(plantRequiredInOpsSnapshot(), ['booking', 'sop_risk_assessment']);

// 교집합만으로는 plant R5 게이트를 대체할 수 없다.
const intersection = plantRequiredInOpsSnapshot();
assert.ok(
  intersection.length < PLANT_REQUIRED_CAPABILITY_IDS.length,
  'intersection alone must not cover all plant required caps',
);
for (const id of intersection) {
  assert.equal(isPlantVerified(id), true, `intersection cap ${id} should be plant-verified`);
}
assert.ok(
  notInOps.every((id) => isPlantVerified(id)),
  'plant-only caps must be covered by PLANT_CAPABILITY_READINESS, not OPS snapshot',
);

assertAllPlantVerified();

assert.equal(resourceHiddenByCapabilities('rental_equipments', ['rental_equipment']), true);
assert.equal(resourceHiddenByCapabilities('rental_equipments', []), false);
assert.equal(resourceHiddenByCapabilities('dashboard', ['rental_equipment']), false);

console.log('opsCapabilityReadiness.test.ts: ok');
