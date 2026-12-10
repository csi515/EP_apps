import { useState, useMemo, useCallback, useEffect, useRef, type FormEvent } from 'react';
import { useList, useCreate, useUpdate } from '@refinedev/core';
import {
  canTransitionMboStatus,
  validateMboObjectiveWeights,
  type MboStatus,
  type MboLevel,
} from '../domain/mboEngine';
import {
  DEFAULT_MBO_CYCLE,
  areGoalsLocked,
  type MboCycleSettings,
} from '../domain/mboCycle';
import { showToast } from '@/shared/feedback/uiFeedback';
import type { ObjectiveNode } from '../domain/mboObjectiveNode';
import type { PortfolioProject } from '../domain/projectPortfolioEngine';
import type { ProjectCategory } from '../domain/projectCategoryEngine';
import { MboService } from '../services/mboService';
import {
  canManageObjectiveOwner,
  loadMboOrgDirectory,
  loadMboViewerOrgScope,
  type MboPickerDepartment,
  type MboPickerMember,
  type MboViewerOrgScope,
} from '../services/mboOrgScopeService';
import { readMboRequirePlanApproval } from '../domain/mboPlanApproval';
import { formatPeriodYm, listMissingMonthlyCheckins } from '../domain/mboMonthlyCheckin';
import {
  filterObjectivesForViewer,
  memberMatchesQuery,
  type MboListScope,
  type MboVisibilityType,
} from '../domain/mboVisibilityEngine';
import {
  listCreatableLevels,
  listEligibleParentGoals,
  resolveMaxCreatableLevel,
  validateGoalCreation,
  type ExistingGoalRef,
} from '../domain/mboGoalHierarchy';
import {
  buildTeamMemberChips,
  computeManagerKpis,
  type MboDashboardView,
} from '../domain/mboManagerDashboardEngine';

import { buildHierarchyGanttRows } from '../domain/mboGanttHierarchyEngine';
import type { AlignmentSlot } from '../domain/mboOrgAlignedTreeEngine';

/** @deprecated 목표 목록 패널 제거 — 실행 과제만 사용. 호환용 타입 유지 */
export type MboContentPanel = 'schedule' | 'goals';
export type MboProjectCompletionFilter = 'active' | 'completed' | 'all';
/** 실행 과제 페이지 내 표/간트 (월간은 /workspace/mbo/matrix 라우트) */
export type MboScheduleViewMode = 'table' | 'gantt';
import { countPendingGoalApprovals } from '../domain/mboTwoTierLockEngine';
import { isMboOrgAdminRole } from '../domain/mboGoalPermissions';
import { getMboViewerContext, type MboViewerContext } from '../services/mboCycleService';
import { buildPersonObjectiveBuckets } from '../domain/mboTeamBoardEngine';
import { useActiveUser } from '@/shared/session/useActiveUser';
import {
  ensureDefaultProjectCategories,
  listProjectCategories,
} from '../services/projectCategoryService';
import { useOrganization } from '@/core/organizations/OrganizationProvider';
import { usePermissions } from '@/core/auth/usePermissions';
import { getIndustryPreset } from '@/app/presets/presetRegistry';
import { useAuth } from '@/core/auth/AuthProvider';

export function useMboManagementWorkspaceState() {
  const [selectedObjectiveId, setSelectedObjectiveId] = useState<string>('');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [projectCategories, setProjectCategories] = useState<ProjectCategory[]>([]);
  const [cycleSettings, setCycleSettings] = useState<MboCycleSettings>(DEFAULT_MBO_CYCLE);
  /** 서버 판정(core.mbo_viewer_context) — 잠금·관리자·조직장·등록 가능 여부의 SoT */
  const [viewerContext, setViewerContext] = useState<MboViewerContext | null>(null);
  const goalsLocked = viewerContext?.goalsLocked ?? areGoalsLocked(cycleSettings, new Date());

  const [localObjectives, setLocalObjectives] = useState<ObjectiveNode[]>([]);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showRejectModal, setShowRejectModal] = useState<string | null>(null);
  const [rejectionInput, setRejectionInput] = useState('');

  const [orgMembers, setOrgMembers] = useState<MboPickerMember[]>([]);
  const [orgDepartments, setOrgDepartments] = useState<MboPickerDepartment[]>([]);
  const [viewerMemberId, setViewerMemberId] = useState<string | null>(null);
  const [sharesByObjective, setSharesByObjective] = useState<Map<string, string[]>>(new Map());
  const [ownerPickerOpen, setOwnerPickerOpen] = useState(false);
  const [sharePickerOpen, setSharePickerOpen] = useState(false);
  const [sharePickerObjectiveId, setSharePickerObjectiveId] = useState<string | null>(null);

  const [newTitle, setNewTitle] = useState('');
  const [newLevel, setNewLevel] = useState<MboLevel>('individual');
  const [newParentId, setNewParentId] = useState<string>('');
  const [newOwnerMemberId, setNewOwnerMemberId] = useState<string>('');
  const [newDept, setNewDept] = useState('');
  const [newDepartmentId, setNewDepartmentId] = useState<string>('');
  const [newCriteria, setNewCriteria] = useState('');
  const [newVisibility, setNewVisibility] = useState<MboVisibilityType>('PRIVATE');
  const [newShareMemberIds, setNewShareMemberIds] = useState<string[]>([]);
  const [newStartDate, setNewStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [newTargetDate, setNewTargetDate] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 3);
    return d.toISOString().slice(0, 10);
  });
  const [newWeight, setNewWeight] = useState(100);
  const [historyGoalId, setHistoryGoalId] = useState<string | null>(null);
  const [reviseGoalId, setReviseGoalId] = useState<string | null>(null);
  const [planApprovalObjectiveId, setPlanApprovalObjectiveId] = useState<string | null>(null);
  /** 보기 범위 SoT — 본인+하위(team). PUBLIC으로 상위자 과제가 새지 않도록 기본을 team으로 둔다 */
  const [listScope, setListScope] = useState<MboListScope>('team');
  const [dashboardView, setDashboardView] = useState<MboDashboardView>('team_overview');
  const [contentPanel, setContentPanel] = useState<MboContentPanel>('schedule');
  /** 실행 과제: 표(기본) | 간트(조회) | 월간 매트릭스 */
  const [scheduleViewMode, setScheduleViewMode] = useState<MboScheduleViewMode>('table');
  const [matrixYear, setMatrixYear] = useState(() => new Date().getFullYear());
  /** 목표 목록(레거시): 사람별 | 조직 — 실행 과제 통합 후에도 일부 파생에 사용 */
  const [goalViewMode, setGoalViewMode] = useState<'person' | 'org'>('org');
  const [projectCompletionFilter, setProjectCompletionFilter] =
    useState<MboProjectCompletionFilter>('active');
  const [ownerFilterId, setOwnerFilterId] = useState<string>('');
  const [selectedMemberUserIds, setSelectedMemberUserIds] = useState<string[]>([]);
  const [personQuery, setPersonQuery] = useState('');
  const [ganttCheckinOnly, setGanttCheckinOnly] = useState(false);
  const [detailObjectiveId, setDetailObjectiveId] = useState<string | null>(null);
  /** 정렬 슬롯 목록에서 상세로 진입했을 때만 — `← 목록으로` 복귀용 */
  const [detailReturnSlot, setDetailReturnSlot] = useState<AlignmentSlot | null>(null);
  const [alignmentModalSlot, setAlignmentModalSlot] = useState<AlignmentSlot | null>(null);
  const [projectSheetId, setProjectSheetId] = useState<string | null>(null);
  const [monthlyCheckProjectId, setMonthlyCheckProjectId] = useState<string | null>(null);
  const [monthlyCheckAutoWrite, setMonthlyCheckAutoWrite] = useState(false);
  const [changeRequestObjectiveId, setChangeRequestObjectiveId] = useState<string | null>(null);
  const [changeRequestBusy, setChangeRequestBusy] = useState(false);
  const managerScopeSyncedRef = useRef(false);
  const ganttSectionRef = useRef<HTMLElement | null>(null);
  const [deleteGoalId, setDeleteGoalId] = useState<string | null>(null);
  const [deleteReason, setDeleteReason] = useState('');

  const { currentOrganization, activeCapabilities = [] } = useOrganization();
  const { user: authUser } = useAuth();
  const activeUser = useActiveUser();
  const { role } = usePermissions();
  const orgId = currentOrganization?.id ?? null;
  // MBO 관리자 = 조직 admin/owner 만 (서버 app.is_org_admin_or_owner 와 같음). 공용 isOrgAdmin(role)은 manager 도 포함하므로 쓰지 않는다.
  const isOrgAdmin = viewerContext?.isAdmin ?? isMboOrgAdminRole(role);
  const hasGoalsWrite = viewerContext?.hasGoalsWrite ?? false;

  useEffect(() => {
    if (!orgId) {
      setViewerContext(null);
      return;
    }
    let cancelled = false;
    void getMboViewerContext(orgId)
      .then((ctx) => {
        if (!cancelled) setViewerContext(ctx);
      })
      .catch(() => {
        if (!cancelled) setViewerContext(null);
      });
    return () => {
      cancelled = true;
    };
    // 잠금 토글 후(cycleSettings 변경) 서버 판정을 다시 읽는다
  }, [orgId, cycleSettings]);
  const [orgScope, setOrgScope] = useState<MboViewerOrgScope | null>(null);
  const isSubtreeManager = orgScope?.isSubtreeManager === true;
  const isManager = isOrgAdmin || isSubtreeManager;

  const immediateSuperior = orgScope?.immediateSuperior ?? null;

  useEffect(() => {
    if (isManager) {
      setListScope('team');
      setDashboardView('team_overview');
      setContentPanel('schedule');
      managerScopeSyncedRef.current = true;
    } else {
      setListScope('team');
      setDashboardView('team_overview');
      setSelectedMemberUserIds([]);
      setOwnerFilterId('');
    }
  }, [isManager]);
  const requirePlanApproval = readMboRequirePlanApproval(
    (currentOrganization?.settings ?? null) as Record<string, unknown> | null
  );

  useEffect(() => {
    const userId = authUser?.id || activeUser?.id || '';
    if (!orgId || !userId) {
      setOrgScope(null);
      setOrgMembers([]);
      setOrgDepartments([]);
      setViewerMemberId(null);
      setSharesByObjective(new Map());
      return;
    }
    let cancelled = false;
    void Promise.all([
      loadMboViewerOrgScope(orgId, userId),
      loadMboOrgDirectory(orgId, userId),
      MboService.listObjectiveSharesByOrg(orgId).catch(() => new Map<string, string[]>()),
    ]).then(([scope, directory, shares]) => {
      if (cancelled) return;
      setOrgScope(scope);
      setOrgMembers(directory.members);
      setOrgDepartments(directory.departments);
      setViewerMemberId(directory.viewerMemberId);
      setSharesByObjective(shares);
      if (!newOwnerMemberId && directory.viewerMemberId) {
        setNewOwnerMemberId(directory.viewerMemberId);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [orgId, authUser?.id, activeUser?.id]);
  const hasApprovalWorkflow = useMemo(() => {
    const preset = getIndustryPreset(currentOrganization?.industry_type ?? '');
    const caps = new Set([...(preset?.capabilities ?? []), ...activeCapabilities]);
    return caps.has('approval_workflow');
  }, [currentOrganization?.industry_type, activeCapabilities]);

  const reloadProjectCategories = useCallback(async () => {
    if (!orgId) {
      setProjectCategories([]);
      return;
    }
    try {
      await ensureDefaultProjectCategories(orgId);
      const rows = await listProjectCategories(orgId, { includeArchived: true });
      setProjectCategories(rows);
    } catch {
      setProjectCategories([]);
    }
  }, [orgId]);

  useEffect(() => {
    void reloadProjectCategories();
  }, [reloadProjectCategories]);

  const { query: objQuery } = useList<any>({
    resource: 'mbo_objectives',
    pagination: { mode: 'off' },
    errorNotification: false,
  });
  const { query: logQuery } = useList<any>({
    resource: 'mbo_progress_logs',
    pagination: { mode: 'off' },
    errorNotification: false,
  });
  const { query: projectQuery } = useList<any>({
    resource: 'mbo_projects',
    pagination: { mode: 'off' },
    errorNotification: false,
  });

  const { mutate: mutateCreate } = useCreate();
  const { mutate: mutateUpdate } = useUpdate();

  const refineObjectives = objQuery?.data?.data;
  const refineLogs = logQuery?.data?.data;
  const refineProjects = projectQuery?.data?.data;

  const viewerUserId = authUser?.id || activeUser?.id || '';

  const selectedOwnerMember = useMemo(
    () => orgMembers.find((m) => m.id === newOwnerMemberId) ?? null,
    [orgMembers, newOwnerMemberId]
  );

  const openObjectiveDetail = useCallback((id: string, fromSlot?: AlignmentSlot | null) => {
    setDetailReturnSlot(fromSlot ?? null);
    if (fromSlot) setAlignmentModalSlot(null);
    setSelectedObjectiveId(id);
    setDetailObjectiveId(id);
  }, []);

  const closeObjectiveDetail = useCallback(() => {
    setDetailObjectiveId(null);
    setDetailReturnSlot(null);
  }, []);

  const backToAlignmentList = useCallback(() => {
    const slot = detailReturnSlot;
    setDetailObjectiveId(null);
    setDetailReturnSlot(null);
    if (slot) setAlignmentModalSlot(slot);
  }, [detailReturnSlot]);

  return {
    detailObjectiveId, setDetailObjectiveId,
    detailReturnSlot, setDetailReturnSlot,
    alignmentModalSlot, setAlignmentModalSlot,
    openObjectiveDetail,
    closeObjectiveDetail,
    backToAlignmentList,
    projectSheetId, setProjectSheetId,
    monthlyCheckProjectId, setMonthlyCheckProjectId,
    monthlyCheckAutoWrite, setMonthlyCheckAutoWrite,
    managerScopeSyncedRef,
    ganttSectionRef,
    selectedObjectiveId, setSelectedObjectiveId,
    selectedProjectId, setSelectedProjectId,
    projectCategories, setProjectCategories,
    cycleSettings, setCycleSettings,
    goalsLocked,
    viewerContext,
    hasGoalsWrite,
    localObjectives, setLocalObjectives,
    showCreateModal, setShowCreateModal,
    showRejectModal, setShowRejectModal,
    rejectionInput, setRejectionInput,
    newTitle, setNewTitle,
    newLevel, setNewLevel,
    newParentId, setNewParentId,
    newOwnerMemberId, setNewOwnerMemberId,
    newDept, setNewDept,
    newDepartmentId, setNewDepartmentId,
    newCriteria, setNewCriteria,
    newVisibility, setNewVisibility,
    newShareMemberIds, setNewShareMemberIds,
    newStartDate, setNewStartDate,
    newTargetDate, setNewTargetDate,
    newWeight, setNewWeight,
    historyGoalId, setHistoryGoalId,
    reviseGoalId, setReviseGoalId,
    planApprovalObjectiveId, setPlanApprovalObjectiveId,
    listScope, setListScope,
    dashboardView, setDashboardView,
    contentPanel, setContentPanel,
    scheduleViewMode, setScheduleViewMode,
    matrixYear, setMatrixYear,
    goalViewMode, setGoalViewMode,
    projectCompletionFilter, setProjectCompletionFilter,
    ownerFilterId, setOwnerFilterId,
    selectedMemberUserIds, setSelectedMemberUserIds,
    ganttCheckinOnly, setGanttCheckinOnly,
    changeRequestObjectiveId, setChangeRequestObjectiveId,
    changeRequestBusy, setChangeRequestBusy,
    personQuery, setPersonQuery,
    orgMembers, setOrgMembers,
    orgDepartments, setOrgDepartments,
    viewerMemberId, setViewerMemberId,
    sharesByObjective, setSharesByObjective,
    ownerPickerOpen, setOwnerPickerOpen,
    sharePickerOpen, setSharePickerOpen,
    sharePickerObjectiveId, setSharePickerObjectiveId,
    deleteGoalId, setDeleteGoalId,
    deleteReason, setDeleteReason,
    orgId,
    isOrgAdmin,
    isSubtreeManager,
    isManager,
    orgScope,
    requirePlanApproval,
    hasApprovalWorkflow,
    authUser,
    activeUser,
    reloadProjectCategories,
    objQuery,
    logQuery,
    projectQuery,
    mutateCreate,
    mutateUpdate,
    refineObjectives,
    refineLogs,
    refineProjects,
    viewerUserId,
    immediateSuperior,
    selectedOwnerMember,
  };
}

export type MboManagementWorkspaceState = ReturnType<typeof useMboManagementWorkspaceState>;
