/**
 * EP_apps 홈 런처에 게시된 사내 앱 카탈로그.
 * CompanyAppLauncherDashboard 타일과 1:1로 유지한다.
 *
 * 어떤 앱을 실제로 노출·진입시킬지는 카탈로그가 아니라 `companyAppScope.ts`(시범 운영 범위)가 정한다.
 * 범위 밖 앱도 카탈로그에는 남는다(추후 재활성화) — 런처·배정 UI·라우트·셸 탭에서만 막는다.
 */
import {
  resolveCompanyAppScope,
  resolvePlatformFeatureScope,
  resolvePlatformFeatureForPath,
  COMPANY_APP_SCOPE_ENV_KEY,
  PLATFORM_FEATURE_SCOPE_ENV_KEY,
  type PlatformFeatureId,
} from './companyAppScope';

export type PublishedCompanyAppId =
  | 'research'
  | 'mbo'
  | 'shuttle'
  | 'resources'
  | 'sop_risk'
  | 'grievances'
  | 'volunteer'
  | 'office_supply'
  | 'supply_restock'
  | 'training'
  | 'org_admin';

export type PublishedCompanyApp = {
  id: PublishedCompanyAppId;
  label: string;
  /** 런처 진입 경로 */
  path: string;
  /** 게이트에 필요한 capability (하나라도 켜져 있으면 표시) */
  capabilities: readonly string[];
  /** App.tsx / 워크스페이스 진입 페이지 */
  pageRel: string;
  /** 조회·저장 실패를 사용자에게 알리는 UI 소스 (정적 계약용) */
  errorSurfaceRels: readonly string[];
  /**
   * true면 조직 멤버에게 런처·게이트 항상 허용(company_app 배정 불필요).
   * 배정 UI·listAssignable 대상에서 제외한다.
   */
  openToAllMembers?: boolean;
};

export const PUBLISHED_COMPANY_APPS: readonly PublishedCompanyApp[] = [
  {
    id: 'research',
    label: '연구소',
    path: '/rnd',
    capabilities: ['research_project'],
    pageRel: 'src/pages/workspace/RndPortalPage.tsx',
    errorSurfaceRels: [
      'src/capabilities/research_project/hooks/useResearchProjectWorkspace.ts',
    ],
  },
  {
    id: 'mbo',
    label: 'MBO',
    path: '/workspace/mbo',
    capabilities: ['mbo'],
    pageRel: 'src/pages/workspace/WorkspaceMboPage.tsx',
    errorSurfaceRels: [
      'src/capabilities/mbo/ui/MboManagementView.tsx',
      'src/capabilities/mbo/ui/MboPlanApprovalModal.tsx',
    ],
  },
  {
    id: 'shuttle',
    label: '통근 셔틀',
    path: '/workspace/shuttle/my',
    capabilities: ['shuttle_dispatch'],
    pageRel: 'src/pages/workspace/WorkspaceShuttlePage.tsx',
    errorSurfaceRels: [
      'src/capabilities/shuttle_dispatch/ui/ShuttleRoutesPage.tsx',
      'src/capabilities/shuttle_dispatch/ui/ShuttleRegisterView.tsx',
    ],
  },
  {
    id: 'resources',
    label: '공용 자원',
    path: '/workspace/resources',
    capabilities: ['booking', 'seat_room'],
    pageRel: 'src/pages/workspace/WorkspaceResourcesPage.tsx',
    errorSurfaceRels: [
      'src/pages/workspace/WorkspaceResourcesPage.tsx',
      'src/capabilities/resources/ui/SharedVehicleCatalogView.tsx',
      'src/capabilities/resources/ui/ResourceApprovalInboxView.tsx',
    ],
  },
  {
    id: 'sop_risk',
    label: '작업표준·위험성평가',
    path: '/workspace/sop-risk',
    capabilities: ['sop_risk_assessment'],
    pageRel: 'src/pages/workspace/WorkspaceSopRiskPage.tsx',
    errorSurfaceRels: [
      'src/capabilities/sop_risk_assessment/components/SopPendingApprovalStrip.tsx',
      'src/capabilities/sop_risk_assessment/components/ApprovalActionModal.tsx',
    ],
    openToAllMembers: true,
  },
  {
    id: 'grievances',
    label: '노경 건의함',
    path: '/workspace/grievances',
    capabilities: ['whistleblower_grievance'],
    pageRel: 'src/pages/workspace/WorkspaceFeedbacksPage.tsx',
    errorSurfaceRels: [
      'src/capabilities/whistleblower_grievance/components/GrievanceListPage.tsx',
    ],
  },
  {
    id: 'volunteer',
    label: '봉사활동',
    path: '/workspace/volunteer',
    capabilities: ['volunteer_activity'],
    pageRel: 'src/pages/workspace/WorkspaceVolunteerPage.tsx',
    errorSurfaceRels: [
      'src/capabilities/volunteer_activity/ui/VolunteerListView.tsx',
      'src/capabilities/volunteer_activity/ui/VolunteerManagePage.tsx',
    ],
  },
  {
    id: 'supply_restock',
    label: '소모품 안전재고',
    path: '/workspace/supply-restock',
    capabilities: ['supply_restock'],
    pageRel: 'src/pages/workspace/WorkspaceSupplyRestockPage.tsx',
    errorSurfaceRels: ['src/capabilities/supply_restock/ui/SupplyRestockView.tsx'],
  },
  {
    id: 'office_supply',
    label: '사무용품 취합',
    path: '/workspace/office-supply',
    capabilities: ['office_supply_request'],
    pageRel: 'src/pages/workspace/WorkspaceOfficeSupplyPage.tsx',
    errorSurfaceRels: [
      'src/capabilities/office_supply_request/ui/OfficeSupplyMyView.tsx',
      'src/capabilities/office_supply_request/ui/OfficeSupplyManagePage.tsx',
      'src/capabilities/office_supply_request/ui/OfficeSupplyCatalogPage.tsx',
    ],
  },
  {
    id: 'training',
    label: '교육관리',
    path: '/workspace/training',
    capabilities: ['training_ack'],
    pageRel: 'src/pages/workspace/WorkspaceTrainingPage.tsx',
    errorSurfaceRels: [
      'src/capabilities/training_ack/ui/TrainingMyView.tsx',
      'src/capabilities/training_ack/ui/TrainingManagePage.tsx',
    ],
    openToAllMembers: true,
  },
  {
    id: 'org_admin',
    label: '조직 관리',
    path: '/workspace/org-admin',
    capabilities: ['approval_workflow'],
    pageRel: 'src/pages/workspace/WorkspaceStaffAccessPage.tsx',
    errorSurfaceRels: [
      'src/pages/workspace/staffAccess/StaffAccessAppHomeView.tsx',
      'src/pages/workspace/staffAccess/StaffAccessMemberSheet.tsx',
    ],
  },
] as const;

const ALL_PUBLISHED_COMPANY_APP_IDS: readonly PublishedCompanyAppId[] =
  PUBLISHED_COMPANY_APPS.map((app) => app.id);

function readScopeEnv(): string | null {
  // 브라우저 번들: Vite가 빌드 시 주입하는 import.meta.env
  const fromVite = import.meta.env?.[COMPANY_APP_SCOPE_ENV_KEY] as string | undefined;
  if (fromVite != null) return fromVite;
  // Node 실행(tsx 단위 테스트): import.meta.env가 없으므로 process.env
  if (typeof process !== 'undefined') return process.env?.[COMPANY_APP_SCOPE_ENV_KEY] ?? null;
  return null;
}

function readPlatformScopeEnv(): string | null {
  const fromVite = import.meta.env?.[PLATFORM_FEATURE_SCOPE_ENV_KEY] as string | undefined;
  if (fromVite != null) return fromVite;
  if (typeof process !== 'undefined') return process.env?.[PLATFORM_FEATURE_SCOPE_ENV_KEY] ?? null;
  return null;
}

/** 빌드 시 env(`VITE_ENABLED_PLATFORM_FEATURES`) 또는 시범 운영 기본값(없음)으로 결정되는 플랫폼 기능 범위 */
const PLATFORM_FEATURE_SCOPE = resolvePlatformFeatureScope(readPlatformScopeEnv());

if (PLATFORM_FEATURE_SCOPE.unknown.length > 0) {
  console.warn(
    `[company-app-scope] ${PLATFORM_FEATURE_SCOPE_ENV_KEY}에 알 수 없는 기능 id가 있어 무시했습니다: ${PLATFORM_FEATURE_SCOPE.unknown.join(', ')}`,
  );
}

export function getPlatformFeatureScope() {
  return PLATFORM_FEATURE_SCOPE;
}

/** 전자결재·재고 등 플랫폼 기능이 시범 운영 범위 안인지 */
export function isPlatformFeatureEnabled(id: PlatformFeatureId): boolean {
  return PLATFORM_FEATURE_SCOPE.enabled.has(id);
}

/** 경로가 범위 밖 플랫폼 기능(전자결재·재고)이면 그 기능 id, 아니면 null */
export function resolveOutOfScopePlatformFeatureForPath(pathname: string): PlatformFeatureId | null {
  const id = resolvePlatformFeatureForPath(pathname);
  return id && !isPlatformFeatureEnabled(id) ? id : null;
}

/** 빌드 시 env(`VITE_ENABLED_COMPANY_APPS`) 또는 시범 운영 기본값으로 결정되는 운영 범위 */
const COMPANY_APP_SCOPE = resolveCompanyAppScope(readScopeEnv(), ALL_PUBLISHED_COMPANY_APP_IDS);

if (COMPANY_APP_SCOPE.unknown.length > 0) {
  console.warn(
    `[company-app-scope] ${COMPANY_APP_SCOPE_ENV_KEY}에 알 수 없는 앱 id가 있어 무시했습니다: ${COMPANY_APP_SCOPE.unknown.join(', ')}`,
  );
}

export function getCompanyAppScope() {
  return COMPANY_APP_SCOPE;
}

/** 현재 운영 범위(시범 운영) 안의 앱인지 — 런처·배정·라우트·셸 탭 게이트의 단일 판정 */
export function isCompanyAppEnabled(id: PublishedCompanyAppId): boolean {
  return COMPANY_APP_SCOPE.enabled.has(id);
}

/** 런처에 노출하는 게시 앱 (운영 범위 밖 제외 · 조직 관리 앱 제외 — 조직 관리는 런처에서 별도 타일) */
export function listLauncherPublishedApps(): readonly PublishedCompanyApp[] {
  return PUBLISHED_COMPANY_APPS.filter(
    (app) => app.id !== 'org_admin' && isCompanyAppEnabled(app.id),
  );
}

/** 런처 배정·내 권한 그리드 대상 (조직 관리·전원 오픈·운영 범위 밖 앱 제외) */
export function listAssignablePublishedApps(): readonly PublishedCompanyApp[] {
  return listLauncherPublishedApps().filter((app) => !app.openToAllMembers);
}

export function isPublishedCompanyAppOpenToAllMembers(
  id: PublishedCompanyAppId,
): boolean {
  return Boolean(getPublishedCompanyApp(id).openToAllMembers);
}

export function getPublishedCompanyApp(id: PublishedCompanyAppId): PublishedCompanyApp {
  const found = PUBLISHED_COMPANY_APPS.find((app) => app.id === id);
  if (!found) throw new Error(`Unknown published app: ${id}`);
  return found;
}

/**
 * 런처·배정 UI에서 숨겨야 하는 앱인지 (= 운영 범위 밖).
 * 기존 호출부 호환용 이름 — 판정은 isCompanyAppEnabled와 동일하다.
 */
export function isPublishedCompanyAppHiddenFromLauncher(
  id: PublishedCompanyAppId,
): boolean {
  return !isCompanyAppEnabled(id);
}
