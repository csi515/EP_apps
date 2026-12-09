import React, { useEffect, useMemo, useState } from 'react';
import { Briefcase } from 'lucide-react';
import { useTranslate } from '@refinedev/core';
import { Link } from 'react-router-dom';
import { Modal } from '@/shared/components/ui/Modal';
import { Button } from '@/shared/components/ui/Button';
import { Select } from '@/shared/components/ui/Select';
import { FORM_CONTROL_CLASS } from '@/shared/components/ui/FormField';
import type { DynamicMemberRow } from '@/core/organizations/services/dynamicRoleService';
import type { OrganizationPositionRow } from '@/core/organizations/services/organizationPositionService';
import {
  listPositionOptionsForUnit,
  resolveDisplayPositionTitle,
} from '@/core/organizations/orgUnitPositionEngine';
import { memberDisplayLabel } from '@/core/organizations/orgChartPrimitives';
import { ORG_ADMIN_ORGANIZATION } from '@/pages/workspace/staffAccess/staffAccessNav';

type Props = {
  member: DynamicMemberRow | null;
  positions: readonly OrganizationPositionRow[];
  submitting: boolean;
  onClose: () => void;
  onSubmit: (positionTitle: string) => void | Promise<void>;
};

export function MemberPositionModal({
  member,
  positions,
  submitting,
  onClose,
  onSubmit,
}: Props): React.JSX.Element {
  const translate = useTranslate();
  const departmentId = member?.department_id ?? null;
  const unitKind = member?.department_unit_kind ?? null;

  const initialTitle = useMemo(() => {
    if (!member) return '';
    return resolveDisplayPositionTitle({
      unitKind,
      scopeType: member.department_scope_type,
      positionTitle: member.department_position_title,
    });
  }, [member, unitKind]);

  const [selectedTitle, setSelectedTitle] = useState(initialTitle);

  useEffect(() => {
    setSelectedTitle(initialTitle);
  }, [initialTitle, member?.id]);

  const options = useMemo(() => {
    const opts = listPositionOptionsForUnit(unitKind, positions);
    if (initialTitle && !opts.includes(initialTitle)) {
      return [initialTitle, ...opts];
    }
    return opts;
  }, [unitKind, positions, initialTitle]);

  return (
    <Modal
      isOpen={Boolean(member)}
      onClose={onClose}
      title={translate('ep.members.positionModal.title')}
      maxWidth="md"
      intent="form"
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose} disabled={submitting}>
            {translate('buttons.cancel')}
          </Button>
          {departmentId ? (
            <Button
              type="button"
              variant="primary"
              isLoading={submitting}
              disabled={!selectedTitle}
              onClick={() => void onSubmit(selectedTitle)}
              data-testid="member-position-save"
            >
              {translate('ep.members.positionModal.save')}
            </Button>
          ) : null}
        </div>
      }
    >
      {member ? (
        <div className="space-y-4" data-testid="member-position-modal">
          <div className="flex items-center gap-2 text-indigo-600">
            <Briefcase className="h-5 w-5" />
            <span className="text-xs font-bold uppercase tracking-wide">
              {member.department_position_title
                ? translate('ep.members.action.changePosition')
                : translate('ep.members.action.setPosition')}
            </span>
          </div>
          <div className="space-y-1 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
            <p>
              <strong className="text-slate-800">대상 직원:</strong> {memberDisplayLabel(member)}
            </p>
            {member.department_name ? (
              <p>
                <strong className="text-slate-800">소속:</strong> {member.department_name}
              </p>
            ) : null}
          </div>

          {!departmentId ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              <p>{translate('ep.members.positionModal.unplaced')}</p>
              <Link
                to={ORG_ADMIN_ORGANIZATION}
                className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-indigo-700 underline"
              >
                {translate('ep.members.positionModal.openOrg')}
              </Link>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-bold text-slate-700" htmlFor="member-position-select">
                {translate('ep.positions.nameLabel')}
              </label>
              <Select
                id="member-position-select"
                wrapperClassName="mt-1.5"
                value={selectedTitle}
                onChange={(e) => setSelectedTitle(e.target.value)}
                data-testid="member-position-select"
              >
                {options.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </Select>
            </div>
          )}
        </div>
      ) : null}
    </Modal>
  );
}
