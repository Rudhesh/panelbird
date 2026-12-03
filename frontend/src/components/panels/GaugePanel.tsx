"use client";

import React, { useMemo } from "react";
import type { EChartsOption } from "echarts";
import { EChartWidget } from "./EChartWidget";
import { extractScalar } from "./types";

interface GaugePanelProps {
  data: Record<string, unknown>;
  config?: Record<string, unknown>;
}

export function GaugePanel({ data, config = {} }: GaugePanelProps) {
  const scalar = useMemo(() => extractScalar(data), [data]);

  const min = typeof config.min === "number" ? config.min : 0;
  const rawValue = scalar?.value ?? 0;
  const max =
    typeof config.max === "number"
      ? config.max
      : Math.max(100, Math.ceil(rawValue * 1.25) || 100);
  const color = typeof config.color === "string" ? config.color : "#f28d1a";
  const unit = typeof config.unit === "string" ? config.unit : "";

  const option = useMemo<EChartsOption>(
    () => ({
      backgroundColor: "transparent",
      series: [
        {
          type: "gauge",
          min,
          max,
          progress: {
            show: true,
            width: 12,
            itemStyle: { color },
          },
          axisLine: {
            lineStyle: {
              width: 12,
              color: [[1, "#3a3d47"]],
            },
          },
          axisTick: { show: false },
          splitLine: {
            length: 8,
            lineStyle: { width: 1.5, color: "#6a6b73" },
          },
          axisLabel: {
            distance: 16,
            color: "#9a9ba3",
            fontSize: 10,
          },
          pointer: {
            show: true,
            length: "55%",
            width: 4,
            itemStyle: { color: "#e0e0e0" },
          },
          anchor: {
            show: true,
            size: 8,
            itemStyle: { borderWidth: 2, borderColor: color },
          },
          detail: {
            valueAnimation: true,
            fontSize: 22,
            fontWeight: 700,
            color: "#e0e0e0",
            offsetCenter: [0, "65%"],
            formatter: unit ? `{value} ${unit}` : "{value}",
          },
          title: {
            offsetCenter: [0, "88%"],
            fontSize: 11,
            color: "#9a9ba3",
          },
          data: [
            {
              value: rawValue,
              name: scalar?.metric || "",
            },
          ],
        },
      ],
    }),
    [min, max, rawValue, color, unit, scalar?.metric]
  );

  if (!scalar) {
    return (
      <div className="h-full flex items-center justify-center text-sm text-panelbird-text-muted">
        No gauge data available
      </div>
    );
  }

  return <EChartWidget option={option} className="w-full h-full" />;
}
