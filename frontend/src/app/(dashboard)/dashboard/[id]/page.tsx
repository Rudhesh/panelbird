"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ResponsiveGridLayout,
  type Layout,
  type LayoutItem,
} from "react-grid-layout";
import { useContainerWidth } from "react-grid-layout/react";
import "react-grid-layout/css/styles.css";
import {
  dashboardApi,
  panelApi,
  Dashboard,
  Panel,
  getErrorMessage,
} from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/Button";
import { PanelRenderer } from "@/components/panels/PanelRenderer";
import { TimeRangePicker, TimeRange } from "@/components/panels/TimeRangePicker";
import {
  ArrowLeft,
  Plus,
  RefreshCw,
  Pencil,
  Trash2,
  GripVertical,
  Save,
  Check,
  X,
  Move,
} from "lucide-react";

export default function DashboardDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { user, isLoading: authLoading } = useAuth();
  const dashboardId = params?.id as string;

  const { width, containerRef, mounted } = useContainerWidth({
    initialWidth: 1200,
  });

  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [panelData, setPanelData] = useState<Record<string, Record<string, unknown>>>({});
  const [panelLoading, setPanelLoading] = useState<Record<string, boolean>>({});
  const [panelErrors, setPanelErrors] = useState<Record<string, string | null>>({});
  const [timeRange, setTimeRange] = useState<TimeRange | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Layout edit state
  const [editLayoutMode, setEditLayoutMode] = useState(false);
  const [draftLayout, setDraftLayout] = useState<Layout>([]);
  const [layoutDirty, setLayoutDirty] = useState(false);
  const [savingLayout, setSavingLayout] = useState(false);

  // Dashboard rename state
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleInput, setTitleInput] = useState("");

  const fetchAllPanelsData = useCallback(
    async (panels: Panel[], range: TimeRange | null) => {
      if (!panels.length) return;

      const loadingInit: Record<string, boolean> = {};
      for (const p of panels) loadingInit[p.id] = true;
      setPanelLoading(loadingInit);

      await Promise.all(
        panels.map(async (panel) => {
          try {
            const res = await panelApi.getData(panel.id, range || undefined);
            setPanelData((prev) => ({ ...prev, [panel.id]: res.data.data || {} }));
            setPanelErrors((prev) => ({ ...prev, [panel.id]: null }));
          } catch (err) {
            setPanelErrors((prev) => ({
              ...prev,
              [panel.id]: getErrorMessage(err),
            }));
          } finally {
            setPanelLoading((prev) => ({ ...prev, [panel.id]: false }));
          }
        })
      );
    },
    []
  );

  const fetchDashboardAndData = useCallback(
    async (isRefresh = false, rangeOverride?: TimeRange | null) => {
      if (!dashboardId) return;
      const effectiveRange = rangeOverride !== undefined ? rangeOverride : timeRange;

      try {
        if (isRefresh) setRefreshing(true);
        else setLoading(true);
        setError(null);

        const res = await dashboardApi.get(dashboardId);
        const dash = res.data;
        setDashboard(dash);
        setTitleInput(dash.name);
        setDraftLayout(
          dash.panels.map((p, idx) => ({
            i: p.id,
            x: p.grid_pos?.x ?? (idx % 2) * 6,
            y: p.grid_pos?.y ?? Math.floor(idx / 2) * 5,
            w: p.grid_pos?.w ?? 6,
            h: p.grid_pos?.h ?? 5,
            minW: p.grid_pos?.minW ?? 2,
            minH: p.grid_pos?.minH ?? 2,
          }))
        );
        setLayoutDirty(false);

        await fetchAllPanelsData(dash.panels || [], effectiveRange);
      } catch (err) {
        setError(getErrorMessage(err) || "Failed to load dashboard");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [dashboardId, timeRange, fetchAllPanelsData]
  );

  useEffect(() => {
    if (!authLoading && !user) {
      router.push("/login");
    } else if (user && dashboardId) {
      fetchDashboardAndData(false);
    }
  }, [user, authLoading, dashboardId, router, fetchDashboardAndData]);

  const handleTimeRangeChange = (nextRange: TimeRange | null) => {
    setTimeRange(nextRange);
    if (dashboard?.panels) {
      fetchAllPanelsData(dashboard.panels, nextRange);
    }
  };

  const handleSaveLayout = async () => {
    if (!dashboard) return;
    try {
      setSavingLayout(true);
      const layoutById = new Map<string, LayoutItem>(
        draftLayout.map((item) => [item.i, item])
      );

      await Promise.all(
        dashboard.panels.map((panel) => {
          const item = layoutById.get(panel.id);
          if (!item) return Promise.resolve();
          return panelApi.update(panel.id, {
            grid_pos: {
              x: item.x,
              y: item.y,
              w: item.w,
              h: item.h,
              minW: item.minW ?? 2,
              minH: item.minH ?? 2,
            },
          });
        })
      );

      await dashboardApi.update(dashboard.id, {
        layout: draftLayout.map((item) => ({
          x: item.x,
          y: item.y,
          w: item.w,
          h: item.h,
        })),
      });

      setLayoutDirty(false);
      setEditLayoutMode(false);
      await fetchDashboardAndData(true);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSavingLayout(false);
    }
  };

  const handleRenameDashboard = async () => {
    if (!dashboard || !titleInput.trim()) return;
    try {
      const updated = await dashboardApi.update(dashboard.id, {
        name: titleInput.trim(),
      });
      setDashboard((prev) => (prev ? { ...prev, name: updated.data.name } : prev));
      setEditingTitle(false);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const handleDeletePanel = async (panelId: string, panelTitle?: string | null) => {
    if (!confirm(`Delete panel "${panelTitle || "Untitled"}"?`)) return;
    try {
      await panelApi.delete(panelId);
      setDashboard((prev) =>
        prev
          ? { ...prev, panels: prev.panels.filter((p) => p.id !== panelId) }
          : prev
      );
      setDraftLayout((prev) => prev.filter((item) => item.i !== panelId));
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const responsiveLayouts = useMemo(
    () => ({
      lg: draftLayout,
      md: draftLayout,
    }),
    [draftLayout]
  );

  if (loading || authLoading) {
    return (
      <div className="min-h-screen bg-panelbird-bg flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-panelbird-accent border-t-transparent rounded-full animate-spin" />
          <span className="text-sm text-panelbird-text-secondary">Loading dashboard...</span>
        </div>
      </div>
    );
  }

  if (error && !dashboard) {
    return (
      <div className="min-h-screen bg-panelbird-bg flex items-center justify-center p-4">
        <div className="text-center max-w-md">
          <h2 className="text-xl font-bold text-panelbird-text mb-2">Error Loading Dashboard</h2>
          <p className="text-sm text-panelbird-text-secondary mb-6">
            {error || "Dashboard not found"}
          </p>
          <Link href="/dashboards">
            <Button variant="secondary" className="gap-2">
              <ArrowLeft className="w-4 h-4" />
              Back to Dashboards
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  if (!dashboard) return null;

  const panels = dashboard.panels || [];

  return (
    <div className="min-h-screen bg-panelbird-bg flex flex-col">
      {/* Dashboard Toolbar */}
      <header className="border-b border-panelbird-border bg-panelbird-bg-secondary/70 backdrop-blur sticky top-14 z-30">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/dashboards"
              className="text-panelbird-text-secondary hover:text-panelbird-text p-1.5 rounded-lg hover:bg-panelbird-bg-tertiary transition-colors"
              title="All Dashboards"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>

            <div className="min-w-0">
              {editingTitle ? (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={titleInput}
                    onChange={(e) => setTitleInput(e.target.value)}
                    className="input py-1 px-2 text-sm w-56"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleRenameDashboard();
                      if (e.key === "Escape") {
                        setTitleInput(dashboard.name);
                        setEditingTitle(false);
                      }
                    }}
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={handleRenameDashboard}
                    className="p-1.5 rounded text-panelbird-success hover:bg-panelbird-bg-tertiary"
                    title="Save title"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTitleInput(dashboard.name);
                      setEditingTitle(false);
                    }}
                    className="p-1.5 rounded text-panelbird-text-muted hover:bg-panelbird-bg-tertiary"
                    title="Cancel"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <h1 className="text-lg font-bold text-panelbird-text tracking-tight truncate">
                    {dashboard.name}
                  </h1>
                  <button
                    type="button"
                    onClick={() => setEditingTitle(true)}
                    className="p-1 rounded text-panelbird-text-muted hover:text-panelbird-text hover:bg-panelbird-bg-tertiary transition-colors"
                    title="Rename dashboard"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <span className="badge badge-neutral text-xs">
                    {panels.length} {panels.length === 1 ? "panel" : "panels"}
                  </span>
                </div>
              )}
              {dashboard.description && (
                <p className="text-xs text-panelbird-text-secondary truncate">
                  {dashboard.description}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <TimeRangePicker value={timeRange} onChange={handleTimeRangeChange} />

            <Button
              variant={editLayoutMode ? "primary" : "secondary"}
              size="sm"
              onClick={() => setEditLayoutMode((v) => !v)}
              title="Toggle drag & resize panels"
            >
              <Move className="w-4 h-4" />
              {editLayoutMode ? "Done Editing" : "Edit Layout"}
            </Button>

            {layoutDirty && (
              <Button
                variant="primary"
                size="sm"
                onClick={handleSaveLayout}
                loading={savingLayout}
              >
                <Save className="w-4 h-4" />
                Save Layout
              </Button>
            )}

            <Link href={`/dashboard/${dashboardId}/editor/new`}>
              <Button variant="primary" size="sm">
                <Plus className="w-4 h-4" />
                Add Panel
              </Button>
            </Link>

            <Button
              variant="secondary"
              size="sm"
              onClick={() => fetchDashboardAndData(true)}
              loading={refreshing}
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          </div>
        </div>
      </header>

      {/* Main Grid Area */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto px-4 sm:px-6 py-5">
        {error && (
          <div className="mb-4 p-3 rounded-lg bg-panelbird-danger/10 border border-panelbird-danger/20 text-panelbird-danger text-sm flex items-center justify-between">
            <span>{error}</span>
            <Button variant="ghost" size="sm" onClick={() => setError(null)}>
              Dismiss
            </Button>
          </div>
        )}

        {panels.length === 0 ? (
          <div className="text-center py-20 bg-panelbird-bg-secondary/40 border border-panelbird-border border-dashed rounded-panel">
            <h3 className="text-lg font-semibold text-panelbird-text mb-2">
              This dashboard has no panels yet
            </h3>
            <p className="text-sm text-panelbird-text-secondary mb-6">
              Add your first visualization panel and connect it to any CSV or MongoDB data source.
            </p>
            <Link href={`/dashboard/${dashboardId}/editor/new`}>
              <Button size="sm">
                <Plus className="w-4 h-4" />
                Add Panel
              </Button>
            </Link>
          </div>
        ) : (
          <div ref={containerRef as React.RefObject<HTMLDivElement>} className="w-full">
            {mounted && (
              <ResponsiveGridLayout
                width={width}
                layouts={responsiveLayouts}
                breakpoints={{ lg: 1024, md: 768, sm: 480, xs: 0 }}
                cols={{ lg: 12, md: 12, sm: 6, xs: 2 }}
                rowHeight={56}
                margin={[14, 14]}
                dragConfig={{
                  enabled: editLayoutMode,
                  handle: ".panel-drag-handle",
                }}
                resizeConfig={{
                  enabled: editLayoutMode,
                }}
                onLayoutChange={(layout) => {
                  if (editLayoutMode) {
                    setDraftLayout(layout);
                  }
                }}
                onDragStop={(layout) => {
                  setDraftLayout(layout);
                  setLayoutDirty(true);
                }}
                onResizeStop={(layout) => {
                  setDraftLayout(layout);
                  setLayoutDirty(true);
                }}
              >
                {panels.map((panel) => (
                  <div
                    key={panel.id}
                    className={`panel flex flex-col overflow-hidden ${
                      editLayoutMode ? "ring-1 ring-panelbird-accent/40" : ""
                    }`}
                  >
                    <div
                      className={`panel-header py-2 px-3 bg-panelbird-bg-secondary/90 flex-shrink-0 ${
                        editLayoutMode ? "panel-drag-handle cursor-grab active:cursor-grabbing" : ""
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {editLayoutMode && (
                          <GripVertical className="w-4 h-4 text-panelbird-accent flex-shrink-0" />
                        )}
                        <h3 className="panel-title font-semibold text-panelbird-text">
                          {panel.title || "Untitled Panel"}
                        </h3>
                        <span className="badge badge-neutral text-[10px] uppercase flex-shrink-0">
                          {panel.type}
                        </span>
                      </div>

                      <div className="flex items-center gap-1 flex-shrink-0">
                        <Link
                          href={`/dashboard/${dashboardId}/editor/${panel.id}`}
                          className="p-1 rounded text-panelbird-text-secondary hover:text-panelbird-accent hover:bg-panelbird-bg-tertiary transition-colors"
                          title="Edit panel"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleDeletePanel(panel.id, panel.title)}
                          className="p-1 rounded text-panelbird-text-secondary hover:text-panelbird-danger hover:bg-panelbird-danger/10 transition-colors"
                          title="Delete panel"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex-1 min-h-0 p-2 overflow-hidden">
                      <PanelRenderer
                        panelType={panel.type}
                        data={panelData[panel.id]}
                        config={panel.config}
                        loading={panelLoading[panel.id]}
                        error={panelErrors[panel.id]}
                      />
                    </div>
                  </div>
                ))}
              </ResponsiveGridLayout>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
