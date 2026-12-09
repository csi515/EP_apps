import React, { useState } from 'react';
import { useList, useCreate, useUpdate } from '@refinedev/core';
import {
  evaluateIncidentSeverity,
  renderIncidentReportSvg,
  formatIncidentNotificationText,
  transitionIncidentStatus,
  type IncidentReportItem,
  type IncidentSeverity,
  type IncidentStatus,
} from '../domain/incidentReportEngine';
import { showToast } from '@/shared/feedback/uiFeedback';
import { useConfirmDialog } from '@/shared/feedback/useConfirmDialog';
import { WorkPageFrame } from '@/shared/components/ui/WorkPageFrame';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { Card } from '@/shared/components/ui/Card';
import { Badge, type BadgeVariant } from '@/shared/components/ui/Badge';
import { Button } from '@/shared/components/ui/Button';
import { Modal } from '@/shared/components/ui/Modal';
import { FormField, FORM_CONTROL_CLASS } from '@/shared/components/ui/FormField';

type PendingTransition = {
  report: IncidentReportItem;
  nextStatus: IncidentStatus;
  field: 'insuranceClaimNumber' | 'preventativeAction';
};

const TRANSITION_INPUT_COPY: Record<PendingTransition['field'], { title: string; label: string; required: string }> = {
  insuranceClaimNumber: {
    title: '보험 접수 번호 입력',
    label: '보험 처리로 변경하려면 보험 접수 번호를 입력하세요.',
    required: '보험 접수 번호가 필요합니다.',
  },
  preventativeAction: {
    title: '재발 방지 대책 입력',
    label: '종결 처리 시 재발 방지 대책을 입력하세요.',
    required: '재발 방지 대책이 필요합니다.',
  },
};

function severityBadgeVariant(severity: IncidentSeverity): BadgeVariant {
  if (severity === 'critical' || severity === 'severe') return 'danger';
  if (severity === 'moderate') return 'warning';
  return 'brand';
}

const TH_CLASS = 'px-4 py-3 text-xs font-semibold text-slate-600';
const LINK_BUTTON_CLASS =
  'flex-1 min-w-[120px] rounded-xl border px-3 py-2 text-center text-xs font-semibold transition-colors';


export const FacilityIncidentReportView: React.FC = () => {
  const [selectedIncident, setSelectedIncident] = useState<IncidentReportItem | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [copySuccess, setCopySuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // 폼 입력 상태
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');
  const [personName, setPersonName] = useState('');
  const [personRole, setPersonRole] = useState('작업자');
  const [description, setDescription] = useState('');
  const [injuryDetails, setInjuryDetails] = useState('');
  const [emergencyAction, setEmergencyAction] = useState('');
  const [hospitalTransported, setHospitalTransported] = useState(false);
  const [severity, setSeverity] = useState<IncidentSeverity>('minor');
  const [pendingTransition, setPendingTransition] = useState<PendingTransition | null>(null);
  const [pendingInput, setPendingInput] = useState('');
  const confirm = useConfirmDialog();
  const createDirty = Boolean(
    title.trim() || location.trim() || personName.trim() || description.trim() || emergencyAction.trim()
  );

  const { query } = useList<IncidentReportItem>({
    resource: 'facility_incident_reports',
    pagination: { pageSize: 20 },
  });

  const { mutate: createReport } = useCreate<IncidentReportItem>();
  const { mutate: updateReport } = useUpdate<IncidentReportItem>();

  const reports = (query?.data?.data as IncidentReportItem[]) || [];

  const handleHospitalChange = (val: boolean) => {
    setHospitalTransported(val);
    const autoSeverity = evaluateIncidentSeverity({ hospitalTransported: val });
    setSeverity(autoSeverity);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !personName.trim() || !location.trim()) return;

    setIsSubmitting(true);
    createReport(
      {
        resource: 'facility_incident_reports',
        values: {
          incident_title: title,
          incident_date: new Date().toISOString(),
          incident_type: 'injury',
          severity,
          location_in_facility: location,
          involved_person_name: personName,
          involved_person_role: personRole,
          description,
          injury_details: injuryDetails,
          emergency_action_taken: emergencyAction,
          hospital_transported: hospitalTransported,
          status: 'open',
          insurance_claimed: false,
        },
      },
      {
        onSuccess: () => {
          setIsSubmitting(false);
          setShowCreateModal(false);
          setTitle('');
          setLocation('');
          setPersonName('');
          setDescription('');
          setInjuryDetails('');
          setEmergencyAction('');
          setHospitalTransported(false);
          query?.refetch();
        },
        onError: () => {
          setIsSubmitting(false);
        },
      }
    );
  };

  const handleStatusChange = (
    report: IncidentReportItem,
    nextStatus: IncidentStatus,
    provided?: Partial<Record<PendingTransition['field'], string>>
  ) => {
    const insuranceClaimNumber =
      provided?.insuranceClaimNumber?.trim() || report.insuranceClaimNumber?.trim() || undefined;
    const preventativeAction =
      provided?.preventativeAction?.trim() || report.preventativeAction?.trim() || undefined;

    if (nextStatus === 'insurance_processing' && !insuranceClaimNumber) {
      setPendingInput('');
      setPendingTransition({ report, nextStatus, field: 'insuranceClaimNumber' });
      return;
    }

    if (nextStatus === 'resolved' && !preventativeAction) {
      setPendingInput('');
      setPendingTransition({ report, nextStatus, field: 'preventativeAction' });
      return;
    }

    const check = transitionIncidentStatus(report.status, nextStatus, {
      insuranceClaimNumber,
      preventativeAction,
    });
    if (!check.valid) {
      showToast(check.reason || '허용되지 않는 상태 전이입니다.', 'error');
      return;
    }

    updateReport(
      {
        resource: 'facility_incident_reports',
        id: report.id,
        values: {
          status: nextStatus,
          ...(insuranceClaimNumber
            ? {
                insurance_claim_number: insuranceClaimNumber,
                insurance_claimed: true,
              }
            : {}),
          ...(preventativeAction ? { preventative_action: preventativeAction } : {}),
          updated_at: new Date().toISOString(),
        },
      },
      {
        onSuccess: () => {
          query?.refetch();
          if (selectedIncident && selectedIncident.id === report.id) {
            setSelectedIncident({
              ...selectedIncident,
              status: nextStatus,
              insuranceClaimNumber: insuranceClaimNumber ?? selectedIncident.insuranceClaimNumber,
              insuranceClaimed: insuranceClaimNumber ? true : selectedIncident.insuranceClaimed,
              preventativeAction: preventativeAction ?? selectedIncident.preventativeAction,
            });
          }
        },
        onError: () => {
          showToast('상태 변경 저장에 실패했습니다.', 'error');
        },
      }
    );
  };

  const handlePendingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingTransition) return;
    const value = pendingInput.trim();
    if (!value) {
      showToast(TRANSITION_INPUT_COPY[pendingTransition.field].required, 'warning');
      return;
    }
    const { report, nextStatus, field } = pendingTransition;
    setPendingTransition(null);
    setPendingInput('');
    handleStatusChange(report, nextStatus, { [field]: value });
  };

  const handleCopyNotice = (report: IncidentReportItem) => {
    const text = formatIncidentNotificationText(report);
    navigator.clipboard.writeText(text).then(() => {
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    });
  };

  return (
    <WorkPageFrame width="hub">
      <PageHeader
        title="시설 안전사고 및 파손 경위 대장"
        description="원내 사고 발생 시 육하원칙 기록, 보호자 신속 안내 및 0원 W3C SVG 배상책임 경위서를 관리합니다."
        actions={
          <Button variant="destructive" onClick={() => setShowCreateModal(true)}>
            + 신규 사고 경위서 작성
          </Button>
        }
      />

      <div className={`grid gap-6 ${selectedIncident ? 'lg:grid-cols-[1fr_400px]' : 'grid-cols-1'}`}>
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead className="border-b border-slate-200 bg-slate-50">
                <tr>
                  <th className={TH_CLASS}>일시 / 장소</th>
                  <th className={TH_CLASS}>사고 내용</th>
                  <th className={TH_CLASS}>당사자</th>
                  <th className={TH_CLASS}>심각도</th>
                  <th className={TH_CLASS}>상태</th>
                  <th className={TH_CLASS}>관리</th>
                </tr>
              </thead>
              <tbody>
                {reports.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-400">
                      등록된 사고 및 파손 경위서가 없습니다.
                    </td>
                  </tr>
                ) : (
                  reports.map((rep) => (
                    <tr
                      key={rep.id}
                      onClick={() => setSelectedIncident(rep)}
                      className={`cursor-pointer border-b border-slate-100 ${
                        selectedIncident?.id === rep.id ? 'bg-emerald-50' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="px-4 py-3 text-xs sm:text-sm">
                        <div className="font-semibold text-slate-900">{rep.incidentDate?.slice(0, 10)}</div>
                        <div className="text-xs text-slate-500">{rep.locationInFacility}</div>
                      </td>
                      <td className="px-4 py-3 text-sm font-bold text-slate-900">{rep.incidentTitle}</td>
                      <td className="px-4 py-3 text-xs sm:text-sm text-slate-700">
                        {rep.involvedPersonName} ({rep.involvedPersonRole})
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={severityBadgeVariant(rep.severity)} pill>
                          {rep.severity}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={rep.status === 'resolved' ? 'success' : 'warning'}>{rep.status}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCopyNotice(rep);
                          }}
                        >
                          {copySuccess ? '복사됨!' : '보호자 안내문 복사'}
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>

        {selectedIncident && (
          <Card className="p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">사고 상세 및 공식 경위서</h2>
              <Button variant="ghost" size="icon-sm" onClick={() => setSelectedIncident(null)} aria-label="상세 닫기">
                ✕
              </Button>
            </div>

            <div className="mb-4" dangerouslySetInnerHTML={{ __html: renderIncidentReportSvg(selectedIncident) }} />

            <div className="mb-4 space-y-1 text-sm leading-relaxed text-slate-700">
              <p>
                <strong>상세 경위:</strong> {selectedIncident.description}
              </p>
              {selectedIncident.injuryDetails && (
                <p>
                  <strong>부상 부위:</strong> {selectedIncident.injuryDetails}
                </p>
              )}
              {selectedIncident.emergencyActionTaken && (
                <p>
                  <strong>응급 조치:</strong> {selectedIncident.emergencyActionTaken}
                </p>
              )}
            </div>

            <div className="border-t border-slate-200 pt-4">
              <div className="mb-2 text-xs font-bold text-slate-500">CAPA · 후속 조치</div>
              <p className="mb-2 text-xs text-slate-500">
                사고 후 시정·예방(CAPA)은 작업 파이프라인 등록 및 전자 결재로 연계합니다.
              </p>
              <div className="mb-3 flex flex-wrap gap-2">
                <a
                  href="/workspace/pipelines"
                  className={`${LINK_BUTTON_CLASS} border-indigo-200 bg-indigo-50 text-indigo-800 hover:bg-indigo-100`}
                >
                  작업 파이프라인에서 CAPA 등록
                </a>
                <a
                  href="/workspace/approvals"
                  className={`${LINK_BUTTON_CLASS} border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100`}
                >
                  전자 결재로 조치 승인
                </a>
              </div>
              <div className="mb-2 text-xs font-bold text-slate-500">상태 변경</div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-1"
                  onClick={() => handleStatusChange(selectedIncident, 'investigating')}
                >
                  조사 중
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-1"
                  onClick={() => handleStatusChange(selectedIncident, 'insurance_processing')}
                >
                  보험 접수
                </Button>
                <Button
                  variant="success"
                  size="sm"
                  className="flex-1"
                  onClick={() => handleStatusChange(selectedIncident, 'resolved')}
                >
                  종결 처리
                </Button>
              </div>
            </div>
          </Card>
        )}
      </div>

      <Modal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="신규 안전사고 및 파손 경위 작성"
        maxWidth="lg"
        intent="form"
        dirty={createDirty}
        confirmClose={(proceed) => {
          void confirm({
            title: '작성 취소',
            message: '입력한 경위서 내용이 사라집니다. 닫을까요?',
            confirmText: '닫기',
            isDestructive: true,
          }).then((ok) => {
            if (ok) proceed();
          });
        }}
      >
        <form onSubmit={handleCreateSubmit} className="space-y-3">
          <FormField label="사고명 / 상황 요약" htmlFor="incident-title" required>
            <input
              id="incident-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="예: 트램펄린 착지 중 발목 접질림"
              required
              className={FORM_CONTROL_CLASS}
            />
          </FormField>

          <div className="grid grid-cols-2 gap-3">
            <FormField label="발생 장소" htmlFor="incident-location" required>
              <input
                id="incident-location"
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="예: 2층 키즈존 트램펄린"
                required
                className={FORM_CONTROL_CLASS}
              />
            </FormField>
            <FormField label="당사자 이름" htmlFor="incident-person" required>
              <input
                id="incident-person"
                type="text"
                value={personName}
                onChange={(e) => setPersonName(e.target.value)}
                placeholder="예: 김민준"
                required
                className={FORM_CONTROL_CLASS}
              />
            </FormField>
          </div>

          <FormField label="상세 사고 경위" htmlFor="incident-description" required>
            <textarea
              id="incident-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="사고 발생 경위를 육하원칙으로 간략히 기술하세요."
              rows={3}
              required
              className={FORM_CONTROL_CLASS}
            />
          </FormField>

          <FormField label="현장 응급 조치 내역" htmlFor="incident-emergency">
            <input
              id="incident-emergency"
              type="text"
              value={emergencyAction}
              onChange={(e) => setEmergencyAction(e.target.value)}
              placeholder="예: 아이싱 및 압박 붕대 처치"
              className={FORM_CONTROL_CLASS}
            />
          </FormField>

          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="hospitalTransport"
              checked={hospitalTransported}
              onChange={(e) => handleHospitalChange(e.target.checked)}
            />
            <label htmlFor="hospitalTransport" className="text-sm font-bold text-rose-600">
              병원 후송/진료 동행 여부 (체크 시 Severe 자동 판정)
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setShowCreateModal(false)}>
              취소
            </Button>
            <Button type="submit" variant="destructive" disabled={isSubmitting}>
              {isSubmitting ? '저장 중...' : '경위서 등록'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={pendingTransition !== null}
        onClose={() => setPendingTransition(null)}
        title={pendingTransition ? TRANSITION_INPUT_COPY[pendingTransition.field].title : ''}
        maxWidth="md"
      >
        {pendingTransition && (
          <form onSubmit={handlePendingSubmit} className="space-y-4">
            <FormField label={TRANSITION_INPUT_COPY[pendingTransition.field].label} htmlFor="incident-transition-input" required>
              {pendingTransition.field === 'preventativeAction' ? (
                <textarea
                  id="incident-transition-input"
                  value={pendingInput}
                  onChange={(e) => setPendingInput(e.target.value)}
                  rows={3}
                  autoFocus
                  className={FORM_CONTROL_CLASS}
                />
              ) : (
                <input
                  id="incident-transition-input"
                  type="text"
                  value={pendingInput}
                  onChange={(e) => setPendingInput(e.target.value)}
                  autoFocus
                  className={FORM_CONTROL_CLASS}
                />
              )}
            </FormField>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setPendingTransition(null)}>
                취소
              </Button>
              <Button type="submit">확인</Button>
            </div>
          </form>
        )}
      </Modal>
    </WorkPageFrame>
  );
};
