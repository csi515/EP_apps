/**
 * 프리셋 조립 엔진 무결성 단위 테스트 (등록 프리셋 personal_plant_ops + 확장 프리셋 정의 전수)
 * 실행: npx tsx src/app/presets/presetAssembler.test.ts
 */

import assert from 'node:assert/strict';
import {
  INDUSTRY_PRESETS,
  listIndustryPresets,
} from './presetRegistry';
import {
  assemblePreset,
  assembleAdHocCapabilities,
  PresetAssemblyError,
} from './presetAssembler';
import type { PresetCapabilityId } from '@/core/presets/types';
import { PRESET_DEFINITIONS } from '@/core/presets/definitions';
import { getStandardPresetsForIndustry } from './presetQuestionEngine';
import { getResolvedTerm } from '@/core/i18n/termEngine';

function run() {
  const presets = listIndustryPresets();
  // EP_apps는 personal_plant_ops 단일 프리셋만 등록한다 (구 40대 업종 프리셋은 제거됨).
  assert.deepEqual(
    presets.map((p) => p.id),
    ['personal_plant_ops'],
    `등록된 프리셋은 personal_plant_ops 하나여야 합니다. 현재: ${presets.map((p) => p.id).join(', ')}`
  );
  assert.ok(INDUSTRY_PRESETS.personal_plant_ops, '필수 프리셋 [personal_plant_ops]가 누락되었습니다.');

  // 모든 등록된 프리셋에 대해 조립 무결성 전수 검증
  for (const preset of presets) {
    const assembled = assemblePreset(preset.id);

    // 1. 프리셋 메타데이터 및 Capability 목록 검증
    assert.equal(assembled.preset.id, preset.id);
    assert.ok(assembled.capabilities.length > 0, `${preset.id}: Capability 목록이 비어있음`);
    assert.deepEqual(assembled.capabilities, preset.capabilities);

    // 2. setupSchema 누락 없는 결합 검증
    assert.equal(
      assembled.setupSchemas.length,
      preset.capabilities.length,
      `${preset.id}: 구성된 capability 개수만큼 setupSchema가 병합되어야 함`
    );
    for (const capId of preset.capabilities) {
      const foundSchema = assembled.setupSchemas.find((s) => s.capabilityId === capId);
      assert.ok(foundSchema, `${preset.id}: capability [${capId}]의 setupSchema 누락`);
      // 런타임에서 읽지 않는 자리표시 설정은 두지 않는다(5d5b639) — 필드가 없는 capability도 허용하되 배열이어야 한다.
      assert.ok(Array.isArray(foundSchema.fields), `${preset.id}: [${capId}] fields는 배열이어야 함`);
      assert.equal(foundSchema.title.length > 0, true, `${preset.id}: [${capId}] setupSchema title 필수`);
    }

    // 3. resources 누락 없는 결합 검증
    assert.ok(
      assembled.resources.length >= preset.capabilities.length,
      `${preset.id}: 구성된 capability 수 이상의 리소스가 병합되어야 함`
    );

    // 4. allFields 고유 필드 집합 검증
    assert.ok(assembled.allFields.length > 0);
    const seenIds = new Set<string>();
    for (const f of assembled.allFields) {
      assert.equal(seenIds.has(f.id), false, `중복 필드 키 발견: ${f.id}`);
      seenIds.add(f.id);
    }

    // 5. 완성도 수준(readinessLevel) 유효성 검증
    if (preset.readinessLevel) {
      assert.ok(
        ['configured', 'basic_ui', 'workflow', 'persisted', 'isolated', 'verified'].includes(
          preset.readinessLevel
        ),
        `${preset.id}: 유효하지 않은 readinessLevel ${preset.readinessLevel}`
      );
    }

    // 5-1. 업종별 특성 SSOT 계약 검증 (Terms, OperatingHours)
    assert.ok(preset.terms, `${preset.id}: terms 메타데이터 필수`);
    assert.ok(preset.terms.customer, `${preset.id}: terms.customer 고객 호칭 필수`);
    assert.ok(preset.operatingHours, `${preset.id}: operatingHours 필수`);
    assert.ok(preset.operatingHours.day_type, `${preset.id}: operatingHours.day_type 필수`);
    assert.ok(preset.operatingHours.start_time, `${preset.id}: operatingHours.start_time 필수`);
    assert.ok(preset.operatingHours.end_time, `${preset.id}: operatingHours.end_time 필수`);
    assert.ok(preset.operatingHours.slot_minutes > 0, `${preset.id}: operatingHours.slot_minutes 양수 필수`);

    // 5-2. 업종별 테마 및 스타터 템플릿 계약 검증 (Theme, StarterPassTemplates)
    assert.ok(preset.theme, `${preset.id}: theme 메타데이터 필수`);
    assert.ok(preset.theme.accentColor, `${preset.id}: theme.accentColor 필수`);
    assert.ok(preset.theme.badgeEmoji, `${preset.id}: theme.badgeEmoji 필수`);
    assert.ok(Array.isArray(preset.starterPassTemplates) && preset.starterPassTemplates.length > 0, `${preset.id}: starterPassTemplates 1개 이상 필수`);
    for (const tpl of preset.starterPassTemplates) {
      assert.ok(tpl.name, `${preset.id}: 템플릿 이름 필수`);
      assert.ok(tpl.passType, `${preset.id}: 템플릿 타입 필수`);
      assert.ok(tpl.totalCount > 0, `${preset.id}: 템플릿 횟수/일수 양수 필수`);
      assert.ok(tpl.validityDays > 0, `${preset.id}: 템플릿 유효기간 양수 필수`);
    }
  }

  // 6. ad-hoc 임의 조합 테스트 (EP 번들만 등록되어 있다)
  const adHoc = assembleAdHocCapabilities(['seat_room', 'rental_equipment']);
  assert.equal(adHoc.setupSchemas.length, 2);
  assert.equal(adHoc.resources.length, 2);
  assert.ok(adHoc.resources.some((r) => r.name === 'seat_rooms'));
  assert.ok(adHoc.resources.some((r) => r.name === 'rental_equipments'));

  // 6-1. 제거된 업종 번들(credit_wallet 등)은 조용히 건너뛰지 않고 명시적으로 조립 실패해야 한다.
  assert.throws(
    () => assembleAdHocCapabilities(['seat_room', 'credit_wallet']),
    (err: unknown) => err instanceof PresetAssemblyError && err.capabilityId === 'credit_wallet'
  );

  // 7. 존재하지 않는 프리셋 에러 방어
  assert.throws(() => {
    assemblePreset('unknown_preset_123');
  }, /미등록된 업종 프리셋 ID/);

  // 8. Core Capability Alias 자동 해석 조립 검증 (CAP-001) — 등록된 EP 번들로 해석되는 별칭만 조립 가능
  const aliasAssembly = assembleAdHocCapabilities(['commerce', 'scheduling', 'resources']);
  assert.equal(aliasAssembly.setupSchemas.length, 3);
  const schemaCapIds = aliasAssembly.setupSchemas.map((s) => s.capabilityId);
  assert.ok(schemaCapIds.includes('inventory'), 'commerce -> inventory 번들 조립 실패');
  assert.ok(schemaCapIds.includes('booking'), 'scheduling -> booking 번들 조립 실패');
  assert.ok(schemaCapIds.includes('seat_room'), 'resources -> seat_room 번들 조립 실패');
  assert.ok(aliasAssembly.resources.length >= 3, '리소스 병합 실패');

  // 8-1. 별칭 대상 번들이 제거된 경우(billing -> billing_invoicing)는 조립 실패여야 한다.
  assert.throws(() => assembleAdHocCapabilities(['billing']), PresetAssemblyError);
  assert.throws(() => assembleAdHocCapabilities(['consultation']), PresetAssemblyError);

  // 9. 확장 프리셋 정의 무결성 검증 (definitions.ts)
  assert.ok(PRESET_DEFINITIONS.length >= 31, `업종 프리셋 정의가 최소 31개 이상이어야 합니다. 현재: ${PRESET_DEFINITIONS.length}`);
  const VALID_CATEGORIES = new Set(['SPORTS', 'BEAUTY', 'SPACE', 'CRAFT', 'FIELD', 'CORP', 'RETAIL', 'COMMUNITY']);
  for (const p of PRESET_DEFINITIONS) {
    assert.ok(p.id, '프리셋 ID 필수');
    assert.ok(p.name, '프리셋 이름 필수');
    assert.ok(VALID_CATEGORIES.has(p.category), `유효하지 않은 카테고리: ${p.category}`);
    assert.ok(p.recommendedCapabilities.length > 0, `추천 기능 1개 이상 필수: ${p.id}`);
    assert.ok(p.defaultTerms.customer, `기본 고객 호칭 필수: ${p.id}`);

    // 확장 프리셋 레시피는 카탈로그 데이터다. EP_apps 레지스트리에는 업종 번들이 없으므로
    // 조립은 하지 않고(등록된 번들로는 조립 불가), 추천 기능 id가 중복 없는 문자열 목록인지만 검증한다.
    assert.equal(
      new Set(p.recommendedCapabilities).size,
      p.recommendedCapabilities.length,
      `추천 기능 중복: ${p.id}`
    );
    for (const cap of p.recommendedCapabilities) {
      assert.ok(typeof cap === 'string' && cap.length > 0, `${p.id}: 추천 기능 id 필수`);
    }
  }
  console.log(`✓ 업종 프리셋 레시피 구조 검증 완료 (${PRESET_DEFINITIONS.length}개 프리셋 전수 검증)`);

  // 10. orchid_nursery (난초·희귀식물 배양 및 분양원) 프리셋 계약 검증
  const orchid = PRESET_DEFINITIONS.find((p) => p.id === 'orchid_nursery');
  assert.ok(orchid, 'orchid_nursery 프리셋이 definitions.ts에 등록되어야 합니다.');
  assert.equal(orchid.name, '난초·희귀식물 배양 및 분양원');
  assert.equal(orchid.category, 'RETAIL');
  assert.deepEqual(orchid.recommendedCapabilities, [
    'retail_inventory',
    'treatment_chart',
    'task_pipeline',
    'seat_room',
    'crm_tags',
    'billing_invoices',
  ]);
  assert.deepEqual(orchid.defaultTerms, {
    customer: '애란인/고객',
    space: '온실/배양대',
    instructor: '재배관리사',
    pass: '분양/보증서',
  });
  console.log('✓ orchid_nursery 프리셋 정의 계약 검증 완료');

  // 10-1. baby_food_coop (이유식 품앗이) COMMUNITY 프리셋 계약 검증
  const babyFoodPreset = PRESET_DEFINITIONS.find((p) => p.id === 'baby_food_coop');
  assert.ok(babyFoodPreset, 'baby_food_coop 프리셋이 definitions.ts에 등록되어야 합니다.');
  assert.equal(babyFoodPreset.name, '이유식 품앗이 / 공동육아');
  assert.equal(babyFoodPreset.category, 'COMMUNITY');
  assert.equal(babyFoodPreset.defaultTerms.customer, '참여 가족 (아기)');
  assert.ok(babyFoodPreset.recommendedCapabilities.includes('baby_food_coop'));
  assert.ok(babyFoodPreset.recommendedCapabilities.includes('booking'));
  assert.ok(babyFoodPreset.recommendedCapabilities.includes('rental_equipment'));
  console.log('✓ baby_food_coop (COMMUNITY) 프리셋 정의 계약 검증 완료');

  // 11. Zero-Condition 온보딩 추천값 검증 (getStandardPresetsForIndustry)
  const plant = getStandardPresetsForIndustry('personal_plant_ops');
  assert.equal(plant.roles[0].name, '대표이사');
  assert.deepEqual(
    plant.roles.map((r) => r.name),
    ['대표이사', '부장', '차장', '과장', '대리', '사원']
  );
  assert.deepEqual(plant.roles[0].permissions, ['*']);
  assert.equal(plant.locker_count, undefined);
  assert.ok(plant.rooms && plant.rooms.length > 0, 'personal_plant_ops 공용자원(rooms) 추천값 필요');
  assert.equal(plant.operating_hours.start_time, '09:00');
  assert.equal(plant.operating_hours.slot_minutes, 60);

  // 등록되지 않은 업종(구 업종 프리셋 포함)은 대표 단일 역할의 중립 기본값으로 폴백한다.
  for (const legacy of ['indoor_golf', 'hair_salon', 'study_cafe', 'taekwondo_academy', 'unknown_xyz']) {
    const fallback = getStandardPresetsForIndustry(legacy);
    assert.deepEqual(
      fallback.roles.map((r) => r.name),
      ['대표'],
      `${legacy}: 미등록 업종은 대표 단일 역할 폴백`
    );
    assert.equal(fallback.locker_count, undefined);
    assert.equal(fallback.operating_hours.slot_minutes, 60);
  }
  console.log('✓ Zero-Condition 온보딩 추천값 무결성 검증 완료');

  // 12. 53대 프리셋 런타임 용어 치환 전수 무결성 검증 (termEngine)
  assert.equal(getResolvedTerm('customer', undefined, 'taekwondo_academy'), '수련생/관원');
  assert.equal(getResolvedTerm('instructor', undefined, 'indoor_golf'), '레슨프로');
  assert.equal(getResolvedTerm('space', undefined, 'hair_salon'), '시술체어');
  assert.equal(getResolvedTerm('pass', undefined, 'study_cafe'), '시간권/기간권');
  assert.equal(getResolvedTerm('customer', undefined, 'orchid_nursery'), '애란인/고객');
  assert.equal(getResolvedTerm('customer', undefined, 'baby_food_coop'), '참여 가족 (아기)');
  assert.equal(getResolvedTerm('tenant', undefined, 'baby_food_coop'), '우리 품앗이 모임');
  assert.equal(getResolvedTerm('billing', undefined, 'baby_food_coop'), '재료비 1/N 정산');
  // 등록 프리셋 personal_plant_ops 용어 + 미등록 프리셋은 공통 기본값
  assert.equal(getResolvedTerm('customer', undefined, 'personal_plant_ops'), '운영자');
  assert.equal(getResolvedTerm('instructor', undefined, 'personal_plant_ops'), '작업자');
  assert.equal(getResolvedTerm('space', undefined, 'personal_plant_ops'), '운영베이');
  assert.equal(getResolvedTerm('customer', undefined, 'unknown_preset_xyz'), '고객');
  console.log('✓ 런타임 도메인 용어 엔진 전수 치환 검증 완료');

  console.log(`presetAssembler.test.ts: ok (${presets.length} industry presets verified successfully)`);
}

run();
