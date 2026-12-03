"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  dashboardApi,
  panelApi,
  dataSourceApi,
  dataSourceQueryApi,
  Dashboard,
  DataSource,
  DataSourceQueryRequest,
  ColumnInfo,
  getErrorMessage,
} from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/Button";
import { PanelRenderer } from "@/components/panels/PanelRenderer";
import { TablePanel } from "@/components/panels/TablePanel";
import { TimeRangePicker, TimeRange } from "@/components/panels/TimeRangePicker";
import {
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  Save,
  X,
  Table as TableIcon,
  BarChart2,
  TrendingUp,
  AreaChart,
  Hash,
  Gauge,
  PieChart,
  Maximize,
  Minimize,
  Trash2,
} from "lucide-react";

export type PanelType =
  | "timeseries"
  | "area"
  | "bar"
  | "stat"
  | "table"
  | "gauge"
  | "pie";

interface PanelEditorProps {
  dashboardId: string;
  panelId?: string;
}

const PANEL_TYPES: Array<{
  type: PanelType;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { type: "timeseries", label: "Time Series", icon: TrendingUp },
  { type: "area", label: "Area Chart", icon: AreaChart },
  { type: "bar", label: "Bar Chart", icon: BarChart2 },
  { type: "stat", label: "Stat", icon: Hash },
  { type: "table", label: "Table", icon: TableIcon },
  { type: "gauge", label: "Gauge", icon: Gauge },
  { type: "pie", label: "Pie Chart", icon: PieChart },
];

const COLOR_SWATCHES = [
  "#f28d1a",
  "#3498db",
  "#2ecc71",
  "#8b5cf6",
  "#e74c3c",
  "#1abc9c",
];

export function PanelEditor({ dashboardId, panelId }: PanelEditorProps) {
  const router = useRouter();
  const { user, isLoading: authLoading } = useAuth();
  const isEditing = Boolean(panelId && panelId !== "new");

  // Core data state
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [dataSources, setDataSources] = useState<DataSource[]>([]);
  const [selectedDataSourceId, setSelectedDataSourceId] = useState<string | null>(null);
  const [timeRange, setTimeRange] = useState<TimeRange | null>(null);
  const [previewData, setPreviewData] = useState<Record<string, unknown>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Panel & query config state
  const [availableColumns, setAvailableColumns] = useState<ColumnInfo[]>([]);
  const [panelType, setPanelType] = useState<PanelType>("timeseries");
  const [panelTitle, setPanelTitle] = useState("New Panel");
  const [xColumn, setXColumn] = useState<string>("");
  const [yColumn, setYColumn] = useState<string>("");
  const [aggregation, setAggregation] = useState<string>("sum");
  const [limit, setLimit] = useState<number>(500);
  const [panelConfig, setPanelConfig] = useState<Record<string, unknown>>({
    color: "#f28d1a",
    show_area: false,
    orientation: "vertical",
    unit: "",
    prefix: "",
    suffix: "",
  });

  // UI state
  const [previewExpanded, setPreviewExpanded] = useState(true);
  const [dataTableExpanded, setDataTableExpanded] = useState(true);
  const [previewView, setPreviewView] = useState<"chart" | "table">("chart");

  // Track whether initial existing-panel fields should be preserved on first column fetch
  const preserveSavedQueryRef = useRef<boolean>(false);

  // Load dashboard, data sources, and existing panel (if editing)
  useEffect(() => {
    const fetchInitialData = async () => {
      if (!dashboardId || authLoading) return;

      try {
        setLoading(true);
        setError(null);

        const [dashRes, dsRes] = await Promise.all([
          dashboardApi.get(dashboardId),
          dataSourceApi.list(0, 100),
        ]);

        setDashboard(dashRes.data);
        const sources = dsRes.data.data_sources;
        setDataSources(sources);

        if (isEditing && panelId) {
          const panelRes = await panelApi.get(panelId);
          const p = panelRes.data;
          preserveSavedQueryRef.current = true;
          setPanelType((p.type as PanelType) || "timeseries");
          setPanelTitle(p.title || "Untitled Panel");
          setPanelConfig({
            color: "#f28d1a",
            show_area: false,
            orientation: "vertical",
            unit: "",
            prefix: "",
            suffix: "",
            ...(p.config || {}),
          });

          const qc = p.query_config || {};
          setXColumn(typeof qc.x === "string" ? qc.x : "");
          setYColumn(
            typeof qc.y === "string"
              ? qc.y
              : typeof qc.metric === "string"
              ? qc.metric
              : ""
          );
          setAggregation(typeof qc.aggregation === "string" ? qc.aggregation : "sum");
          setLimit(typeof qc.limit === "number" ? qc.limit : 500);

          if (p.data_source_id) {
            setSelectedDataSourceId(p.data_source_id);
          } else if (sources.length > 0) {
            setSelectedDataSourceId(sources[0].id);
          }
        } else {
          const firstPanelDsId = dashRes.data.panels?.[0]?.data_source_id;
          if (firstPanelDsId && sources.some((ds) => ds.id === firstPanelDsId)) {
            setSelectedDataSourceId(firstPanelDsId);
          } else if (sources.length > 0) {
            setSelectedDataSourceId(sources[0].id);
          }
        }
      } catch (err) {
        setError(getErrorMessage(err) || "Failed to load panel editor");
      } finally {
        setLoading(false);
      }
    };

    if (!authLoading && !user) {
      router.push("/login");
    } else if (user) {
      fetchInitialData();
    }
  }, [user, authLoading, dashboardId, panelId, isEditing, router]);

  // Fetch columns and auto-detect defaults whenever selectedDataSourceId changes
  const fetchColumnsAndDetect = useCallback(async (dsId: string) => {
    try {
      const [autoRes, testRes] = await Promise.all([
        dataSourceApi.autoDetect(dsId),
        dataSourceApi.test(dsId),
      ]);
      const detected = autoRes.data;
      const cols = testRes.data.columns || [];
      setAvailableColumns(cols);

      if (preserveSavedQueryRef.current) {
        preserveSavedQueryRef.current = false;
        return;
      }

      if (cols.length > 0) {
        const defaultX =
          detected.time_column || detected.category_columns[0] || cols[0]?.name || "";
        const defaultY =
          detected.primary_metric ||
          detected.metric_columns[0] ||
          cols.find((c) =>
            ["int", "float", "double", "number", "int64", "float64"].some((t) =>
              c.type.toLowerCase().includes(t)
            )
          )?.name ||
          cols[1]?.name ||
          "";
        setXColumn(defaultX);
        setYColumn(defaultY);
      } else {
        setXColumn("");
        setYColumn("");
      }
    } catch (err) {
      console.error("Failed to fetch columns:", err);
    }
  }, []);

  useEffect(() => {
    if (selectedDataSourceId) {
      fetchColumnsAndDetect(selectedDataSourceId);
    } else {
      setAvailableColumns([]);
      setPreviewData({});
    }
  }, [selectedDataSourceId, fetchColumnsAndDetect]);

  // Fetch live preview data whenever query configuration changes
  const fetchPreviewData = useCallback(async () => {
    if (!selectedDataSourceId) return;
    const needsX = panelType === "timeseries" || panelType === "area" || panelType === "bar" || panelType === "pie";
    if (needsX && !xColumn && availableColumns.length > 0) return;

    try {
      setPreviewLoading(true);
      setPreviewError(null);

      const useX = needsX ? xColumn || undefined : undefined;
      const request: DataSourceQueryRequest = {
        x_column: useX,
        y_columns: yColumn ? [yColumn] : [],
        aggregation,
        limit,
        time_range: timeRange || undefined,
        panel_type: panelType,
        is_timeseries: panelType === "timeseries" || panelType === "area",
      };

      const response = await dataSourceQueryApi.query(selectedDataSourceId, request);
      if (response.data.success && response.data.data) {
        setPreviewData(response.data.data);
      } else {
        setPreviewData({});
      }
    } catch (err) {
      setPreviewError(getErrorMessage(err));
      setPreviewData({});
    } finally {
      setPreviewLoading(false);
    }
  }, [
    selectedDataSourceId,
    panelType,
    xColumn,
    yColumn,
    aggregation,
    limit,
    timeRange,
    availableColumns.length,
  ]);

  useEffect(() => {
    if (selectedDataSourceId) {
      fetchPreviewData();
    }
  }, [selectedDataSourceId, fetchPreviewData]);

  // Save (create or update) panel
  const handleSave = async () => {
    if (!selectedDataSourceId || !dashboard) return;

    try {
      setSaving(true);
      setError(null);

      const isScalar = panelType === "stat" || panelType === "gauge";
      const isTable = panelType === "table";

      const queryConfig: Record<string, unknown> = {
        aggregation,
        limit,
        is_timeseries: panelType === "timeseries" || panelType === "area",
      };

      if (!isScalar && !isTable && xColumn) {
        queryConfig.x = xColumn;
      }
      if (!isTable && yColumn) {
        queryConfig.y = yColumn;
        if (isScalar) {
          queryConfig.metric = yColumn;
        }
      }

      if (isEditing && panelId) {
        await panelApi.update(panelId, {
          type: panelType,
          title: panelTitle.trim() || "Untitled Panel",
          data_source_id: selectedDataSourceId,
          query_config: queryConfig,
          config: panelConfig,
        });
      } else {
        const nextY = (dashboard.panels || []).reduce(
          (maxY, p) => Math.max(maxY, (p.grid_pos?.y ?? 0) + (p.grid_pos?.h ?? 4)),
          0
        );
        await dashboardApi.addPanel(dashboardId, {
          type: panelType,
          title: panelTitle.trim() || "Untitled Panel",
          grid_pos: {
            x: 0,
            y: nextY,
            w: isScalar ? 4 : 6,
            h: isScalar ? 3 : 5,
            minW: 2,
            minH: 2,
          },
          data_source_id: selectedDataSourceId,
          query_config: queryConfig,
          config: panelConfig,
        });
      }

      router.push(`/dashboard/${dashboardId}`);
      router.refresh();
    } catch (err) {
      setError(getErrorMessage(err) || "Failed to save panel");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!isEditing || !panelId) return;
    if (!confirm(`Delete panel "${panelTitle}"?`)) return;
    try {
      await panelApi.delete(panelId);
      router.push(`/dashboard/${dashboardId}`);
      router.refresh();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  if (loading || authLoading) {
    return (
      <div className="min-h-screen bg-panelbird-bg flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-panelbird-accent border-t-transparent rounded-full animate-spin" />
          <span className="text-sm text-panelbird-text-secondary">Loading panel editor...</span>
        </div>
      </div>
    );
  }

  if (error && !dashboard) {
    return (
      <div className="min-h-screen bg-panelbird-bg flex items-center justify-center p-4">
        <div className="text-center max-w-md">
          <h2 className="text-xl font-bold text-panelbird-text mb-2">Error Loading Editor</h2>
          <p className="text-sm text-panelbird-text-secondary mb-6">{error}</p>
          <Link href={`/dashboard/${dashboardId}`}>
            <Button variant="secondary" className="gap-2">
              <ChevronLeft className="w-4 h-4" />
              Back to Dashboard
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  const showXSelector =
    panelType === "timeseries" ||
    panelType === "area" ||
    panelType === "bar" ||
    panelType === "pie";
  const showYSelector = panelType !== "table";

  return (
    <div className="min-h-screen bg-panelbird-bg flex flex-col">
      {/* Top Bar */}
      <header className="border-b border-panelbird-border bg-panelbird-bg-secondary/90 backdrop-blur sticky top-0 z-40">
        <div className="max-w-full mx-auto px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-shrink-0">
            <Link
              href={`/dashboard/${dashboardId}`}
              className="text-panelbird-text-secondary hover:text-panelbird-text p-1.5 rounded-lg hover:bg-panelbird-bg-tertiary transition-colors"
              title="Back to Dashboard"
            >
              <ChevronLeft className="w-5 h-5" />
            </Link>
            <div>
              <h1 className="text-base font-bold text-panelbird-text tracking-tight">
                {isEditing ? `Edit Panel: ${panelTitle || "Untitled"}` : "New Panel"}
              </h1>
              {dashboard && (
                <p className="text-xs text-panelbird-text-muted">{dashboard.name}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <select
                value={selectedDataSourceId || ""}
                onChange={(e) => {
                  preserveSavedQueryRef.current = false;
                  setSelectedDataSourceId(e.target.value || null);
                }}
                className="input py-1.5 w-60 pr-9 appearance-none bg-panelbird-bg text-sm"
                disabled={dataSources.length === 0}
              >
                <option value="">Select data source</option>
                {dataSources.map((ds) => (
                  <option key={ds.id} value={ds.id}>
                    {ds.name} ({ds.type})
                  </option>
                ))}
              </select>
              <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-panelbird-text-muted pointer-events-none" />
            </div>

            <TimeRangePicker value={timeRange} onChange={setTimeRange} />
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            {isEditing && (
              <Button variant="danger" size="sm" onClick={handleDelete}>
                <Trash2 className="w-4 h-4" />
                Delete
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => router.push(`/dashboard/${dashboardId}`)}
            >
              <X className="w-4 h-4" />
              Discard
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleSave}
              loading={saving}
              disabled={!selectedDataSourceId}
            >
              <Save className="w-4 h-4" />
              {isEditing ? "Update Panel" : "Save Panel"}
            </Button>
          </div>
        </div>
      </header>

      {error && (
        <div className="mx-4 mt-3 p-3 bg-panelbird-danger/10 border border-panelbird-danger/20 rounded-lg text-panelbird-danger text-sm flex items-center justify-between">
          <span>{error}</span>
          <Button variant="ghost" size="sm" onClick={() => setError(null)}>
            Dismiss
          </Button>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        {/* Left: Live Visualization Preview + Data Table */}
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          <section
            className={`flex flex-col border-b border-panelbird-border bg-panelbird-bg-secondary/40 transition-all ${
              previewExpanded ? "flex-1 min-h-[320px]" : "h-56"
            }`}
          >
            <div className="flex items-center justify-between px-4 py-2 border-b border-panelbird-border bg-panelbird-bg-secondary">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-panelbird-text">
                  {panelTitle || "Preview"}
                </h2>
                <span className="badge badge-neutral text-[11px] uppercase">{panelType}</span>
              </div>

              <div className="flex items-center gap-1.5">
                <div className="flex bg-panelbird-bg-tertiary rounded-lg p-0.5" role="group">
                  <button
                    type="button"
                    onClick={() => setPreviewView("chart")}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                      previewView === "chart"
                        ? "bg-panelbird-accent text-white"
                        : "text-panelbird-text-secondary hover:text-panelbird-text"
                    }`}
                  >
                    <BarChart2 className="w-3.5 h-3.5 inline-block mr-1" />
                    Chart
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewView("table")}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                      previewView === "table"
                        ? "bg-panelbird-accent text-white"
                        : "text-panelbird-text-secondary hover:text-panelbird-text"
                    }`}
                  >
                    <TableIcon className="w-3.5 h-3.5 inline-block mr-1" />
                    Table
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setPreviewExpanded((v) => !v)}
                  className="p-1.5 text-panelbird-text-secondary hover:text-panelbird-text hover:bg-panelbird-bg-tertiary rounded-lg"
                  title={previewExpanded ? "Collapse preview" : "Expand preview"}
                >
                  {previewExpanded ? (
                    <Minimize className="w-4 h-4" />
                  ) : (
                    <Maximize className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 p-4">
              {previewView === "chart" ? (
                <PanelRenderer
                  panelType={panelType}
                  data={previewData}
                  config={panelConfig}
                  loading={previewLoading}
                  error={previewError}
                />
              ) : (
                <TablePanel data={previewData} />
              )}
            </div>
          </section>

          {/* Bottom Data Inspector */}
          <section
            className={`flex flex-col border-b border-panelbird-border bg-panelbird-bg-secondary/40 transition-all ${
              dataTableExpanded ? "h-72" : "h-auto"
            }`}
          >
            <div className="flex items-center justify-between px-4 py-2 border-b border-panelbird-border bg-panelbird-bg-secondary">
              <h2 className="text-sm font-medium text-panelbird-text">Query Data</h2>
              <button
                type="button"
                onClick={() => setDataTableExpanded((v) => !v)}
                className="p-1.5 text-panelbird-text-secondary hover:text-panelbird-text hover:bg-panelbird-bg-tertiary rounded-lg"
                title={dataTableExpanded ? "Collapse data table" : "Expand data table"}
              >
                {dataTableExpanded ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>
            </div>
            {dataTableExpanded && (
              <div className="flex-1 min-h-0">
                <TablePanel data={previewData} />
              </div>
            )}
          </section>
        </div>

        {/* Right Sidebar: Visualization & Query Config */}
        <aside className="w-full lg:w-80 flex-shrink-0 border-t lg:border-t-0 lg:border-l border-panelbird-border bg-panelbird-bg-secondary/60 overflow-y-auto p-4 space-y-5">
          {/* Panel Title */}
          <div>
            <label className="label text-xs">Panel Title</label>
            <input
              type="text"
              value={panelTitle}
              onChange={(e) => setPanelTitle(e.target.value)}
              className="input text-sm"
              placeholder="Enter panel title"
            />
          </div>

          <div className="divider" />

          {/* Visualization Type */}
          <div>
            <label className="label text-xs">Visualization</label>
            <div className="grid grid-cols-2 gap-2">
              {PANEL_TYPES.map(({ type, label, icon: Icon }) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setPanelType(type)}
                  className={`p-2.5 rounded-lg border text-left transition-all flex items-center gap-2 ${
                    panelType === type
                      ? "border-panelbird-accent bg-panelbird-accent-bg text-panelbird-text"
                      : "border-panelbird-border bg-panelbird-bg hover:border-panelbird-border-hover text-panelbird-text-secondary"
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 flex-shrink-0 ${
                      panelType === type
                        ? "text-panelbird-accent"
                        : "text-panelbird-text-muted"
                    }`}
                  />
                  <span className="text-xs font-medium truncate">{label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="divider" />

          {/* Query Builder */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold text-panelbird-text uppercase tracking-wider">
              Query
            </h3>

            {showXSelector && (
              <div>
                <label className="label text-xs">
                  {panelType === "timeseries" || panelType === "area"
                    ? "X Column (Time)"
                    : "X Column (Category)"}
                </label>
                <select
                  value={xColumn}
                  onChange={(e) => setXColumn(e.target.value)}
                  className="input text-sm"
                  disabled={availableColumns.length === 0}
                >
                  <option value="">Select X column</option>
                  {availableColumns.map((col) => (
                    <option key={col.name} value={col.name}>
                      {col.name} ({col.type})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {showYSelector && (
              <div>
                <label className="label text-xs">Y Column (Metric)</label>
                <select
                  value={yColumn}
                  onChange={(e) => setYColumn(e.target.value)}
                  className="input text-sm"
                  disabled={availableColumns.length === 0}
                >
                  <option value="">Row count (no metric)</option>
                  {availableColumns.map((col) => (
                    <option key={col.name} value={col.name}>
                      {col.name} ({col.type})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {showYSelector && (
              <div>
                <label className="label text-xs">Aggregation</label>
                <select
                  value={aggregation}
                  onChange={(e) => setAggregation(e.target.value)}
                  className="input text-sm"
                >
                  <option value="sum">Sum</option>
                  <option value="avg">Average</option>
                  <option value="min">Minimum</option>
                  <option value="max">Maximum</option>
                  <option value="count">Count</option>
                  <option value="last">Last</option>
                </select>
              </div>
            )}

            <div>
              <label className="label text-xs">Row Limit</label>
              <input
                type="number"
                min={1}
                max={10000}
                value={limit}
                onChange={(e) => setLimit(Math.max(1, Number(e.target.value) || 100))}
                className="input text-sm"
              />
            </div>
          </div>

          <div className="divider" />

          {/* Visual Options */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold text-panelbird-text uppercase tracking-wider">
              Visual Options
            </h3>

            {panelType !== "table" && panelType !== "pie" && (
              <div>
                <label className="label text-xs">Color</label>
                <div className="flex items-center gap-2">
                  {COLOR_SWATCHES.map((swatch) => (
                    <button
                      key={swatch}
                      type="button"
                      onClick={() =>
                        setPanelConfig((prev) => ({ ...prev, color: swatch }))
                      }
                      className={`w-6 h-6 rounded-full border-2 transition-transform ${
                        panelConfig.color === swatch
                          ? "border-white scale-110"
                          : "border-transparent"
                      }`}
                      style={{ backgroundColor: swatch }}
                      title={swatch}
                    />
                  ))}
                </div>
              </div>
            )}

            {panelType === "timeseries" && (
              <label className="flex items-center gap-2 text-xs text-panelbird-text cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(panelConfig.show_area)}
                  onChange={(e) =>
                    setPanelConfig((prev) => ({ ...prev, show_area: e.target.checked }))
                  }
                  className="rounded border-panelbird-border"
                />
                Fill area under line
              </label>
            )}

            {panelType === "bar" && (
              <div>
                <label className="label text-xs">Orientation</label>
                <select
                  value={String(panelConfig.orientation || "vertical")}
                  onChange={(e) =>
                    setPanelConfig((prev) => ({
                      ...prev,
                      orientation: e.target.value,
                    }))
                  }
                  className="input text-sm"
                >
                  <option value="vertical">Vertical</option>
                  <option value="horizontal">Horizontal</option>
                </select>
              </div>
            )}

            {(panelType === "stat" || panelType === "gauge") && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="label text-xs">Prefix</label>
                    <input
                      type="text"
                      value={String(panelConfig.prefix || "")}
                      onChange={(e) =>
                        setPanelConfig((prev) => ({ ...prev, prefix: e.target.value }))
                      }
                      className="input text-sm"
                      placeholder="$"
                    />
                  </div>
                  <div>
                    <label className="label text-xs">Unit / Suffix</label>
                    <input
                      type="text"
                      value={String(panelConfig.unit || panelConfig.suffix || "")}
                      onChange={(e) =>
                        setPanelConfig((prev) => ({
                          ...prev,
                          unit: e.target.value,
                          suffix: e.target.value,
                        }))
                      }
                      className="input text-sm"
                      placeholder="%"
                    />
                  </div>
                </div>

                {panelType === "gauge" && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="label text-xs">Min</label>
                      <input
                        type="number"
                        value={panelConfig.min !== undefined ? Number(panelConfig.min) : 0}
                        onChange={(e) =>
                          setPanelConfig((prev) => ({
                            ...prev,
                            min: Number(e.target.value) || 0,
                          }))
                        }
                        className="input text-sm"
                      />
                    </div>
                    <div>
                      <label className="label text-xs">Max (optional)</label>
                      <input
                        type="number"
                        value={panelConfig.max !== undefined ? Number(panelConfig.max) : ""}
                        onChange={(e) =>
                          setPanelConfig((prev) => ({
                            ...prev,
                            max: e.target.value === "" ? undefined : Number(e.target.value),
                          }))
                        }
                        className="input text-sm"
                        placeholder="Auto"
                      />
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </aside>
      </main>
    </div>
  );
}
