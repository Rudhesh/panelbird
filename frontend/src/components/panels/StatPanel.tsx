"use client";

import React from "react";

interface StatPanelProps {
  title?: string | null;
  value?: number | string | null;
  metric?: string | null;
  config?: {
    unit?: string;
    prefix?: string;
    suffix?: string;
    color?: string;
  };
}

export function StatPanel({ title, value, metric, config = {} }: StatPanelProps) {
  const displayValue =
    typeof value === "number"
      ? value.toLocaleString("en-US", { maximumFractionDigits: 2 })
      : value ?? "—";

  const color = config.color || "#10b981";

  return (
    <div className="flex flex-col justify-between h-full p-4 bg-panelbird-bg-secondary rounded-panel border border-panelbird-border select-none">
      <div className="text-sm font-medium text-panelbird-text-secondary truncate">
        {title || metric || "Stat"}
      </div>
      <div className="my-auto text-center py-2">
        <span
          className="text-4xl sm:text-5xl font-extrabold tracking-tight"
          style={{ color }}
        >
          {config.prefix}
          {displayValue}
          {config.suffix}
        </span>
        {config.unit && (
          <span className="text-lg font-medium text-panelbird-text-muted ml-1">
            {config.unit}
          </span>
        )}
      </div>
      {metric && (
        <div className="text-xs text-panelbird-text-muted text-center capitalize">
          Metric: {metric}
        </div>
      )}
    </div>
  );
}
