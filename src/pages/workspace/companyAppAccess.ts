import { isOrgAdmin } from '@/core/auth/permissionsRole';
import {
  canAccessRndPortal,
  canManageOfficeSupplyRequest,
  canManageResourceCatalog,
  canManageRiskAssessments,
  canManageShuttleRoutes,
  canManageSupplyRestock,
  canManageTrainingAck,
  canManageVolunteer,
  getCallerEffectivePermissions,
  normalizeRolePermissions,
  type AccessMember,
} from '@/domain/permissions';
import { FEATURE_OPTION_I18N } from '@/core/i18n/epAppsMessages';
import {
  isPublishedCompanyAppHiddenFromLauncher,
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
  training: 'training_ack:manage',
  sop_risk: 'safety:manage',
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
  'training_ack:manage': '교육관리 담당',
  'safety:manage': '현장 안전/SOP 담당',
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
      'MBO 앱 개별 허용·차단. 미설정 시 조직 멤버에게 런처가 열린다.',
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
    buildOption('training_ack:manage', '교육관리 담당', '교육 작성·배정·이수 로그 관리'),
    buildOption('safety:manage', '현장 안전/SOP 담당', '위험성평가 및 작업표준 관리'),
  ] as const;

/** 앱 이용(company_app:*) 권한만 — 일괄 배정 UI용 (숨김 앱 제외) */
export const COMPANY_APP_USAGE_ASSIGNMENT_OPTIONS = COMPANY_APP_FEATURE_ASSIGNMENT_OPTIONS.filter(
  (opt): opt is CompanyAppFeatureAssignmentOption & { appId: PublishedCompanyAppId } =>
    Boolean(opt.appId) && !isPublishedCompanyAppHiddenFromLauncher(opt.appId!),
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
    if (hiddenManagerKeys.has(opt.key)) return false;
    if (researchHidden && (opt.key === 'research:write' || opt.key === 'research:gate:decide')) {
      return false;
    }
    return true;
  });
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

function resolveMemberFeatureAccess(
  appId: PublishedCompanyAppId,
  featurePermissions: Record<string, boolean> | null | undefined
): FeatureTriState {
  const primary = getMemberFeatureTriState(
    companyAppAccessFeatureKey(appId),
    featurePermissions
  );
  if (primary !== 'unset') return primary;

  const legacyKey = COMPANY_APP_LEGACY_MANAGER_FEATURE_KEYS[appId];
  if (!legacyKey) return 'unset';
  return getMemberFeatureTriState(legacyKey, featurePermissions);
}

function roleGrantsCompanyApp(appId: PublishedCompanyAppId, member: AccessMember): boolean {
  const effective = getCallerEffectivePermissions(member);

  switch (appId) {
    case 'research':
      return canAccessRndPortal(member);
    case 'mbo':
      // 조직 멤버면 런처에 노출. 세부 데이터 권한은 MBO 화면에서 별도 검사.
      return Boolean(effective['mbo:goals:read']) || true;
    case 'resources':
      return (
        canManageResourceCatalog(member) ||
        Boolean(effective.booking || effective.seat_room || effective.rental_equipment)
      );
    case 'shuttle':
      return canManageShuttleRoutes(member) || true;
    case 'sop_risk':
      // 조직 멤버는 조회·부서 공동편집, 관리 권한은 문서 ACL에서 추가 적용
      return canManageRiskAssessments(member) || true;
    case 'grievances':
      return Boolean(effective.grievances_manage || effective['feedbacks:read_all']);
    case 'volunteer':
      return canManageVolunteer(member) || true;
    case 'office_supply':
      return canManageOfficeSupplyRequest(member) || true;
    case 'supply_restock':
      return canManageSupplyRestock(member) || true;
    case 'training':
      return canManageTrainingAck(member) || true;
    case 'app_access':
      return true;
    default:
      return false;
  }
}

export type AppPermissionEffectiveState = 'granted' | 'denied' | 'role' | 'unset';

/**
 * UI용 앱 권한 유효 상태.
 * granted = 개별 부여, denied = 명시 차단, role = 직급/담당으로 허용, unset = 미설정·불가
 */
export function describeAppPermissionEffectiveState(
  appId: PublishedCompanyAppId,
  input: CompanyAppAccessInput | null | undefined
): AppPermissionEffectiveState {
  if (!input) return 'unset';
  if (isOrgAdmin(input.role)) return 'granted';

  const featureState = resolveMemberFeatureAccess(appId, input.feature_permissions);
  if (featureState === 'granted') return 'granted';
  if (featureState === 'denied') return 'denied';

  const member: AccessMember = {
    role: input.role,
    customRole: input.customRole,
    permissions: input.permissions ?? input.customRole?.permissions ?? null,
  };
  if (roleGrantsCompanyApp(appId, member)) return 'role';
  return 'unset';
}

/**
 * 사내 게시 앱 런처·라우트 진입 가능 여부.
 * - owner/admin/manager/director 등 조직 관리자: capability만 충족하면 전 앱 표시
 * - 그 외: 멤버 feature_permissions(명시 거부) 또는 직급 위임
 */
export function canAccessCompanyApp(
  appId: PublishedCompanyAppId,
  input: CompanyAppAccessInput | null | undefined
): boolean {
  if (!input) return false;
  // 추후 개발 예정 등으로 런처 비활성된 앱
  if (isPublishedCompanyAppHiddenFromLauncher(appId)) return false;
  // 앱 권한 앱: 로그인 멤버면 항상 진입 (직원 읽기 / 관리자 배정)
  if (appId === 'app_access') return true;
  if (isOrgAdmin(input.role)) return true;

  const member: AccessMember = {
    role: input.role,
    customRole: input.customRole,
    permissions: input.permissions ?? input.customRole?.permissions ?? null,
  };

  const featureState = resolveMemberFeatureAccess(appId, input.feature_permissions);
  if (featureState === 'granted') return true;
  if (featureState === 'denied') return false;

  return roleGrantsCompanyApp(appId, member);
}

export function countGrantedCompanyAppUsage(
  featurePermissions: Record<string, boolean> | null | undefined
): number {
  return COMPANY_APP_USAGE_ASSIGNMENT_OPTIONS.filter((opt) =>
    Boolean(featurePermissions?.[opt.key])
  ).length;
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
