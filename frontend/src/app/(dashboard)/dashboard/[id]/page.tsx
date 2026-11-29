"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { dashboardApi, panelApi, Dashboard, Panel, PanelDataResponse, GridPos, Panel as PanelType } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader, CardContent } from "@/components/ui/Card";
import { X, ArrowLeft, Plus } from "lucide-react";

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

      // Fetch live data for panels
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
          <div className="w-12 h-12 text-panelbird-danger mx-auto mb-3" />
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

  // Render the first panel's data - chart or table
  const panels = dashboard.panels || [];
  const firstPanel = panels[0];
  const firstPanelId = firstPanel?.id;
  const firstPanelData = panelData[firstPanelId] || {};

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
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M3 3v18h18" />
                <path d="m19 9-5 5-4-4-3 3" />
              </svg>
              <span>Back</span>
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
            <Link
              href={`/dashboard/${dashboardId}/editor/new`}
              className="text-panelbird-text-secondary hover:text-panelbird-text p-1.5 rounded-lg hover:bg-panelbird-bg-tertiary transition-colors"
              title="Add Panel"
            >
              <Button
                variant="primary"
                size="sm"
                className="gap-2"
              >
                <Plus className="w-4 h-4" />
                Add Panel
              </Button>
            </Link>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => fetchDashboardAndData(true)}
              loading={refreshing}
              className="gap-2"
            >
              <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M4 8h16" />
                <path d="m4 4 8 4-8 4" />
              </svg>
              Refresh
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content - single chart or table */}
      <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6">
        {firstPanelId && Object.keys(firstPanelData).length > 0 ? (
          <div className="max-w-2xl mx-auto">
            <Card>
              <CardHeader>
                <h2 className="text-lg font-semibold text-panelbird-text">
                  {firstPanel?.title || "Dashboard"}
                </h2>
              </CardHeader>
              <CardContent>
                {firstPanel.type === "timeseries" ? (
                  <TimeseriesChart data={firstPanelData} />
                ) : (
                  <Table data={firstPanelData} />
                )}
              </CardContent>
            </Card>
          </div>
        ) : (
          <div className="text-center py-20 bg-panelbird-bg-secondary/40 border border-panelbird-border border-dashed rounded-panel">
            <svg width="48" height="48" className="w-16 h-16 text-panelbird-text-muted mx-auto mb-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M3 3v2l4.397-1.398a2 2 0 0 1 1.794.602l1.437 3.821a2 2 0 0 1-.6 3.248l-2.357 1.253a12.35 12.35 0 0 1-3.003-2.718m0 0L21 21l-4.397 1.398a2 2 0 0 1-1.794-.602l-1.437-3.821a2 2 0 0 1 .6-3.248l2.357-1.253A11.38 11.38 0 0 0 21 3z" />
            </svg>
            <h3 className="text-base font-medium text-panelbird-text mb-1">No panels yet</h3>
            <p className="text-sm text-panelbird-text-secondary mb-6">
              This dashboard has no panels configured.
            </p>
            <Link href="/datasources">
              <Button size="sm">Go to Data Sources</Button>
            </Link>
          </div>
        )}
      </main>
    </div>
  );
}

// Simple Timeseries Chart using uPlot
function TimeseriesChart({ data }: { data: Record<string, unknown> }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) return null;

  // If no data, show message
  if (!data || Object.keys(data).length === 0) {
    return (
      <div className="h-64 bg-panelbird-bg-secondary/50 border border-panel-border rounded-lg flex items-center justify-center text-sm text-panelbird-text-muted">
        No chart data available
      </div>
    );
  }

  // Extract series from data
  const series = Object.entries(data).map(([key, value]) => ({
    name: key,
    data: Array.isArray(value) ? value : [value],
  }));

  return (
    <div
      ref={mounted ? undefined : undefined}
      className="w-full h-64 bg-panelbird-bg rounded-lg overflow-hidden border"
      style={{ position: "relative" }}
    >
      {/* Simple text placeholder - uPlot would render here */}
      <div className="h-full flex items-center justify-center text-sm text-panelbird-text-muted">
        Chart area (uPlot would render here)
      </div>
    </div>
  );
}

// Simple Data Table
function Table({ data }: { data: Record<string, unknown> }) {
  if (!data || Object.keys(data).length === 0) {
    return (
      <div className="h-64 bg-panelbird-bg-secondary/50 border border-panel-border rounded-lg flex items-center justify-center text-sm text-panelbird-text-muted">
        No table data available
      </div>
    );
  }

  const rows = Object.entries(data).map(([key, value]) => (
    <tr key={key}>
      <td className="font-medium">{key}</td>
      <td>{String(value)}</td>
    </tr>
  ));

  return (
    <div className="w-full overflow-x-auto">
      <table className="min-w-full border-collapse">
        <thead>
          <tr>
            <th className="font-medium text-left">Field</th>
            <th className="text-left">Value</th>
          </tr>
        </thead>
        <tbody>{rows}</tbody>
      </table>
    </div>
  );
}