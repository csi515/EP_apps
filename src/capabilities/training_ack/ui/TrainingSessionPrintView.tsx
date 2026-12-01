import React, { useMemo } from 'react';
import { Button } from '@/shared/components/ui/Button';
import { Modal } from '@/shared/components/ui/Modal';
import {
  attendanceConfirmMethodLabel,
  attendanceConfirmProgress,
  attendanceStatusLabel,
  formatAckedAt,
  trainingSessionStatusLabel,
} from '../domain/trainingAckEngine';
import type {
  TrainingAttendanceRow,
  TrainingSessionAttachmentRow,
  TrainingSessionRow,
} from '../trainingAckTypes';
import type { TrainingOption } from './trainingManageLoaders';
import { TRAINING_COPY } from './trainingUiCopy';

type Props = {
  isOpen: boolean;
  onClose: () => void;
  session: TrainingSessionRow;
  attendance: TrainingAttendanceRow[];
  attachments: TrainingSessionAttachmentRow[];
  members: TrainingOption[];
};

export const TrainingSessionPrintView: React.FC<Props> = ({
  isOpen,
  onClose,
  session,
  attendance,
  attachments,
  members,
}) => {
  const nameById = useMemo(() => new Map(members.map((m) => [m.id, m.name])), [members]);
  const progress = useMemo(() => attendanceConfirmProgress(attendance), [attendance]);
  const absentOrPending = attendance.length - progress.confirmed;
  const photos = attachments.filter((a) => a.kind === 'PHOTO').slice(0, 2);
  const materials = attachments.filter((a) => a.kind === 'MATERIAL');

  const authorName = session.created_by
    ? nameById.get(session.created_by) ?? '—'
    : '—';
  const reviewerName = session.intended_reviewer_member_id
    ? nameById.get(session.intended_reviewer_member_id) ?? '—'
    : '—';
  const approverName = session.intended_approver_member_id
    ? nameById.get(session.intended_approver_member_id) ?? '—'
    : '—';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={TRAINING_COPY.sessionPrint}
      maxWidth="4xl"
      footer={
        <div className="flex justify-end gap-2 print:hidden">
          <Button type="button" variant="outline" onClick={onClose}>
            닫기
          </Button>
          <Button type="button" variant="primary" onClick={() => window.print()}>
            인쇄 / PDF 저장
          </Button>
        </div>
      }
    >
      <div
        className="training-print-root space-y-4 bg-white p-4 text-slate-900"
        data-testid="training-session-print"
      >
        <style>{`
          @media print {
            body * { visibility: hidden !important; }
            .training-print-root, .training-print-root * { visibility: visible !important; }
            .training-print-root {
              position: absolute; left: 0; top: 0; width: 100%;
              padding: 12mm; margin: 0;
            }
            .print\\:hidden { display: none !important; }
          }
        `}</style>

        <header className="flex items-start justify-between gap-4 border-b border-slate-800 pb-3">
          <div>
            <h1 className="text-2xl font-black tracking-[0.35em]">
              {TRAINING_COPY.sessionPrintTitle}
            </h1>
            <p className="mt-1 text-xs text-slate-500">문서 상태: {trainingSessionStatusLabel(session.status)}</p>
          </div>
          <table className="border-collapse text-center text-[11px]">
            <thead>
              <tr>
                {['작성', '검토', '승인'].map((h) => (
                  <th key={h} className="border border-slate-400 px-3 py-1 font-bold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="h-16 min-w-[72px] border border-slate-400 px-2 align-middle">
                  <div className="font-semibold">{authorName}</div>
                </td>
                <td className="h-16 min-w-[72px] border border-slate-400 px-2 align-middle">
                  <div className="font-semibold">{reviewerName}</div>
                </td>
                <td className="h-16 min-w-[72px] border border-slate-400 px-2 align-middle">
                  <div className="font-semibold">{approverName}</div>
                  {session.approved_at ? (
                    <div className="mt-1 text-[10px] text-slate-500">
                      {formatAckedAt(session.approved_at)}
                    </div>
                  ) : null}
                </td>
              </tr>
            </tbody>
          </table>
        </header>

        <section>
          <h2 className="mb-2 text-sm font-bold">1. 교육 개요</h2>
          <table className="w-full border-collapse text-sm">
            <tbody>
              {[
                ['교육 주제', session.title],
                ['교육 일시', formatAckedAt(session.held_at)],
                ['교육 장소', session.location?.trim() || '—'],
                ['강사', session.instructor_name?.trim() || '—'],
                [
                  '인원 요약',
                  `대상 ${progress.total}명 / 참석확인 ${progress.confirmed}명 / 미확인·기타 ${absentOrPending}명`,
                ],
              ].map(([k, v]) => (
                <tr key={k}>
                  <th className="w-28 border border-slate-300 bg-slate-50 px-2 py-1.5 text-left font-semibold">
                    {k}
                  </th>
                  <td className="border border-slate-300 px-2 py-1.5">{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section>
          <h2 className="mb-2 text-sm font-bold">2. 참석자 서명부(전자 확인 대장)</h2>
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50">
                {['연번', '성명', '참석', '확인 일시', '확인 방식'].map((h) => (
                  <th key={h} className="border border-slate-300 px-2 py-1.5 text-left font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {attendance.map((row, idx) => (
                <tr key={row.id}>
                  <td className="border border-slate-300 px-2 py-1">{idx + 1}</td>
                  <td className="border border-slate-300 px-2 py-1">
                    {nameById.get(row.member_id) ?? row.member_id.slice(0, 8)}
                  </td>
                  <td className="border border-slate-300 px-2 py-1">
                    {attendanceStatusLabel(row.status)}
                  </td>
                  <td className="border border-slate-300 px-2 py-1">
                    {row.confirmed_at ? formatAckedAt(row.confirmed_at) : '—'}
                  </td>
                  <td className="border border-slate-300 px-2 py-1">
                    {attendanceConfirmMethodLabel(row)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section>
          <h2 className="mb-2 text-sm font-bold">3. 교육 증빙</h2>
          {photos.length > 0 ? (
            <div className="mb-3 grid grid-cols-2 gap-3">
              {photos.map((p) => (
                <div key={p.id} className="overflow-hidden rounded border border-slate-300">
                  {p.content_base64 ? (
                    <img
                      src={`data:${p.mime_type};base64,${p.content_base64}`}
                      alt={p.file_name}
                      className="h-40 w-full object-cover"
                    />
                  ) : (
                    <p className="p-3 text-xs">{p.file_name}</p>
                  )}
                  <p className="border-t px-2 py-1 text-[10px] text-slate-500">{p.file_name}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="mb-2 text-xs text-slate-500">첨부된 현장 사진 없음</p>
          )}
          {materials.length > 0 ? (
            <ul className="list-disc pl-5 text-xs">
              {materials.map((m) => (
                <li key={m.id}>{m.file_name}</li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-500">첨부된 교안 없음</p>
          )}
        </section>

        <footer className="border-t border-slate-300 pt-3 text-[10px] leading-relaxed text-slate-600">
          본 문서는 EP_apps 교육관리 시스템의 전자 기록(세션 ID: {session.id}
          {session.approved_at ? `, 확정 일시: ${formatAckedAt(session.approved_at)}` : ''}
          )을 근거로 생성된 공식 교육일지입니다. 참석 확인은 본인 로그인 기반 전자 확인 또는
          관리자 처리 로그에 따릅니다.
        </footer>
      </div>
    </Modal>
  );
};
