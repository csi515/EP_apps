/** 작업표준·위험성평가 UI 문구 */
export const SOP_RISK_UI_COPY = {
  pageLoading: '작업 표준 및 위험성평가 와이드 매트릭스 로딩…',
  submitReview: '검토 요청',
  resubmitReview: '다시 검토 요청',
  independentApprovalNote:
    '이 앱의 문서 결재는 전자결재(approval_workflow)와 별도 대기함입니다.',
  auditCycleHint: (months: number) =>
    `정기 위험성평가 권장 주기: ${months}개월. 주기가 지나면 정기 개정을 열어 주세요.`,
  tabDocuments: '문서',
  tabInbox: '내 결재',
  deleteDraft: '초안 삭제',
  deleteDraftConfirm: '이 초안을 삭제할까요? 삭제하면 복구할 수 없습니다.',
  processNameTooLong: '공정 / 작업 명칭은 64자 이내로 입력해 주세요.',
  inboxLink: '대기 결재는 「내 결재」 탭에서 처리하세요.',
  viewingApprovedVersion: (version: number) => `승인본 v${version}을 읽기 전용으로 보고 있습니다.`,
  revisionDraftViewingApproved: (version: number) =>
    `개정 초안 진행 중 — 지금은 직전 승인본(v${version})을 보고 있습니다.`,
  revisionDraftEditing: '개정 초안을 편집 중입니다. 현장 배포본은 직전 승인본입니다.',
  editRevisionDraft: '초안 편집',
  viewApprovedVersion: '승인본으로',
  revisionPeriodic: '정기 개정',
  revisionOccasional: '수시 개정',
} as const;

const RPC_ERROR_KO: Record<string, string> = {
  'not authenticated': '로그인이 필요합니다. 다시 로그인해 주세요.',
  'not found': '문서를 찾을 수 없습니다.',
  forbidden: '권한이 없습니다.',
  'not draft': '초안 상태에서만 요청할 수 있습니다. 상태를 확인해 주세요.',
  'reviewer required': '검토자를 선택해 주세요.',
  'reviewer not in organization': '선택한 검토자가 이 조직의 구성원이 아닙니다.',
  'approver required': '최종 승인자를 선택해 주세요.',
  'approver not in organization': '선택한 승인자가 이 조직의 구성원이 아닙니다.',
  'reviewer and approver must differ': '검토자와 최종 승인자는 서로 다른 사람이어야 합니다.',
  'signature required': '서명을 입력해 주세요.',
  'invalid step': '잘못된 결재 단계입니다. 화면을 새로고침해 주세요.',
  'line not found': '결재 대기 항목을 찾을 수 없습니다.',
  'line not waiting': '이미 처리된 결재입니다. 화면을 새로고침해 주세요.',
  'invalid status': '현재 문서 상태에서는 처리할 수 없습니다. 상태를 확인해 주세요.',
};

/** PostgREST/RPC 영문 예외를 사용자용 한글로 바꾼다. */
export function mapSopRiskRpcError(message: string): string {
  const raw = message.trim();
  if (!raw) return '요청에 실패했습니다.';
  const lower = raw.toLowerCase();
  for (const [key, label] of Object.entries(RPC_ERROR_KO)) {
    if (lower === key || lower.includes(key)) return label;
  }
  if (/duplicate key|unique constraint|23505/i.test(raw)) {
    return '같은 문서번호가 이미 있습니다. 부서를 바꾸거나 잠시 후 다시 시도해 주세요.';
  }
  if (/auth session missing|로그인이 필요/i.test(raw)) {
    return '로그인이 필요합니다.';
  }
  if (/[가-힣]/.test(raw)) return raw;
  return raw;
}
