"use client";

import React from "react";
import { extractScalar } from "./types";

interface StatPanelProps {
  data: Record<string, unknown>;
  config?: Record<string, unknown>;
}

export function StatPanel({ data, config = {} }: StatPanelProps) {
  const scalar = extractScalar(data);

  if (!scalar) {
    return (
      <div className="h-full flex items-center justify-center text-sm text-panelbird-text-muted">
        No stat value available
      </div>
    );
  }

  const prefix = typeof config.prefix === "string" ? config.prefix : "";
  const suffix = typeof config.suffix === "string" ? config.suffix : "";
  const unit = typeof config.unit === "string" ? config.unit : "";
  const color = typeof config.color === "string" ? config.color : "#f28d1a";

  const formattedValue = new Intl.NumberFormat(undefined, {
    maximumFractionDigits: 2,
  }).format(scalar.value);

  return (
    <div className="h-full w-full flex flex-col items-center justify-center p-4 select-none">
      <div
        className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight tabular-nums"
        style={{ color }}
      >
        {prefix}
        {formattedValue}
        {suffix || (unit ? ` ${unit}` : "")}
      </div>
      {(scalar.metric || scalar.aggregation) && (
        <div className="mt-2 text-xs uppercase tracking-wider text-panelbird-text-secondary">
          {scalar.aggregation ? `${scalar.aggregation} ` : ""}
          {scalar.metric ? `of ${scalar.metric}` : ""}
        </div>
      )}
    </div>
  );
}
