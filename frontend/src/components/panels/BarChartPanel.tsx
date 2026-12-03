"use client";

import React, { useMemo } from "react";
import type { EChartsOption } from "echarts";
import { EChartWidget } from "./EChartWidget";
import { extractSeries } from "./types";

interface BarChartPanelProps {
  data: Record<string, unknown>;
  config?: Record<string, unknown>;
}

export function BarChartPanel({ data, config = {} }: BarChartPanelProps) {
  const { points, yKey } = useMemo(() => extractSeries(data), [data]);
  const color = typeof config.color === "string" ? config.color : "#8b5cf6";
  const isHorizontal = config.orientation === "horizontal";

  const option = useMemo<EChartsOption>(() => {
    const labels = points.map((p) => String(p.x));
    const values = points.map((p) => p.y);

    return {
      backgroundColor: "transparent",
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        backgroundColor: "#272930",
        borderColor: "#3a3d47",
        textStyle: { color: "#e0e0e0" },
      },
      grid: {
        top: 16,
        right: 20,
        bottom: isHorizontal ? 24 : 36,
        left: isHorizontal ? 16 : 16,
        containLabel: true,
      },
      xAxis: isHorizontal
        ? {
            type: "value",
            axisLabel: { color: "#9a9ba3", fontSize: 11 },
            splitLine: { lineStyle: { color: "rgba(58, 61, 71, 0.55)" } },
          }
        : {
            type: "category",
            data: labels,
            axisLabel: { color: "#9a9ba3", fontSize: 11, rotate: labels.length > 8 ? 30 : 0 },
            axisLine: { lineStyle: { color: "#3a3d47" } },
          },
      yAxis: isHorizontal
        ? {
            type: "category",
            data: labels,
            inverse: true,
            axisLabel: { color: "#9a9ba3", fontSize: 11 },
            axisLine: { lineStyle: { color: "#3a3d47" } },
          }
        : {
            type: "value",
            axisLabel: { color: "#9a9ba3", fontSize: 11 },
            splitLine: { lineStyle: { color: "rgba(58, 61, 71, 0.55)" } },
          },
      series: [
        {
          name: yKey || "Value",
          type: "bar",
          data: values,
          itemStyle: {
            color,
            borderRadius: isHorizontal ? [0, 4, 4, 0] : [4, 4, 0, 0],
          },
          barMaxWidth: 36,
        },
      ],
    };
  }, [points, yKey, color, isHorizontal]);

  if (points.length === 0) {
    return (
      <div className="h-full flex items-center justify-center text-sm text-panelbird-text-muted">
        No bar chart data available
      </div>
    );
  }

  return <EChartWidget option={option} className="w-full h-full" />;
}
