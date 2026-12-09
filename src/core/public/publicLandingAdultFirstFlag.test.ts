/**
 * 공개 랜딩의 성인 우선은 업종 id 비교가 아니라 publicLandingAdultFirst 플래그가 결정한다.
 * EP_apps는 personal_plant_ops 단일 프리셋이라 기본값은 항상 false이고,
 * 플래그를 켠 플러그인이 설치됐을 때만 true여야 한다. 빈 업종은 항상 false.
 * 실행: npm run test:public-landing-adult-first
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { publicLandingAdultFirst } from '@/core/industry/industryUi';
import { installIndustryPlugin } from '@/core/industry/pluginHost';
import type { IndustryPluginManifest } from '@/core/industry/pluginTypes';
import { INDUSTRY_ALIASES, INDUSTRY_IDS } from '@/core/industry/types';

const here = dirname(fileURLToPath(import.meta.url));
const srcRoot = join(here, '../..');

function readSrc(rel: string): string {
  return readFileSync(join(srcRoot, rel), 'utf8');
}

// 훅은 플래그 헬퍼만 쓴다 — 업종 id 비교 금지.
const hookSource = readSrc('core/public/usePublicOrganization.ts');
assert.match(hookSource, /publicLandingAdultFirst\(org\.industry_type\)/);
assert.doesNotMatch(hookSource, /normalizeIndustryType/);
assert.doesNotMatch(hookSource, /isAppointmentIndustry/);
assert.doesNotMatch(hookSource, /===\s*['"]gym['"]/);

// 기본(제네릭) 플러그인 플래그는 false.
const genericSource = readSrc('core/industry/genericPlugin.ts');
const genericFlag = genericSource.match(/publicLandingAdultFirst:\s*(true|false)/);
assert.ok(genericFlag, 'genericPlugin must declare publicLandingAdultFirst');
assert.equal(genericFlag[1], 'false');

// 등록된 모든 업종 id·별칭(= personal_plant_ops)은 성인 우선이 아니다.
assert.deepEqual([...INDUSTRY_IDS], ['personal_plant_ops']);
for (const sample of [...INDUSTRY_IDS, ...Object.keys(INDUSTRY_ALIASES)]) {
  assert.equal(publicLandingAdultFirst(sample), false, `${sample} must not be adult-first by default`);
}

// 빈 값·알 수 없는 값은 false.
for (const sample of [null, undefined, '', '   ', 'not_a_real_type', 'piano', 'gym']) {
  assert.equal(publicLandingAdultFirst(sample), false, `${JSON.stringify(sample)} must be false`);
}

// 결정은 id 비교가 아니라 설치된 플러그인의 플래그: 켜면 true, 끄면 다시 false.
installIndustryPlugin({
  id: 'personal_plant_ops',
  publicLandingAdultFirst: true,
} as IndustryPluginManifest);
assert.equal(publicLandingAdultFirst('personal_plant_ops'), true);
assert.equal(publicLandingAdultFirst('ep_apps'), true, '별칭도 같은 플러그인 플래그를 따른다');
assert.equal(publicLandingAdultFirst(''), false, '빈 업종은 플래그와 무관하게 false');
installIndustryPlugin({
  id: 'personal_plant_ops',
  publicLandingAdultFirst: false,
} as IndustryPluginManifest);
assert.equal(publicLandingAdultFirst('personal_plant_ops'), false);

console.log('publicLandingAdultFirstFlag.test.ts OK');
