import axios, { AxiosError, InternalAxiosRequestConfig } from "axios";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export const api = axios.create({
  baseURL: `${API_URL}/api/v1`,
  withCredentials: true, // Important for HTTP-only cookies
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 30000,
});

// Request interceptor for debugging
api.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    if (process.env.NODE_ENV === "development") {
      console.log(`[API] ${config.method?.toUpperCase()} ${config.url}`);
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor for error handling
api.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (process.env.NODE_ENV === "development") {
      console.error(`[API Error]`, error.response?.status, error.response?.data);
    }
    return Promise.reject(error);
  }
);

// Auth API
export const authApi = {
  signup: (email: string, password: string) =>
    api.post("/auth/signup", { email, password }),

  login: (email: string, password: string) =>
    api.post("/auth/login", { email, password }),

  logout: () => api.post("/auth/logout"),

  me: () => api.get("/auth/me"),
};

// Type for API error responses
export interface ApiError {
  detail: string;
}

export function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as ApiError | undefined;
    return data?.detail || error.message;
  }
  return "An unexpected error occurred";
}

// Data Source Types
export interface ColumnInfo {
  name: string;
  type: string;
}

export interface DataSourceCSVConfig {
  filename: string;
  columns: ColumnInfo[];
  row_count: number;
  delimiter: string;
  encoding: string;
}

export interface APIHeader {
  key: string;
  value: string;
}

export interface DataSource {
  id: string;
  name: string;
  type: "mongodb" | "csv" | "api";
  mongo_database?: string | null;
  mongo_collection?: string | null;
  csv_config?: DataSourceCSVConfig | null;
  // API fields (only present when type === "api")
  api_url?: string | null;
  api_method?: string | null;
  api_headers?: APIHeader[] | null;
  api_key_location?: string | null;
  api_records_path?: string | null;
  is_active: boolean;
  last_synced_at?: string | null;
  row_count?: number | null;
  created_at: string;
  updated_at: string;
}

export interface DataSourceListResponse {
  data_sources: DataSource[];
  total: number;
}

export interface DataSourceCreate {
  name: string;
  type: "mongodb" | "csv" | "api";
  mongo_uri?: string;
  mongo_database?: string;
  mongo_collection?: string;
  csv_config?: DataSourceCSVConfig;
  // API fields
  api_url?: string;
  api_method?: string;
  api_headers?: APIHeader[];
  api_key?: string;
  api_key_location?: string;
  api_records_path?: string;
}

export interface DataSourceUpdate {
  name?: string;
  mongo_uri?: string;
  mongo_database?: string;
  mongo_collection?: string;
  csv_config?: DataSourceCSVConfig;
  // API fields
  api_url?: string;
  api_method?: string;
  api_headers?: APIHeader[];
  api_key?: string;
  api_key_location?: string;
  api_records_path?: string;
}

export interface DataSourceTestResult {
  success: boolean;
  message: string;
  columns?: ColumnInfo[];
  sample_data?: Record<string, unknown>[];
  row_count?: number;
  response_time_ms?: number;
}

export interface DataSourceSyncResult {
  success: boolean;
  message: string;
  rows_synced: number;
}

export interface CSVUploadResponse {
  success: boolean;
  message: string;
  columns: ColumnInfo[];
  sample_data: Record<string, unknown>[];
  row_count: number;
  csv_config: DataSourceCSVConfig;
}

// Data Source API
export const dataSourceApi = {
  uploadCSV: (file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    return api.post<CSVUploadResponse>("/datasources/csv/upload", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },

  create: (data: DataSourceCreate) =>
    api.post<DataSource>("/datasources", data),

  list: (skip = 0, limit = 100) =>
    api.get<DataSourceListResponse>("/datasources", { params: { skip, limit } }),

  get: (id: string) => api.get<DataSource>(`/datasources/${id}`),

  update: (id: string, data: DataSourceUpdate) =>
    api.patch<DataSource>(`/datasources/${id}`, data),

  delete: (id: string) => api.delete(`/datasources/${id}`),

  test: (id: string) => api.post<DataSourceTestResult>(`/datasources/${id}/test`),

  sync: (id: string) => api.post<DataSourceSyncResult>(`/datasources/${id}/sync`),

  autoDetect: (id: string) => api.post<AutoDetectResponse>(`/datasources/${id}/auto-detect`),
};

// Panel & Dashboard Types
export interface GridPos {
  x: number;
  y: number;
  w: number;
  h: number;
  minW?: number;
  minH?: number;
  maxW?: number;
  maxH?: number;
}

export interface Panel {
  id: string;
  dashboard_id: string;
  type: "timeseries" | "area" | "bar" | "stat" | "table" | "gauge" | "pie";
  title?: string | null;
  config: Record<string, unknown>;
  grid_pos: GridPos;
  data_source_id?: string | null;
  query_config: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface Dashboard {
  id: string;
  user_id: string;
  name: string;
  description?: string | null;
  is_default: boolean;
  layout: GridPos[];
  panels: Panel[];
  created_at: string;
  updated_at: string;
}

export interface DashboardListResponse {
  dashboards: Dashboard[];
  total: number;
}

export interface AutoDetectResponse {
  data_source_id: string;
  time_column?: string | null;
  metric_columns: string[];
  primary_metric?: string | null;
  category_columns: string[];
  primary_category?: string | null;
  suggested_panels: Array<{
    type: string;
    title: string;
    grid_pos: GridPos;
    config: Record<string, unknown>;
    data_source_id: string;
    query_config: Record<string, unknown>;
  }>;
}

export interface PanelDataResponse {
  panel_id: string;
  panel_type: string;
  data: Record<string, unknown>;
}

// Dashboard API
export const dashboardApi = {
  list: (skip = 0, limit = 50) =>
    api.get<DashboardListResponse>("/dashboards", { params: { skip, limit } }),

  get: (id: string) => api.get<Dashboard>(`/dashboards/${id}`),

  create: (data: Partial<Dashboard> & { name: string }) =>
    api.post<Dashboard>("/dashboards", data),

  createStarter: (dataSourceId: string, options?: { name?: string; description?: string }) =>
    api.post<Dashboard>(`/dashboards/from-datasource/${dataSourceId}`, options),

  update: (id: string, data: Partial<Dashboard>) =>
    api.put<Dashboard>(`/dashboards/${id}`, data),

  delete: (id: string) => api.delete(`/dashboards/${id}`),

  addPanel: (dashboardId: string, panel: Partial<Panel> & { type: string; grid_pos: GridPos }) =>
    api.post<Panel>(`/dashboards/${dashboardId}/panels`, panel),
};

// Panel API
export const panelApi = {
  get: (id: string) => api.get<Panel>(`/panels/${id}`),

  update: (id: string, data: Partial<Panel>) =>
    api.put<Panel>(`/panels/${id}`, data),

  delete: (id: string) => api.delete(`/panels/${id}`),

  getData: (id: string, timeRange?: { start: number; end: number }) =>
    api.post<PanelDataResponse>(`/panels/${id}/data`, timeRange ? { time_range: timeRange } : {}),
};

// Data Source Query API
export interface DataSourceQueryRequest {
  x_column?: string;
  y_columns?: string[];
  aggregation?: string;
  limit?: number;
  time_range?: { start: number; end: number };
  panel_type?: string;
  is_timeseries?: boolean;
}

export interface DataSourceQueryResponse {
  success: boolean;
  data: Record<string, unknown>;
  columns: ColumnInfo[];
  row_count: number;
}

export const dataSourceQueryApi = {
  query: (id: string, request: DataSourceQueryRequest) =>
    api.post<DataSourceQueryResponse>(`/datasources/${id}/query`, request),
};
