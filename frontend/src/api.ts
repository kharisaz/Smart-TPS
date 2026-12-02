import type {
  AuditLogItem,
  CitizenReport,
  DownlinkLogItem,
  OverviewResponse,
  RitaseLog,
  RoutePlanResponse,
  SatuDataRecord,
  TelegramLogItem,
  TelemetryPoint,
  TpsNode,
} from './types';

const BASE = '/api/v1';

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, init);
  if (!res.ok) {
    let msg = `Permintaan gagal (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) msg = String(data.detail);
    } catch {
      // ignore parse error
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getOverview: () => req<OverviewResponse>('/overview'),
  listTps: () => req<{ depot: OverviewResponse['depot']; nodes: TpsNode[] }>('/tps'),
  getTpsHistory: (tpsId: string, hours = 48) =>
    req<{ node: TpsNode; hours: number; telemetry: TelemetryPoint[]; ritase: RitaseLog[] }>(
      `/tps/${encodeURIComponent(tpsId)}/history?hours=${hours}`
    ),
  ingestTelemetry: (payload: {
    tps_id: string;
    distance_cm?: number;
    fill_pct?: number;
    temp_c?: number;
    battery_pct?: number;
  }) =>
    req('/telemetry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  importTelemetryCsv: async (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return req<{
      filename: string;
      imported_rows: number;
      anomalies_flagged: number;
      skipped_rows: number;
      notifications_triggered: number;
    }>('/telemetry/import-csv', { method: 'POST', body: fd });
  },
  runScenario: (scenario: string, tpsId?: string) =>
    req<{ scenario: string; message: string; notifications: number }>('/simulator/scenario', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scenario, tps_id: tpsId }),
    }),
  getLatestRoute: () => req<RoutePlanResponse>('/routes/latest'),
  optimizeRoutes: (params: {
    min_fill_threshold: number;
    num_vehicles: number;
    truck_capacity_m3: number;
  }) =>
    req<RoutePlanResponse>('/routes/optimize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    }),
  confirmRitase: (payload: {
    tps_id: string;
    truck_id: string;
    driver_code: string;
    note?: string;
  }) =>
    req<{
      confirmed: boolean;
      tps_id: string;
      tps_name: string;
      fill_before_pct: number;
      fill_after_pct: number;
      volume_collected_m3: number;
    }>('/ritase/confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  listRitase: () => req<{ ritase: RitaseLog[] }>('/ritase'),
  listReports: (role: string) => req<{ reports: CitizenReport[] }>(`/reports?role=${role}`),
  trackReport: (ticketNo: string) =>
    req<CitizenReport>(`/reports/track/${encodeURIComponent(ticketNo)}`),
  submitReport: (formData: FormData) =>
    req<{
      ticket_no: string;
      status: string;
      kelurahan: string;
      is_duplicate: boolean;
      duplicate_of: string | null;
      created_at: string;
      privacy_notice: string;
    }>('/reports', { method: 'POST', body: formData }),
  verifyReport: (ticketNo: string, payload: { status: string; admin_note: string }) =>
    req(`/reports/${encodeURIComponent(ticketNo)}/verify`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  getConfig: () =>
    req<{
      config: {
        alarm_threshold_pct: number;
        warning_threshold_pct: number;
        offline_hours: number;
        battery_low_pct: number;
        telemetry_interval_min: number;
        telegram_chat_id: string;
        telegram_bot_token_set: boolean;
      };
      downlink_logs: DownlinkLogItem[];
      telegram_logs: TelegramLogItem[];
    }>('/config'),
  updateConfig: (payload: Record<string, unknown>) =>
    req<{ updated: boolean; downlink_sent_at: string; notifications_triggered: number }>('/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  getTelegramLogs: () => req<{ logs: TelegramLogItem[] }>('/telegram/logs'),
  getAuditLogs: (limit = 30) => req<{ logs: AuditLogItem[] }>(`/audit-logs?limit=${limit}`),
  getSatuData: () =>
    req<{
      dataset: string;
      classification: string;
      generated_at: string;
      schema_version: string;
      records: SatuDataRecord[];
    }>('/satu-data/agregat'),
};
