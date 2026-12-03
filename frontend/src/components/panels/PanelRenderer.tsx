"use client";

import React from "react";
import { TimeseriesChart } from "./TimeseriesChart";
import { BarChartPanel } from "./BarChartPanel";
import { StatPanel } from "./StatPanel";
import { TablePanel } from "./TablePanel";
import { GaugePanel } from "./GaugePanel";
import { PieChartPanel } from "./PieChartPanel";

interface PanelRendererProps {
  panelType: string;
  data?: Record<string, unknown>;
  config?: Record<string, unknown>;
  loading?: boolean;
  error?: string | null;
}

export function PanelRenderer({
  panelType,
  data,
  config = {},
  loading = false,
  error = null,
}: PanelRendererProps) {
  if (loading) {
    return (
      <div className="w-full h-full flex items-center justify-center">
        <div className="flex flex-col items-center gap-2">
          <div className="w-6 h-6 border-2 border-panelbird-accent border-t-transparent rounded-full animate-spin" />
          <span className="text-xs text-panelbird-text-secondary">Loading data...</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="w-full h-full flex items-center justify-center p-4 text-center">
        <span className="text-xs text-panelbird-danger">{error}</span>
      </div>
    );
  }

  if (!data || Object.keys(data).length === 0) {
    return (
      <div className="w-full h-full flex items-center justify-center text-sm text-panelbird-text-muted">
        No data available
      </div>
    );
  }

  switch (panelType) {
    case "timeseries":
      return <TimeseriesChart data={data} config={config} />;
    case "area":
      return <TimeseriesChart data={data} config={config} isArea />;
    case "bar":
      return <BarChartPanel data={data} config={config} />;
    case "stat":
      return <StatPanel data={data} config={config} />;
    case "gauge":
      return <GaugePanel data={data} config={config} />;
    case "pie":
      return <PieChartPanel data={data} />;
    case "table":
    default:
      return <TablePanel data={data} />;
  }
}
