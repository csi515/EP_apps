import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useOrganization } from '@/core/organizations/OrganizationProvider';
import { showToast } from '@/shared/feedback/uiFeedback';
import {
  campaignLockReason,
  isCampaignWritable,
  normalizeRequestLines,
  shiftYearMonth,
  toYearMonth,
  validateRequestLines,
} from '../domain/officeSupplyRequestEngine';
import { readOfficeSupplyRequestSettings } from '../domain/officeSupplyRequestSettings';
import {
  campaignRowToDomain,
  catalogRowToDomain,
  getCampaignByYearMonth,
  listCatalogItems,
  listMyRequestLines,
  upsertMyRequestLines,
} from '../officeSupplyRequestService';
import { useOfficeSupplyManageAccess } from './OfficeSupplyAccessGate';
import { WorkPageFrame } from '@/shared/components/ui/WorkPageFrame';
import { Badge, Button, EmptyState, PageHeader } from '@/shared/components/ui';
import { Input } from '@/shared/components/ui/Input';
import { PageListSkeleton } from '@/shared/components/ui/Skeleton';
import { ContentFadeIn } from '@/shared/components/ui/ContentFadeIn';

export const OfficeSupplyMyView: React.FC = () => {
  const { currentOrganization, selectedMembership } = useOrganization();
  const orgId = currentOrganization?.id ?? '';
  const memberId = selectedMembership?.id ?? null;
  const canManage = useOfficeSupplyManageAccess();
  const runtimeSettings = useMemo(
    () =>
      readOfficeSupplyRequestSettings(
        (currentOrganization?.settings as Record<string, unknown> | null | undefined) ?? null
      ),
    [currentOrganization?.settings]
  );

  const [yearMonth, setYearMonth] = useState(() => toYearMonth());
  const [catalog, setCatalog] = useState<ReturnType<typeof catalogRowToDomain>[]>([]);
  const [qtyByItem, setQtyByItem] = useState<Record<string, number>>({});
  const [campaign, setCampaign] = useState<ReturnType<typeof campaignRowToDomain> | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const writable = campaign ? isCampaignWritable(campaign) : false;
  const lockReason = campaign ? campaignLockReason(campaign) : '해당 월 신청 캠페인이 없습니다.';

  const reload = useCallback(async () => {
    if (!orgId || !memberId) return;
    setLoading(true);
    try {
      const [catalogRows, campaignRow] = await Promise.all([
        listCatalogItems(orgId),
        getCampaignByYearMonth(orgId, yearMonth),
      ]);
      setCatalog(catalogRows.map(catalogRowToDomain));
      const domainCampaign = campaignRow ? campaignRowToDomain(campaignRow) : null;
      setCampaign(domainCampaign);

      if (domainCampaign) {
        const lines = await listMyRequestLines(orgId, domainCampaign.id, memberId);
        const next: Record<string, number> = {};
        for (const line of lines) {
          next[line.catalog_item_id] = Number(line.quantity) || 0;
        }
        setQtyByItem(next);
      } else {
        setQtyByItem({});
      }
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : '조회에 실패했습니다.', 'error');
    } finally {
      setLoading(false);
    }
  }, [orgId, memberId, yearMonth]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const estimatedTotal = useMemo(() => {
    return catalog.reduce((sum, item) => {
      const qty = qtyByItem[item.id] ?? 0;
      return sum + qty * item.estimatedUnitPrice;
    }, 0);
  }, [catalog, qtyByItem]);

  async function handleSave() {
    if (!orgId || !campaign || !writable) return;
    const lines = normalizeRequestLines(qtyByItem);
    const unitPriceByItemId: Record<string, number> = {};
    for (const item of catalog) {
      unitPriceByItemId[item.id] = item.estimatedUnitPrice;
    }
    const check = validateRequestLines(lines, new Set(catalog.map((c) => c.id)), {
      unitPriceByItemId,
      maxMonthlyBudgetPerUser: runtimeSettings.maxMonthlyBudgetPerUser,
    });
    if (!check.isValid) {
      showToast(check.error ?? '입력을 확인하세요.', 'error');
      return;
    }
    setSaving(true);
    try {
      await upsertMyRequestLines({
        organizationId: orgId,
        campaignId: campaign.id,
        lines,
      });
      showToast('신청을 저장했습니다.', 'success');
      await reload();
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : '저장에 실패했습니다.', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <WorkPageFrame width="form" progressActive={loading}>
      <PageHeader
        title="사무용품 신청"
        description="월별 구매 희망 품목과 수량을 입력하세요."
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setYearMonth((ym) => shiftYearMonth(ym, -1))}
            >
              이전 달
            </Button>
            <span className="min-w-[7rem] text-center text-sm font-semibold text-slate-900">
              {yearMonth}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setYearMonth((ym) => shiftYearMonth(ym, 1))}
            >
              다음 달
            </Button>
          </div>
        }
      />

      {!campaign ? (
        <div
          role="status"
          className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800"
        >
          해당 월 신청 캠페인이 아직 열리지 않았습니다.
          {canManage ? (
            <>
              {' '}
              <Link to="/workspace/office-supply/manage" className="font-semibold text-indigo-700 underline">
                취합 화면
              </Link>
              에서 마감일과 함께 열어 주세요.
            </>
          ) : null}
        </div>
      ) : !writable ? (
        <div
          role="status"
          className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800"
        >
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="neutral" size="sm">
              마감됨
            </Badge>
            <span>{lockReason}</span>
          </div>
          <p className="mt-1 text-slate-600">
            마감일시:{' '}
            {new Date(campaign.deadlineAt).toLocaleString('ko-KR', {
              dateStyle: 'medium',
              timeStyle: 'short',
            })}
          </p>
        </div>
      ) : (
        <div
          role="status"
          className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800"
        >
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="success" size="sm">
              신청 가능
            </Badge>
            <span>
              마감{' '}
              {new Date(campaign.deadlineAt).toLocaleString('ko-KR', {
                dateStyle: 'medium',
                timeStyle: 'short',
              })}
            </span>
          </div>
        </div>
      )}

      {loading ? (
        <PageListSkeleton rows={3} />
      ) : (
        <ContentFadeIn motionKey={yearMonth}>
          {catalog.length === 0 ? (
            <EmptyState title="구매 가능 품목이 없습니다." />
          ) : (
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
              {catalog.map((item) => (
                <li key={item.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-slate-900">{item.name}</p>
                    <p className="text-xs text-slate-500">
                      단위 {item.unit}
                      {item.estimatedUnitPrice > 0
                        ? ` · 추정 ${item.estimatedUnitPrice.toLocaleString('ko-KR')}원`
                        : null}
                    </p>
                  </div>
                  <label className="flex items-center gap-2 text-sm text-slate-700">
                    <span className="sr-only">{item.name} 수량</span>
                    <Input
                      type="number"
                      min={0}
                      step="1"
                      disabled={!writable}
                      inputSize="sm"
                      className="w-24 text-right"
                      value={qtyByItem[item.id] ?? 0}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setQtyByItem((prev) => ({
                          ...prev,
                          [item.id]: Number.isFinite(v) ? Math.max(0, v) : 0,
                        }));
                      }}
                    />
                    <span className="text-slate-500">{item.unit}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </ContentFadeIn>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">
          추정 합계{' '}
          <span className="font-semibold text-slate-900">
            {estimatedTotal.toLocaleString('ko-KR')}원
          </span>
        </p>
        {writable ? (
          <Button
            variant="primary"
            isLoading={saving}
            disabled={!campaign}
            onClick={() => void handleSave()}
          >
            신청 저장
          </Button>
        ) : (
          <Badge variant="neutral" size="md">
            마감됨
          </Badge>
        )}
      </div>
    </WorkPageFrame>
  );
};
