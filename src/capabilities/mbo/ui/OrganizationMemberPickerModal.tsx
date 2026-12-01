import React, { useMemo } from 'react';
import { useOptionalOrganization } from '@/core/organizations/OrganizationProvider';
import { OrgTreeMemberPickerModal } from '@/shared/components/org/OrgTreeMemberPickerModal';
import type {
  MboPickerDepartment as PickerDepartment,
  MboPickerMember as PickerMember,
} from '../services/mboOrgScopeService';

export type { PickerDepartment, PickerMember };

interface Props {
  open: boolean;
  departments: PickerDepartment[];
  members: PickerMember[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  onClose: () => void;
  onConfirm: () => void;
  mode?: 'single' | 'multiple';
  title?: string;
  organizationId?: string;
}

/**
 * MBO 호환 래퍼 — 공용 OrgTreeMemberPickerModal 사용.
 * departments/members props는 하위 호환용(로더는 조직도에서 재조회).
 */
export const OrganizationMemberPickerModal: React.FC<Props> = ({
  open,
  selectedIds,
  onChange,
  onClose,
  onConfirm,
  mode = 'multiple',
  title,
  organizationId: organizationIdProp,
}) => {
  const org = useOptionalOrganization();
  const organizationId = organizationIdProp || org?.currentOrganization?.id || '';

  const modalTitle = useMemo(
    () =>
      title ||
      (mode === 'single' ? '담당자 선택' : `사내 공개 대상자 선택 (${selectedIds.length}명)`),
    [title, mode, selectedIds.length],
  );

  return (
    <OrgTreeMemberPickerModal
      isOpen={open}
      organizationId={organizationId}
      value={selectedIds}
      mode={mode}
      title={modalTitle}
      onClose={onClose}
      onConfirm={(ids) => {
        onChange(ids);
        onConfirm();
      }}
    />
  );
};
