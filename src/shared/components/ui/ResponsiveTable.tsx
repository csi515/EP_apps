import React from "react";
import { ArrowUpDown, ChevronUp, ChevronDown } from "lucide-react";
import { ListLoadingSkeleton } from "./ListLoadingSkeleton";
import { ActionableEmptyState } from "./ActionableEmptyState";

export interface ResponsiveColumn<T> {
  key: string;
  header: React.ReactNode;
  render: (record: T, index: number) => React.ReactNode;
  align?: "left" | "center" | "right";
  className?: string;
  /** 헤더 셀에만 추가할 클래스 */
  headerClassName?: string;
  /** 본문 셀에만 추가할 클래스 */
  cellClassName?: string;
  sortable?: boolean;
  sortOrder?: "asc" | "desc";
  onSort?: () => void;
}

export interface ResponsiveTableProps<T> {
  data: T[];
  columns: ResponsiveColumn<T>[];
  /** @deprecated 데스크톱 전용 — 무시됨. 호환을 위해 optional 유지 */
  renderMobileCard?: (record: T, index: number) => React.ReactNode;
  keyExtractor: (record: T, index: number) => string;
  isLoading?: boolean;
  emptyState?: React.ReactNode;
  className?: string;
  /** compact: 카드·패널 안에 들어가는 촘촘한 목록 (text-xs, px-4) */
  density?: "default" | "compact";
  /** false면 바깥 테두리·그림자 없이 표만 렌더 (이미 Card 안에 있을 때) */
  framed?: boolean;
  /** 행별 추가 클래스 (예: 완료 행 강조) */
  rowClassName?: (record: T, index: number) => string | undefined;
  /** 행 클릭 (상세 패널 열기 등). 지정 시 cursor-pointer */
  onRowClick?: (record: T, index: number) => void;
}

const DENSITY = {
  default: { table: "text-sm", th: "px-6 py-3.5", td: "px-6 py-4" },
  compact: { table: "text-xs", th: "px-4 py-3", td: "px-4 py-3" },
} as const;

export function ResponsiveTable<T>({
  data,
  columns,
  keyExtractor,
  isLoading = false,
  emptyState,
  className = "",
  density = "default",
  framed = true,
  rowClassName,
  onRowClick,
}: ResponsiveTableProps<T>) {
  const d = DENSITY[density];
  if (isLoading) {
    return <ListLoadingSkeleton />;
  }

  if (data.length === 0) {
    return (
      <div
        className={`w-full flex flex-col items-center justify-center text-center p-6 ${
          framed
            ? "py-16 bg-white rounded-2xl border border-dashed border-slate-200"
            : "py-10"
        }`}
      >
        {emptyState || (
          <ActionableEmptyState
            iconName="check"
            title="등록된 항목이 없습니다"
            description="새 항목을 등록하면 여기에 표시됩니다."
          />
        )}
      </div>
    );
  }

  return (
    <div className={`w-full ${className}`}>
      <div
        className={
          framed
            ? "overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs"
            : undefined
        }
      >
        <div className="overflow-x-auto">
          <table className={`w-full text-left ${d.table} text-slate-600`}>
            <thead className="bg-slate-50/80 text-xs font-semibold text-slate-700 border-b border-slate-200">
              <tr>
                {columns.map((col) => {
                  const alignClass =
                    col.align === "right"
                      ? "text-right"
                      : col.align === "center"
                        ? "text-center"
                        : "text-left";

                  return (
                    <th
                      key={col.key}
                      scope="col"
                      className={`${d.th} ${alignClass} ${col.className || ""} ${col.headerClassName || ""}`}
                    >
                      {col.sortable ? (
                        <button
                          type="button"
                          onClick={col.onSort}
                          className={`inline-flex items-center gap-1.5 hover:text-slate-900 transition-colors ${
                            col.sortOrder ? "text-indigo-600 font-bold" : ""
                          }`}
                        >
                          <span>{col.header}</span>
                          {col.sortOrder === "asc" ? (
                            <ChevronUp className="h-3.5 w-3.5 text-indigo-600" />
                          ) : col.sortOrder === "desc" ? (
                            <ChevronDown className="h-3.5 w-3.5 text-indigo-600" />
                          ) : (
                            <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" />
                          )}
                        </button>
                      ) : (
                        col.header
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.map((record, index) => {
                const rowKey = keyExtractor(record, index);
                return (
                  <tr
                    key={rowKey}
                    onClick={onRowClick ? () => onRowClick(record, index) : undefined}
                    className={`hover:bg-slate-50/80 transition-colors ${onRowClick ? "cursor-pointer" : ""} ${rowClassName?.(record, index) || ""}`}
                  >
                    {columns.map((col) => {
                      const alignClass =
                        col.align === "right"
                          ? "text-right"
                          : col.align === "center"
                            ? "text-center"
                            : "text-left";
                      return (
                        <td
                          key={`${rowKey}-${col.key}`}
                          className={`${d.td} ${alignClass} ${col.className || ""} ${col.cellClassName || ""}`}
                        >
                          {col.render(record, index)}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
