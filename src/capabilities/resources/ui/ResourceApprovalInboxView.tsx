import React, { useState, useEffect, useMemo } from 'react';
import {
  Inbox,
  CheckCircle2,
  XCircle,
  Clock,
  User,
  Building2,
  Calendar,
  AlertCircle,
  FileText,
  RotateCcw,
  ShieldCheck,
  Loader2,
} from 'lucide-react';
import type { Resource, ResourceReservation } from '../types';
import {
  listPendingReservations,
  reviewResourceReservation,
} from '../reservationService';
import { listResources, canUserApproveReservation } from '../resourceService';
import { EmptyState } from '@/shared/components/ui/EmptyState';
import { Modal } from '@/shared/components/ui/Modal';
import { Button } from '@/shared/components/ui/Button';
import { FORM_CONTROL_CLASS, FormField } from '@/shared/components/ui/FormField';

interface ResourceApprovalInboxViewProps {
  organizationId: string;
  currentUser: {
    userId?: string | null;
    staffId?: string | null;
    role?: string | null;
  };
  onActionComplete?: () => void;
}

export const ResourceApprovalInboxView: React.FC<ResourceApprovalInboxViewProps> = ({
  organizationId,
  currentUser,
  onActionComplete,
}) => {
  const [pendingList, setPendingList] = useState<ResourceReservation[]>([]);
  const [resources, setResources] = useState<Resource[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // 반려 사유 모달 상태
  const [rejectingItem, setRejectingItem] = useState<ResourceReservation | null>(null);
  const [rejectReason, setRejectReason] = useState<string>('');

  const loadData = async () => {
    try {
      setLoading(true);
      const [resList, reservations] = await Promise.all([
        listResources({ organizationId }),
        listPendingReservations(organizationId),
      ]);
      setResources(resList);
      setPendingList(reservations);
    } catch (err) {
      console.error('Failed to load pending resource approvals:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (organizationId) {
      void loadData();
    }
  }, [organizationId]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const resourceMap = useMemo(() => {
    const map = new Map<string, Resource>();
    resources.forEach((r) => map.set(r.id, r));
    return map;
  }, [resources]);

  // 현재 사용자에게 승인 권한이 있는 대기 건만 필터링
  // 자원 메타데이터 미매칭 건은 승인 권한 판정이 불가하므로 숨김
  const myActionableList = useMemo(() => {
    return pendingList.filter((item) => {
      const res = resourceMap.get(item.resourceId);
      if (!res) return false;
      return canUserApproveReservation(res, currentUser);
    });
  }, [pendingList, resourceMap, currentUser]);

  // 1. 승인 처리
  const handleApprove = async (reservation: ResourceReservation) => {
    try {
      setProcessingId(reservation.id);
      await reviewResourceReservation(reservation.id, true);
      setPendingList((prev) => prev.filter((p) => p.id !== reservation.id));
      showToast(`'${reservation.resourceName || '자원'}' 예약 신청을 승인했습니다.`);
      onActionComplete?.();
    } catch (err) {
      console.error('Failed to approve reservation:', err);
      showToast(err instanceof Error ? err.message : '예약 승인 처리에 실패했습니다.');
    } finally {
      setProcessingId(null);
    }
  };

  // 2. 반려 처리
  const handleConfirmReject = async () => {
    if (!rejectingItem) return;
    try {
      setProcessingId(rejectingItem.id);
      await reviewResourceReservation(
        rejectingItem.id,
        false,
        rejectReason.trim() || '관리자 사유에 의한 반려'
      );
      setPendingList((prev) => prev.filter((p) => p.id !== rejectingItem.id));
      showToast(`'${rejectingItem.resourceName || '자원'}' 예약 신청을 반려했습니다.`);
      setRejectingItem(null);
      setRejectReason('');
      onActionComplete?.();
    } catch (err) {
      console.error('Failed to reject reservation:', err);
      showToast(err instanceof Error ? err.message : '예약 반려 처리에 실패했습니다.');
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* 토스트 */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-xl border border-slate-700 animate-in fade-in">
          <CheckCircle2 className="w-5 h-5 text-emerald-400" />
          <span className="text-sm font-medium">{toastMessage}</span>
        </div>
      )}

      {/* 헤더 바 */}
      <div className="flex items-center justify-between pb-3 border-b border-slate-200">
        <div className="flex items-center gap-2">
          <div className="p-2 bg-amber-50 text-amber-600 rounded-xl">
            <Inbox className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">
              내 승인 대기함 ({myActionableList.length}건)
            </h3>
            <p className="text-xs text-slate-500">
              내가 승인권자로 지정된 자원의 결재 요청을 검토하고 승인 또는 반려합니다.
            </p>
          </div>
        </div>

        <Button type="button" variant="outline" size="sm" onClick={() => void loadData()} disabled={loading} isLoading={loading}>
          <RotateCcw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          새로고침
        </Button>
      </div>

      {/* 목록 컨텐츠 */}
      {loading ? (
        <div className="py-12 text-center text-slate-400">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-indigo-500" />
          결재 대기 목록을 불러오는 중...
        </div>
      ) : myActionableList.length === 0 ? (
        <EmptyState
          icon={<CheckCircle2 className="w-8 h-8" />}
          title="승인 대기 건이 없습니다"
          description="현재 검토가 필요한 예약 승인 대기 건이 없습니다."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {myActionableList.map((item) => {
            const isProcessing = processingId === item.id;
            const res = resourceMap.get(item.resourceId);
            const metadata = (res?.metadata || {}) as Record<string, any>;

            const starts = item.starts_at ? item.starts_at.replace('T', ' ').substring(0, 16) : '';
            const endsTime = item.ends_at ? item.ends_at.substring(11, 16) : '';

            return (
              <div
                key={item.id}
                className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs hover:border-indigo-300 transition-all flex flex-col justify-between space-y-3"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[11px] font-bold">
                        {metadata.category === 'vehicle'
                          ? '차량'
                          : metadata.category === 'meeting_room'
                          ? '회의실'
                          : metadata.category === 'health_room'
                          ? '보건실'
                          : '공용자원'}
                      </span>
                      <h4 className="font-bold text-sm text-slate-900">
                        {item.resourceName || res?.name || '자원'}
                      </h4>
                    </div>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                      승인 대기
                    </span>
                  </div>

                  {/* 시간 및 목적 정보 */}
                  <div className="space-y-1.5 text-xs text-slate-600 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                    <div className="flex items-center gap-1.5 text-slate-700 font-semibold">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      <span>{starts} ~ {endsTime}</span>
                    </div>
                    {item.memo && (
                      <div className="flex items-start gap-1.5 text-[11px] text-slate-500">
                        <FileText className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-400" />
                        <span className="line-clamp-2">{item.memo}</span>
                      </div>
                    )}
                    {item.customerName && (
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                        <User className="w-3.5 h-3.5 text-slate-400" />
                        <span>신청자: {item.customerName}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* 하단 결재 버튼 */}
                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={() => {
                      setRejectingItem(item);
                      setRejectReason('');
                    }}
                    disabled={isProcessing}
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    반려
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => void handleApprove(item)}
                    disabled={isProcessing}
                    isLoading={isProcessing}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    승인 확정
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={Boolean(rejectingItem)}
        onClose={() => setRejectingItem(null)}
        title="예약 신청 반려"
        description={
          rejectingItem
            ? `'${rejectingItem.resourceName}' 신청을 반려합니다. 신청자에게 전달될 반려 사유를 입력하세요.`
            : undefined
        }
        maxWidth="md"
        intent="form"
        dirty={Boolean(rejectReason.trim())}
        footer={
          <div className="flex w-full justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setRejectingItem(null)}>
              취소
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void handleConfirmReject()}
              disabled={!rejectReason.trim() || Boolean(processingId)}
              isLoading={Boolean(processingId)}
            >
              반려 확정
            </Button>
          </div>
        }
      >
        <FormField label="반려 사유" htmlFor="resource-reject-reason">
          <textarea
            id="resource-reject-reason"
            rows={3}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="예: 긴급 외근 배차로 인한 일정 조정 필요, 회의실 정기 점검 시간"
            className={`${FORM_CONTROL_CLASS} min-h-[5.5rem] resize-none`}
            required
          />
        </FormField>
      </Modal>
    </div>
  );
};

export default ResourceApprovalInboxView;
