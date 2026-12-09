import type { AnonymousGrievanceRecord, GrievanceStatus } from './domain/grievanceEngine';

export type GrievanceExportRow = {
  ticketCode: string;
  authorName: string;
  title: string;
  content: string;
  submittedAt: string;
  statusLabel: string;
  feedback: string;
  resolvedAt: string;
};

export function grievanceStatusLabel(status: GrievanceStatus | string): string {
  switch (status) {
    case 'SUBMITTED':
      return '접수 대기';
    case 'UNDER_INVESTIGATION':
      return '조사 진행중';
    case 'RESOLVED':
      return '조치 완료';
    case 'DISMISSED':
      return '기각';
    default:
      return String(status);
  }
}

export function formatGrievanceDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('ko-KR');
}

export function toGrievanceExportRows(
  records: readonly AnonymousGrievanceRecord[],
  authorNameByUserId: ReadonlyMap<string, string>
): GrievanceExportRow[] {
  return records.map((r) => {
    const authorId = r.author_user_id ?? '';
    return {
      ticketCode: r.ticket_code,
      authorName: authorId
        ? authorNameByUserId.get(authorId) ?? `임직원 (${authorId.slice(0, 8)})`
        : '작성자 미상',
      title: r.subject_title,
      content: r.incident_content,
      submittedAt: formatGrievanceDate(r.submitted_at),
      statusLabel: grievanceStatusLabel(r.status),
      feedback: (r.investigation_feedback ?? '').trim(),
      resolvedAt: formatGrievanceDate(r.resolved_at),
    };
  });
}

export function formatGrievanceExportFilename(now = new Date()): string {
  const y = String(now.getFullYear());
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `노경_건의내역_${y}${m}${d}.xlsx`;
}
