"use client";

import React, { useEffect, useMemo, useRef } from "react";
import uPlot from "uplot";
import "uplot/dist/uPlot.min.css";
import { extractSeries } from "./types";

interface TimeseriesChartProps {
  data: Record<string, unknown>;
  config?: Record<string, unknown>;
  isArea?: boolean;
}

function toUnixSeconds(val: string | number): number | null {
  if (typeof val === "number") {
    return val > 1e12 ? val / 1000 : val;
  }
  const ms = Date.parse(val);
  if (!Number.isNaN(ms)) {
    return ms / 1000;
  }
  const num = Number(val);
  if (!Number.isNaN(num)) {
    return num > 1e12 ? num / 1000 : num;
  }
  return null;
}

export function TimeseriesChart({ data, config = {}, isArea = false }: TimeseriesChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const plotRef = useRef<uPlot | null>(null);

  const { points, yKey } = useMemo(() => extractSeries(data), [data]);

  const parsedData = useMemo(() => {
    const pairs: Array<{ ts: number; val: number }> = [];
    for (const p of points) {
      const ts = toUnixSeconds(p.x);
      if (ts !== null) {
        pairs.push({ ts, val: p.y });
      }
    }
    pairs.sort((a, b) => a.ts - b.ts);
    return {
      xs: pairs.map((p) => p.ts),
      ys: pairs.map((p) => p.val),
    };
  }, [points]);

  const strokeColor = typeof config.color === "string" ? config.color : "#f28d1a";
  const showArea = isArea || Boolean(config.show_area);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || parsedData.xs.length === 0) return;

    const getSize = () => ({
      width: Math.max(el.clientWidth || 400, 200),
      height: Math.max((el.clientHeight || 240) - 34, 140),
    });

    const size = getSize();

    const opts: uPlot.Options = {
      width: size.width,
      height: size.height,
      padding: [12, 16, 0, 8],
      cursor: {
        drag: { x: false, y: false },
      },
      scales: {
        x: { time: true },
        y: { auto: true },
      },
      axes: [
        {
          stroke: "#9a9ba3",
          grid: { stroke: "rgba(58, 61, 71, 0.55)", width: 1 },
          ticks: { stroke: "#3a3d47", width: 1 },
          font: "11px Inter, system-ui, sans-serif",
        },
        {
          stroke: "#9a9ba3",
          grid: { stroke: "rgba(58, 61, 71, 0.55)", width: 1 },
          ticks: { stroke: "#3a3d47", width: 1 },
          font: "11px Inter, system-ui, sans-serif",
          size: 56,
        },
      ],
      series: [
        {
          label: "Time",
        },
        {
          label: yKey || "Value",
          stroke: strokeColor,
          width: 2,
          fill: showArea ? `${strokeColor}26` : undefined,
          points: {
            show: parsedData.xs.length <= 40,
            size: 5,
            stroke: strokeColor,
            fill: "#1f2128",
          },
        },
      ],
    };

    const u = new uPlot(opts, [parsedData.xs, parsedData.ys], el);
    plotRef.current = u;

    const observer = new ResizeObserver(() => {
      if (!el || !plotRef.current) return;
      const next = getSize();
      plotRef.current.setSize(next);
    });
    observer.observe(el);

    return () => {
      observer.disconnect();
      u.destroy();
      plotRef.current = null;
    };
  }, [parsedData, strokeColor, showArea, yKey]);

  if (parsedData.xs.length === 0) {
    return (
      <div className="h-full flex items-center justify-center text-sm text-panelbird-text-muted">
        No time-series data points available
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="w-full h-full min-h-[180px] text-panelbird-text overflow-hidden"
    />
  );
}
