export interface SeriesPayload {
  series: Array<Record<string, unknown>>;
  x?: string;
  y?: string;
  count?: number;
}

export interface ScalarPayload {
  value: number;
  metric?: string;
  aggregation?: string;
}

export interface TablePayload {
  columns: string[];
  rows: Array<Record<string, unknown>>;
  total?: number;
}

export interface ExtractedSeries {
  points: Array<{ x: string | number; y: number }>;
  xKey: string;
  yKey: string;
}

export function extractSeries(data: Record<string, unknown> | null | undefined): ExtractedSeries {
  if (!data || typeof data !== "object") {
    return { points: [], xKey: "x", yKey: "y" };
  }

  // Unified backend format: { series: [...], x, y }
  if (Array.isArray(data.series)) {
    const rows = data.series as Array<Record<string, unknown>>;
    if (rows.length === 0) {
      return {
        points: [],
        xKey: typeof data.x === "string" ? data.x : "x",
        yKey: typeof data.y === "string" ? data.y : "y",
      };
    }
    const keys = Object.keys(rows[0]);
    const xKey = typeof data.x === "string" && data.x in rows[0] ? data.x : keys[0] || "x";
    const yKey =
      typeof data.y === "string" && data.y in rows[0]
        ? data.y
        : keys.find((k) => k !== xKey) || "y";

    const points = rows
      .map((row) => {
        const rawX = row[xKey];
        const rawY = Number(row[yKey]);
        if (rawX === null || rawX === undefined || Number.isNaN(rawY)) return null;
        return { x: typeof rawX === "number" ? rawX : String(rawX), y: rawY };
      })
      .filter((p): p is { x: string | number; y: number } => p !== null);

    return { points, xKey, yKey };
  }

  // Fallback for rows array format
  if (Array.isArray(data.rows)) {
    const rows = data.rows as Array<Record<string, unknown>>;
    if (rows.length === 0) return { points: [], xKey: "x", yKey: "y" };
    const keys = Object.keys(rows[0]);
    const xKey = keys[0] || "x";
    const yKey = keys.find((k) => k !== xKey && !Number.isNaN(Number(rows[0][k]))) || keys[1] || "y";
    const points = rows
      .map((row) => {
        const rawX = row[xKey];
        const rawY = Number(row[yKey]);
        if (rawX === null || rawX === undefined || Number.isNaN(rawY)) return null;
        return { x: typeof rawX === "number" ? rawX : String(rawX), y: rawY };
      })
      .filter((p): p is { x: string | number; y: number } => p !== null);
    return { points, xKey, yKey };
  }

  return { points: [], xKey: "x", yKey: "y" };
}

export function extractScalar(data: Record<string, unknown> | null | undefined): ScalarPayload | null {
  if (!data || typeof data !== "object") return null;
  if (typeof data.value === "number") {
    return {
      value: data.value,
      metric: typeof data.metric === "string" ? data.metric : undefined,
      aggregation: typeof data.aggregation === "string" ? data.aggregation : undefined,
    };
  }
  if (Array.isArray(data.series) && data.series.length > 0) {
    const last = data.series[data.series.length - 1] as Record<string, unknown>;
    const yKey = typeof data.y === "string" ? data.y : Object.keys(last).find((k) => k !== data.x);
    if (yKey && typeof last[yKey] === "number") {
      return { value: last[yKey] as number, metric: yKey };
    }
  }
  return null;
}

export function extractTable(data: Record<string, unknown> | null | undefined): TablePayload {
  if (!data || typeof data !== "object") {
    return { columns: [], rows: [], total: 0 };
  }

  if (Array.isArray(data.rows)) {
    const rows = data.rows as Array<Record<string, unknown>>;
    const columns = Array.isArray(data.columns)
      ? (data.columns as string[])
      : rows.length > 0
      ? Object.keys(rows[0])
      : [];
    return {
      columns,
      rows,
      total: typeof data.total === "number" ? data.total : rows.length,
    };
  }

  if (Array.isArray(data.series)) {
    const rows = data.series as Array<Record<string, unknown>>;
    const columns = rows.length > 0 ? Object.keys(rows[0]) : [];
    return { columns, rows, total: rows.length };
  }

  if (typeof data.value !== "undefined") {
    return {
      columns: ["metric", "aggregation", "value"],
      rows: [
        {
          metric: data.metric ?? "value",
          aggregation: data.aggregation ?? "",
          value: data.value,
        },
      ],
      total: 1,
    };
  }

  return { columns: [], rows: [], total: 0 };
}
