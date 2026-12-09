/**
 * 실행: npx tsx src/capabilities/whistleblower_grievance/exportGrievancesXlsx.test.ts
 */
import assert from 'node:assert/strict';
import {
  formatGrievanceExportFilename,
  grievanceStatusLabel,
  toGrievanceExportRows,
} from './grievanceExportRows';
import type { AnonymousGrievanceRecord } from './domain/grievanceEngine';

const sample: AnonymousGrievanceRecord = {
  id: 'g1',
  ticket_code: 'G-0001',
  author_user_id: 'user-aaaa-bbbb',
  visibility: 'named',
  category: 'GENERAL_GRIEVANCE',
  subject_title: '근무환경 개선',
  incident_content: '상세 내용입니다.',
  evidence_attached: false,
  status: 'RESOLVED',
  investigation_feedback: '조치 완료했습니다.',
  submitted_at: '2026-12-01T00:00:00.000Z',
  resolved_at: '2026-12-05T00:00:00.000Z',
};

const names = new Map([['user-aaaa-bbbb', '김담당']]);
const rows = toGrievanceExportRows([sample], names);
assert.equal(rows.length, 1);
assert.equal(rows[0]?.authorName, '김담당');
assert.equal(rows[0]?.feedback, '조치 완료했습니다.');
assert.equal(rows[0]?.statusLabel, '조치 완료');
assert.equal(grievanceStatusLabel('SUBMITTED'), '접수 대기');
assert.match(
  formatGrievanceExportFilename(new Date('2026-12-09T00:00:00Z')),
  /노경_건의내역_20261209\.xlsx/
);

console.log('exportGrievancesXlsx.test.ts: ok');
