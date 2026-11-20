"use client";

import React from "react";

interface TablePanelProps {
  title?: string | null;
  columns?: string[];
  rows?: Record<string, unknown>[];
}

export function TablePanel({ title, columns = [], rows = [] }: TablePanelProps) {
  // If columns not explicitly provided, infer from first row keys
  const headerKeys = columns.length > 0 ? columns : rows.length > 0 ? Object.keys(rows[0]) : [];

  return (
    <div className="flex flex-col h-full bg-panelbird-bg-secondary rounded-panel border border-panelbird-border overflow-hidden">
      <div className="px-4 py-3 border-b border-panelbird-border flex items-center justify-between">
        <h4 className="text-sm font-medium text-panelbird-text truncate">
          {title || "Data Table"}
        </h4>
        <span className="text-xs text-panelbird-text-muted">
          {rows.length} rows
        </span>
      </div>

      <div className="flex-1 overflow-auto">
        {rows.length === 0 ? (
          <div className="flex items-center justify-center h-full text-sm text-panelbird-text-muted">
            No rows to display
          </div>
        ) : (
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-panelbird-bg-tertiary sticky top-0 z-10">
              <tr>
                {headerKeys.map((key) => (
                  <th
                    key={key}
                    className="px-3 py-2 font-semibold text-panelbird-text-secondary border-b border-panelbird-border whitespace-nowrap"
                  >
                    {key}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-panelbird-border/50">
              {rows.map((row, idx) => (
                <tr key={idx} className="hover:bg-panelbird-bg-tertiary/40 transition-colors">
                  {headerKeys.map((key) => (
                    <td
                      key={key}
                      className="px-3 py-2 text-panelbird-text whitespace-nowrap font-mono"
                    >
                      {row[key] !== null && row[key] !== undefined ? String(row[key]) : "—"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
