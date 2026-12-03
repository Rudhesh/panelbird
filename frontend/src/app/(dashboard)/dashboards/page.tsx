"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { dashboardApi, Dashboard, getErrorMessage } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card } from "@/components/ui/Card";
import { Plus, LayoutDashboard, Trash2, ArrowRight, Layers, X } from "lucide-react";

export default function DashboardsListPage() {
  const router = useRouter();
  const [dashboards, setDashboards] = useState<Dashboard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [creating, setCreating] = useState(false);

  const fetchDashboards = useCallback(async () => {
    try {
      setLoading(true);
      const res = await dashboardApi.list();
      setDashboards(res.data.dashboards);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboards();
  }, [fetchDashboards]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      setCreating(true);
      setError(null);
      const res = await dashboardApi.create({
        name: name.trim(),
        description: description.trim() || undefined,
        layout: [],
      });
      setShowCreateModal(false);
      setName("");
      setDescription("");
      router.push(`/dashboard/${res.data.id}`);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (e: React.MouseEvent, id: string, title: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (!confirm(`Delete dashboard "${title}" and all its panels?`)) return;
    try {
      await dashboardApi.delete(id);
      setDashboards((prev) => prev.filter((d) => d.id !== id));
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <div className="min-h-screen bg-panelbird-bg">
      <header className="border-b border-panelbird-border bg-panelbird-bg-secondary/60">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-panelbird-text">Dashboards</h1>
            <span className="badge badge-neutral">{dashboards.length}</span>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/datasources">
              <Button variant="secondary" size="sm">
                Data Sources
              </Button>
            </Link>
            <Button size="sm" onClick={() => setShowCreateModal(true)}>
              <Plus className="w-4 h-4" />
              New Dashboard
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {error && (
          <div className="mb-6 p-4 bg-panelbird-danger/10 border border-panelbird-danger/20 rounded-lg text-panelbird-danger flex items-center justify-between">
            <span className="text-sm">{error}</span>
            <Button variant="ghost" size="sm" onClick={() => setError(null)}>
              Dismiss
            </Button>
          </div>
        )}

        {loading ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, idx) => (
              <Card key={idx} className="p-5 animate-pulse">
                <div className="h-5 bg-panelbird-bg-tertiary rounded w-2/3 mb-3" />
                <div className="h-4 bg-panelbird-bg-tertiary rounded w-1/2 mb-6" />
                <div className="h-4 bg-panelbird-bg-tertiary rounded w-1/3" />
              </Card>
            ))}
          </div>
        ) : dashboards.length === 0 ? (
          <div className="text-center py-16 bg-panelbird-bg-secondary/40 border border-panelbird-border border-dashed rounded-panel">
            <LayoutDashboard className="w-14 h-14 text-panelbird-text-muted mx-auto mb-4" />
            <h2 className="text-xl font-semibold text-panelbird-text mb-2">No dashboards yet</h2>
            <p className="text-sm text-panelbird-text-secondary mb-6 max-w-md mx-auto">
              Create an empty dashboard and add custom panels, or auto-generate a starter dashboard from one of your data sources.
            </p>
            <div className="flex items-center justify-center gap-3">
              <Button onClick={() => setShowCreateModal(true)}>
                <Plus className="w-4 h-4" />
                Create Dashboard
              </Button>
              <Link href="/datasources">
                <Button variant="secondary">Connect Data Source</Button>
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {dashboards.map((dash) => (
              <Link key={dash.id} href={`/dashboard/${dash.id}`} className="block group">
                <Card className="panel h-full flex flex-col justify-between p-5 group-hover:border-panelbird-accent/60">
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="p-2 rounded-lg bg-panelbird-accent-bg text-panelbird-accent flex-shrink-0">
                          <LayoutDashboard className="w-4 h-4" />
                        </div>
                        <h3 className="font-semibold text-panelbird-text truncate group-hover:text-panelbird-accent transition-colors">
                          {dash.name}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => handleDelete(e, dash.id, dash.name)}
                        className="p-1.5 rounded-lg text-panelbird-text-muted hover:text-panelbird-danger hover:bg-panelbird-danger/10 transition-colors"
                        title="Delete dashboard"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    {dash.description && (
                      <p className="text-xs text-panelbird-text-secondary mt-3 line-clamp-2">
                        {dash.description}
                      </p>
                    )}
                  </div>

                  <div className="mt-5 pt-3 border-t border-panelbird-border flex items-center justify-between text-xs text-panelbird-text-muted">
                    <span className="flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5" />
                      {dash.panels.length} {dash.panels.length === 1 ? "panel" : "panels"}
                    </span>
                    <span className="flex items-center gap-1 text-panelbird-accent font-medium">
                      Open
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </main>

      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-panelbird-bg-secondary border border-panelbird-border rounded-panel shadow-tooltip w-full max-w-md">
            <div className="px-5 py-4 border-b border-panelbird-border flex items-center justify-between">
              <h2 className="text-lg font-semibold text-panelbird-text">Create Dashboard</h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1 rounded-lg text-panelbird-text-secondary hover:text-panelbird-text hover:bg-panelbird-bg-tertiary"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-5 space-y-4">
              <div>
                <label className="label">Dashboard Name</label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Sales Overview"
                  required
                  autoFocus
                />
              </div>
              <div>
                <label className="label">Description (optional)</label>
                <Input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Monthly revenue, orders, and regional metrics"
                />
              </div>
              <div className="flex gap-2 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  className="flex-1"
                  onClick={() => setShowCreateModal(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" loading={creating} className="flex-1">
                  Create Dashboard
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
