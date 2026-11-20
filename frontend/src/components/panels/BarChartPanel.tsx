"use client";

import React, { useMemo } from "react";
import ReactECharts from "echarts-for-react";

interface BarChartPanelProps {
  title?: string | null;
  series?: Array<Record<string, unknown>>;
  xKey?: string;
  yKey?: string;
  config?: {
    color?: string;
    orientation?: "vertical" | "horizontal";
  };
}

export function BarChartPanel({
  title,
  series = [],
  xKey,
  yKey,
  config = {},
}: BarChartPanelProps) {
  const isHorizontal = config.orientation === "horizontal";
  const primaryColor = config.color || "#8b5cf6";

  const option = useMemo(() => {
    const xName = xKey || (series.length > 0 ? Object.keys(series[0])[0] : "Category");
    const yName = yKey || (series.length > 0 ? Object.keys(series[0])[1] : "Value");

    const categories = series.map((s) => String(s[xName] ?? ""));
    const values = series.map((s) => {
      const v = Number(s[yName]);
      return isNaN(v) ? 0 : v;
    });

    return {
      backgroundColor: "transparent",
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        backgroundColor: "#1e293b",
        borderColor: "#334155",
        textStyle: { color: "#f8fafc" },
      },
      grid: {
        top: 25,
        left: 45,
        right: 20,
        bottom: 30,
        containLabel: true,
      },
      xAxis: isHorizontal
        ? {
            type: "value",
            splitLine: { lineStyle: { color: "#334155", type: "dashed" } },
            axisLabel: { color: "#94a3b8" },
          }
        : {
            type: "category",
            data: categories,
            axisLabel: { color: "#94a3b8", interval: 0, rotate: categories.length > 5 ? 30 : 0 },
            axisLine: { lineStyle: { color: "#334155" } },
          },
      yAxis: isHorizontal
        ? {
            type: "category",
            data: categories,
            axisLabel: { color: "#94a3b8" },
            axisLine: { lineStyle: { color: "#334155" } },
          }
        : {
            type: "value",
            splitLine: { lineStyle: { color: "#334155", type: "dashed" } },
            axisLabel: { color: "#94a3b8" },
          },
      series: [
        {
          name: yName,
          type: "bar",
          data: values,
          itemStyle: {
            color: primaryColor,
            borderRadius: [4, 4, 0, 0],
          },
        },
      ],
    };
  }, [series, xKey, yKey, isHorizontal, primaryColor]);

  return (
    <div className="flex flex-col h-full bg-panelbird-bg-secondary rounded-panel border border-panelbird-border p-3">
      <div className="text-sm font-medium text-panelbird-text-secondary truncate px-1 mb-1">
        {title || "Bar Chart"}
      </div>
      <div className="flex-1 w-full min-h-[140px]">
        {series.length === 0 ? (
          <div className="flex items-center justify-center h-full text-sm text-panelbird-text-muted">
            No chart data available
          </div>
        ) : (
          <ReactECharts
            option={option}
            style={{ height: "100%", width: "100%" }}
            opts={{ renderer: "canvas" }}
          />
        )}
      </div>
    </div>
  );
}
