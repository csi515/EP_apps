import React, { useState } from 'react';
import { useOpsTable } from '@/hooks/useOpsTable';
import { readOpsRuntimeSettings } from '@/core/capabilities/opsRuntimeSettings';
import { useOrganization } from '@/core/organizations/OrganizationProvider';
import { useTenantTerms } from '@/core/i18n';
import { WorkPageFrame } from '@/shared/components/ui/WorkPageFrame';
import { InlineBusy } from '@/shared/components/ui/Skeleton';
import { Button } from '@/shared/components/ui/Button';
import { Input } from '@/shared/components/ui/Input';
import { PageHeader } from '@/shared/components/ui/PageHeader';

type SeatRoomRow = {
  id: string;
  name: string;
  capacity: number;
  status: string;
  department_id?: string | null;
};

export interface SeatRoomManagementViewProps {
  title?: string;
  subtitle?: string;
  roomLabel?: string;
  defaultCapacity?: number;
}

export const SeatRoomManagementView: React.FC<SeatRoomManagementViewProps> = ({
  title,
  subtitle,
  roomLabel,
  defaultCapacity,
}) => {
  const { t } = useTenantTerms();
  const spaceTerm = t('space', '공간');
  const resolvedTitle = title ?? `${spaceTerm}·좌석 현황`;
  const resolvedSubtitle = subtitle ?? `${spaceTerm}·좌석을 등록하고 예약 캘린더와 분리해 관리합니다.`;
  const resolvedRoomLabel = roomLabel ?? `${spaceTerm}·좌석`;

  const { currentOrganization } = useOrganization();
  const runtime = readOpsRuntimeSettings(
    (currentOrganization?.settings ?? null) as Record<string, unknown> | null,
  );
  const { rows, loading, error, create } = useOpsTable<SeatRoomRow>('seat_rooms');
  const [name, setName] = useState('');
  const [capacity, setCapacity] = useState(String(defaultCapacity ?? runtime.seat_capacity_default ?? 1));

  return (
    <WorkPageFrame width="form" as="main">
      <PageHeader
        title={resolvedTitle}
        description={resolvedSubtitle}
      />
      {loading ? <InlineBusy label="불러오는 중…" /> : null}
      {error ? <p className="text-sm text-rose-600">{error}</p> : null}
      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(event) => {
          event.preventDefault();
          if (!name.trim()) return;
          void create({
            name: name.trim(),
            capacity: Number(capacity) || 1,
            status: 'available',
            department_id: null,
          }).then(() => {
            setName('');
          });
        }}
      >
        <Input
          wrapperClassName="min-w-[200px] flex-1"
          placeholder={`${resolvedRoomLabel} 이름`}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <Input
          fullWidth={false} wrapperClassName="w-24"
          type="number"
          min={1}
          value={capacity}
          onChange={(event) => setCapacity(event.target.value)}
          aria-label="정원"
        />
        <Button type="submit" variant="solid" tone="neutral" size="md">
          추가
        </Button>
      </form>
      <ul className="space-y-2">
        {rows.map((row) => (
          <li key={row.id} className="flex items-center justify-between rounded-xl border p-3 text-sm">
            <span className="font-medium truncate mr-2">{row.name}</span>
            <span className="text-slate-500 shrink-0">정원 {row.capacity} · {row.status}</span>
          </li>
        ))}
      </ul>
    </WorkPageFrame>
  );
};
