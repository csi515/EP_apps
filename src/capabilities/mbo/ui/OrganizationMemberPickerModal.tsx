import React, { useEffect, useMemo, useState } from 'react';
import { Button } from '@/shared/components/ui/Button';
import { Modal } from '@/shared/components/ui/Modal';
import { FORM_CONTROL_CLASS, FormField } from '@/shared/components/ui/FormField';
import { Input } from '@/shared/components/ui/Input';
import { Pagination } from '@/shared/components/ui/Pagination';
import { useClientPagination } from '@/shared/hooks/useClientPagination';
import { memberMatchesQuery } from '../domain/mboVisibilityEngine';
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
  /** single: 담당자 1명, multiple: PARTIAL 공유 */
  mode?: 'single' | 'multiple';
  title?: string;
}

export const OrganizationMemberPickerModal: React.FC<Props> = ({
  open,
  departments,
  members,
  selectedIds,
  onChange,
  onClose,
  onConfirm,
  mode = 'multiple',
  title,
}) => {
  const [query, setQuery] = useState('');
  const [departmentId, setDepartmentId] = useState('');

  const filtered = useMemo(() => {
    return members.filter((member) => {
      if (departmentId && member.departmentId !== departmentId) return false;
      return memberMatchesQuery(member.displayName, query);
    });
  }, [members, departmentId, query]);

  const { page, pageSize, total, pagedItems, setPage, setPageSize } = useClientPagination(
    filtered,
    50
  );

  useEffect(() => {
    setPage(1);
  }, [departmentId, query, open, setPage]);

  const selectedMembers = members.filter((m) => selectedIds.includes(m.id));

  const modalTitle =
    title ||
    (mode === 'single' ? '담당자 선택' : `사내 공개 대상자 선택 (${selectedIds.length}명)`);

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title={modalTitle}
      maxWidth="lg"
      intent="form"
      dirty={selectedIds.length > 0}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            취소
          </Button>
          <Button variant="primary" onClick={onConfirm}>
            선택 완료
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        <FormField label="부서">
          <select
            className={FORM_CONTROL_CLASS}
            value={departmentId}
            onChange={(event) => setDepartmentId(event.target.value)}
          >
            <option value="">전체 부서</option>
            {departments.map((dept) => (
              <option key={dept.id} value={dept.id}>
                {dept.name}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="이름 / 초성 검색">
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="예: 김민수 또는 ㄱㅁ"
          />
        </FormField>

        {selectedMembers.length > 0 ? (
          <ul className="flex flex-wrap gap-2">
            {selectedMembers.map((member) => (
              <li key={member.id}>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="rounded-full"
                  onClick={() => onChange(selectedIds.filter((id) => id !== member.id))}
                >
                  {member.displayName} ×
                </Button>
              </li>
            ))}
          </ul>
        ) : null}

        <ul className="divide-y rounded-xl border">
          {pagedItems.map((member) => {
            const checked = selectedIds.includes(member.id);
            return (
              <li key={member.id}>
                <label className="flex min-h-12 items-center gap-3 px-3 py-2 text-sm">
                  <input
                    type={mode === 'single' ? 'radio' : 'checkbox'}
                    name={mode === 'single' ? 'mbo-member-picker' : undefined}
                    checked={checked}
                    onChange={() => {
                      if (mode === 'single') {
                        onChange([member.id]);
                        return;
                      }
                      onChange(
                        checked
                          ? selectedIds.filter((id) => id !== member.id)
                          : [...selectedIds, member.id]
                      );
                    }}
                  />
                  <span className="flex-1">{member.displayName}</span>
                  <span className="text-xs text-slate-500">{member.departmentName || '미배정'}</span>
                </label>
              </li>
            );
          })}
          {filtered.length === 0 ? (
            <li className="px-3 py-6 text-center text-sm text-slate-500">검색 결과가 없습니다.</li>
          ) : null}
        </ul>
        {filtered.length > 0 ? (
          <Pagination
            current={page}
            pageSize={pageSize}
            total={total}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        ) : null}
      </div>
    </Modal>
  );
};