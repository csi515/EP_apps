/**
 * 사내 앱 접근 평가.
 *
 * 세 개념 (혼동 금지):
 * 1. 직급(organization_roles) — 템플릿 ACL·roles:assign 등
 * 2. 담당(duty) — feature/직급의 manage 키; 해당 앱 진입도 함의
 * 3. 앱 이용(company_app:*) — 런처·라우트 entitlement (기본 허용, 명시 false만 차단)
 *
 * - 운영 범위(companyAppScope, 시범 운영): 범위 밖 앱은 누구에게도 허용하지 않는다(최우선)
 * - 기본: 조직 멤버면 범위 안 게시 앱 이용 가능
 * - org_admin: 전권 역할(owner/admin/director/super_admin) 또는 위임자(members:manage·roles:assign·org_structure:manage)
 * - openToAllMembers(training/sop_risk): 범위 안이면 멤버 전원 통과(배정 불필요)
 */
import { isOmnipotentOrgRole } from '@/core/auth/permissionsRole';
import {
  getCallerEffectivePermissions,
  mergeManagePermissionFlags,
  normalizeRolePermissions,
  type AccessMember,
} from '@/domain/permissions';
import { FEATURE_OPTION_I18N } from '@/core/i18n/epAppsMessages';
import {
  isPublishedCompanyAppHiddenFromLauncher,
  isPublishedCompanyAppOpenToAllMembers,
  type PublishedCompanyAppId,
} from './publishedCompanyApps';

/** 멤버별 앱 이용 허용(회원 목록에서 개별 배정) */
export const COMPANY_APP_ACCESS_FEATURE_PREFIX = 'company_app:';

export function companyAppAccessFeatureKey(appId: PublishedCompanyAppId): string {
  return `${COMPANY_APP_ACCESS_FEATURE_PREFIX}${appId}`;
}

/** 담당자 직무 키 — 배정 시 해당 앱 런처·진입도 허용 */
export const COMPANY_APP_LEGACY_MANAGER_FEATURE_KEYS: Partial<
  Record<PublishedCompanyAppId, string>
> = {
  resources: 'resources:manage',
  grievances: 'grievances_manage',
  volunteer: 'volunteer:manage',
  shuttle: 'shuttle:manage',
  office_supply: 'office_supply_request:manage',
  supply_restock: 'supply_restock:manage',
  // training / sop_risk: 별도 담당 권한 없음(전원 관리)
};

/** @deprecated UI는 FEATURE_OPTION_I18N + translate 사용. 폴백/레거시 표시용 */
export const COMPANY_APP_ACCESS_LABELS: Record<string, string> = {
  'company_app:research': '연구소 앱',
  'company_app:mbo': 'MBO 앱',
  'company_app:shuttle': '통근 셔틀 앱',
  'company_app:resources': '공용 자원 앱',
  'company_app:sop_risk': '작업표준·위험성평가 앱',
  'company_app:grievances': '노경 건의함 앱',
  'company_app:volunteer': '봉사활동 앱',
  'company_app:office_supply': '사무용품 취합 앱',
  'company_app:supply_restock': '소모품 안전재고 앱',
  'company_app:training': '교육관리 앱',
  resources: '공용자원 담당',
  'volunteer:manage': '봉사활동 담당',
  grievances_manage: '노경·고충 담당',
  'shuttle:manage': '통근셔틀 담당',
  'office_supply_request:manage': '사무용품 담당',
  'supply_restock:manage': '소모품 안전재고 담당',
};

export type CompanyAppFeatureAssignmentOption = {
  key: string;
  /** i18n label key (ep.feature.*) */
  labelKey: string;
  /** i18n desc key */
  descKey: string;
  /** i18n short chip key */
  chipKey: string;
  /** 한글 폴백 (translate 미기동/테스트용) */
  label: string;
  desc: string;
  appId?: PublishedCompanyAppId;
};

function buildOption(
  key: string,
  label: string,
  desc: string,
  appId?: PublishedCompanyAppId
): CompanyAppFeatureAssignmentOption {
  const i18n = FEATURE_OPTION_I18N[key];
  return {
    key,
    label,
    desc,
    labelKey: i18n?.labelKey ?? key,
    descKey: i18n?.descKey ?? key,
    chipKey: i18n?.chipKey ?? key,
    appId,
  };
}

/** 회원 목록 — 앱 이용·담당 권한 배정 (표시 순서) */
export const COMPANY_APP_FEATURE_ASSIGNMENT_OPTIONS: readonly CompanyAppFeatureAssignmentOption[] =
  [
    buildOption(
      companyAppAccessFeatureKey('research'),
      '연구소 앱 이용',
      '연구소 포털 런처 표시 및 /rnd 진입',
      'research'
    ),
    buildOption('research:write', '연구과제 작성', '연구과제 등록·수정·예산·산출물·관련 자료 관리'),
    buildOption('research:gate:decide', '연구 게이트 심의', '연구과제 게이트 승인·반려'),
    buildOption(
      companyAppAccessFeatureKey('mbo'),
      'MBO 앱 이용',
      'MBO 앱 런처·진입. 기본 허용이며 명시 차단 시에만 숨깁니다.',
      'mbo'
    ),
    buildOption(
      companyAppAccessFeatureKey('shuttle'),
      '통근 셔틀 앱 이용',
      '셔틀 신청·노선 앱 진입',
      'shuttle'
    ),
    buildOption(
      companyAppAccessFeatureKey('resources'),
      '공용 자원 앱 이용',
      '차량·회의실 예약 앱 진입',
      'resources'
    ),
    buildOption(
      companyAppAccessFeatureKey('sop_risk'),
      '작업표준·위험성평가 앱 이용',
      'SOP·위험성평가 앱 진입',
      'sop_risk'
    ),
    buildOption(
      companyAppAccessFeatureKey('grievances'),
      '노경 건의함 앱 이용',
      '건의함 앱 진입',
      'grievances'
    ),
    buildOption(
      companyAppAccessFeatureKey('volunteer'),
      '봉사활동 앱 이용',
      '봉사 신청·관리 앱 진입',
      'volunteer'
    ),
    buildOption(
      companyAppAccessFeatureKey('office_supply'),
      '사무용품 취합 앱 이용',
      '소모품 신청 앱 진입',
      'office_supply'
    ),
    buildOption(
      companyAppAccessFeatureKey('supply_restock'),
      '소모품 안전재고 앱 이용',
      '안전재고·간이 발주 앱 진입',
      'supply_restock'
    ),
    buildOption(
      companyAppAccessFeatureKey('training'),
      '교육관리 앱 이용',
      '교육 열람·이수 확인 앱 진입',
      'training'
    ),
    buildOption('resources:manage', '공용자원/총무 담당', '회의실·업무차량 자원 등록 및 승인'),
    buildOption('volunteer:manage', '봉사활동 담당', '봉사 프로그램 개설 및 신청자 확정'),
    buildOption('grievances_manage', '노경 건의함 담당', '고충 건의함 열람 및 답변 등록'),
    buildOption('shuttle:manage', '통근 셔틀 담당', '셔틀 노선 및 배차 스케줄 관리'),
    buildOption(
      'office_supply_request:manage',
      '사무 소모품 담당',
      '소모품 신청 검토 및 재고 불출'
    ),
    buildOption(
      'supply_restock:manage',
      '소모품 안전재고 담당',
      '안전재고 품목·간이 발주·구매요청 관리'
    ),
  ] as const;

/** 앱 이용(company_app:*) 권한만 — 일괄 배정 UI용 (숨김·전원 오픈 앱 제외) */
export const COMPANY_APP_USAGE_ASSIGNMENT_OPTIONS = COMPANY_APP_FEATURE_ASSIGNMENT_OPTIONS.filter(
  (opt): opt is CompanyAppFeatureAssignmentOption & { appId: PublishedCompanyAppId } =>
    Boolean(opt.appId) &&
    !isPublishedCompanyAppHiddenFromLauncher(opt.appId!) &&
    !isPublishedCompanyAppOpenToAllMembers(opt.appId!),
);

/** 회원 배정 UI용 — 숨김 앱(company_app:*)·관련 담당 키 제외 */
export function listVisibleCompanyAppFeatureAssignmentOptions(): readonly CompanyAppFeatureAssignmentOption[] {
  const researchHidden = isPublishedCompanyAppHiddenFromLauncher('research');
  const hiddenManagerKeys = new Set(
    (Object.entries(COMPANY_APP_LEGACY_MANAGER_FEATURE_KEYS) as [PublishedCompanyAppId, string][])
      .filter(([appId]) => isPublishedCompanyAppHiddenFromLauncher(appId))
      .map(([, key]) => key)
  );
  return COMPANY_APP_FEATURE_ASSIGNMENT_OPTIONS.filter((opt) => {
    if (opt.appId && isPublishedCompanyAppHiddenFromLauncher(opt.appId)) return false;
    if (opt.appId && isPublishedCompanyAppOpenToAllMembers(opt.appId)) return false;
    if (hiddenManagerKeys.has(opt.key)) return false;
    if (researchHidden && (opt.key === 'research:write' || opt.key === 'research:gate:decide')) {
      return false;
    }
    return true;
  });
}

/** 담당 직무(앱 이용 company_app:* 제외) 배정 옵션 */
export function listVisibleCompanyAppDutyAssignmentOptions(): readonly CompanyAppFeatureAssignmentOption[] {
  return listVisibleCompanyAppFeatureAssignmentOptions().filter((opt) => !opt.appId);
}

export type CompanyAppAccessInput = AccessMember & {
  feature_permissions?: Record<string, boolean> | null;
};

export type FeatureTriState = 'granted' | 'denied' | 'unset';

/** 멤버 feature_permissions 키의 명시 부여/거부/미설정 */
export function getMemberFeatureTriState(
  key: string,
  featurePermissions: Record<string, boolean> | null | undefined
): FeatureTriState {
  if (!featurePermissions || !Object.prototype.hasOwnProperty.call(featurePermissions, key)) {
    return 'unset';
  }
  return featurePermissions[key] ? 'granted' : 'denied';
}

/** 담당 직무 키로 앱 이용이 허용되는지 (feature_permissions + 직급 권한) */
function dutyKeyGrantsCompanyApp(
  appId: PublishedCompanyAppId,
  input: CompanyAppAccessInput
): boolean {
  const legacyKey = COMPANY_APP_LEGACY_MANAGER_FEATURE_KEYS[appId];
  if (!legacyKey) return false;
  const member: AccessMember = {
    role: input.role,
    customRole: input.customRole,
    permissions: input.permissions ?? input.customRole?.permissions ?? null,
    feature_permissions: input.feature_permissions ?? null,
  };
  const effective = getCallerEffectivePermissions(member);
  return effective[legacyKey] === true;
}

/**
 * 조직 관리 앱 위임 판정 — 전권 또는 위임 키(직급 + 개인 feature_permissions 병합) 보유.
 * - full: 전권 역할 → 모든 화면
 * - members: members:manage → 임직원 등록·비밀번호·활성/삭제(대상은 서버 057 규칙 11로 제한)
 * - roles: roles:assign → 직급 부여·앱/담당 권한(상승 방지)
 * - structure: org_structure:manage → 조직도
 * manager 역할만으로는 앱에 들어올 수 없다(위임 키 필요).
 */
export type OrgAdminDelegation = {
  full: boolean;
  members: boolean;
  roles: boolean;
  structure: boolean;
};

export function resolveOrgAdminDelegation(
  input: CompanyAppAccessInput | null | undefined
): OrgAdminDelegation {
  if (!input) return { full: false, members: false, roles: false, structure: false };
  if (isOmnipotentOrgRole(input.role)) {
    return { full: true, members: true, roles: true, structure: true };
  }
  const merged = mergeManagePermissionFlags({
    permissions: input.permissions ?? null,
    customRolePermissions: input.customRole?.permissions ?? null,
    feature_permissions: input.feature_permissions ?? null,
  });
  return {
    full: false,
    members: merged['members:manage'] === true,
    roles: merged['roles:assign'] === true || merged['roles:manage'] === true,
    structure: merged['org_structure:manage'] === true,
  };
}

/** 조직 관리 앱 진입 — 전권 또는 위임자 (런처 타일·라우트 게이트 공통) */
export function canEnterOrgAdminApp(input: CompanyAppAccessInput | null | undefined): boolean {
  const d = resolveOrgAdminDelegation(input);
  return d.full || d.members || d.roles || d.structure;
}

export type AppPermissionEffectiveState = 'granted' | 'denied' | 'role' | 'unset';

/**
 * UI용 앱 권한 유효 상태.
 * granted = 기본 허용·명시 부여·전권, denied = 명시 차단,
 * role = 담당 직무로 허용, unset = 숨김/비멤버/조직관리 비대상
 */
export function describeAppPermissionEffectiveState(
  appId: PublishedCompanyAppId,
  input: CompanyAppAccessInput | null | undefined
): AppPermissionEffectiveState {
  if (!input) return 'unset';
  if (isPublishedCompanyAppHiddenFromLauncher(appId)) return 'unset';
  if (appId === 'org_admin') {
    return canEnterOrgAdminApp(input) ? 'granted' : 'unset';
  }
  if (isOmnipotentOrgRole(input.role)) return 'granted';
  if (isPublishedCompanyAppOpenToAllMembers(appId)) return 'granted';

  const primary = getMemberFeatureTriState(
    companyAppAccessFeatureKey(appId),
    input.feature_permissions
  );
  if (primary === 'denied') return 'denied';
  if (dutyKeyGrantsCompanyApp(appId, input)) return 'role';
  if (primary === 'granted') return 'granted';
  // 미설정 = 기본 허용
  return 'granted';
}

/**
 * 사내 게시 앱 런처·라우트 진입 가능 여부.
 * - 운영 범위 밖(시범 운영 스코프): 거부 — 전권 역할·openToAllMembers도 예외 없음
 * - org_admin: 전권 역할 또는 위임자(members:manage·roles:assign·org_structure:manage)
 * - openToAllMembers(training/sop_risk): 범위 안이면 조직 멤버 허용
 * - 전권 역할: 허용
 * - company_app:* 명시 false: 거부
 * - 그 외(미설정·명시 true·담당 직무): 기본 허용
 */
export function canAccessCompanyApp(
  appId: PublishedCompanyAppId,
  input: CompanyAppAccessInput | null | undefined
): boolean {
  if (!input) return false;
  if (isPublishedCompanyAppHiddenFromLauncher(appId)) return false;
  if (appId === 'org_admin') return canEnterOrgAdminApp(input);
  if (isPublishedCompanyAppOpenToAllMembers(appId)) return true;
  if (isOmnipotentOrgRole(input.role)) return true;

  const primary = getMemberFeatureTriState(
    companyAppAccessFeatureKey(appId),
    input.feature_permissions
  );
  if (primary === 'denied') return false;
  if (primary === 'granted') return true;
  if (dutyKeyGrantsCompanyApp(appId, input)) return true;
  // 미설정 = 기본 허용
  return true;
}

export function countGrantedCompanyAppUsage(
  featurePermissions: Record<string, boolean> | null | undefined
): number {
  return COMPANY_APP_USAGE_ASSIGNMENT_OPTIONS.filter((opt) =>
    Boolean(featurePermissions?.[opt.key])
  ).length;
}

/**
 * 로컬 feature_permissions 갱신.
 * - company_app:*: 허용=키 삭제(기본 허용), 차단=false
 * - 그 외(담당 등): 허용=true, 미허용=키 삭제
 */
export function patchFeaturePermissionMap(
  featurePermissions: Record<string, boolean> | null | undefined,
  key: string,
  enabled: boolean
): Record<string, boolean> {
  const next = { ...(featurePermissions || {}) };
  const isCompanyAppKey = key.startsWith(COMPANY_APP_ACCESS_FEATURE_PREFIX);
  if (isCompanyAppKey) {
    if (enabled) {
      delete next[key];
    } else {
      next[key] = false;
    }
    return next;
  }
  if (enabled) {
    next[key] = true;
  } else {
    delete next[key];
  }
  return next;
}

/** 키가 명시 허용(true)인지 — 미설정·차단은 false */
export function isFeaturePermissionGranted(
  featurePermissions: Record<string, boolean> | null | undefined,
  key: string
): boolean {
  return getMemberFeatureTriState(key, featurePermissions) === 'granted';
}

/**
 * 앱 이용 토글 ON 여부 — 기본 허용이므로 명시 차단만 OFF.
 * 담당(duty) 키는 명시 true만 ON.
 */
export function isCompanyAppUsageToggleEnabled(
  featurePermissions: Record<string, boolean> | null | undefined,
  key: string
): boolean {
  if (key.startsWith(COMPANY_APP_ACCESS_FEATURE_PREFIX)) {
    return getMemberFeatureTriState(key, featurePermissions) !== 'denied';
  }
  return isFeaturePermissionGranted(featurePermissions, key);
}

export function buildCompanyAppAccessInputFromStorageUser(
  activeUser: {
    role?: string | null;
    customRole?: { permissions?: Record<string, boolean> | string[] | null } | null;
    feature_permissions?: Record<string, boolean> | null;
  } | null
): CompanyAppAccessInput | null {
  if (!activeUser) return null;
  return {
    role: activeUser.role,
    customRole: activeUser.customRole ?? null,
    permissions: normalizeRolePermissions(activeUser.customRole?.permissions ?? null),
    feature_permissions: activeUser.feature_permissions ?? null,
  };
}

/** 멤버 디렉터리 행 + 직급 템플릿으로 접근 판정 입력 구성 */
export function buildCompanyAppAccessInputForMember(
  member: {
    role?: string | null;
    feature_permissions?: Record<string, boolean> | null;
  },
  rolePermissions?: Record<string, boolean> | null
): CompanyAppAccessInput {
  const normalized = normalizeRolePermissions(rolePermissions ?? null);
  return {
    role: member.role ?? null,
    customRole: normalized ? { permissions: normalized } : null,
    permissions: normalized,
    feature_permissions: member.feature_permissions ?? null,
  };
}
