"use client";

import React, { useMemo } from "react";
import type { EChartsOption } from "echarts";
import { EChartWidget } from "./EChartWidget";
import { extractSeries } from "./types";

interface PieChartPanelProps {
  data: Record<string, unknown>;
}

const PALETTE = [
  "#f28d1a",
  "#3498db",
  "#2ecc71",
  "#8b5cf6",
  "#e74c3c",
  "#f39c12",
  "#1abc9c",
  "#ec4899",
];

export function PieChartPanel({ data }: PieChartPanelProps) {
  const { points, yKey } = useMemo(() => extractSeries(data), [data]);

  const option = useMemo<EChartsOption>(
    () => ({
      backgroundColor: "transparent",
      color: PALETTE,
      tooltip: {
        trigger: "item",
        backgroundColor: "#272930",
        borderColor: "#3a3d47",
        textStyle: { color: "#e0e0e0" },
        formatter: "{b}: {c} ({d}%)",
      },
      legend: {
        type: "scroll",
        bottom: 4,
        textStyle: { color: "#9a9ba3", fontSize: 11 },
      },
      series: [
        {
          name: yKey || "Distribution",
          type: "pie",
          radius: ["42%", "72%"],
          center: ["50%", "44%"],
          avoidLabelOverlap: true,
          itemStyle: {
            borderColor: "#272930",
            borderWidth: 2,
          },
          label: {
            show: false,
          },
          data: points.map((p) => ({ name: String(p.x), value: p.y })),
        },
      ],
    }),
    [points, yKey]
  );

  if (points.length === 0) {
    return (
      <div className="h-full flex items-center justify-center text-sm text-panelbird-text-muted">
        No pie chart data available
      </div>
    );
  }

  return <EChartWidget option={option} className="w-full h-full" />;
}
