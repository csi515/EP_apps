/**
 * EP_apps 홈 런처에 게시된 사내 앱 카탈로그.
 * CompanyAppLauncherDashboard 타일과 1:1로 유지한다.
 */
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
   * true면 사내 앱 런처·권한 배정·커맨드 팔레트·라우트 게이트에서 숨김.
   * 카탈로그 id는 유지(추후 재활성화).
   */
  hiddenFromLauncher?: boolean;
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
    /** 추후 개발 예정 — 런처·배정 UI에서 비표시 */
    hiddenFromLauncher: true,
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
    /** 당분간 런처 비표시 — MBO·조직관리·노경만 노출 */
    hiddenFromLauncher: true,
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
    /** 추후 개발 예정 — 런처·배정 UI에서 비표시 */
    hiddenFromLauncher: true,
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
    /** 당분간 런처 비표시 — MBO·조직관리·노경만 노출 */
    hiddenFromLauncher: true,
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
    /** 당분간 런처 비표시 — MBO·조직관리·노경만 노출 */
    hiddenFromLauncher: true,
  },
  {
    id: 'supply_restock',
    label: '소모품 안전재고',
    path: '/workspace/supply-restock',
    capabilities: ['supply_restock'],
    pageRel: 'src/pages/workspace/WorkspaceSupplyRestockPage.tsx',
    errorSurfaceRels: ['src/capabilities/supply_restock/ui/SupplyRestockView.tsx'],
    /** 추후 개발 예정 — 런처·배정 UI에서 비표시 */
    hiddenFromLauncher: true,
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
    /** 추후 개발 예정 — 런처·배정 UI에서 비표시 */
    hiddenFromLauncher: true,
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
    /** 당분간 런처 비표시 — MBO·조직관리·노경만 노출 */
    hiddenFromLauncher: true,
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

/** 런처에 노출하는 게시 앱 (숨김·조직 관리 앱 제외 — 조직 관리는 런처에서 별도 타일) */
export function listLauncherPublishedApps(): readonly PublishedCompanyApp[] {
  return PUBLISHED_COMPANY_APPS.filter(
    (app) => app.id !== 'org_admin' && !app.hiddenFromLauncher,
  );
}

/** 런처 배정·내 권한 그리드 대상 (조직 관리·전원 오픈·숨김 앱 제외) */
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

export function isPublishedCompanyAppHiddenFromLauncher(
  id: PublishedCompanyAppId,
): boolean {
  return Boolean(getPublishedCompanyApp(id).hiddenFromLauncher);
}
