import React, { useEffect, useRef, useState } from 'react';
import { validateRejectReason } from '../domain/approvalEngine';
import { userFacingErrorMessage } from '@/shared/errors/userFacingError';
import { Button } from '@/shared/components/ui/Button';
import { Modal } from '@/shared/components/ui/Modal';
import { Select } from '@/shared/components/ui/Select';
import { FORM_CONTROL_CLASS, FormField } from '@/shared/components/ui/FormField';
import { Input } from '@/shared/components/ui/Input';

type Mode = 'approve' | 'reject' | null;

type Props = {
  open: boolean;
  mode: Mode;
  title: string;
  stepOrder: 2 | 3;
  requireNextAssignee?: boolean;
  defaultNextAssigneeId?: string;
  nextAssigneeOptions?: { value: string; label: string }[];
  onClose: () => void;
  onApprove: (input: { signature: string; comment: string; nextAssigneeId?: string }) => Promise<void>;
  onReject: (reason: string) => Promise<void>;
};

export const ApprovalActionModal: React.FC<Props> = ({
  open,
  mode,
  title,
  stepOrder,
  requireNextAssignee = false,
  defaultNextAssigneeId = '',
  nextAssigneeOptions = [],
  onClose,
  onApprove,
  onReject,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawing = useRef(false);
  const [comment, setComment] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [nextAssigneeId, setNextAssigneeId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setComment('');
    setRejectReason('');
    setNextAssigneeId(defaultNextAssigneeId);
    setError(null);
  }, [open, defaultNextAssigneeId, mode]);

  useEffect(() => {
    if (!open || mode !== 'approve') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';

    const point = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    };
    const start = (event: PointerEvent) => {
      drawing.current = true;
      const p = point(event);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
    };
    const move = (event: PointerEvent) => {
      if (!drawing.current) return;
      const p = point(event);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    };
    const end = () => {
      drawing.current = false;
    };

    canvas.addEventListener('pointerdown', start);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointerleave', end);
    return () => {
      canvas.removeEventListener('pointerdown', start);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', end);
      canvas.removeEventListener('pointerleave', end);
    };
  }, [open, mode]);

  if (!mode) return null;

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  const handleApprove = async () => {
    setError(null);
    if (requireNextAssignee && !nextAssigneeId.trim()) {
      setError('최종 승인 사업자(사업주)를 지정해 주세요.');
      return;
    }
    const signature = canvasRef.current?.toDataURL('image/png') ?? '';
    if (signature.length < 100) {
      setError('자필 서명이 필요합니다.');
      return;
    }
    setBusy(true);
    try {
      await onApprove({
        signature,
        comment,
        nextAssigneeId: nextAssigneeId.trim() || undefined,
      });
      onClose();
    } catch (cause) {
      setError(userFacingErrorMessage(cause) || '승인 처리 실패');
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async () => {
    setError(null);
    const check = validateRejectReason(rejectReason);
    if (!check.isValid) {
      setError(check.error ?? '반려 사유 필수');
      return;
    }
    setBusy(true);
    try {
      await onReject(rejectReason.trim());
      onClose();
    } catch (cause) {
      setError(userFacingErrorMessage(cause) || '반려 처리 실패');
    } finally {
      setBusy(false);
    }
  };

  const description =
    mode === 'approve'
      ? stepOrder === 2
        ? '검토 승인 후 사업자(사업주)에게 상신합니다.'
        : '최종 승인(사업주) — 문서가 잠기고 개정 이력이 보존됩니다.'
      : '반려 사유(보완 요청 사항)를 입력해 주세요.';

  const dirty =
    mode === 'approve'
      ? Boolean(comment.trim() || nextAssigneeId.trim())
      : Boolean(rejectReason.trim());

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title={title}
      description={description}
      maxWidth="lg"
      intent="form"
      dirty={dirty}
      footer={
        <div className="flex w-full gap-2">
          <Button type="button" variant="outline" className="flex-1" onClick={onClose} disabled={busy}>
            취소
          </Button>
          <Button
            type="button"
            className="flex-1"
            variant={mode === 'approve' ? 'primary' : 'destructive'}
            isLoading={busy}
            onClick={() => void (mode === 'approve' ? handleApprove() : handleReject())}
          >
            {mode === 'approve' ? (stepOrder === 2 ? '검토 승인 / 상신' : '최종 승인') : '반려'}
          </Button>
        </div>
      }
    >
      {mode === 'approve' ? (
        <div className="space-y-3">
          {requireNextAssignee ? (
            <FormField label="최종 승인자" htmlFor="sop-approval-next">
              {defaultNextAssigneeId ? (
                <p
                  id="sop-approval-next"
                  className={`${FORM_CONTROL_CLASS} flex items-center bg-slate-50 text-slate-800`}
                >
                  {nextAssigneeOptions.find((option) => option.value === defaultNextAssigneeId)?.label ??
                    '기안자가 지정한 승인자'}
                </p>
              ) : nextAssigneeOptions.length > 0 ? (
                <Select
                  id="sop-approval-next"
                  value={nextAssigneeId}
                  onChange={(event) => setNextAssigneeId(event.target.value)}
                >
                  <option value="">승인자 선택</option>
                  {nextAssigneeOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              ) : (
                <Input
                  id="sop-approval-next"
                  value={nextAssigneeId}
                  onChange={(event) => setNextAssigneeId(event.target.value)}
                  placeholder="승인자 선택 또는 구성원 ID"
                />
              )}
            </FormField>
          ) : null}
          <FormField label="의견(선택)" htmlFor="sop-approval-comment">
            <Input
              id="sop-approval-comment"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />
          </FormField>
          <div>
            <p className="mb-1 text-sm font-semibold text-slate-700">자필 서명</p>
            <canvas
              ref={canvasRef}
              width={360}
              height={140}
              className="w-full touch-none rounded-xl border border-slate-300 bg-slate-50"
            />
            <Button type="button" variant="ghost" size="sm" className="mt-2" onClick={clearCanvas}>
              서명 지우기
            </Button>
          </div>
        </div>
      ) : (
        <FormField label="반려 사유(보완 요청 사항)" htmlFor="sop-reject-reason" required>
          <textarea
            id="sop-reject-reason"
            className={`${FORM_CONTROL_CLASS} min-h-24 resize-none`}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="보완이 필요한 항목을 구체적으로 적어 주세요"
          />
        </FormField>
      )}

      {error ? <p className="mt-2 text-sm text-rose-600">{error}</p> : null}
    </Modal>
  );
};