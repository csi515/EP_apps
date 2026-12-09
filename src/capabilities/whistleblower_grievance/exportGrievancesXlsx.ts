import { Workbook } from 'exceljs';
import { interceptExportWithAudit } from '@/core/audit/auditExportInterceptor';
import {
  formatGrievanceExportFilename,
  type GrievanceExportRow,
} from './grievanceExportRows';

export {
  formatGrievanceDate,
  formatGrievanceExportFilename,
  grievanceStatusLabel,
  toGrievanceExportRows,
  type GrievanceExportRow,
} from './grievanceExportRows';

const COLUMNS = [
  { header: '접수번호', key: 'ticketCode', width: 12 },
  { header: '작성자', key: 'authorName', width: 14 },
  { header: '제목', key: 'title', width: 28 },
  { header: '내용', key: 'content', width: 40 },
  { header: '접수일', key: 'submittedAt', width: 12 },
  { header: '상태', key: 'statusLabel', width: 12 },
  { header: '회신내용', key: 'feedback', width: 40 },
  { header: '조치완료일', key: 'resolvedAt', width: 12 },
] as const;

function cellValue(
  row: GrievanceExportRow,
  key: (typeof COLUMNS)[number]['key']
): string {
  return row[key] ?? '';
}

function autoFitWidth(header: string, values: string[]): number {
  let max = header.length;
  for (const v of values) {
    max = Math.max(max, Math.min([...v].length, 60));
  }
  return Math.min(Math.max(max + 2, 8), 48);
}

async function buildWorkbookBuffer(rows: readonly GrievanceExportRow[]): Promise<ArrayBuffer> {
  const workbook = new Workbook();
  workbook.creator = 'EP_apps';
  workbook.created = new Date();
  const sheet = workbook.addWorksheet('건의내역', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  sheet.addRow(COLUMNS.map((c) => c.header));
  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFE2E8F0' },
  };
  headerRow.alignment = { vertical: 'middle', horizontal: 'center' };

  for (const row of rows) {
    sheet.addRow(COLUMNS.map((c) => cellValue(row, c.key)));
  }

  COLUMNS.forEach((col, index) => {
    const values = rows.map((r) => cellValue(r, col.key));
    sheet.getColumn(index + 1).width = autoFitWidth(col.header, values);
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return buffer as ArrayBuffer;
}

function triggerDownload(buffer: ArrayBuffer, filename: string): void {
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export async function exportGrievancesXlsx(input: {
  organizationId: string;
  rows: readonly GrievanceExportRow[];
  filename?: string;
}): Promise<void> {
  const filename = input.filename ?? formatGrievanceExportFilename();
  await interceptExportWithAudit(
    {
      organizationId: input.organizationId,
      entityType: 'permissions',
      action: 'excel_export',
      metadata: {
        export: 'grievances',
        rowCount: input.rows.length,
        filename,
      },
    },
    async () => {
      const buffer = await buildWorkbookBuffer(input.rows);
      triggerDownload(buffer, filename);
    }
  );
}
