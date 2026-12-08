import { useCallback, useEffect, useMemo, useState } from 'react';
import type { DepartmentScopeType } from '@/core/organizations/departmentScope';
import type { DynamicMemberRow } from '@/core/organizations/services/dynamicRoleService';
import {
  addMemberSecondaryDepartment,
  assignDepartmentScope,
  bulkReassignMembersToDepartment,
  createDepartment,
  deleteDepartment,
  deleteDepartmentWithReassign,
  listUnassignedMembers,
  loadOrganizationTree,
  moveDepartment,
  moveMemberToDepartment,
  reassignMemberDepartment,
  removeMemberFromDepartment,
  renameDepartment,
  revokeMemberRoleViaRpc,
  type DepartmentMemberRow,
  type OrgTreeNode,
} from '@/core/organizations/services/organizationTreeService';
import { ORG_CHART_COPY } from './orgChartCopy';

export type { DepartmentMemberRow, OrgTreeNode as OrgNode };

export function useOrganizationTree(organizationId: string | null | undefined) {
  const [nodes, setNodes] = useState<OrgTreeNode[]>([]);
  const [members, setMembers] = useState<DynamicMemberRow[]>([]);
  const [departmentMembers, setDepartmentMembers] = useState<DepartmentMemberRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!organizationId) {
      setNodes([]);
      setMembers([]);
      setDepartmentMembers([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const loaded = await loadOrganizationTree(organizationId);
      setNodes(loaded.nodes);
      setMembers(loaded.members);
      setDepartmentMembers(loaded.departmentMembers);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : ORG_CHART_COPY.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const unassignedMembers = useMemo(
    () => listUnassignedMembers(members, departmentMembers),
    [members, departmentMembers],
  );

  const create = useCallback(
    async (name: string, parentId: string | null, unitKind?: string | null) => {
      if (!organizationId) return;
      const parent = parentId ? nodes.find((node) => node.id === parentId) : null;
      await createDepartment({
        organizationId,
        name,
        parentId,
        parentPath: parent?.path ?? null,
        unitKind,
      });
      await reload();
    },
    [organizationId, nodes, reload],
  );

  const rename = useCallback(
    async (departmentId: string, name: string, unitKind?: string | null) => {
      if (!organizationId) return;
      await renameDepartment({ organizationId, departmentId, name, unitKind });
      await reload();
    },
    [organizationId, reload],
  );

  const remove = useCallback(
    async (departmentId: string) => {
      if (!organizationId) return;
      await deleteDepartment({ organizationId, departmentId });
      await reload();
    },
    [organizationId, reload],
  );

  const removeWithReassign = useCallback(
    async (input: {
      departmentId: string;
      memberAction: 'reassign' | 'unassign';
      targetParentId?: string | null;
    }) => {
      if (!organizationId) return;
      await deleteDepartmentWithReassign({
        organizationId,
        departmentId: input.departmentId,
        memberAction: input.memberAction,
        targetParentId: input.targetParentId,
      });
      await reload();
    },
    [organizationId, reload],
  );

  const move = useCallback(
    async (departmentId: string, newParentId: string | null) => {
      await moveDepartment(departmentId, newParentId, organizationId ?? undefined);
      await reload();
    },
    [organizationId, reload],
  );

  const assignScope = useCallback(
    async (input: {
      departmentId: string;
      memberId: string;
      scopeType: DepartmentScopeType;
      customRoleId?: string | null;
      positionTitle?: string | null;
    }) => {
      if (!organizationId) return;
      await assignDepartmentScope({
        organizationId,
        departmentId: input.departmentId,
        memberId: input.memberId,
        scopeType: input.scopeType,
        customRoleId: input.customRoleId,
        positionTitle: input.positionTitle,
      });
      await reload();
    },
    [organizationId, reload],
  );

  const reassignMember = useCallback(
    async (memberId: string, departmentId: string) => {
      if (!organizationId) return;
      await reassignMemberDepartment({ organizationId, memberId, departmentId });
      await reload();
    },
    [organizationId, reload],
  );

  const moveMember = useCallback(
    async (
      memberId: string,
      departmentId: string,
      opts?: {
        scopeType?: DepartmentScopeType;
        customRoleId?: string | null;
        positionTitle?: string | null;
      },
    ) => {
      if (!organizationId) return;
      await moveMemberToDepartment({
        organizationId,
        memberId,
        departmentId,
        scopeType: opts?.scopeType,
        customRoleId: opts?.customRoleId,
        positionTitle: opts?.positionTitle,
      });
      await reload();
    },
    [organizationId, reload],
  );

  const bulkMoveMembers = useCallback(
    async (memberIds: readonly string[], departmentId: string) => {
      if (!organizationId) return;
      await bulkReassignMembersToDepartment({
        organizationId,
        departmentId,
        memberIds,
      });
      await reload();
    },
    [organizationId, reload],
  );

  const addSecondary = useCallback(
    async (memberId: string, departmentId: string) => {
      if (!organizationId) return;
      await addMemberSecondaryDepartment({ organizationId, memberId, departmentId });
      await reload();
    },
    [organizationId, reload],
  );

  const unassignFromDepartment = useCallback(
    async (memberId: string, departmentId: string) => {
      if (!organizationId) return;
      await removeMemberFromDepartment({ organizationId, memberId, departmentId });
      await reload();
    },
    [organizationId, reload],
  );

  const revokeMemberRole = useCallback(
    async (memberId: string) => {
      await revokeMemberRoleViaRpc(memberId);
      await reload();
    },
    [reload],
  );

  return {
    nodes,
    members,
    departmentMembers,
    unassignedMembers,
    loading,
    error,
    reload,
    createDepartment: create,
    renameDepartment: rename,
    deleteDepartment: remove,
    deleteDepartmentWithReassign: removeWithReassign,
    moveDepartment: move,
    assignScope,
    reassignMember,
    moveMember,
    bulkMoveMembers,
    addSecondaryPlacement: addSecondary,
    unassignFromDepartment,
    revokeMemberRole,
  };
}
