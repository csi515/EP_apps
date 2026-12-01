import React, { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { ShuttleDirection } from '../domain/shuttleRosterEngine';
import { Modal } from '@/shared/components/ui/Modal';
import { Button } from '@/shared/components/ui/Button';
import { Input } from '@/shared/components/ui/Input';
import { FORM_CONTROL_CLASS, FormField } from '@/shared/components/ui/FormField';

export type ScheduleStopDraft = {
  id?: string;
  time: string;
  stop_name: string;
  remark: string;
};

export type ScheduleRouteDraft = {
  name: string;
  vehicleNumber: string;
  driverName: string;
  driverPhone: string;
  direction: ShuttleDirection;
  capacity: number;
  is_active: boolean;
  returnIsReverse: boolean;
  weekdayReturnTime: string;
  fridayReturnTime: string;
  stops: ScheduleStopDraft[];
};

export type ShuttleRouteScheduleModalProps = {
  open: boolean;
  title: string;
  initial: ScheduleRouteDraft;
  saving?: boolean;
  onClose: () => void;
  onSave: (draft: ScheduleRouteDraft) => void;
};

function emptyStop(): ScheduleStopDraft {
  return { time: '', stop_name: '', remark: '' };
}

/** 이미지형 시간표(시간·정류장·비고 + 퇴근 안내) 노선 입력 모달 */
export const ShuttleRouteScheduleModal: React.FC<ShuttleRouteScheduleModalProps> = ({
  open,
  title,
  initial,
  saving = false,
  onClose,
  onSave,
}) => {
  const [draft, setDraft] = useState<ScheduleRouteDraft>(initial);

  // 모달이 열릴 때마다 초기값 동기화
  React.useEffect(() => {
    if (open) {
      setDraft({
        ...initial,
        stops: initial.stops.length > 0 ? initial.stops : [emptyStop(), emptyStop()],
      });
    }
  }, [open, initial]);

  const previewHeader = useMemo(() => {
    const vehicle = draft.vehicleNumber.trim() || '차량번호';
    const driver = draft.driverName.trim() || '기사';
    const phone = draft.driverPhone.trim();
    return `${draft.name.trim() || '노선명'} 현재차량 : ${vehicle} ${driver}${phone ? ` ${phone}` : ''}`;
  }, [draft]);

  function updateStop(index: number, patch: Partial<ScheduleStopDraft>) {
    setDraft((prev) => {
      const stops = [...prev.stops];
      stops[index] = { ...stops[index], ...patch };
      return { ...prev, stops };
    });
  }

  const formDirty =
    draft.name.trim().length > 0 ||
    draft.vehicleNumber.trim().length > 0 ||
    draft.stops.some((s) => s.stop_name.trim().length > 0);

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title={title}
      maxWidth="2xl"
      intent="form"
      dirty={formDirty}
      footer={
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            취소
          </Button>
          <Button type="button" variant="primary" isLoading={saving} onClick={() => onSave(draft)}>
            {saving ? '저장 중…' : '저장'}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
          <p className="rounded-xl bg-slate-50 px-3 py-2 text-center text-sm font-bold text-slate-800">
            {previewHeader}
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="노선·회사명" htmlFor="shuttle-route-name" required>
              <Input
                id="shuttle-route-name"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                placeholder="예: 포스코MC머티리얼즈"
              />
            </FormField>
            <FormField label="현재 차량 번호" htmlFor="shuttle-vehicle">
              <Input
                id="shuttle-vehicle"
                value={draft.vehicleNumber}
                onChange={(e) => setDraft({ ...draft, vehicleNumber: e.target.value })}
                placeholder="예: 6105"
              />
            </FormField>
            <FormField label="담당 기사" htmlFor="shuttle-driver">
              <Input
                id="shuttle-driver"
                value={draft.driverName}
                onChange={(e) => setDraft({ ...draft, driverName: e.target.value })}
                placeholder="예: 강호근"
              />
            </FormField>
            <FormField label="기사 연락처" htmlFor="shuttle-driver-phone">
              <Input
                id="shuttle-driver-phone"
                type="tel"
                value={draft.driverPhone}
                onChange={(e) => setDraft({ ...draft, driverPhone: e.target.value })}
                placeholder="예: 010-9443-5720"
              />
            </FormField>
            <FormField label="방향" htmlFor="shuttle-direction">
              <select
                id="shuttle-direction"
                className={FORM_CONTROL_CLASS}
                value={draft.direction}
                onChange={(e) =>
                  setDraft({ ...draft, direction: e.target.value as ShuttleDirection })
                }
              >
                <option value="TO_WORK">출근</option>
                <option value="FROM_WORK">퇴근</option>
              </select>
            </FormField>
            <FormField label="탑승 정원" htmlFor="shuttle-capacity">
              <Input
                id="shuttle-capacity"
                type="number"
                min={1}
                value={draft.capacity}
                onChange={(e) => setDraft({ ...draft, capacity: Number(e.target.value) || 1 })}
              />
            </FormField>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="border-b bg-slate-50 text-left text-xs font-bold text-slate-600">
                  <th className="w-28 p-2.5">시간</th>
                  <th className="p-2.5">정류장</th>
                  <th className="w-40 p-2.5">비고</th>
                  <th className="w-14 p-2.5" />
                </tr>
              </thead>
              <tbody>
                {draft.stops.map((stop, index) => (
                  <tr key={stop.id ?? `row-${index}`} className="border-b border-slate-100">
                    <td className="p-2">
                      <input
                        type="time"
                        className={FORM_CONTROL_CLASS}
                        value={stop.time}
                        onChange={(e) => updateStop(index, { time: e.target.value })}
                        required
                      />
                    </td>
                    <td className="p-2">
                      <input
                        className={FORM_CONTROL_CLASS}
                        value={stop.stop_name}
                        onChange={(e) => updateStop(index, { stop_name: e.target.value })}
                        placeholder="정류장명 (방면·승하차 안내 포함)"
                        required
                      />
                    </td>
                    <td className="p-2">
                      <input
                        className={FORM_CONTROL_CLASS}
                        value={stop.remark}
                        onChange={(e) => updateStop(index, { remark: e.target.value })}
                        placeholder="예: 사람 안탐"
                      />
                    </td>
                    <td className="p-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-md"
                        className="text-rose-600 hover:bg-rose-50"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            stops: prev.stops.filter((_, i) => i !== index),
                          }))
                        }
                        aria-label={`${index + 1}번 정류장 삭제`}
                        disabled={draft.stops.length <= 2}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={() => setDraft((prev) => ({ ...prev, stops: [...prev.stops, emptyStop()] }))}
          >
            정류장 행 추가
          </Button>

          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3">
            <p className="text-xs font-bold text-slate-600">퇴근 안내</p>
            <label className="flex min-h-11 items-center gap-2 text-sm font-semibold text-slate-800">
              <input
                type="checkbox"
                checked={draft.returnIsReverse}
                onChange={(e) => setDraft({ ...draft, returnIsReverse: e.target.checked })}
              />
              퇴근은 역순
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-bold text-blue-800">
                월~목 퇴근 출발
                <input
                  type="time"
                  className="mt-1 min-h-11 w-full rounded-xl border border-blue-200 bg-white px-3 text-sm font-semibold text-blue-900"
                  value={draft.weekdayReturnTime}
                  onChange={(e) => setDraft({ ...draft, weekdayReturnTime: e.target.value })}
                />
              </label>
              <label className="block text-xs font-bold text-rose-700">
                금요일 퇴근 출발
                <input
                  type="time"
                  className="mt-1 min-h-11 w-full rounded-xl border border-rose-200 bg-white px-3 text-sm font-semibold text-rose-800"
                  value={draft.fridayReturnTime}
                  onChange={(e) => setDraft({ ...draft, fridayReturnTime: e.target.value })}
                />
              </label>
            </div>
            <div className="space-y-1 text-center text-sm font-extrabold leading-snug">
              {draft.returnIsReverse ? (
                <p className="text-blue-700">퇴근은 역순</p>
              ) : null}
              {draft.weekdayReturnTime ? (
                <p className="text-blue-700">
                  월~목 {draft.name.trim() || '회사'} {draft.weekdayReturnTime} 출발
                </p>
              ) : null}
              {draft.fridayReturnTime ? (
                <p className="text-rose-600">
                  금요일 퇴근 {draft.name.trim() || '회사'} {draft.fridayReturnTime} 출발
                </p>
              ) : null}
            </div>
          </div>

          <label className="flex min-h-11 items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={draft.is_active}
              onChange={(e) => setDraft({ ...draft, is_active: e.target.checked })}
            />
            활성 노선
          </label>
      </div>
    </Modal>
  );
};
