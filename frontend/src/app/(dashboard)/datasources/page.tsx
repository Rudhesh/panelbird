"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { dataSourceApi, dashboardApi, DataSource, DataSourceCreate, CSVUploadResponse, DataSourceTestResult, APIHeader } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card } from "@/components/ui/Card";
import { Plus, Database, Upload, Play, RefreshCw, Trash2, ChevronDown, ChevronUp, CheckCircle, AlertCircle, Eye, ExternalLink, LayoutDashboard, Sparkles } from "lucide-react";
import clsx from "clsx";

export default function DataSourcesPage() {
  const router = useRouter();
  const { user, isLoading: authLoading } = useAuth();
  const [dataSources, setDataSources] = useState<DataSource[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createType, setCreateType] = useState<"mongodb" | "csv" | "api">("mongodb");
  const [mongoForm, setMongoForm] = useState({ name: "", mongo_uri: "", mongo_database: "", mongo_collection: "" });
  const [csvConfig, setCsvConfig] = useState<CSVUploadResponse | null>(null);
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [apiForm, setApiForm] = useState({
    name: "",
    api_url: "",
    api_method: "GET",
    api_headers: [] as APIHeader[],
    api_key: "",
    api_key_location: "header",
    api_records_path: "",
  });
  const [apiHeaderKey, setApiHeaderKey] = useState("");
  const [apiHeaderValue, setApiHeaderValue] = useState("");
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<DataSourceTestResult | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [creatingDashboardId, setCreatingDashboardId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !user) {
      router.push("/login");
    } else if (user) {
      fetchDataSources();
    }
  }, [user, authLoading, router]);

  const fetchDataSources = async () => {
    try {
      setLoading(true);
      const response = await dataSourceApi.list();
      setDataSources(response.data.data_sources);
    } catch (err) {
      setError("Failed to load data sources");
    } finally {
      setLoading(false);
    }
  };

  const handleMongoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const data: DataSourceCreate = {
        name: mongoForm.name,
        type: "mongodb",
        mongo_uri: mongoForm.mongo_uri,
        mongo_database: mongoForm.mongo_database,
        mongo_collection: mongoForm.mongo_collection,
      };
      await dataSourceApi.create(data);
      setSuccess("MongoDB data source created successfully");
      setShowCreateModal(false);
      setMongoForm({ name: "", mongo_uri: "", mongo_database: "", mongo_collection: "" });
      fetchDataSources();
    } catch (err) {
      setError("Failed to create MongoDB data source");
    }
  };

  const handleCsvUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!csvFile) {
      setError("Please select a CSV file");
      return;
    }
    setError(null);
    try {
      const response = await dataSourceApi.uploadCSV(csvFile);
      setCsvConfig(response.data);
      setSuccess("CSV uploaded successfully. Click 'Create Data Source' to save.");
    } catch (err) {
      setError("Failed to upload CSV");
    }
  };

  const handleCsvCreate = async () => {
    if (!csvConfig) return;
    setError(null);
    try {
      const data: DataSourceCreate = {
        name: csvConfig.csv_config.filename.replace(".csv", ""),
        type: "csv",
        csv_config: csvConfig.csv_config,
      };
      await dataSourceApi.create(data);
      setSuccess("CSV data source created successfully");
      setShowCreateModal(false);
      setCsvConfig(null);
      setCsvFile(null);
      fetchDataSources();
    } catch (err) {
      setError("Failed to create CSV data source");
    }
  };

  const handleApiSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const data: DataSourceCreate = {
        name: apiForm.name,
        type: "api",
        api_url: apiForm.api_url,
        api_method: apiForm.api_method,
        api_headers: apiForm.api_headers.length > 0 ? apiForm.api_headers : undefined,
        api_key: apiForm.api_key || undefined,
        api_key_location: apiForm.api_key_location,
        api_records_path: apiForm.api_records_path || undefined,
      };
      await dataSourceApi.create(data);
      setSuccess("API data source created successfully");
      setShowCreateModal(false);
      setApiForm({
        name: "",
        api_url: "",
        api_method: "GET",
        api_headers: [],
        api_key: "",
        api_key_location: "header",
        api_records_path: "",
      });
      setApiHeaderKey("");
      setApiHeaderValue("");
      fetchDataSources();
    } catch (err) {
      setError("Failed to create API data source");
    }
  };

  const handleTest = async (id: string) => {
    setTestingId(id);
    setTestResult(null);
    try {
      const response = await dataSourceApi.test(id);
      setTestResult(response.data);
    } catch (err) {
      setTestResult({ success: false, message: "Test failed" });
    } finally {
      setTestingId(null);
    }
  };

  const handleSync = async (id: string) => {
    try {
      await dataSourceApi.sync(id);
      setSuccess("Sync completed");
      fetchDataSources();
    } catch (err) {
      setError("Sync failed");
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this data source?")) return;
    try {
      await dataSourceApi.delete(id);
      setSuccess("Data source deleted");
      fetchDataSources();
    } catch (err) {
      setError("Failed to delete data source");
    }
  };

  const handleGenerateDashboard = async (id: string) => {
    setCreatingDashboardId(id);
    setError(null);
    try {
      const response = await dashboardApi.createStarter(id);
      setSuccess("Starter dashboard generated successfully!");
      router.push(`/dashboard/${response.data.id}`);
    } catch (err) {
      setError("Failed to generate starter dashboard");
    } finally {
      setCreatingDashboardId(null);
    }
  };

  const toggleExpand = (id: string) => {
    setExpandedId(expandedId === id ? null : id);
    setTestResult(null);
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-panelbird-bg flex items-center justify-center">
        <div className="spinner w-8 h-8 border-4"></div>
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="min-h-screen bg-panelbird-bg">
      {/* Header */}
      <header className="border-b border-panelbird-border bg-panelbird-bg-secondary/80 backdrop-blur-sm sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-4">
              <h1 className="text-2xl font-bold text-panelbird-text">Data Sources</h1>
              <span className="badge badge-neutral">{dataSources.length}</span>
            </div>
            <Button onClick={() => { setCreateType("mongodb"); setShowCreateModal(true); }}>
              <Plus className="w-4 h-4" />
              Add Data Source
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {error && (
          <div className="mb-6 p-4 bg-panelbird-danger/10 border border-panelbird-danger/20 rounded-lg text-panelbird-danger flex items-center justify-between animate-slide-down">
            <span>{error}</span>
            <Button variant="ghost" size="sm" onClick={() => setError(null)}>Dismiss</Button>
          </div>
        )}

        {success && (
          <div className="mb-6 p-4 bg-panelbird-success/10 border border-panelbird-success/20 rounded-lg text-panelbird-success flex items-center justify-between animate-slide-down">
            <span>{success}</span>
            <Button variant="ghost" size="sm" onClick={() => setSuccess(null)}>Dismiss</Button>
          </div>
        )}

        {/* Data Sources Grid */}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {loading ? (
            Array.from({ length: 6 }).map((_, i) => (
              <Card key={i} className="animate-pulse">
                <div className="h-6 bg-panelbird-bg-tertiary rounded w-3/4 mb-4" />
                <div className="h-4 bg-panelbird-bg-tertiary rounded w-1/2 mb-2" />
                <div className="h-4 bg-panelbird-bg-tertiary rounded w-1/3" />
              </Card>
            ))
          ) : dataSources.length === 0 ? (
            <div className="col-span-full text-center py-12">
              <Database className="w-16 h-16 text-panelbird-text-muted mx-auto mb-4" />
              <h2 className="text-xl font-medium text-panelbird-text mb-2">No data sources yet</h2>
              <p className="text-panelbird-text-secondary mb-6">Connect your first data source to start building dashboards</p>
              <Button onClick={() => { setCreateType("mongodb"); setShowCreateModal(true); }}>
                <Plus className="w-4 h-4" />
                Add Data Source
              </Button>
            </div>
          ) : (
            dataSources.map((ds) => (
              <DataSourceCard
                key={ds.id}
                dataSource={ds}
                expanded={expandedId === ds.id}
                testing={testingId === ds.id}
                testResult={expandedId === ds.id ? testResult : null}
                creatingDashboard={creatingDashboardId === ds.id}
                onToggleExpand={toggleExpand}
                onTest={handleTest}
                onSync={handleSync}
                onDelete={handleDelete}
                onCreateDashboard={handleGenerateDashboard}
              />
            ))
          )}
        </div>
      </main>

      {/* Create Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-panelbird-bg-secondary border border-panelbird-border rounded-panel shadow-tooltip w-full max-w-md max-h-[90vh] overflow-y-auto">
            <div className="p-4 border-b border-panelbird-border flex items-center justify-between">
              <h2 className="text-lg font-semibold">Add Data Source</h2>
              <Button variant="ghost" size="sm" onClick={() => setShowCreateModal(false)}>
                <ChevronDown className="w-5 h-5" />
              </Button>
            </div>
            <div className="p-4">
              <div className="flex gap-2 mb-4">
                <Button
                  variant={createType === "mongodb" ? "primary" : "secondary"}
                  onClick={() => { setCreateType("mongodb"); setCsvConfig(null); setCsvFile(null); }}
                  className="flex-1"
                >
                  <Database className="w-4 h-4" />
                  MongoDB
                </Button>
                <Button
                  variant={createType === "csv" ? "primary" : "secondary"}
                  onClick={() => { setCreateType("csv"); setCsvConfig(null); setCsvFile(null); }}
                  className="flex-1"
                >
                  <Upload className="w-4 h-4" />
                  CSV Upload
                </Button>
                <Button
                  variant={createType === "api" ? "primary" : "secondary"}
                  onClick={() => { setCreateType("api"); setCsvConfig(null); setCsvFile(null); }}
                  className="flex-1"
                >
                  <ExternalLink className="w-4 h-4" />
                  API (JSON)
                </Button>
              </div>

              {createType === "mongodb" && (
                <form onSubmit={handleMongoSubmit} className="space-y-4">
                  <div>
                    <label className="label">Name</label>
                    <Input
                      value={mongoForm.name}
                      onChange={(e) => setMongoForm({ ...mongoForm, name: e.target.value })}
                      placeholder="My MongoDB"
                      required
                    />
                  </div>
                  <div>
                    <label className="label">Connection URI</label>
                    <Input
                      type="password"
                      value={mongoForm.mongo_uri}
                      onChange={(e) => setMongoForm({ ...mongoForm, mongo_uri: e.target.value })}
                      placeholder="mongodb://user:pass@host:27017"
                      required
                    />
                    <p className="text-xs text-panelbird-text-muted mt-1">Stored encrypted. Includes credentials.</p>
                  </div>
                  <div>
                    <label className="label">Database</label>
                    <Input
                      value={mongoForm.mongo_database}
                      onChange={(e) => setMongoForm({ ...mongoForm, mongo_database: e.target.value })}
                      placeholder="my_database"
                      required
                    />
                  </div>
                  <div>
                    <label className="label">Collection</label>
                    <Input
                      value={mongoForm.mongo_collection}
                      onChange={(e) => setMongoForm({ ...mongoForm, mongo_collection: e.target.value })}
                      placeholder="my_collection"
                      required
                    />
                  </div>
                  <div className="flex gap-2 pt-4">
                    <Button variant="secondary" type="button" onClick={() => setShowCreateModal(false)} className="flex-1">
                      Cancel
                    </Button>
                    <Button type="submit" className="flex-1">
                      Create
                    </Button>
                  </div>
                </form>
              )}

              {createType === "csv" && !csvConfig && (
                <form onSubmit={handleCsvUpload} className="space-y-4">
                  <div>
                    <label className="label">CSV File</label>
                    <input
                      type="file"
                      accept=".csv"
                      onChange={(e) => e.target.files && setCsvFile(e.target.files[0])}
                      className="input"
                      required
                    />
                    <p className="text-xs text-panelbird-text-muted mt-1">Max 50MB. First row used as headers.</p>
                  </div>
                  <div className="flex gap-2 pt-4">
                    <Button variant="secondary" type="button" onClick={() => setShowCreateModal(false)} className="flex-1">
                      Cancel
                    </Button>
                    <Button type="submit" disabled={!csvFile} className="flex-1">
                      <Upload className="w-4 h-4" />
                      Upload & Parse
                    </Button>
                  </div>
                </form>
              )}

              {createType === "csv" && csvConfig && (
                <div className="space-y-4">
                  <div className="p-3 bg-panelbird-success/10 border border-panelbird-success/20 rounded-lg">
                    <p className="font-medium text-panelbird-success">CSV parsed successfully!</p>
                    <p className="text-sm text-panelbird-text-secondary mt-1">
                      {csvConfig.row_count} rows × {csvConfig.columns.length} columns
                    </p>
                  </div>
                  <div className="max-h-40 overflow-y-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-left text-panelbird-text-muted border-b border-panelbird-border">
                          <th className="pb-2">Column</th>
                          <th className="pb-2">Type</th>
                        </tr>
                      </thead>
                      <tbody>
                        {csvConfig.columns.map((col) => (
                          <tr key={col.name} className="border-b border-panelbird-border/50">
                            <td className="py-2 text-panelbird-text">{col.name}</td>
                            <td className="py-2 text-panelbird-text-secondary">{col.type}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="flex gap-2 pt-4">
                    <Button variant="secondary" type="button" onClick={() => { setCsvConfig(null); setCsvFile(null); }} className="flex-1">
                      Change File
                    </Button>
                    <Button type="button" onClick={handleCsvCreate} className="flex-1">
                      Create Data Source
                    </Button>
                  </div>
                </div>
              )}

              {createType === "api" && (
                <form onSubmit={handleApiSubmit} className="space-y-4">
                  <div>
                    <label className="label">Name</label>
                    <Input
                      value={apiForm.name}
                      onChange={(e) => setApiForm({ ...apiForm, name: e.target.value })}
                      placeholder="My API"
                      required
                    />
                  </div>
                  <div>
                    <label className="label">API URL</label>
                    <Input
                      value={apiForm.api_url}
                      onChange={(e) => setApiForm({ ...apiForm, api_url: e.target.value })}
                      placeholder="https://api.example.com/data"
                      required
                    />
                  </div>
                  <div className="flex gap-2">
                    <div className="flex-1">
                      <label className="label">Method</label>
                      <select
                        value={apiForm.api_method}
                        onChange={(e) => setApiForm({ ...apiForm, api_method: e.target.value })}
                        className="input"
                      >
                        <option value="GET">GET</option>
                        <option value="POST">POST</option>
                      </select>
                    </div>
                    <div className="flex-1">
                      <label className="label">API Key Location</label>
                      <select
                        value={apiForm.api_key_location}
                        onChange={(e) => setApiForm({ ...apiForm, api_key_location: e.target.value })}
                        className="input"
                      >
                        <option value="header">Header</option>
                        <option value="query">Query Parameter</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="label">API Key (optional)</label>
                    <Input
                      type="password"
                      value={apiForm.api_key}
                      onChange={(e) => setApiForm({ ...apiForm, api_key: e.target.value })}
                      placeholder="Enter API key"
                    />
                    <p className="text-xs text-panelbird-text-muted mt-1">Stored encrypted. Sent as header or query param.</p>
                  </div>
                  <div>
                    <label className="label">Headers (optional)</label>
                    <div className="space-y-2">
                      <div className="flex gap-2">
                        <Input
                          value={apiHeaderKey}
                          onChange={(e) => setApiHeaderKey(e.target.value)}
                          placeholder="Header name (e.g., Authorization)"
                          className="flex-1"
                        />
                        <Input
                          value={apiHeaderValue}
                          onChange={(e) => setApiHeaderValue(e.target.value)}
                          placeholder="Header value"
                          className="flex-1"
                        />
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            if (apiHeaderKey && apiHeaderValue) {
                              setApiForm({
                                ...apiForm,
                                api_headers: [...apiForm.api_headers, { key: apiHeaderKey, value: apiHeaderValue }],
                              });
                              setApiHeaderKey("");
                              setApiHeaderValue("");
                            }
                          }}
                        >
                          Add
                        </Button>
                      </div>
                      {apiForm.api_headers.length > 0 && (
                        <div className="space-y-1">
                          {apiForm.api_headers.map((h, idx) => (
                            <div key={idx} className="flex items-center gap-2 text-sm">
                              <span className="text-panelbird-text">{h.key}</span>
                              <span className="text-panelbird-text-muted">:</span>
                              <span className="text-panelbird-text-secondary font-mono">{h.value}</span>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="p-1"
                                onClick={() => {
                                  setApiForm({
                                    ...apiForm,
                                    api_headers: apiForm.api_headers.filter((_, i) => i !== idx),
                                  });
                                }}
                              >
                                <Trash2 className="w-3 h-3" />
                              </Button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                  <div>
                    <label className="label">Records Path (optional)</label>
                    <Input
                      value={apiForm.api_records_path}
                      onChange={(e) => setApiForm({ ...apiForm, api_records_path: e.target.value })}
                      placeholder="data.items (dot notation for nested arrays)"
                    />
                    <p className="text-xs text-panelbird-text-muted mt-1">JSON path to the array of records. Leave empty for root-level array.</p>
                  </div>
                  <div className="flex gap-2 pt-4">
                    <Button variant="secondary" type="button" onClick={() => setShowCreateModal(false)} className="flex-1">
                      Cancel
                    </Button>
                    <Button type="submit" className="flex-1">
                      <ExternalLink className="w-4 h-4" />
                      Create API Data Source
                    </Button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Test Result Modal */}
      {testResult && expandedId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-panelbird-bg-secondary border border-panelbird-border rounded-panel shadow-tooltip w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="p-4 border-b border-panelbird-border flex items-center justify-between">
              <h2 className="text-lg font-semibold">Connection Test Result</h2>
              <Button variant="ghost" size="sm" onClick={() => { setTestResult(null); setExpandedId(null); }}>
                <ChevronDown className="w-5 h-5" />
              </Button>
            </div>
            <div className="p-4 space-y-4">
              <div className={clsx(
                "p-4 rounded-lg flex items-start gap-3",
                testResult.success ? "bg-panelbird-success/10 border border-panelbird-success/20" : "bg-panelbird-danger/10 border border-panelbird-danger/20"
              )}>
                {testResult.success ? (
                  <CheckCircle className="w-5 h-5 text-panelbird-success mt-0.5 flex-shrink-0" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-panelbird-danger mt-0.5 flex-shrink-0" />
                )}
                <div>
                  <p className="font-medium">{testResult.message}</p>
                  {testResult.row_count !== undefined && (
                    <p className="text-sm text-panelbird-text-secondary mt-1">Row count: {testResult.row_count}</p>
                  )}
                </div>
              </div>

              {testResult.columns && testResult.columns.length > 0 && (
                <div>
                  <h3 className="font-medium mb-2">Columns</h3>
                  <div className="max-h-60 overflow-y-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-left text-panelbird-text-muted border-b border-panelbird-border">
                          <th className="pb-2">Name</th>
                          <th className="pb-2">Type</th>
                        </tr>
                      </thead>
                      <tbody>
                        {testResult.columns.map((col) => (
                          <tr key={col.name} className="border-b border-panelbird-border/50">
                            <td className="py-2 text-panelbird-text">{col.name}</td>
                            <td className="py-2 text-panelbird-text-secondary">{col.type}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {testResult.sample_data && testResult.sample_data.length > 0 && (
                <div>
                  <h3 className="font-medium mb-2">Sample Data (first 5 rows)</h3>
                  <div className="max-h-60 overflow-auto bg-panelbird-bg border border-panelbird-border rounded-lg p-3 font-mono text-sm">
                    <pre>{JSON.stringify(testResult.sample_data, null, 2)}</pre>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function DataSourceCard({
  dataSource,
  expanded,
  testing,
  testResult,
  creatingDashboard,
  onToggleExpand,
  onTest,
  onSync,
  onDelete,
  onCreateDashboard,
}: {
  dataSource: DataSource;
  expanded: boolean;
  testing: boolean;
  testResult: DataSourceTestResult | null;
  creatingDashboard?: boolean;
  onToggleExpand: (id: string) => void;
  onTest: (id: string) => void;
  onSync: (id: string) => void;
  onDelete: (id: string) => void;
  onCreateDashboard: (id: string) => void;
}) {
  const getTypeIcon = (type: string) => {
    switch (type) {
      case "mongodb":
        return Database;
      case "csv":
        return Upload;
      case "api":
        return ExternalLink;
      default:
        return Database;
    }
  };
  const getTypeColor = (type: string) => {
    switch (type) {
      case "mongodb":
        return "text-panelbird-accent";
      case "csv":
        return "text-panelbird-info";
      case "api":
        return "text-panelbird-warning";
      default:
        return "text-panelbird-accent";
    }
  };
  const TypeIcon = getTypeIcon(dataSource.type);
  const typeColor = getTypeColor(dataSource.type);

  return (
    <Card className={clsx("panel", expanded && "ring-2 ring-panelbird-accent")} onClick={() => onToggleExpand(dataSource.id)}>
      <div className="panel-header">
        <div className="flex items-center gap-3">
          <div className={clsx("p-2 rounded-lg bg-panelbird-bg-tertiary", typeColor)}>
            <TypeIcon className="w-5 h-5" />
          </div>
          <div>
            <h3 className="panel-title truncate">{dataSource.name}</h3>
            <p className="text-xs text-panelbird-text-secondary capitalize">{dataSource.type}</p>
          </div>
        </div>
        <span className={clsx("badge", dataSource.is_active ? "badge-success" : "badge-neutral")}>
          {dataSource.is_active ? "Active" : "Inactive"}
        </span>
      </div>

      <div className="panel-content space-y-3">
        {dataSource.type === "mongodb" && (
          <>
            <div className="text-sm text-panelbird-text-secondary">
              <span className="font-medium">Database:</span> {dataSource.mongo_database}
            </div>
            <div className="text-sm text-panelbird-text-secondary">
              <span className="font-medium">Collection:</span> {dataSource.mongo_collection}
            </div>
          </>
        )}

        {dataSource.type === "csv" && dataSource.csv_config && (
          <>
            <div className="text-sm text-panelbird-text-secondary">
              <span className="font-medium">File:</span> {dataSource.csv_config.filename}
            </div>
            <div className="text-sm text-panelbird-text-secondary">
              <span className="font-medium">Columns:</span> {dataSource.csv_config.columns.length}
            </div>
            <div className="text-sm text-panelbird-text-secondary">
              <span className="font-medium">Rows:</span> {dataSource.csv_config.row_count}
            </div>
          </>
        )}

        {dataSource.type === "api" && (
          <>
            {dataSource.api_url && (
              <div className="text-sm text-panelbird-text-secondary">
                <span className="font-medium">URL:</span>{" "}
                <span className="truncate block max-w-[200px]">{dataSource.api_url}</span>
              </div>
            )}
            {dataSource.api_method && (
              <div className="text-sm text-panelbird-text-secondary">
                <span className="font-medium">Method:</span> {dataSource.api_method}
              </div>
            )}
            {dataSource.api_headers && dataSource.api_headers.length > 0 && (
              <div className="text-sm text-panelbird-text-secondary">
                <span className="font-medium">Headers:</span> {dataSource.api_headers.length} header(s)
              </div>
            )}
            {dataSource.api_key_location && (
              <div className="text-sm text-panelbird-text-secondary">
                <span className="font-medium">API Key:</span>{" "}
                <span className="text-panelbird-success">••••••••</span> ({dataSource.api_key_location})
              </div>
            )}
            {dataSource.api_records_path && (
              <div className="text-sm text-panelbird-text-secondary">
                <span className="font-medium">Records Path:</span> {dataSource.api_records_path}
              </div>
            )}
          </>
        )}

        <div className="divider" />

        <div className="flex items-center justify-between text-sm text-panelbird-text-muted">
          <span>Created: {new Date(dataSource.created_at).toLocaleDateString()}</span>
          {dataSource.last_synced_at && (
            <span>Last sync: {new Date(dataSource.last_synced_at).toLocaleDateString()}</span>
          )}
        </div>

        <Button
          variant="primary"
          size="sm"
          onClick={(e) => { e.stopPropagation(); onCreateDashboard(dataSource.id); }}
          loading={creatingDashboard}
          className="w-full gap-2 mt-2"
        >
          <Sparkles className="w-4 h-4 text-amber-300" />
          Generate Starter Dashboard
        </Button>

        <div className="flex gap-2 pt-1">
          <Button
            variant="secondary"
            size="sm"
            onClick={(e) => { e.stopPropagation(); onTest(dataSource.id); }}
            disabled={testing}
            className="flex-1"
          >
            {testing ? (
              <>
                <div className="spinner w-4 h-4 border-2" />
                Testing...
              </>
            ) : (
              <>
                <Play className="w-4 h-4" />
                Test
              </>
            )}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={(e) => { e.stopPropagation(); onSync(dataSource.id); }}
            className="flex-1"
          >
            <RefreshCw className="w-4 h-4" />
            Sync
          </Button>
          <Button
            variant="danger"
            size="sm"
            onClick={(e) => { e.stopPropagation(); onDelete(dataSource.id); }}
          >
            <Trash2 className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </Card>
  );
}