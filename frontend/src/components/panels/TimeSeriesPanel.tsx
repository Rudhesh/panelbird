"use client";

import React, { useMemo } from "react";
import ReactECharts from "echarts-for-react";

interface TimeSeriesPanelProps {
  title?: string | null;
  series?: Array<Record<string, unknown>>;
  xKey?: string;
  yKey?: string;
  config?: {
    color?: string;
    show_area?: boolean;
    chart_type?: "line" | "area";
  };
}

export function TimeSeriesPanel({
  title,
  series = [],
  xKey,
  yKey,
  config = {},
}: TimeSeriesPanelProps) {
  const primaryColor = config.color || "#3b82f6";
  const showArea = config.show_area !== false;

  const option = useMemo(() => {
    const xName = xKey || (series.length > 0 ? Object.keys(series[0])[0] : "Time");
    const yName = yKey || (series.length > 0 ? Object.keys(series[0])[1] : "Value");

    const timestamps = series.map((s) => {
      const val = s[xName];
      if (typeof val === "string" && val.includes("T")) {
        return val.replace("T", " ").replace("Z", "");
      }
      return String(val ?? "");
    });

    const values = series.map((s) => {
      const v = Number(s[yName]);
      return isNaN(v) ? 0 : v;
    });

    return {
      backgroundColor: "transparent",
      tooltip: {
        trigger: "axis",
        axisPointer: {
          type: "cross",
          crossStyle: { color: "#64748b" },
        },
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
      xAxis: {
        type: "category",
        boundaryGap: false,
        data: timestamps,
        axisLabel: { color: "#94a3b8", rotate: timestamps.length > 8 ? 20 : 0 },
        axisLine: { lineStyle: { color: "#334155" } },
      },
      yAxis: {
        type: "value",
        splitLine: { lineStyle: { color: "#334155", type: "dashed" } },
        axisLabel: { color: "#94a3b8" },
      },
      series: [
        {
          name: yName,
          type: "line",
          smooth: true,
          data: values,
          itemStyle: { color: primaryColor },
          lineStyle: { width: 2.5, color: primaryColor },
          areaStyle: showArea
            ? {
                color: {
                  type: "linear",
                  x: 0,
                  y: 0,
                  x2: 0,
                  y2: 1,
                  colorStops: [
                    { offset: 0, color: `${primaryColor}66` }, // 40% opacity
                    { offset: 1, color: `${primaryColor}05` }, // 2% opacity
                  ],
                },
              }
            : undefined,
        },
      ],
    };
  }, [series, xKey, yKey, primaryColor, showArea]);

  return (
    <div className="flex flex-col h-full bg-panelbird-bg-secondary rounded-panel border border-panelbird-border p-3">
      <div className="text-sm font-medium text-panelbird-text-secondary truncate px-1 mb-1">
        {title || "Time-Series"}
      </div>
      <div className="flex-1 w-full min-h-[140px]">
        {series.length === 0 ? (
          <div className="flex items-center justify-center h-full text-sm text-panelbird-text-muted">
            No time-series data available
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
