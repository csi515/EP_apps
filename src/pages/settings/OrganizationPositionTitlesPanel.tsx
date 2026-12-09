import React, { useCallback, useEffect, useState } from 'react';
import { confirmAction } from '@/shared/feedback/uiFeedback';
import { useTranslate } from '@refinedev/core';
import {
  deleteOrganizationPosition,
  listOrganizationPositions,
  saveOrganizationPosition,
  type OrganizationPositionRow,
} from '@/core/organizations/services/organizationPositionService';
import { Button } from '@/shared/components/ui/Button';
import { Modal } from '@/shared/components/ui/Modal';
import { Input } from '@/shared/components/ui/Input';
import { FormField } from '@/shared/components/ui/FormField';
import { PageListSkeleton } from '@/shared/components/ui/Skeleton';

type Props = {
  organizationId: string;
};

export function OrganizationPositionTitlesPanel({ organizationId }: Props): React.JSX.Element {
  const translate = useTranslate();
  const [rows, setRows] = useState<OrganizationPositionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [isOrgLeader, setIsOrgLeader] = useState(false);
  const [sortOrder, setSortOrder] = useState(100);

  const reload = useCallback(async () => {
    if (!organizationId) return;
    setLoading(true);
    setError('');
    try {
      setRows(await listOrganizationPositions(organizationId));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : translate('ep.positions.loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [organizationId, translate]);

  useEffect(() => {
    void reload();
  }, [reload]);

  function openCreate() {
    setEditingId(null);
    setName('');
    setIsOrgLeader(false);
    setSortOrder(100);
    setOpen(true);
  }

  function openEdit(row: OrganizationPositionRow) {
    setEditingId(row.id);
    setName(row.name);
    setIsOrgLeader(row.is_org_leader || row.scope_hint === 'DESCENDANTS');
    setSortOrder(row.sort_order);
    setOpen(true);
  }

  async function handleSave() {
    if (!name.trim()) return;
    setSaving(true);
    setError('');
    try {
      await saveOrganizationPosition({
        organizationId,
        id: editingId,
        name: name.trim(),
        isOrgLeader,
        sortOrder,
      });
      setOpen(false);
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : translate('ep.positions.saveFailed'));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(row: OrganizationPositionRow) {
    const ok = await confirmAction({
      title: translate('ep.positions.deleteTitle'),
      message: translate('ep.positions.deleteConfirm', { name: row.name }),
      isDestructive: true,
    });
    if (!ok) return;
    try {
      await deleteOrganizationPosition(organizationId, row.id);
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : translate('ep.positions.deleteFailed'));
    }
  }

  if (loading && rows.length === 0) {
    return <PageListSkeleton rows={4} message={translate('ep.positions.loading')} />;
  }

  return (
    <div className="space-y-3" data-testid="org-positions-panel">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-600">{translate('ep.positions.panelHint')}</p>
        <Button type="button" variant="primary" size="sm" onClick={openCreate}>
          {translate('ep.positions.create')}
        </Button>
      </div>
      {error ? <p className="text-sm text-rose-600">{error}</p> : null}
      {rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center">
          <p className="text-sm font-semibold text-slate-800">{translate('ep.positions.emptyTitle')}</p>
          <Button type="button" size="sm" className="mt-3" onClick={openCreate}>
            {translate('ep.positions.create')}
          </Button>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {rows.map((row) => (
            <li
              key={row.id}
              className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2"
            >
              <span className="inline-flex min-w-[2.25rem] shrink-0 justify-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-slate-600">
                {row.sort_order}
              </span>
              <span className="truncate text-sm font-semibold text-slate-900">{row.name}</span>
              {row.is_org_leader || row.scope_hint === 'DESCENDANTS' ? (
                <span className="rounded-md bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-800">
                  {translate('ep.positions.leaderBadge')}
                </span>
              ) : row.scope_hint === 'GLOBAL' ? (
                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                  {translate('ep.positions.globalBadge')}
                </span>
              ) : null}
              <div className="ml-auto flex shrink-0 items-center gap-1">
                <Button type="button" variant="outline" size="sm" onClick={() => openEdit(row)}>
                  {translate('buttons.edit')}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-rose-600"
                  onClick={() => void handleDelete(row)}
                >
                  {translate('buttons.delete')}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Modal
        isOpen={open}
        onClose={() => setOpen(false)}
        title={editingId ? translate('ep.positions.editTitle') : translate('ep.positions.createTitle')}
        maxWidth="md"
        intent="form"
        footer={
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              {translate('buttons.cancel')}
            </Button>
            <Button
              type="button"
              variant="primary"
              isLoading={saving}
              onClick={() => void handleSave()}
            >
              {translate('buttons.save')}
            </Button>
          </div>
        }
      >
        <FormField label={translate('ep.positions.nameLabel')}>
          <Input value={name} onChange={(e) => setName(e.target.value)} data-testid="position-name-input" />
        </FormField>
        <FormField label={translate('ep.positions.sortOrder')} className="mt-3">
          <Input
            type="number"
            value={String(sortOrder)}
            onChange={(e) => setSortOrder(Number(e.target.value) || 0)}
          />
        </FormField>
        <label className="mt-4 flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-slate-800">
          <input
            type="checkbox"
            className="h-4 w-4"
            checked={isOrgLeader}
            onChange={(e) => setIsOrgLeader(e.target.checked)}
            data-testid="position-is-org-leader"
          />
          {translate('ep.positions.isOrgLeader')}
        </label>
        <p className="mt-1 text-[11px] text-slate-500">{translate('ep.positions.isOrgLeaderHint')}</p>
      </Modal>
    </div>
  );
}
