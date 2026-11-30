/**
 * 현장 Ops 11개 Capability 스냅샷 + plant 필수 8축 readiness.
 * 프리셋 `readinessLevel`(`verified` 등)과 별개로 capability 단위 `ops_verified`를 측정한다.
 *
 * 역할 분리:
 * - `OPS_CAPABILITY_IDS` / `OPS_CAPABILITY_READINESS`: 출석·예약·락커 등 현장 Ops 번들 스냅샷
 * - `PLANT_REQUIRED_CAPABILITY_IDS` / `PLANT_CAPABILITY_READINESS`: `personal_plant_ops` R5 게이트 SoT
 *
 * 두 목록의 교집합만으로 plant R5(`assertAllPlantVerified`)를 통과시킬 수 없다.
 */

export type OpsPersistence = 'supabase' | 'local' | 'hybrid';
export type OpsReadiness = 'demo' | 'basic_ui' | 'ops_verified';

export const OPS_CAPABILITY_IDS = [
  'attendance',
  'booking',
  'locker',
  'space_turnaround',
  'seat_room',
  'rental_equipment',
  'equipment_lifecycle',
  'maintenance_checklist',
  'safety_consent',
  'sop_risk_assessment',
  'hygiene_haccp_log',
] as const;

export type OpsCapabilityId = (typeof OPS_CAPABILITY_IDS)[number];

/** `personal_plant_ops.requiredCapabilities`와 동기 유지. preset `verified` 승급 게이트 SoT. */
export const PLANT_REQUIRED_CAPABILITY_IDS = [
  'approval_workflow',
  'inventory',
  'booking',
  'whistleblower_grievance',
  'mbo',
  'research_project',
  'sop_risk_assessment',
  'supply_restock',
] as const;

export type PlantRequiredCapabilityId = (typeof PLANT_REQUIRED_CAPABILITY_IDS)[number];

const OPS_CAPABILITY_ID_SET = new Set<string>(OPS_CAPABILITY_IDS);

/** plant 필수 cap 중 Ops 11종 스냅샷에 포함된 id (현재 교집합). */
export function plantRequiredInOpsSnapshot(): PlantRequiredCapabilityId[] {
  return PLANT_REQUIRED_CAPABILITY_IDS.filter((id) => OPS_CAPABILITY_ID_SET.has(id));
}

export interface OpsCapabilityMeta {
  persistence: OpsPersistence;
  opsReadiness: OpsReadiness;
  /** GenericIndustryShell tab key */
  shellTab: string | null;
  /** Refine resource name */
  refineResource: string;
}

export const OPS_CAPABILITY_READINESS: Record<OpsCapabilityId, OpsCapabilityMeta> = {
  attendance: {
    persistence: 'supabase',
    opsReadiness: 'ops_verified',
    shellTab: 'attendance',
    refineResource: 'attendance',
  },
  booking: {
    persistence: 'supabase',
    opsReadiness: 'ops_verified',
    shellTab: 'booking',
    refineResource: 'bookings',
  },
  locker: {
    persistence: 'supabase',
    opsReadiness: 'ops_verified',
    shellTab: 'lockers',
    refineResource: 'lockers',
  },
  space_turnaround: {
    persistence: 'supabase',
    opsReadiness: 'ops_verified',
    shellTab: 'space-turnaround',
    refineResource: 'space_turnarounds',
  },
  seat_room: {
    persistence: 'supabase',
    opsReadiness: 'ops_verified',
    shellTab: 'seat-rooms',
    refineResource: 'seat_rooms',
  },
  rental_equipment: {
    persistence: 'supabase',
    opsReadiness: 'ops_verified',
    shellTab: 'rentals',
    refineResource: 'rental_equipments',
  },
  equipment_lifecycle: {
    persistence: 'supabase',
    opsReadiness: 'ops_verified',
    shellTab: 'equipment-lifecycle',
    refineResource: 'equipment_lifecycle',
  },
  maintenance_checklist: {
    persistence: 'supabase',
    opsReadiness: 'ops_verified',
    shellTab: 'maintenance',
    refineResource: 'maintenance_checklists',
  },
  safety_consent: {
    persistence: 'supabase',
    opsReadiness: 'ops_verified',
    shellTab: 'consents',
    refineResource: 'safety_consents',
  },
  sop_risk_assessment: {
    persistence: 'supabase',
    opsReadiness: 'ops_verified',
    shellTab: 'sop-risk',
    refineResource: 'risk_assessments',
  },
  hygiene_haccp_log: {
    persistence: 'supabase',
    opsReadiness: 'ops_verified',
    shellTab: 'hygiene-log',
    refineResource: 'hygiene_haccp_log',
  },
};

/** Refine 리소스 이름 → Capability id (hidden_capabilities 필터용) */
export const OPS_RESOURCE_TO_CAPABILITY: Record<string, OpsCapabilityId> = Object.fromEntries(
  OPS_CAPABILITY_IDS.map((id) => [OPS_CAPABILITY_READINESS[id].refineResource, id]),
) as Record<string, OpsCapabilityId>;

export interface PlantCapabilityMeta {
  persistence: OpsPersistence;
  opsReadiness: OpsReadiness;
}

/**
 * plant 필수 8축 readiness SoT.
 * OPS 스냅샷과 겹치는 booking·sop_risk_assessment는 OPS 메타와 동일 기준을 유지한다.
 */
export const PLANT_CAPABILITY_READINESS: Record<PlantRequiredCapabilityId, PlantCapabilityMeta> = {
  approval_workflow: { persistence: 'supabase', opsReadiness: 'ops_verified' },
  inventory: { persistence: 'supabase', opsReadiness: 'ops_verified' },
  booking: { persistence: 'supabase', opsReadiness: 'ops_verified' },
  whistleblower_grievance: { persistence: 'supabase', opsReadiness: 'ops_verified' },
  mbo: { persistence: 'supabase', opsReadiness: 'ops_verified' },
  research_project: { persistence: 'supabase', opsReadiness: 'ops_verified' },
  sop_risk_assessment: { persistence: 'supabase', opsReadiness: 'ops_verified' },
  supply_restock: { persistence: 'supabase', opsReadiness: 'ops_verified' },
};

export function isOpsVerified(id: OpsCapabilityId): boolean {
  return OPS_CAPABILITY_READINESS[id].opsReadiness === 'ops_verified'
    && OPS_CAPABILITY_READINESS[id].persistence === 'supabase';
}

export function assertAllOpsVerified(): void {
  for (const id of OPS_CAPABILITY_IDS) {
    if (!isOpsVerified(id)) {
      throw new Error(`Ops capability not verified: ${id}`);
    }
  }
}

export function isPlantVerified(id: PlantRequiredCapabilityId): boolean {
  const meta = PLANT_CAPABILITY_READINESS[id];
  return meta.opsReadiness === 'ops_verified' && meta.persistence === 'supabase';
}

/** plant 필수 8축 전원이 ops_verified+supabase인지 검사. OPS∩plant 교집합만으로는 호출 대상이 아니다. */
export function assertAllPlantVerified(): void {
  for (const id of PLANT_REQUIRED_CAPABILITY_IDS) {
    if (!isPlantVerified(id)) {
      throw new Error(`Plant required capability not verified: ${id}`);
    }
  }
}

export function resourceHiddenByCapabilities(
  resourceName: string,
  hiddenCapabilities: readonly string[],
): boolean {
  if (hiddenCapabilities.length === 0) return false;
  const hidden = new Set(hiddenCapabilities);
  const capId = OPS_RESOURCE_TO_CAPABILITY[resourceName];
  if (capId && hidden.has(capId)) return true;
  // 번들 리소스 이름과 capability id가 같은 경우
  if (hidden.has(resourceName)) return true;
  return false;
}
