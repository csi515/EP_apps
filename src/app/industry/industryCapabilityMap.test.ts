/**
 * Industry → Capability runtime 계약. 실행: npm run test:industry-capability-map
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CAPABILITY_IDS } from '@/capabilities';
import { INDUSTRY_DEFINITIONS, MODULE_INDUSTRY_IDS } from '@/core/industry/catalog';
import { INDUSTRY_PRESETS } from '@/app/presets/presetRegistry';
import {
  INDUSTRY_CAPABILITY_COMPOSITION,
  getIndustryCapabilities,
  hasIndustryCapability,
  hasIndustryCapabilityDefault,
  type IndustryCatalogMetadata,
  type IndustryRuntimeCapabilityComposition,
} from './industryCapabilityMap';

const allowed: IndustryRuntimeCapabilityComposition['capabilities'] = {
  attendance: true,
  billing: false,
  commerce: true,
  scheduling: true,
  booking: true,
  parent: true,
  resources: true,
  transport: true,
  roster: true,
  enrollment: true,
  consultation: true,
};

// @ts-expect-error 허용되지 않은 capability id
const unknownKey: IndustryRuntimeCapabilityComposition['capabilities'] = { attendnce: true };

/**
 * EP_apps는 personal_plant_ops 단일 프리셋이다.
 * 이 업종이 켜는 capability(프리셋 번들 + 코어 파생)와 출석 기본값은 runtime 계약으로 고정한다.
 */
const PERSONAL_PLANT_OPS_ON = [
  'approval_workflow',
  'booking',
  'commerce',
  'equipment_lifecycle',
  'facility_incident_report',
  'inventory',
  'maintenance_checklist',
  'mbo',
  'office_supply_request',
  'patent_ip_asset',
  'recipe_bom',
  'rental_equipment',
  'research_project',
  'resources',
  'roster',
  'safety_consent',
  'scheduling',
  'seat_room',
  'shuttle_dispatch',
  'sop_risk_assessment',
  'supply_restock',
  'task_pipeline',
  'training_ack',
  'volunteer_activity',
  'whistleblower_grievance',
];

function enabledIds(industry: string): string[] {
  return Object.entries(getIndustryCapabilities(industry))
    .filter(([, on]) => on === true)
    .map(([id]) => id)
    .sort();
}

function run(): void {
  assert.equal(allowed.attendance, true);
  assert.equal(unknownKey.attendance, undefined);

  const here = dirname(fileURLToPath(import.meta.url));
  const mapSrc = readFileSync(join(here, 'industryCapabilityMap.ts'), 'utf8');
  const definitionsSrc = readFileSync(join(here, '../../core/industry/definitions.ts'), 'utf8');
  assert.equal((mapSrc.match(/export const INDUSTRY_CAPABILITY_COMPOSITION/g) ?? []).length, 1);
  assert.match(mapSrc, /import type \{ CapabilityId \}/);
  assert.doesNotMatch(mapSrc, /from ['"]@\/capabilities\/[a-z]/);
  assert.doesNotMatch(mapSrc, /defineCapability|create\w+Capability/);
  assert.doesNotMatch(definitionsSrc, /capabilities:\s*\{/);
  assert.doesNotMatch(definitionsSrc, /defaults:\s*\{/);
  assert.doesNotMatch(definitionsSrc, /from ['"]@\/capabilities/);
  assert.doesNotMatch(definitionsSrc, /from ['"]@\/app\/industry/);
  assert.doesNotMatch(definitionsSrc, /from ['"]@\/industries/);

  const def = INDUSTRY_DEFINITIONS.personal_plant_ops;
  const catalog: IndustryCatalogMetadata = {
    id: def.id,
    label: def.label,
    description: def.description,
    category: def.category,
    moduleId: def.moduleId,
    selectable: def.selectable,
  };
  assert.equal(catalog.id, 'personal_plant_ops');
  assert.equal('capabilities' in def, false);

  // 카탈로그·프리셋은 personal_plant_ops 하나뿐이다.
  assert.deepEqual(Object.keys(INDUSTRY_DEFINITIONS), ['personal_plant_ops']);
  assert.deepEqual(Object.keys(INDUSTRY_PRESETS), ['personal_plant_ops']);
  assert.deepEqual([...MODULE_INDUSTRY_IDS], []);

  // personal_plant_ops runtime 계약 + 별칭.
  assert.deepEqual(enabledIds('personal_plant_ops'), PERSONAL_PLANT_OPS_ON);
  assert.deepEqual(enabledIds('ep_apps'), PERSONAL_PLANT_OPS_ON);
  assert.deepEqual(enabledIds('plant_ops'), PERSONAL_PLANT_OPS_ON);
  assert.equal(hasIndustryCapabilityDefault('personal_plant_ops', 'attendance'), false);
  assert.equal(hasIndustryCapability('personal_plant_ops', 'roster'), true);
  assert.equal(hasIndustryCapability('personal_plant_ops', 'billing'), false);
  assert.equal(hasIndustryCapability('personal_plant_ops', 'attendance'), false);
  assert.equal(hasIndustryCapability('personal_plant_ops', 'parent'), false);

  // 프리셋에 선언된 모든 capability 번들은 runtime에서도 켜져 있어야 한다.
  const preset = INDUSTRY_PRESETS.personal_plant_ops;
  for (const cap of preset.capabilities) {
    assert.equal(hasIndustryCapability('personal_plant_ops', cap), true, `preset capability off: ${cap}`);
  }

  // 등록되지 않은 업종(구 Moa 업종 포함)은 어떤 capability도 켜지 않는다.
  for (const legacy of ['skin', 'bath', 'academy', 'taekwondo', 'sauna_jjimjbang', 'not_a_real_type', '']) {
    assert.deepEqual(enabledIds(legacy), [], `${JSON.stringify(legacy)} must not enable capabilities`);
  }

  // 남아 있는 composition 항목도 허용된 capability id만 선언해야 한다.
  const allowedIds = new Set<string>(CAPABILITY_IDS);
  for (const [id, composition] of Object.entries(INDUSTRY_CAPABILITY_COMPOSITION)) {
    for (const cap of [...Object.keys(composition.capabilities), ...Object.keys(composition.defaults)]) {
      assert.ok(allowedIds.has(cap), `${id} capability "${cap}" is not in CAPABILITY_IDS`);
    }
  }

  console.log('industryCapabilityMap.test.ts: ok');
}

run();
