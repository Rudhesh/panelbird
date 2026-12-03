"use client";

import React from "react";
import { extractTable } from "./types";

interface TablePanelProps {
  data: Record<string, unknown>;
  maxRows?: number;
}

export function TablePanel({ data, maxRows = 100 }: TablePanelProps) {
  const { columns, rows, total } = extractTable(data);

  if (columns.length === 0 || rows.length === 0) {
    return (
      <div className="h-full flex items-center justify-center text-sm text-panelbird-text-muted">
        No table rows available
      </div>
    );
  }

  const visibleRows = rows.slice(0, maxRows);

  return (
    <div className="w-full h-full overflow-auto">
      <table className="min-w-full border-collapse text-sm">
        <thead className="sticky top-0 bg-panelbird-bg-tertiary border-b border-panelbird-border z-10">
          <tr>
            {columns.map((col) => (
              <th
                key={col}
                className="px-3 py-2 text-left text-xs font-semibold text-panelbird-text-secondary uppercase tracking-wider whitespace-nowrap"
              >
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-panelbird-border/70">
          {visibleRows.map((row, idx) => (
            <tr key={idx} className="hover:bg-panelbird-bg-tertiary/40 transition-colors">
              {columns.map((col) => {
                const val = row[col];
                return (
                  <td
                    key={col}
                    className="px-3 py-2 text-panelbird-text whitespace-nowrap max-w-[260px] truncate"
                    title={val === null || val === undefined ? "" : String(val)}
                  >
                    {val === null || val === undefined ? (
                      <span className="text-panelbird-text-muted">—</span>
                    ) : (
                      String(val)
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {total !== undefined && total > visibleRows.length && (
        <div className="px-3 py-2 text-xs text-panelbird-text-muted border-t border-panelbird-border">
          Showing {visibleRows.length} of {total} rows
        </div>
      )}
    </div>
  );
}
