"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { dashboardApi, panelApi, dataSourceApi, dataSourceQueryApi, Dashboard, Panel, DataSource, PanelDataResponse, GridPos, DataSourceQueryRequest, ColumnInfo, AutoDetectResponse } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader, CardContent } from "@/components/ui/Card";
import { ChevronLeft, ChevronRight, ChevronDown, ChevronUp, Calendar, Save, X, Table, BarChart2, Maximize, Minimize, Trash2 } from "lucide-react";

type PanelType = "timeseries" | "bar" | "stat" | "table" | "gauge" | "pie";

export default function PanelEditorPage() {
  const params = useParams();
  const router = useRouter();
  const { user, isLoading: authLoading } = useAuth();
  const dashboardId = params?.id as string;

  // State
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [dataSources, setDataSources] = useState<DataSource[]>([]);
  const [selectedDataSourceId, setSelectedDataSourceId] = useState<string | null>(null);
  const [timeRange, setTimeRange] = useState<{ start: number; end: number } | null>(null);
  const [previewData, setPreviewData] = useState<Record<string, unknown>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Column detection state
  const [availableColumns, setAvailableColumns] = useState<ColumnInfo[]>([]);
  const [xColumn, setXColumn] = useState<string>("");
  const [yColumn, setYColumn] = useState<string>("");
  const [aggregation, setAggregation] = useState<string>("avg");

  // UI State
  const [previewExpanded, setPreviewExpanded] = useState(true);
  const [dataTableExpanded, setDataTableExpanded] = useState(true);
  const [previewView, setPreviewView] = useState<"chart" | "table">("chart");
  const [panelType, setPanelType] = useState<PanelType>("timeseries");
  const [panelTitle, setPanelTitle] = useState("New Panel");

  // Fetch dashboard and data sources on mount
  useEffect(() => {
    const fetchInitialData = async () => {
      if (!dashboardId || authLoading) return;

      try {
        setLoading(true);

        // Fetch dashboard
        const dashRes = await dashboardApi.get(dashboardId);
        setDashboard(dashRes.data);

        // Fetch data sources
        const dsRes = await dataSourceApi.list(0, 100);
        setDataSources(dsRes.data.data_sources);

        // Auto-select the dashboard's data source if available
        if (dashRes.data.panels && dashRes.data.panels.length > 0) {
          const firstPanelDsId = dashRes.data.panels[0].data_source_id;
          if (firstPanelDsId && dsRes.data.data_sources.some(ds => ds.id === firstPanelDsId)) {
            setSelectedDataSourceId(firstPanelDsId);
          } else if (dsRes.data.data_sources.length > 0) {
            setSelectedDataSourceId(dsRes.data.data_sources[0].id);
          }
        } else if (dsRes.data.data_sources.length > 0) {
          setSelectedDataSourceId(dsRes.data.data_sources[0].id);
        }
      } catch (err) {
        setError("Failed to load dashboard");
      } finally {
        setLoading(false);
      }
    };

    if (!authLoading && !user) {
      router.push("/login");
    } else if (user) {
      fetchInitialData();
    }
  }, [user, authLoading, dashboardId, router]);

  // Fetch columns and auto-detect X/Y when data source changes
  const fetchColumnsAndDetect = useCallback(async (dsId: string) => {
    try {
      const response = await dataSourceApi.autoDetect(dsId);
      const data = response.data;

      // Extract columns from test endpoint
      const testRes = await dataSourceApi.test(dsId);
      if (testRes.data.columns) {
        setAvailableColumns(testRes.data.columns);

        // Auto-detect X column (prefer time/date column)
        const timeCol = data.time_column;
        const xCol = timeCol || data.category_columns[0] || testRes.data.columns[0]?.name || "";
        setXColumn(xCol);

        // Auto-detect Y column (prefer first numeric/metric column)
        const yCol = data.primary_metric || data.metric_columns[0] || testRes.data.columns.find(c =>
          ['int', 'float', 'double', 'number', 'int64', 'float64'].some(t => c.type.toLowerCase().includes(t))
        )?.name || testRes.data.columns[1]?.name || "";
        setYColumn(yCol);
      }
    } catch (err) {
      console.error("Failed to fetch columns:", err);
    }
  }, []);

  // Fetch preview data when data source, columns, or time range changes
  const fetchPreviewData = useCallback(async () => {
    if (!selectedDataSourceId || !xColumn) return;

    try {
      setPreviewLoading(true);

      const request: DataSourceQueryRequest = {
        x_column: xColumn,
        y_columns: yColumn ? [yColumn] : [],
        aggregation: aggregation,
        limit: 100,
        time_range: timeRange || undefined,
      };

      const response = await dataSourceQueryApi.query(selectedDataSourceId, request);

      if (response.data.success && response.data.data) {
        setPreviewData(response.data.data);
      } else {
        setPreviewData({});
      }
    } catch (err) {
      console.error("Failed to fetch preview data:", err);
      setPreviewData({});
    } finally {
      setPreviewLoading(false);
    }
  }, [selectedDataSourceId, xColumn, yColumn, aggregation, timeRange]);

  useEffect(() => {
    if (selectedDataSourceId) {
      fetchColumnsAndDetect(selectedDataSourceId);
    }
  }, [fetchColumnsAndDetect]);

  useEffect(() => {
    if (selectedDataSourceId && xColumn) {
      fetchPreviewData();
    }
  }, [fetchPreviewData]);

  // Handle save panel
  const handleSave = async () => {
    if (!selectedDataSourceId || !dashboard) return;

    try {
      setSaving(true);

      const newPanel = await dashboardApi.addPanel(dashboardId, {
        type: panelType,
        title: panelTitle,
        grid_pos: { x: 0, y: 0, w: 6, h: 4 },
        data_source_id: selectedDataSourceId,
        query_config: {
          x: xColumn,
          y: yColumn,
          aggregation: aggregation,
          limit: 1000,
          is_timeseries: panelType === "timeseries",
        },
        config: {},
      });

      // Navigate to dashboard detail page
      router.push(`/dashboard/${dashboardId}`);
      router.refresh();
    } catch (err) {
      setError("Failed to save panel");
    } finally {
      setSaving(false);
    }
  };

  // Handle discard
  const handleDiscard = () => {
    router.push(`/dashboard/${dashboardId}`);
  };

  // Format time range for display
  const formatTimeRange = (range: { start: number; end: number } | null) => {
    if (!range) return "Last 24 hours";
    return `${new Date(range.start).toLocaleString()} - ${new Date(range.end).toLocaleString()}`;
  };

  if (loading || authLoading) {
    return (
      <div className="min-h-screen bg-panelbird-bg flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-panelbird-accent border-t-transparent rounded-full animate-spin" />
          <span className="text-sm text-panelbird-text-secondary">Loading editor...</span>
        </div>
      </div>
    );
  }

  if (error || !dashboard) {
    return (
      <div className="min-h-screen bg-panelbird-bg flex items-center justify-center p-4">
        <div className="text-center max-w-md">
          <div className="w-12 h-12 text-panelbird-danger mx-auto mb-3" />
          <h2 className="text-xl font-bold text-panelbird-text mb-2">Error Loading Editor</h2>
          <p className="text-sm text-panelbird-text-secondary mb-6">{error || "Dashboard not found"}</p>
          <Link href="/datasources">
            <Button variant="secondary" className="gap-2">
              <ChevronLeft className="w-4 h-4" />
              Back to Data Sources
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-panelbird-bg flex flex-col">
      {/* Top Bar */}
      <header className="border-b border-panelbird-border bg-panelbird-bg-secondary/80 backdrop-blur sticky top-0 z-40">
        <div className="max-w-full mx-auto px-4 py-3 flex items-center justify-between gap-4">
          {/* Left: Back + Title */}
          <div className="flex items-center gap-4 flex-shrink-0">
            <Link
              href={`/dashboard/${dashboardId}`}
              className="text-panelbird-text-secondary hover:text-panelbird-text p-1.5 rounded-lg hover:bg-panelbird-bg-tertiary transition-colors"
              title="Back to Dashboard"
            >
              <ChevronLeft className="w-5 h-5" />
            </Link>
            <h1 className="text-lg font-bold text-panelbird-text tracking-tight">New panel</h1>
          </div>

          {/* Center: Data Source Dropdown + Time Range */}
          <div className="flex items-center gap-3 flex-1 max-w-3xl mx-auto">
            {/* Data Source Dropdown */}
            <div className="relative">
              <select
                value={selectedDataSourceId || ""}
                onChange={(e) => setSelectedDataSourceId(e.target.value || null)}
                className="input w-64 min-w-[200px] pr-10 appearance-none bg-panelbird-bg border-panelbird-border"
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

            {/* Time Range Picker */}
            <div className="relative">
              <Button
                variant="ghost"
                size="sm"
                className="gap-2 min-w-[200px] justify-start text-left"
              >
                <Calendar className="w-4 h-4" />
                <span>{formatTimeRange(timeRange)}</span>
                <ChevronDown className="w-4 h-4 ml-auto" />
              </Button>
              {/* Time range dropdown would go here - placeholder for now */}
            </div>
          </div>

          {/* Right: Discard + Save */}
          <div className="flex items-center gap-2 flex-shrink-0">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleDiscard}
              className="gap-2"
            >
              <X className="w-4 h-4" />
              Discard
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleSave}
              loading={saving}
              className="gap-2"
              disabled={!selectedDataSourceId}
            >
              <Save className="w-4 h-4" />
              Save
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content - Three Column Layout */}
      <main className="flex-1 flex overflow-hidden">
        {/* Left Column - Preview + Data Table */}
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          {/* Preview Section */}
          <section className={`flex-shrink-0 transition-all duration-300 ${previewExpanded ? "flex-1" : "h-auto"}`}>
            <div className="h-full flex flex-col border-b border-panelbird-border bg-panelbird-bg-secondary/50">
              {/* Preview Header */}
              <div className="flex items-center justify-between px-4 py-2.5 border-b border-panelbird-border bg-panelbird-bg-secondary">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-medium text-panelbird-text">Preview</h2>
                  <span className="badge badge-neutral text-xs">{panelType}</span>
                </div>
                <div className="flex items-center gap-1">
                  {/* Chart/Table Toggle */}
                  <div className="flex bg-panelbird-bg-tertiary rounded-lg p-0.5" role="group">
                    <button
                      onClick={() => setPreviewView("chart")}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                        previewView === "chart"
                          ? "bg-panelbird-accent text-white"
                          : "text-panelbird-text-secondary hover:text-panelbird-text"
                      }`}
                      aria-pressed={previewView === "chart"}
                    >
                      <BarChart2 className="w-4 h-4 inline-block align-middle mr-1" />
                      Chart
                    </button>
                    <button
                      onClick={() => setPreviewView("table")}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                        previewView === "table"
                          ? "bg-panelbird-accent text-white"
                          : "text-panelbird-text-secondary hover:text-panelbird-text"
                      }`}
                      aria-pressed={previewView === "table"}
                    >
                      <Table className="w-4 h-4 inline-block align-middle mr-1" />
                      Table
                    </button>
                  </div>
                  {/* Expand/Collapse */}
                  <button
                    onClick={() => setPreviewExpanded(!previewExpanded)}
                    className="p-1.5 text-panelbird-text-secondary hover:text-panelbird-text hover:bg-panelbird-bg-tertiary rounded-lg transition-colors"
                    aria-label={previewExpanded ? "Collapse preview" : "Expand preview"}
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

              {/* Preview Content */}
              <div className={`flex-1 overflow-hidden transition-all duration-300 ${previewExpanded ? "flex-1 min-h-0" : "h-32"}`}>
                {previewView === "chart" ? (
                  <PreviewChart
                    data={previewData}
                    loading={previewLoading}
                    panelType={panelType}
                    className="w-full h-full"
                  />
                ) : (
                  <PreviewTable
                    data={previewData}
                    loading={previewLoading}
                    className="w-full h-full"
                  />
                )}
              </div>
            </div>
          </section>

          {/* Data Table Section */}
          <section className={`flex-shrink-0 transition-all duration-300 ${dataTableExpanded ? "h-96" : "h-auto"}`}>
            <div className="h-full flex flex-col border-b border-panelbird-border bg-panelbird-bg-secondary/50">
              {/* Data Table Header */}
              <div className="flex items-center justify-between px-4 py-2.5 border-b border-panelbird-border bg-panelbird-bg-secondary">
                <h2 className="text-sm font-medium text-panelbird-text">Data</h2>
                <button
                  onClick={() => setDataTableExpanded(!dataTableExpanded)}
                  className="p-1.5 text-panelbird-text-secondary hover:text-panelbird-text hover:bg-panelbird-bg-tertiary rounded-lg transition-colors"
                  aria-label={dataTableExpanded ? "Collapse data table" : "Expand data table"}
                  title={dataTableExpanded ? "Collapse data table" : "Expand data table"}
                >
                  {dataTableExpanded ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </button>
              </div>

              {/* Data Table Content */}
              <div className={`overflow-hidden transition-all duration-300 ${dataTableExpanded ? "flex-1 min-h-0" : "h-0"}`}>
                <DataTable data={previewData} className="w-full h-full" />
              </div>
            </div>
          </section>
        </div>

        {/* Right Column - Visualization Toolbox (300px fixed) */}
        <aside className="w-80 flex-shrink-0 border-l border-panelbird-border bg-panelbird-bg-secondary/50 overflow-y-auto">
          <div className="h-full p-4">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-panelbird-text">Visualization</h2>
            </div>

            {/* Panel Type Selector */}
            <div className="space-y-3">
              <label className="label">Panel Type</label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { type: "timeseries", label: "Time Series", icon: BarChart2 },
                  { type: "bar", label: "Bar Chart", icon: BarChart2 },
                  { type: "stat", label: "Stat", icon: BarChart2 },
                  { type: "table", label: "Table", icon: Table },
                  { type: "gauge", label: "Gauge", icon: BarChart2 },
                  { type: "pie", label: "Pie Chart", icon: BarChart2 },
                ].map(({ type, label, icon: Icon }) => (
                  <button
                    key={type}
                    onClick={() => setPanelType(type as PanelType)}
                    className={`p-3 rounded-lg border-2 transition-all text-left ${
                      panelType === type
                        ? "border-panelbird-accent bg-panelbird-accent-bg"
                        : "border-panelbird-border bg-panelbird-bg hover:border-panelbird-border-hover hover:bg-panelbird-bg-tertiary"
                    }`}
                  >
                    <Icon className={`w-5 h-5 mb-1 ${panelType === type ? "text-panelbird-accent" : "text-panelbird-text-muted"}`} />
                    <div className="text-sm font-medium text-panelbird-text">{label}</div>
                    <div className="text-xs text-panelbird-text-muted">Coming soon</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="divider my-4" />

            {/* Panel Title Input */}
            <div className="space-y-2">
              <label className="label">Panel Title</label>
              <input
                type="text"
                value={panelTitle}
                onChange={(e) => setPanelTitle(e.target.value)}
                className="input"
                placeholder="Enter panel title"
              />
            </div>

            <div className="divider my-4" />

            {/* Query Config */}
            <div className="space-y-2">
              <label className="label">Query</label>

              {/* X Column Dropdown */}
              <div className="space-y-1">
                <label className="label text-xs">X Column (Time/Category)</label>
                <select
                  value={xColumn}
                  onChange={(e) => setXColumn(e.target.value)}
                  className="input"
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

              {/* Y Column Dropdown */}
              <div className="space-y-1">
                <label className="label text-xs">Y Column (Value)</label>
                <select
                  value={yColumn}
                  onChange={(e) => setYColumn(e.target.value)}
                  className="input"
                  disabled={availableColumns.length === 0}
                >
                  <option value="">Select Y column</option>
                  {availableColumns.map((col) => (
                    <option key={col.name} value={col.name}>
                      {col.name} ({col.type})
                    </option>
                  ))}
                </select>
              </div>

              {/* Aggregation Dropdown */}
              <div className="space-y-1">
                <label className="label text-xs">Aggregation</label>
                <select
                  value={aggregation}
                  onChange={(e) => setAggregation(e.target.value)}
                  className="input"
                >
                  <option value="avg">Average</option>
                  <option value="sum">Sum</option>
                  <option value="min">Minimum</option>
                  <option value="max">Maximum</option>
                  <option value="count">Count</option>
                  <option value="last">Last</option>
                </select>
              </div>
            </div>

            <div className="divider my-4" />

            {/* Visual Options - Placeholder for Stage 2+ */}
            <div className="space-y-2">
              <label className="label">Visual Options</label>
              <div className="bg-panelbird-bg border border-panelbird-border rounded-lg p-3 text-sm text-panelbird-text-secondary">
                Visual options coming in Stage 3
              </div>
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}

// Preview Chart Component
function PreviewChart({
  data,
  loading,
  panelType,
  className
}: {
  data: Record<string, unknown>;
  loading: boolean;
  panelType: PanelType;
  className?: string;
}) {
  if (loading) {
    return (
      <div className={`${className} flex items-center justify-center`}>
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-panelbird-accent border-t-transparent rounded-full animate-spin" />
          <span className="text-sm text-panelbird-text-secondary">Loading preview...</span>
        </div>
      </div>
    );
  }

  if (!data || Object.keys(data).length === 0) {
    return (
      <div className={`${className} flex items-center justify-center bg-panelbird-bg-secondary/50 border border-panelbird-border rounded-lg`}>
        <div className="text-center text-panelbird-text-muted">
          <BarChart2 className="w-12 h-12 mx-auto mb-2 opacity-50" />
          <p>No data to preview</p>
          <p className="text-xs mt-1">Select a data source to see preview</p>
        </div>
      </div>
    );
  }

  // For now, show a placeholder chart area
  // Stage 2 will implement real charts with uPlot/ECharts
  return (
    <div className={`${className} bg-panelbird-bg border border-panelbird-border rounded-lg relative overflow-hidden`}>
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="text-center text-panelbird-text-muted p-4">
          <BarChart2 className="w-16 h-16 mx-auto mb-3 opacity-30" />
          <p className="font-medium">Chart Preview ({panelType})</p>
          <p className="text-sm mt-1">Stage 2: Real chart implementation with uPlot/ECharts</p>
          <div className="mt-4 p-3 bg-panelbird-bg-secondary rounded-lg text-xs text-left max-w-xs mx-auto">
            <pre>{JSON.stringify(data, null, 2).slice(0, 500)}...</pre>
          </div>
        </div>
      </div>
    </div>
  );
}

// Preview Table Component
function PreviewTable({
  data,
  loading,
  className
}: {
  data: Record<string, unknown>;
  loading: boolean;
  className?: string;
}) {
  if (loading) {
    return (
      <div className={`${className} flex items-center justify-center`}>
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-panelbird-accent border-t-transparent rounded-full animate-spin" />
          <span className="text-sm text-panelbird-text-secondary">Loading preview...</span>
        </div>
      </div>
    );
  }

  if (!data || Object.keys(data).length === 0) {
    return (
      <div className={`${className} flex items-center justify-center bg-panelbird-bg-secondary/50 border border-panelbird-border rounded-lg`}>
        <div className="text-center text-panelbird-text-muted">
          <Table className="w-12 h-12 mx-auto mb-2 opacity-50" />
          <p>No data to preview</p>
          <p className="text-xs mt-1">Select a data source to see preview</p>
        </div>
      </div>
    );
  }

  // Convert data to rows for table display
  const keys = Object.keys(data) as (keyof Record<string, unknown>)[];
  const maxRows = Math.max(
    ...keys.map(k => {
      const val = data[k];
      return Array.isArray(val) ? val.length : 1;
    })
  );

  const rows = Array.from({ length: maxRows }, (_, i) =>
    keys.map(k => {
      const val = data[k];
      if (Array.isArray(val)) {
        return val[i] ?? "";
      }
      return i === 0 ? String(val) : "";
    })
  );

  return (
    <div className={`${className} overflow-auto`}>
      <table className="min-w-full border-collapse">
        <thead className="sticky top-0 bg-panelbird-bg-secondary border-b border-panelbird-border">
          <tr>
            {keys.map((key) => (
              <th key={key} className="px-3 py-2 text-left text-xs font-medium text-panelbird-text-secondary uppercase tracking-wider">
                {key}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-panelbird-border">
          {rows.slice(0, 50).map((row, rowIndex) => (
            <tr key={rowIndex} className="hover:bg-panelbird-bg-tertiary/50">
              {row.map((cell, cellIndex) => (
                <td key={cellIndex} className="px-3 py-2 text-sm text-panelbird-text">
                  {String(cell)}
                </td>
              ))}
            </tr>
          ))}
          {rows.length > 50 && (
            <tr>
              <td colSpan={keys.length} className="px-3 py-2 text-center text-xs text-panelbird-text-muted">
                Showing 50 of {rows.length} rows
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

// Data Table Component (full data table at bottom)
function DataTable({
  data,
  className
}: {
  data: Record<string, unknown>;
  className?: string;
}) {
  if (!data || Object.keys(data).length === 0) {
    return (
      <div className={`${className} flex items-center justify-center bg-panelbird-bg-secondary/50 border border-panelbird-border rounded-lg`}>
        <div className="text-center text-panelbird-text-muted">
          <Table className="w-12 h-12 mx-auto mb-2 opacity-50" />
          <p>No data available</p>
          <p className="text-xs mt-1">Select a data source to see data</p>
        </div>
      </div>
    );
  }

  const keys = Object.keys(data) as (keyof Record<string, unknown>)[];
  const maxRows = Math.max(
    ...keys.map(k => {
      const val = data[k];
      return Array.isArray(val) ? val.length : 1;
    })
  );

  const rows = Array.from({ length: maxRows }, (_, i) =>
    keys.map(k => {
      const val = data[k];
      if (Array.isArray(val)) {
        return val[i] ?? "";
      }
      return i === 0 ? String(val) : "";
    })
  );

  return (
    <div className={`${className} overflow-auto`}>
      <table className="min-w-full border-collapse">
        <thead className="sticky top-0 bg-panelbird-bg-secondary border-b border-panelbird-border">
          <tr>
            {keys.map((key) => (
              <th key={key} className="px-3 py-2 text-left text-xs font-medium text-panelbird-text-secondary uppercase tracking-wider">
                {key}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-panelbird-border">
          {rows.map((row, rowIndex) => (
            <tr key={rowIndex} className="hover:bg-panelbird-bg-tertiary/50">
              {row.map((cell, cellIndex) => (
                <td key={cellIndex} className="px-3 py-2 text-sm text-panelbird-text">
                  {String(cell)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}