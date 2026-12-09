import React, { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { Car, HeartPulse, ArrowLeft, CalendarDays, Layers, Boxes } from 'lucide-react';
import { useCreate, useDelete, useList } from '@refinedev/core';
import { useOrganization } from '@/core/organizations/OrganizationProvider';
import { canManageResourceCatalog } from '@/domain/permissions';
import { StorageService } from '@/services/storage';
import { listBookableResources, upsertBookableResource } from '@/capabilities/resources';
import type { ResourceCategory } from '@/capabilities/resources';
import { UniversalResourceCalendarView } from '@/capabilities/resources';
import { showToast } from '@/shared/feedback/uiFeedback';
import { filterRowsByMemberDepartmentScope } from '@/core/organizations/departmentScope';
import { Pagination } from '@/shared/components/ui/Pagination';
import { WorkPageFrame } from '@/shared/components/ui/WorkPageFrame';
import { WorkAppShell } from '@/shared/components/layout/WorkAppShell';
import { Badge, Button, Card, EmptyState, PageHeader } from '@/shared/components/ui';
import { Input } from '@/shared/components/ui/Input';
import { FORM_CONTROL_CLASS, FormField } from '@/shared/components/ui/FormField';
import { useWorkspaceMemberScope } from './useWorkspaceMemberScope';
import { InlineBusy } from '@/shared/components/ui/Skeleton';

type ResourceTypeRow = {
  id: string;
  organization_id: string;
  name: string;
  category: 'EQUIPMENT' | 'SPACE';
  kind_slug: string;
  requires_approval: boolean;
  spec_schema: unknown;
  department_id?: string | null;
};

type TabId = 'bookings' | 'catalog' | 'instances';
type BookingEntry = 'vehicle' | 'health_room';

const DEFAULT_OPEN = '08:00';
const DEFAULT_CLOSE = '20:00';

const BOOKING_ENTRIES: Array<{
  id: BookingEntry;
  title: string;
  description: string;
  icon: React.ReactNode;
  badge: string;
}> = [
  {
    id: 'vehicle',
    title: '차량 예약',
    description: '업무용 법인 차량 배차·반납',
    icon: <Car className="h-6 w-6 text-indigo-600" aria-hidden />,
    badge: '차량',
  },
  {
    id: 'health_room',
    title: '건강관리실 예약',
    description: '상담·휴식 공간 이용 신청',
    icon: <HeartPulse className="h-6 w-6 text-indigo-600" aria-hidden />,
    badge: '공간',
  },
];

function useCanManageResources(): boolean {
  const active = StorageService.getActiveUser();
  return canManageResourceCatalog({
    role: active?.role === 'owner' ? 'owner' : 'staff',
    customRole: { permissions: active?.customRole?.permissions ?? null },
  });
}

function ResourcesAppShell({ children }: { children: ReactNode }) {
  const canManage = useCanManageResources();
  return (
    <WorkAppShell
      title="공용 자원"
      items={[
        {
          to: '/workspace/resources',
          label: '예약·현황',
          icon: <CalendarDays className="h-4 w-4" />,
          end: true,
        },
        {
          to: '/workspace/resources/catalog',
          label: '자원 종류',
          icon: <Layers className="h-4 w-4" />,
          visible: canManage,
        },
        {
          to: '/workspace/resources/instances',
          label: '인스턴스',
          icon: <Boxes className="h-4 w-4" />,
          visible: canManage,
        },
      ]}
    >
      {children}
    </WorkAppShell>
  );
}

const BOOKING_ENTRY_TITLE: Record<BookingEntry, string> = {
  vehicle: '차량 예약',
  health_room: '건강관리실 예약',
};

function slugifyKind(name: string): string {
  const base = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return base.length >= 2 ? base : `resource_${Date.now()}`;
}

function dbCategoryFromBooking(category: ResourceCategory): 'EQUIPMENT' | 'SPACE' {
  return category === 'vehicle' || category === 'display' ? 'EQUIPMENT' : 'SPACE';
}

function resolveBookingCategory(typeRow: ResourceTypeRow | null): ResourceCategory {
  const schema = typeRow?.spec_schema as { booking_category?: ResourceCategory } | null;
  if (schema?.booking_category) return schema.booking_category;
  if (typeRow?.category === 'EQUIPMENT') return 'vehicle';
  const hint = `${typeRow?.kind_slug ?? ''} ${typeRow?.name ?? ''}`;
  if (/health|보건|건강/.test(hint)) return 'health_room';
  if (typeRow?.category === 'SPACE') return 'meeting_room';
  return 'other';
}

function parseBookingEntry(value: string | null): BookingEntry | null {
  return value === 'vehicle' || value === 'health_room' ? value : null;
}

type ResourcesViewProps = { tab: TabId };

const ResourcesView: React.FC<ResourcesViewProps> = ({ tab }) => {
  const { currentOrganization } = useOrganization();
  const memberScope = useWorkspaceMemberScope();
  const [searchParams, setSearchParams] = useSearchParams();
  const settings = (currentOrganization?.settings ?? null) as Record<string, unknown> | null;
  const defaultRequiresApproval = settings?.resource_types_require_approval_default === true;
  const orgId = currentOrganization?.id ?? null;
  const canManage = useCanManageResources();

  const bookingEntry = parseBookingEntry(searchParams.get('entry'));
  const [instances, setInstances] = useState<Awaited<ReturnType<typeof listBookableResources>>>([]);
  const [loadingInstances, setLoadingInstances] = useState(false);

  const [typeName, setTypeName] = useState('');
  const [bookingCategory, setBookingCategory] = useState<ResourceCategory>('health_room');
  const [requiresApproval, setRequiresApproval] = useState(defaultRequiresApproval);
  const [catalogPage, setCatalogPage] = useState(1);
  const [catalogPageSize, setCatalogPageSize] = useState(20);
  const [selectedKind, setSelectedKind] = useState<string | null>(null);
  const [instanceName, setInstanceName] = useState('');

  const openBookingEntry = (entry: BookingEntry) => {
    setSearchParams({ entry });
  };

  const clearBookingEntry = () => {
    setSearchParams({});
  };

  useEffect(() => {
    setRequiresApproval(defaultRequiresApproval);
  }, [defaultRequiresApproval]);

  const { query: typesQuery } = useList<ResourceTypeRow>({
    resource: 'resource_types',
    meta: { schema: 'core' },
    sorters: [{ field: 'name', order: 'asc' }],
    pagination: { pageSize: 100 },
    queryOptions: { enabled: Boolean(orgId) },
  });

  const typesRaw = (typesQuery?.data?.data as ResourceTypeRow[]) ?? [];
  const types = useMemo(() => {
    if (memberScope.isGlobalScope) return typesRaw;
    return filterRowsByMemberDepartmentScope(typesRaw, {
      scopeType: memberScope.scopeType,
      memberDepartmentId: memberScope.memberDepartmentId,
      memberPath: memberScope.memberPath,
      departmentPathById: memberScope.departmentPathById,
    });
  }, [typesRaw, memberScope]);
  const { mutate: createType } = useCreate();
  const { mutate: deleteType } = useDelete();

  const reloadInstances = useCallback(async () => {
    if (!orgId) return;
    setLoadingInstances(true);
    try {
      const rows = await listBookableResources({
        organizationId: orgId,
        kind: selectedKind ?? undefined,
      });
      setInstances(rows);
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : '자원 목록 조회 실패', 'error');
    } finally {
      setLoadingInstances(false);
    }
  }, [orgId, selectedKind]);

  useEffect(() => {
    void reloadInstances();
  }, [reloadInstances]);

  const filteredTypes = useMemo(() => types, [types]);
  const pagedCatalogTypes = useMemo(() => {
    const start = (catalogPage - 1) * catalogPageSize;
    return filteredTypes.slice(start, start + catalogPageSize);
  }, [filteredTypes, catalogPage, catalogPageSize]);

  const selectedTypeRow = useMemo(
    () => filteredTypes.find((t) => t.kind_slug === selectedKind) ?? null,
    [filteredTypes, selectedKind],
  );

  const handleAddType = (event: React.FormEvent) => {
    event.preventDefault();
    if (!orgId || !canManage) return;
    const name = typeName.trim();
    if (!name) return;
    const kind_slug = slugifyKind(name);
    createType(
      {
        resource: 'resource_types',
        values: {
          organization_id: orgId,
          name,
          category: dbCategoryFromBooking(bookingCategory),
          kind_slug,
          requires_approval: requiresApproval,
          spec_schema: { booking_category: bookingCategory },
        },
        meta: { schema: 'core' },
      },
      {
        onSuccess: () => {
          setTypeName('');
          showToast('자원 종류가 등록되었습니다. 인스턴스 탭에서 실물을 등록하세요.', 'success');
          void typesQuery?.refetch?.();
          setSelectedKind(kind_slug);
        },
        onError: () => showToast('자원 종류 등록에 실패했습니다.', 'error'),
      },
    );
  };

  const handleAddInstance = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!orgId || !selectedKind || !instanceName.trim()) return;
    const typeRow = selectedTypeRow;
    try {
      await upsertBookableResource({
        organizationId: orgId,
        kind: selectedKind,
        name: instanceName.trim(),
        capacity: 1,
        openTime: DEFAULT_OPEN,
        closeTime: DEFAULT_CLOSE,
        metadata: {
          category: resolveBookingCategory(typeRow),
          // v1 예약은 즉시 확정. 플래그는 후속 승인제 연동용으로만 저장.
          require_approval: typeRow?.requires_approval === true,
        },
      });
      setInstanceName('');
      showToast('자원 인스턴스가 저장되었습니다.', 'success');
      await reloadInstances();
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : '저장 실패', 'error');
    }
  };

  const pageMeta: Record<TabId, { title: string; description: string }> = {
    bookings: {
      title: '예약·현황',
      description: '차량·건강관리실 예약을 선택해 진입합니다.',
    },
    catalog: {
      title: '자원 종류',
      description: '예약에 쓰일 자원 종류를 등록·관리합니다.',
    },
    instances: {
      title: '인스턴스',
      description: '실제 배차·예약 대상 자산을 등록합니다.',
    },
  };

  if (!canManage && (tab === 'catalog' || tab === 'instances')) {
    return <Navigate to="/workspace/resources" replace />;
  }

  return (
    <WorkPageFrame width="hub" as="main">
      <PageHeader title={pageMeta[tab].title} description={pageMeta[tab].description} />

      {tab === 'bookings' ? (
        <section className="space-y-4">
          {!bookingEntry ? (
            <div className="grid grid-cols-2 gap-4">
              {BOOKING_ENTRIES.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => openBookingEntry(entry.id)}
                  className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 rounded-2xl"
                >
                  <Card variant="interactive" className="flex min-h-[120px] flex-col items-start justify-between p-5">
                    <div className="flex w-full items-start justify-between gap-2">
                      <span className="rounded-xl border border-slate-100 bg-slate-50 p-2.5">
                        {entry.icon}
                      </span>
                      <Badge variant="neutral" size="sm">
                        {entry.badge}
                      </Badge>
                    </div>
                    <span>
                      <span className="block text-base font-bold text-slate-900">{entry.title}</span>
                      <span className="mt-1 block text-xs font-medium text-slate-500">
                        {entry.description}
                      </span>
                    </span>
                  </Card>
                </button>
              ))}
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" variant="outline" size="sm" onClick={clearBookingEntry}>
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
                  예약 선택으로
                </Button>
                <h2 className="text-sm font-bold text-slate-900">{BOOKING_ENTRY_TITLE[bookingEntry]}</h2>
              </div>
              {orgId ? (
                <UniversalResourceCalendarView
                  key={bookingEntry}
                  compact
                  hideApprovalInbox
                  hideMasterButton
                  lockCategory
                  defaultCategory={bookingEntry}
                  bookingMode="member"
                />
              ) : (
                <p className="text-sm text-slate-500">조직을 선택하세요.</p>
              )}
            </>
          )}
        </section>
      ) : null}

      {tab === 'catalog' ? (
        <section className="mx-auto w-full max-w-3xl space-y-4">
          {canManage ? (
            <form onSubmit={handleAddType} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-sm font-medium text-slate-900">자원 종류 추가</p>
              <FormField label="명칭" htmlFor="resource-type-name">
                <Input
                  id="resource-type-name"
                  placeholder="예: 법인차량, 건강관리실 A"
                  value={typeName}
                  onChange={(e) => setTypeName(e.target.value)}
                />
              </FormField>
              <FormField label="예약 카테고리" htmlFor="resource-booking-category">
                <select
                  id="resource-booking-category"
                  className={FORM_CONTROL_CLASS}
                  value={bookingCategory}
                  onChange={(e) => setBookingCategory(e.target.value as ResourceCategory)}
                >
                  <option value="vehicle">차량</option>
                  <option value="health_room">건강관리실</option>
                  <option value="meeting_room">회의실</option>
                </select>
              </FormField>
              <label className="flex min-h-12 items-center gap-2 text-sm text-slate-500">
                <input
                  type="checkbox"
                  checked={requiresApproval}
                  onChange={(e) => setRequiresApproval(e.target.checked)}
                  className="h-5 w-5 rounded border-slate-300"
                />
                예약 시 결재 필요 (v1에서는 저장만, 예약은 즉시 확정)
              </label>
              <Button type="submit" className="w-full">
                등록
              </Button>
            </form>
          ) : (
            <p className="text-sm text-slate-500">
              자원 종류 변경은 총무(resources_manage) 권한이 필요합니다.
            </p>
          )}

          <ul className="divide-y rounded-2xl border border-slate-200 bg-white">
            {pagedCatalogTypes.map((row) => (
              <li key={row.id} className="flex items-center justify-between gap-3 p-4">
                <div>
                  <p className="font-medium text-slate-900">{row.name}</p>
                  <p className="text-xs text-slate-500">
                    {resolveBookingCategory(row)} · {row.category} · kind={row.kind_slug}
                    {row.requires_approval ? ' · 결재플래그' : ''}
                  </p>
                </div>
                {canManage ? (
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={() =>
                      deleteType(
                        { resource: 'resource_types', id: row.id, meta: { schema: 'core' } },
                        { onSuccess: () => void typesQuery?.refetch?.() },
                      )
                    }
                  >
                    삭제
                  </Button>
                ) : null}
              </li>
            ))}
            {filteredTypes.length === 0 ? (
              <li className="p-0">
                <EmptyState title="등록된 자원 종류가 없습니다." className="rounded-none border-0" />
              </li>
            ) : null}
          </ul>
          {filteredTypes.length > 0 ? (
            <Pagination
              current={catalogPage}
              pageSize={catalogPageSize}
              total={filteredTypes.length}
              onPageChange={setCatalogPage}
              onPageSizeChange={(size) => {
                setCatalogPageSize(size);
                setCatalogPage(1);
              }}
            />
          ) : null}
        </section>
      ) : null}

      {tab === 'instances' ? (
        <section className="mx-auto w-full max-w-3xl space-y-4">
          <select
            className={FORM_CONTROL_CLASS}
            value={selectedKind ?? ''}
            onChange={(e) => setSelectedKind(e.target.value || null)}
            aria-label="자원 종류 선택"
          >
            <option value="">자원 종류 선택</option>
            {filteredTypes.map((t) => (
              <option key={t.id} value={t.kind_slug}>
                {t.name}
              </option>
            ))}
          </select>

          {selectedKind && canManage ? (
            <form onSubmit={(e) => void handleAddInstance(e)} className="flex gap-2">
              <Input
                className="flex-1"
                placeholder="인스턴스 이름 (예: 1호 법인차)"
                value={instanceName}
                onChange={(e) => setInstanceName(e.target.value)}
              />
              <Button type="submit">추가</Button>
            </form>
          ) : null}
          {selectedKind ? (
            <p className="text-xs text-slate-500">
              운영 시간 기본값 {DEFAULT_OPEN}–{DEFAULT_CLOSE} (예약 슬롯과 맞춤)
            </p>
          ) : null}

          {loadingInstances ? <InlineBusy label="불러오는 중…" /> : null}
          <ul className="divide-y rounded-2xl border border-slate-200 bg-white">
            {instances.map((row) => (
              <li key={row.id} className="p-4">
                <p className="font-medium">{row.name}</p>
                <p className="text-xs text-slate-500">
                  {row.kind} · {row.open_time}–{row.close_time} ·{' '}
                  {row.is_active ? '사용 가능' : '비활성'}
                </p>
              </li>
            ))}
            {!loadingInstances && instances.length === 0 ? (
              <li className="p-0">
                <EmptyState title="표시할 자원이 없습니다." className="rounded-none border-0" />
              </li>
            ) : null}
          </ul>
        </section>
      ) : null}
    </WorkPageFrame>
  );
};

export const WorkspaceResourcesPage: React.FC = () => (
  <ResourcesAppShell>
    <ResourcesView tab="bookings" />
  </ResourcesAppShell>
);

export const WorkspaceResourcesCatalogPage: React.FC = () => (
  <ResourcesAppShell>
    <ResourcesView tab="catalog" />
  </ResourcesAppShell>
);

export const WorkspaceResourcesInstancesPage: React.FC = () => (
  <ResourcesAppShell>
    <ResourcesView tab="instances" />
  </ResourcesAppShell>
);
