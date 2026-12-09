import React, { useEffect, useMemo, useState } from 'react';
import {
  formatRevisionNo,
  generateSopDocNo,
  getNextSequenceNumber,
  PRESET_DEPARTMENTS,
} from '../domain/sopNumberingAndAuditEngine';
import {
  allocateUniqueDepartmentCodes,
  deriveDepartmentCode,
  type SopDepartmentOption,
} from '../domain/sopDepartmentFilter';
import { readDocumentBody } from '../domain/sopStepDocument';
import type { RevisionRow } from '../services/riskAssessmentApprovalService';
import { Button, Modal } from '@/shared/components/ui';
import { FORM_CONTROL_CLASS, FormField } from '@/shared/components/ui/FormField';
import { Input } from '@/shared/components/ui/Input';
import { Radio } from '@/shared/components/ui/Checkbox';
import { SelectableCard } from '@/shared/components/ui/SelectableCard';
import { Select } from '@/shared/components/ui/Select';
import { userFacingErrorMessage } from '@/shared/errors/userFacingError';
import { SOP_RISK_UI_COPY } from '../ui/sopRiskUiCopy';

const PROCESS_NAME_MAX = 64;

type NewDocProps = {
  open: boolean;
  existingDocNos: readonly string[];
  departments: readonly SopDepartmentOption[];
  preferredDepartmentId?: string | null;
  onClose: () => void;
  onCreate: (input: {
    departmentId: string | null;
    deptCode: string;
    deptName: string;
    processName: string;
  }) => Promise<void>;
};

export const SopNewDocumentModal: React.FC<NewDocProps> = ({
  open,
  existingDocNos,
  departments,
  preferredDepartmentId = null,
  onClose,
  onCreate,
}) => {
  const options = useMemo(() => {
    if (departments.length > 0) return departments;
    return PRESET_DEPARTMENTS.map((item) => ({
      id: `preset:${item.code}`,
      name: item.name,
      code: item.code,
    }));
  }, [departments]);

  const codeById = useMemo(() => allocateUniqueDepartmentCodes(options), [options]);

  const [departmentId, setDepartmentId] = useState('');
  const [processName, setProcessName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    const preferred =
      (preferredDepartmentId && options.find((d) => d.id === preferredDepartmentId)?.id) ||
      options[0]?.id ||
      '';
    setDepartmentId(preferred);
    setError(null);
    setBusy(false);
  }, [open, options, preferredDepartmentId]);

  const selected = options.find((item) => item.id === departmentId) ?? options[0];
  const deptCode = selected
    ? codeById.get(selected.id) ?? deriveDepartmentCode(selected)
    : 'GEN';
  const deptName = selected?.name ?? deptCode;
  const realDepartmentId =
    selected && !selected.id.startsWith('preset:') ? selected.id : null;
  const docNoPreview = generateSopDocNo(deptCode, getNextSequenceNumber(existingDocNos, deptCode));

  const dirty = Boolean(processName.trim() || departmentId);

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title="신규 공정 표준(SOP) 등록 & 채번"
      maxWidth="lg"
      intent="form"
      dirty={dirty}
      footer={
        <div className="flex w-full justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            취소
          </Button>
          <Button type="submit" form="sop-risk-create-form" data-testid="sop-risk-create-submit" isLoading={busy}>
            초안 만들기
          </Button>
        </div>
      }
    >
      <form
        id="sop-risk-create-form"
        data-testid="sop-risk-create-dialog"
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!selected) return;
          const name = processName.trim();
          if (!name) {
            setError('공정 / 작업 명칭을 입력해 주세요.');
            return;
          }
          if (name.length > PROCESS_NAME_MAX) {
            setError(SOP_RISK_UI_COPY.processNameTooLong);
            return;
          }
          setBusy(true);
          setError(null);
          void onCreate({
            departmentId: realDepartmentId,
            deptCode,
            deptName,
            processName: name,
          })
            .then(() => {
              setProcessName('');
              setError(null);
              onClose();
            })
            .catch((cause) => setError(userFacingErrorMessage(cause)))
            .finally(() => setBusy(false));
        }}
      >
        <FormField label="소속 부서" htmlFor="sop-create-dept">
          <Select
            id="sop-create-dept"
            value={departmentId}
            onChange={(event) => setDepartmentId(event.target.value)}
            required
          >
            {options.map((item) => (
              <option key={item.id} value={item.id}>
                [{codeById.get(item.id) ?? deriveDepartmentCode(item)}] {item.name}
              </option>
            ))}
          </Select>
        </FormField>
        {departments.length === 0 ? (
          <p className="text-xs text-amber-700">
            조직도에 부서가 없어 예시 부서 코드를 사용합니다. 조직 설정에서 부서를 등록하면 실제 부서로
            채번됩니다.
          </p>
        ) : null}
        <p className="rounded-xl bg-indigo-50 px-3 py-2 text-sm font-black text-indigo-700">
          {docNoPreview} (최초 제정 Rev.00)
        </p>
        <FormField label="공정 / 작업 명칭" htmlFor="sop-create-process" required>
          <Input
            id="sop-create-process"
            required
            maxLength={PROCESS_NAME_MAX}
            data-testid="sop-risk-create-process-name"
            value={processName}
            onChange={(event) => setProcessName(event.target.value)}
          />
        </FormField>
        {error ? (
          <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-800" role="alert">
            {error}
          </p>
        ) : null}
      </form>
    </Modal>
  );
};

type ReviseProps = {
  open: boolean;
  docNo: string;
  processName: string;
  nextVersion: number;
  onClose: () => void;
  onRevise: (reason: string, occasional: boolean) => Promise<void>;
};

export const SopReviseModal: React.FC<ReviseProps> = ({
  open,
  docNo,
  processName,
  nextVersion,
  onClose,
  onRevise,
}) => {
  const [reason, setReason] = useState('');
  const [occasional, setOccasional] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title="작업표준 개정 기안 (Audit Trail 승인)"
      description={`${docNo} ${processName} · 다음 차수 ${formatRevisionNo(nextVersion - 1)}`}
      maxWidth="lg"
      intent="form"
      dirty={Boolean(reason.trim())}
      footer={
        <div className="flex w-full justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            취소
          </Button>
          <Button type="submit" form="sop-revise-form" isLoading={busy}>
            개정 초안 만들기
          </Button>
        </div>
      }
    >
      <form
        id="sop-revise-form"
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (reason.trim().length < 4) return;
          setBusy(true);
          setError(null);
          void onRevise(reason.trim(), occasional)
            .then(() => {
              setReason('');
              setOccasional(false);
              onClose();
            })
            .catch((cause) => setError(userFacingErrorMessage(cause)))
            .finally(() => setBusy(false));
        }}
      >
        <p className="text-xs text-slate-500">개정은 초안으로 열리고, 검토·승인 후에만 확정됩니다.</p>
        <fieldset className="space-y-2">
          <legend className="text-xs font-bold text-slate-600">개정 유형</legend>
          <label className="flex min-h-[44px] items-center gap-2 text-sm font-semibold text-slate-800">
            <Radio
              name="revision-type"
              checked={!occasional}
              onChange={() => setOccasional(false)}
 />
            {SOP_RISK_UI_COPY.revisionPeriodic}
          </label>
          <label className="flex min-h-[44px] items-center gap-2 text-sm font-semibold text-slate-800">
            <Radio
              name="revision-type"
              checked={occasional}
              onChange={() => setOccasional(true)}
 />
            {SOP_RISK_UI_COPY.revisionOccasional}
          </label>
        </fieldset>
        <FormField label="개정 사유" htmlFor="sop-revise-reason" required>
          <textarea
            id="sop-revise-reason"
            required
            minLength={4}
            rows={4}
            className={`${FORM_CONTROL_CLASS} min-h-[6rem] resize-none`}
            placeholder="개정 사유"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </FormField>
        {error ? (
          <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-800" role="alert">
            {error}
          </p>
        ) : null}
      </form>
    </Modal>
  );
};

type HistoryProps = {
  open: boolean;
  docNo: string;
  processName: string;
  revisions: RevisionRow[];
  onClose: () => void;
  onOpen: (version: number) => void;
};

export const SopHistoryModal: React.FC<HistoryProps> = ({
  open,
  docNo,
  processName,
  revisions,
  onClose,
  onOpen,
}) => {
  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title="제·개정 이력"
      description={`${docNo} ${processName}`}
      maxWidth="lg"
      footer={
        <div className="flex w-full justify-end">
          <Button type="button" variant="outline" onClick={onClose}>
            닫기
          </Button>
        </div>
      }
    >
      <ul className="max-h-80 space-y-2 overflow-y-auto">
        {revisions.length === 0 ? (
          <li className="rounded-xl border border-dashed border-slate-200 px-3 py-4 text-sm text-slate-500">
            승인된 개정이 없습니다.
          </li>
        ) : (
          revisions.map((revision) => {
            const body = readDocumentBody(revision.snapshot_payload);
            return (
              <li key={revision.id}>
                <SelectableCard
                  type="button"
                  padding="none" className="flex items-center justify-between px-3 py-3"
                  onClick={() => {
                    onOpen(revision.version);
                    onClose();
                  }}
                >
                  <span className="text-sm font-bold text-slate-900">
                    v{revision.version} {formatRevisionNo(revision.version - 1)} · {revision.revision_type}
                  </span>
                  <span className="text-xs text-slate-500">{body.steps.length}단계</span>
                </SelectableCard>
              </li>
            );
          })
        )}
      </ul>
    </Modal>
  );
};
