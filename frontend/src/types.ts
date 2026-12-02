export type UserRole = 'admin' | 'petugas' | 'warga';

export type NavTab =
  | 'dashboard'
  | 'vrp'
  | 'petugas'
  | 'warga'
  | 'satudata'
  | 'konfigurasi';

export interface DepotInfo {
  id: string;
  name: string;
  kelurahan: string;
  lat: number;
  lng: number;
  source: string;
}

export interface TpsNode {
  id: string;
  dev_eui: string;
  name: string;
  kelurahan: string;
  address: string;
  lat: number;
  lng: number;
  capacity_m3: number;
  bin_height_cm: number;
  sensor_offset_cm: number;
  data_origin: string;
  interval_min: number;
  alarm_threshold_pct: number;
  fill_pct: number;
  distance_cm: number;
  temp_c: number;
  battery_pct: number;
  rssi_dbm: number;
  snr_db: number;
  is_anomaly: number;
  anomaly_reason: string | null;
  recorded_at: string | null;
  hours_since_seen: number;
  status: 'safe' | 'warning' | 'critical' | 'offline' | 'anomaly';
  status_label: string;
  low_battery: boolean;
  volume_m3: number;
}

export interface AlarmItem {
  id: number;
  tps_id: string;
  tps_name: string;
  kelurahan: string;
  alarm_type: string;
  severity: 'critical' | 'warning' | 'info';
  message: string;
  created_at: string;
  is_active: number;
}

export interface OverviewResponse {
  city_reference: {
    kota: string;
    kecamatan_pilot: string;
    timbulan_kota_ton_hari: number;
    timbulan_kedungkandang_ton_hari: number;
    timbulan_klojen_ton_hari: number;
    penduduk_kota_2025: number;
    penduduk_kedungkandang_2025: number;
    kepadatan_kedungkandang: number;
    total_tps_kota: string;
    total_armada_kota: string;
    defisit_bbm_miliar: string;
    sumber: string;
  };
  depot: DepotInfo;
  summary: {
    total_tps: number;
    counts: Record<'critical' | 'warning' | 'safe' | 'offline' | 'anomaly', number>;
    gateway_down: boolean;
    low_battery_count: number;
    avg_fill_pct: number;
    estimated_volume_m3: number;
    active_alarm_count: number;
    pending_reports_count: number;
    total_ritase_logged: number;
  };
  config: {
    alarm_threshold_pct: number;
    warning_threshold_pct: number;
    offline_hours: number;
    battery_low_pct: number;
    telemetry_interval_min: number;
    telegram_configured: boolean;
  };
  active_alarms: AlarmItem[];
  latest_route_summary: {
    id: number;
    created_at: string;
    dynamic_distance_km: number;
    static_distance_km: number;
    saved_km: number;
    saved_pct: number;
  } | null;
}

export interface TelemetryPoint {
  recorded_at: string;
  distance_cm: number;
  fill_pct: number;
  temp_c: number;
  battery_pct: number;
  rssi_dbm: number;
  snr_db: number;
  is_anomaly: number;
  anomaly_reason: string | null;
  source: string;
}

export interface RitaseLog {
  id: number;
  tps_id: string;
  tps_name?: string;
  kelurahan?: string;
  truck_id: string;
  driver_code: string;
  fill_before_pct: number;
  volume_m3: number;
  confirmed_at: string;
  note: string | null;
}

export interface RouteStop {
  order: number;
  tps_id: string;
  name: string;
  kelurahan: string;
  lat: number;
  lng: number;
  fill_pct: number;
  volume_m3: number;
  capacity_m3: number;
  status: string;
}

export interface VehicleRoute {
  vehicle_id: string;
  plate: string;
  driver_code: string;
  capacity_m3: number;
  load_m3: number;
  utilization_pct: number;
  distance_km: number;
  est_duration_min: number;
  stops: RouteStop[];
  polyline: [number, number][];
}

export interface RoutePlanResponse {
  route_plan_id: number;
  created_at: string;
  depot: DepotInfo;
  routing_source?: string;
  min_fill_threshold: number;
  num_vehicles_available: number;
  truck_capacity_m3: number;
  eligible_count: number;
  skipped_stale_or_anomaly: { tps_id: string; name: string; reason: string }[];
  skipped_low_fill_count: number;
  dynamic: {
    routes: VehicleRoute[];
    total_distance_km: number;
    total_volume_m3: number;
    vehicles_used: number;
    dropped_stops: string[];
  };
  static_baseline: {
    total_tps: number;
    total_distance_km: number;
    vehicles_used: number;
  };
  comparison: {
    saved_km: number;
    saved_pct: number;
    estimated_fuel_saved_l: number;
    disclaimer: string;
  };
}

export interface CitizenReport {
  id?: number;
  ticket_no: string;
  kelurahan: string;
  lat?: number;
  lng?: number;
  category: string;
  description: string;
  photo_filename: string | null;
  contact_masked?: string | null;
  has_consent?: number;
  is_duplicate?: number;
  duplicate_of?: string | null;
  status: string;
  admin_note: string | null;
  verified_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface AuditLogItem {
  id: number;
  actor: string;
  action: string;
  detail: string;
  created_at: string;
}

export interface TelegramLogItem {
  id: number;
  tps_id: string;
  kelurahan: string;
  fill_pct: number;
  alarm_type: string;
  message: string;
  delivery_mode: string;
  sent_at: string;
}

export interface DownlinkLogItem {
  id: number;
  target_tps_id: string;
  interval_min: number;
  alarm_threshold_pct: number;
  sent_by: string;
  sent_at: string;
  status: string;
}

export interface SatuDataRecord {
  kecamatan: string;
  kelurahan: string;
  penduduk_bps_jiwa: number;
  estimasi_timbulan_ton_hari: number;
  jumlah_tps_pilot: number;
  rata_rata_keterisian_pct: number;
  tps_kritis_ge_80pct: number;
  tps_offline_atau_anomali: number;
  total_kapasitas_m3: number;
  estimasi_volume_terisi_m3: number;
  total_ritase_tercatat: number;
  terakhir_diperbarui: string;
}
