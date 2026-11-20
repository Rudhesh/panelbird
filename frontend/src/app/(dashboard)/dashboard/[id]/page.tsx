"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { dashboardApi, panelApi, Dashboard, Panel, PanelDataResponse } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/Button";
import { StatPanel } from "@/components/panels/StatPanel";
import { TablePanel } from "@/components/panels/TablePanel";
import { BarChartPanel } from "@/components/panels/BarChartPanel";
import { TimeSeriesPanel } from "@/components/panels/TimeSeriesPanel";
import { ArrowLeft, RefreshCw, LayoutDashboard, Plus, AlertCircle } from "lucide-react";

export default function DashboardDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { user, isLoading: authLoading } = useAuth();
  const dashboardId = params?.id as string;

  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [panelData, setPanelData] = useState<Record<string, Record<string, unknown>>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchDashboardAndData = useCallback(async (isRefresh = false) => {
    if (!dashboardId) return;
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);

      const res = await dashboardApi.get(dashboardId);
      const dash = res.data;
      setDashboard(dash);

      // Fetch live data for each panel in parallel
      if (dash.panels && dash.panels.length > 0) {
        const dataPromises = dash.panels.map(async (panel) => {
          try {
            const dataRes = await panelApi.getData(panel.id);
            return { id: panel.id, data: dataRes.data.data };
          } catch {
            return { id: panel.id, data: {} };
          }
        });

        const results = await Promise.all(dataPromises);
        const dataMap: Record<string, Record<string, unknown>> = {};
        for (const item of results) {
          dataMap[item.id] = item.data;
        }
        setPanelData(dataMap);
      }
    } catch (err) {
      setError("Failed to load dashboard");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [dashboardId]);

  useEffect(() => {
    if (!authLoading && !user) {
      router.push("/login");
    } else if (user && dashboardId) {
      fetchDashboardAndData();
    }
  }, [user, authLoading, dashboardId, router, fetchDashboardAndData]);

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

  if (error || !dashboard) {
    return (
      <div className="min-h-screen bg-panelbird-bg flex items-center justify-center p-4">
        <div className="text-center max-w-md">
          <AlertCircle className="w-12 h-12 text-panelbird-danger mx-auto mb-3" />
          <h2 className="text-xl font-bold text-panelbird-text mb-2">Error Loading Dashboard</h2>
          <p className="text-sm text-panelbird-text-secondary mb-6">{error || "Dashboard not found"}</p>
          <Link href="/datasources">
            <Button variant="secondary" className="gap-2">
              <ArrowLeft className="w-4 h-4" />
              Back to Data Sources
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-panelbird-bg">
      {/* Top Header */}
      <header className="border-b border-panelbird-border bg-panelbird-bg-secondary/70 backdrop-blur sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link
              href="/datasources"
              className="text-panelbird-text-secondary hover:text-panelbird-text p-1.5 rounded-lg hover:bg-panelbird-bg-tertiary transition-colors"
              title="Back to Data Sources"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold text-panelbird-text tracking-tight">
                  {dashboard.name}
                </h1>
                <span className="badge badge-neutral text-xs">
                  {dashboard.panels.length} {dashboard.panels.length === 1 ? "panel" : "panels"}
                </span>
              </div>
              {dashboard.description && (
                <p className="text-xs text-panelbird-text-secondary mt-0.5">
                  {dashboard.description}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => fetchDashboardAndData(true)}
              loading={refreshing}
              className="gap-2"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </Button>
          </div>
        </div>
      </header>

      {/* Main Grid Canvas */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {dashboard.panels.length === 0 ? (
          <div className="text-center py-20 bg-panelbird-bg-secondary/40 border border-panelbird-border border-dashed rounded-panel">
            <LayoutDashboard className="w-12 h-12 text-panelbird-text-muted mx-auto mb-3" />
            <h3 className="text-base font-medium text-panelbird-text mb-1">No panels yet</h3>
            <p className="text-sm text-panelbird-text-secondary mb-6">
              This dashboard has no panels configured.
            </p>
            <Link href="/datasources">
              <Button size="sm">Go to Data Sources</Button>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-12 gap-4">
            {dashboard.panels.map((panel) => {
              const data = panelData[panel.id] || {};
              const pos = panel.grid_pos || { w: 12, h: 4 };
              // Calculate responsive column span (full width on mobile, pos.w on desktop)
              const colSpan = `col-span-12 lg:col-span-${Math.min(Math.max(pos.w || 6, 3), 12)}`;

              return (
                <div
                  key={panel.id}
                  className={`${colSpan} min-h-[160px]`}
                  style={{ gridColumn: `span ${Math.min(pos.w || 6, 12)} / span ${Math.min(pos.w || 6, 12)}` }}
                >
                  {panel.type === "stat" && (
                    <StatPanel
                      title={panel.title}
                      value={data.value as number | string}
                      metric={(data.metric || panel.query_config?.metric) as string}
                      config={panel.config as Record<string, string>}
                    />
                  )}

                  {panel.type === "timeseries" && (
                    <TimeSeriesPanel
                      title={panel.title}
                      series={(data.series || []) as Array<Record<string, unknown>>}
                      xKey={(data.x || panel.query_config?.x) as string}
                      yKey={(data.y || panel.query_config?.y) as string}
                      config={panel.config as Record<string, string>}
                    />
                  )}

                  {panel.type === "bar" && (
                    <BarChartPanel
                      title={panel.title}
                      series={(data.series || []) as Array<Record<string, unknown>>}
                      xKey={(data.x || panel.query_config?.x) as string}
                      yKey={(data.y || panel.query_config?.y) as string}
                      config={panel.config as Record<string, string>}
                    />
                  )}

                  {panel.type === "table" && (
                    <TablePanel
                      title={panel.title}
                      columns={(data.columns || []) as string[]}
                      rows={(data.rows || []) as Record<string, unknown>[]}
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
