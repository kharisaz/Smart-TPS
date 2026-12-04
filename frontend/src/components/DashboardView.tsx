import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from 'react-leaflet';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  BatteryLow,
  BatteryMedium,
  BellRing,
  Clock,
  MessageSquareWarning,
  Gauge,
  Radio,
  ShieldAlert,
  Thermometer,
  Trash2,
  WifiOff,
  X,
  type LucideIcon,
} from 'lucide-react';
import { api } from '../api';
import type { CitizenReport, OverviewResponse, TelemetryPoint, TpsNode } from '../types';
import { STATUS_META, formatShortHour, formatTimeWib } from '../utils/format';

interface Props {
  overview: OverviewResponse | null;
  nodes: TpsNode[];
  reports: CitizenReport[];
  onRefresh: () => void;
  onJumpToVrp: () => void;
  onJumpToWarga: () => void;
}

function StatCard({
  icon: Icon,
  label,
  value,
  valueClass = 'text-white',
  note,
  className = '',
}: {
  icon: LucideIcon;
  label: string;
  value: string | number;
  valueClass?: string;
  note?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`vui-card flex items-center justify-between gap-3 px-4 py-4 ${className}`}>
      <div className="min-w-0">
        <div className="text-xs leading-tight font-medium text-[#A0AEC0]">{label}</div>
        <div className={`mt-1 text-[22px] font-bold leading-tight tabular-nums ${valueClass}`}>
          {value}
        </div>
        <div className="mt-0.5 text-[11px] leading-snug text-[#A0AEC0]">{note}</div>
      </div>
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#0075FF] shadow-[0_4px_14px_rgba(0,117,255,0.45)]">
        <Icon className="h-5 w-5 text-white" />
      </div>
    </div>
  );
}

const KEDUNGKANDANG_CENTER: [number, number] = [-8.002, 112.654];

// Kartu peta mengikuti tinggi panel di sebelahnya, jadi peta perlu menghitung ulang
// ukurannya setiap kali kontainernya berubah.
function MapAutoResize() {
  const map = useMap();
  useEffect(() => {
    const el = map.getContainer();
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(el);
    return () => observer.disconnect();
  }, [map]);
  return null;
}

export function DashboardView({
  overview,
  nodes,
  reports,
  onRefresh,
  onJumpToVrp,
  onJumpToWarga,
}: Props) {
  const [statusFilter, setStatusFilter] = useState<'all' | TpsNode['status']>('all');
  const [showReportsLayer, setShowReportsLayer] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [history, setHistory] = useState<TelemetryPoint[]>([]);
  const [loadingHist, setLoadingHist] = useState(false);

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedId) ?? null,
    [nodes, selectedId]
  );

  const filteredNodes = useMemo(() => {
    if (statusFilter === 'all') return nodes;
    return nodes.filter((n) => n.status === statusFilter);
  }, [nodes, statusFilter]);

  const activeReports = useMemo(
    () => reports.filter((r) => r.status !== 'Selesai Ditangani' && r.status !== 'Ditolak' && r.lat && r.lng),
    [reports]
  );

  useEffect(() => {
    if (!selectedId) {
      setHistory([]);
      return;
    }
    let cancelled = false;
    setLoadingHist(true);
    api
      .getTpsHistory(selectedId, 48)
      .then((res) => {
        if (!cancelled) setHistory(res.telemetry);
      })
      .finally(() => {
        if (!cancelled) setLoadingHist(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId, nodes]);

  const counts = overview?.summary.counts ?? {
    critical: 0,
    warning: 0,
    safe: 0,
    offline: 0,
    anomaly: 0,
  };

  return (
    <div className="space-y-5">
      {/* Peringatan Khusus Gangguan Gateway LoRaWAN (Risiko #3) */}
      {overview?.summary.gateway_down ? (
        <div className="flex flex-wrap items-start justify-between gap-3 rounded-[20px] border border-[#E31A1A]/40 bg-[#E31A1A]/10 px-4 py-3.5 text-sm text-[#FF8E8E]">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#FF6B6B]" />
            <div>
              <div className="font-semibold">
                Dugaan Gangguan Jaringan Utama (Gateway LoRaWAN)
              </div>
              <p className="mt-0.5 text-xs leading-relaxed text-[#FFB4B4]">
                Sebanyak {counts.offline} dari {overview.summary.total_tps} sensor terputus
                bersamaan. Sistem membedakan kondisi ini dari kerusakan satu sensor. Mohon aktifkan
                patroli pengangkutan manual cadangan sampai koneksi gateway pulih.
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {/* Ringkasan Kondisi Operasional */}
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-5">
        <StatCard
          icon={Trash2}
          label={`TPS Penuh (≥${overview?.config.alarm_threshold_pct ?? 80}%)`}
          value={counts.critical}
          valueClass="text-[#FF6B6B]"
          note="perlu segera diangkut"
        />
        <StatCard
          icon={AlertTriangle}
          label="TPS Hampir Penuh"
          value={counts.warning}
          valueClass="text-[#F6AD55]"
          note={`Aman: ${counts.safe} TPS`}
        />
        <StatCard
          icon={WifiOff}
          label="Perlu Cek Sensor"
          value={counts.offline + counts.anomaly}
          valueClass="text-[#E2E8F0]"
          note={`${counts.offline} terputus, ${counts.anomaly} tak wajar`}
        />
        <StatCard
          icon={Gauge}
          label="Rata-rata Kepenuhan"
          value={`${overview?.summary.avg_fill_pct ?? 0}%`}
          note={`~${overview?.summary.estimated_volume_m3 ?? 0} m³`}
        />
        <StatCard
          className="col-span-2 lg:col-span-1"
          icon={BellRing}
          label="Peringatan & Laporan"
          value={overview?.summary.active_alarm_count ?? 0}
          valueClass="text-[#2CD9FF]"
          note={
            <button
              type="button"
              onClick={onJumpToWarga}
              className="font-medium text-[#2CD9FF] hover:underline"
            >
              {overview?.summary.pending_reports_count ?? 0} laporan baru
            </button>
          }
        />
      </div>

      {/* Peta GIS + Panel Detail */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="flex flex-col overflow-hidden vui-card xl:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-3.5">
            <div>
              <h2 className="text-[17px] font-bold text-white">
                Peta Kondisi 20 TPS Kecamatan Kedungkandang
              </h2>
              <p className="mt-0.5 text-xs text-[#A0AEC0]">
                Pilih titik TPS pada peta untuk melihat detail sensor dan grafik perubahan 48 jam
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['all', 'Semua'],
                  ['critical', 'Penuh'],
                  ['warning', 'Waspada'],
                  ['safe', 'Aman'],
                  ['offline', 'Terputus'],
                  ['anomaly', 'Anomali'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(key)}
                  className={`rounded-[12px] px-2.5 py-1 text-xs font-medium transition-colors ${
                    statusFilter === key
                      ? 'bg-[#0075FF] text-white'
                      : 'bg-white/5 text-[#A0AEC0] hover:bg-white/15'
                  }`}
                >
                  {label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setShowReportsLayer((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-[12px] border px-2.5 py-1 text-xs font-medium transition-colors ${
                  showReportsLayer
                    ? 'border-[#0075FF]/40 bg-[#0075FF]/15 text-[#63B3ED]'
                    : 'border-white/10 bg-white/5 text-[#A0AEC0]'
                }`}
              >
                <MessageSquareWarning className="h-3 w-3" />
                Laporan Warga ({activeReports.length})
              </button>
            </div>
          </div>

          <div className="relative min-h-[480px] w-full flex-1">
            <MapContainer
              center={KEDUNGKANDANG_CENTER}
              zoom={13}
              className="absolute inset-0"
              scrollWheelZoom
            >
              <MapAutoResize />
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />

              {/* Depot TPA Supit Urang */}
              {overview?.depot ? (
                <CircleMarker
                  center={[overview.depot.lat, overview.depot.lng]}
                  radius={9}
                  pathOptions={{
                    color: '#FFFFFF',
                    fillColor: '#0075FF',
                    fillOpacity: 0.92,
                    weight: 2,
                  }}
                >
                  <Popup>
                    <div className="text-xs leading-relaxed">
                      <div className="font-semibold text-[#2CD9FF]">{overview.depot.name}</div>
                      <div className="text-[#A0AEC0]">{overview.depot.kelurahan}</div>
                      <div className="mt-1 text-[11px] text-[#A0AEC0]">
                        Tujuan akhir pengangkutan sampah Kota Malang
                      </div>
                    </div>
                  </Popup>
                </CircleMarker>
              ) : null}

              {/* Layer Titik Laporan Warga Aktif */}
              {showReportsLayer
                ? activeReports.map((rep) => (
                    <CircleMarker
                      key={rep.ticket_no}
                      center={[rep.lat!, rep.lng!]}
                      radius={7}
                      pathOptions={{
                        color: '#0075FF',
                        fillColor: '#2CD9FF',
                        fillOpacity: 0.9,
                        weight: 2,
                        dashArray: '3 2',
                      }}
                    >
                      <Popup>
                        <div className="min-w-[190px] text-xs leading-relaxed">
                          <div className="font-semibold text-[#63B3ED]">
                            Laporan Warga ({rep.ticket_no})
                          </div>
                          <div className="text-white">
                            {rep.category} — Kel. {rep.kelurahan}
                          </div>
                          <p className="mt-1 text-[11px] text-[#A0AEC0]">{rep.description}</p>
                          <div className="mt-1.5 inline-block rounded bg-[#0075FF]/15 px-2 py-0.5 text-[11px] font-medium text-[#63B3ED]">
                            {rep.status}
                          </div>
                        </div>
                      </Popup>
                    </CircleMarker>
                  ))
                : null}

              {/* 20 Titik TPS Pilot */}
              {filteredNodes.map((tps) => {
                const meta = STATUS_META[tps.status];
                const isSelected = tps.id === selectedId;
                return (
                  <CircleMarker
                    key={tps.id}
                    center={[tps.lat, tps.lng]}
                    radius={isSelected ? 12 : tps.status === 'critical' ? 10 : 8}
                    pathOptions={{
                      color: isSelected ? '#2CD9FF' : '#FFFFFF',
                      weight: isSelected ? 3 : 2,
                      fillColor: meta.hex,
                      fillOpacity: 0.92,
                    }}
                    eventHandlers={{
                      click: () => setSelectedId(tps.id),
                    }}
                  >
                    <Popup>
                      <div className="min-w-[195px] text-xs leading-relaxed">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-white">{tps.name}</span>
                          <span className="text-[11px] font-medium text-[#A0AEC0] tabular-nums">
                            {tps.id}
                          </span>
                        </div>
                        <div className="text-[#A0AEC0]">Kel. {tps.kelurahan}</div>
                        <div className="mt-2 grid grid-cols-2 gap-1.5 border-t border-white/10 pt-2">
                          <div>
                            <span className="text-[#A0AEC0]">Isi bak:</span>{' '}
                            <strong className="tabular-nums">{tps.fill_pct}%</strong>
                          </div>
                          <div>
                            <span className="text-[#A0AEC0]">Jarak:</span>{' '}
                            <strong className="tabular-nums">{tps.distance_cm} cm</strong>
                          </div>
                          <div>
                            <span className="text-[#A0AEC0]">Baterai:</span>{' '}
                            <strong className="tabular-nums">{tps.battery_pct}%</strong>
                          </div>
                          <div>
                            <span className="text-[#A0AEC0]">Status:</span>{' '}
                            <strong>{meta.label}</strong>
                          </div>
                        </div>
                      </div>
                    </Popup>
                  </CircleMarker>
                );
              })}
            </MapContainer>

            {/* Legenda Peta */}
            <div className="pointer-events-auto absolute bottom-3 left-3 z-[400] flex flex-wrap items-center gap-3 rounded-[12px] border border-white/10 bg-[#060B28]/90 px-3 py-1.5 text-[11px] text-white backdrop-blur-sm">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#F5365C]" /> Penuh
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#F6AD55]" /> Waspada
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#01B574]" /> Aman
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#718096]" /> Terputus
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#9F7AEA]" /> Anomali
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full border border-[#0075FF] bg-[#2CD9FF]" />{' '}
                Laporan Warga
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#0075FF]" /> TPA Supit Urang
              </span>
            </div>
          </div>
        </div>

        {/* Panel Kanan: Detail TPS terpilih atau Daftar Peringatan */}
        <div className="flex flex-col overflow-hidden vui-card xl:col-span-4">
          {selectedNode ? (
            <div className="flex h-full flex-col">
              <div className="flex items-start justify-between border-b border-white/10 px-4 py-3.5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-white">{selectedNode.name}</h3>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                        STATUS_META[selectedNode.status].bg
                      } ${STATUS_META[selectedNode.status].color} ${
                        STATUS_META[selectedNode.status].border
                      }`}
                    >
                      {selectedNode.status_label}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#A0AEC0]">
                    Kel. {selectedNode.kelurahan} ({selectedNode.id})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="rounded-[12px] p-1 text-[#A0AEC0] hover:bg-white/10"
                  aria-label="Tutup detail TPS"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto p-4">
                {selectedNode.anomaly_reason ? (
                  <div className="rounded-[12px] border border-[#9F7AEA]/40 bg-[#9F7AEA]/15 px-3 py-2.5 text-xs leading-relaxed text-[#B794F4]">
                    <strong>Pembacaan tidak wajar:</strong> {selectedNode.anomaly_reason}. Titik ini
                    dikecualikan otomatis dari rute truk sampai sensor diperiksa.
                  </div>
                ) : null}

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-[12px] bg-white/5 p-3">
                    <div className="text-[11px] text-[#A0AEC0]">Kepenuhan Bak</div>
                    <div className="mt-0.5 text-lg font-bold text-white tabular-nums">
                      {selectedNode.fill_pct}%
                    </div>
                    <div className="text-[11px] text-[#A0AEC0] tabular-nums">
                      {selectedNode.volume_m3} dari {selectedNode.capacity_m3} m³
                    </div>
                  </div>
                  <div className="rounded-[12px] bg-white/5 p-3">
                    <div className="text-[11px] text-[#A0AEC0]">Jarak ke Sampah</div>
                    <div className="mt-0.5 text-lg font-bold text-white tabular-nums">
                      {selectedNode.distance_cm} cm
                    </div>
                    <div className="text-[11px] text-[#A0AEC0] tabular-nums">
                      Tinggi bak {selectedNode.bin_height_cm} cm
                    </div>
                  </div>
                  <div className="rounded-[12px] bg-white/5 p-3">
                    <div className="flex items-center gap-1 text-[11px] text-[#A0AEC0]">
                      {selectedNode.low_battery ? (
                        <BatteryLow className="h-3.5 w-3.5 text-[#FF6B6B]" />
                      ) : (
                        <BatteryMedium className="h-3.5 w-3.5 text-[#2CD9FF]" />
                      )}
                      Daya Baterai Surya
                    </div>
                    <div
                      className={`mt-0.5 text-base font-semibold tabular-nums ${
                        selectedNode.low_battery ? 'text-[#FF6B6B]' : 'text-white'
                      }`}
                    >
                      {selectedNode.battery_pct}%
                    </div>
                  </div>
                  <div className="rounded-[12px] bg-white/5 p-3">
                    <div className="flex items-center gap-1 text-[11px] text-[#A0AEC0]">
                      <Thermometer className="h-3.5 w-3.5 text-[#2CD9FF]" />
                      Suhu &amp; Sinyal Radio
                    </div>
                    <div className="mt-0.5 text-base font-semibold text-white tabular-nums">
                      {selectedNode.temp_c}°C
                    </div>
                    <div className="text-[11px] text-[#A0AEC0] tabular-nums">
                      {selectedNode.rssi_dbm} dBm (SNR {selectedNode.snr_db})
                    </div>
                  </div>
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold text-white">
                      Tren kepenuhan 48 jam terakhir
                    </span>
                    <span className="text-[11px] text-[#A0AEC0]">
                      {formatTimeWib(selectedNode.recorded_at)}
                    </span>
                  </div>
                  <div className="h-[175px] w-full rounded-[12px] border border-white/10 bg-white/[0.03] p-2">
                    {loadingHist ? (
                      <div className="flex h-full items-center justify-center text-xs text-[#A0AEC0]">
                        Memuat riwayat...
                      </div>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={history}>
                          <defs>
                            <linearGradient id="vuiFill" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#0075FF" stopOpacity={0.65} />
                              <stop offset="100%" stopColor="#0075FF" stopOpacity={0.02} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                          <XAxis
                            dataKey="recorded_at"
                            tickFormatter={formatShortHour}
                            tick={{ fontSize: 10, fill: '#A0AEC0' }}
                            minTickGap={26}
                          />
                          <YAxis
                            domain={[0, 100]}
                            tick={{ fontSize: 10, fill: '#A0AEC0' }}
                            unit="%"
                            width={34}
                          />
                          <Tooltip
                            labelFormatter={(v) => formatTimeWib(String(v))}
                            formatter={(val: unknown) => [`${val}%`, 'Kepenuhan']}
                          />
                          <ReferenceLine
                            y={selectedNode.alarm_threshold_pct}
                            stroke="#F5365C"
                            strokeDasharray="4 4"
                          />
                          <Area
                            type="monotone"
                            dataKey="fill_pct"
                            stroke="#2CD9FF"
                            fill="url(#vuiFill)"
                            fillOpacity={1}
                            strokeWidth={2}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>

                <div className="space-y-1 rounded-[12px] border border-white/10 bg-white/[0.03] px-3 py-2.5 text-[11px] leading-relaxed text-[#A0AEC0]">
                  <div>
                    <strong>Alamat:</strong> {selectedNode.address}
                  </div>
                  <div>
                    <strong>Sumber titik:</strong> {selectedNode.data_origin}
                  </div>
                  <div>
                    <strong>ID perangkat sensor:</strong> {selectedNode.dev_eui} (JSN-SR04T)
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex h-full flex-col">
              <div className="flex items-center justify-between border-b border-white/10 px-4 py-3.5">
                <div>
                  <h3 className="text-sm font-semibold text-white">Peringatan Perlu Tindakan</h3>
                  <p className="mt-0.5 text-xs text-[#A0AEC0]">
                    Otomatis saat bak ≥{overview?.config.alarm_threshold_pct ?? 80}%, terputus &gt;
                    {overview?.config.offline_hours ?? 3} jam, atau baterai lemah
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onJumpToVrp}
                  className="shrink-0 rounded-[12px] bg-[#0075FF] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0060D1]"
                >
                  Susun Rute
                </button>
              </div>

              <div className="flex-1 divide-y divide-white/10 overflow-y-auto">
                {(overview?.active_alarms ?? []).length === 0 ? (
                  <div className="p-6 text-center text-xs text-[#A0AEC0]">
                    Seluruh 20 TPS dalam kondisi aman dan terpantau aktif.
                  </div>
                ) : (
                  overview!.active_alarms.map((al) => (
                    <button
                      key={al.id}
                      type="button"
                      onClick={() => setSelectedId(al.tps_id)}
                      className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-white/5"
                    >
                      <div className="mt-0.5">
                        {al.alarm_type === 'FULL_THRESHOLD' ? (
                          <AlertTriangle className="h-4 w-4 text-[#FF6B6B]" />
                        ) : al.alarm_type === 'OFFLINE' ? (
                          <WifiOff className="h-4 w-4 text-[#A0AEC0]" />
                        ) : al.alarm_type === 'LOW_BATTERY' ? (
                          <BatteryLow className="h-4 w-4 text-[#F6AD55]" />
                        ) : (
                          <Radio className="h-4 w-4 text-[#B794F4]" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-semibold text-white">
                            {al.tps_name}
                          </span>
                          <span className="shrink-0 text-[11px] font-medium text-[#A0AEC0] tabular-nums">
                            {al.tps_id}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs leading-relaxed text-[#A0AEC0]">{al.message}</p>
                        <div className="mt-1 flex items-center gap-1 text-[11px] text-[#718096]">
                          <Clock className="h-3 w-3" /> Kel. {al.kelurahan}
                        </div>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Tabel Daftar 20 TPS */}
      <div className="overflow-hidden vui-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-5 py-3.5">
          <div>
            <h3 className="text-[17px] font-bold text-white">
              Daftar 20 TPS Wilayah Pilot Kedungkandang
            </h3>
            <p className="mt-0.5 text-xs text-[#A0AEC0]">
              Terdiri dari 10 TPS eksisting hasil pemetaan Malang dan 10 titik perluasan pada
              kelurahan prioritas
            </p>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="rounded-[12px] border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10"
          >
            Segarkan data
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-white/10 text-[10px] uppercase tracking-wider text-[#A0AEC0]">
              <tr>
                <th className="px-5 py-3 font-semibold">Nama TPS</th>
                <th className="px-3 py-3 font-semibold">Kelurahan</th>
                <th className="px-3 py-3 font-semibold">Kondisi</th>
                <th className="px-3 py-3 font-semibold">Kepenuhan</th>
                <th className="px-3 py-3 font-semibold">Jarak Sensor</th>
                <th className="px-3 py-3 font-semibold">Baterai</th>
                <th className="px-3 py-3 font-semibold">Pembaruan Terakhir</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {filteredNodes.map((n) => {
                const meta = STATUS_META[n.status];
                return (
                  <tr
                    key={n.id}
                    onClick={() => setSelectedId(n.id)}
                    className={`cursor-pointer transition-colors hover:bg-white/5 ${
                      selectedId === n.id ? 'bg-[#0075FF]/15' : ''
                    }`}
                  >
                    <td className="px-5 py-3">
                      <div className="font-semibold text-white">{n.name}</div>
                      <div className="text-[11px] text-[#A0AEC0]">{n.id}</div>
                    </td>
                    <td className="px-3 py-3 text-white">{n.kelurahan}</td>
                    <td className="px-3 py-3">
                      <span
                        className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-medium ${meta.bg} ${meta.color} ${meta.border}`}
                      >
                        {n.status_label}
                      </span>
                    </td>
                    <td className="px-3 py-3 tabular-nums">
                      <div className="flex items-center gap-2.5">
                        <div className="h-2 w-16 overflow-hidden rounded-full bg-white/10">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.min(100, n.fill_pct)}%`,
                              backgroundColor: meta.hex,
                            }}
                          />
                        </div>
                        <span className="font-semibold text-white">{n.fill_pct}%</span>
                      </div>
                    </td>
                    <td className="px-3 py-3 tabular-nums text-white">{n.distance_cm} cm</td>
                    <td className="px-3 py-3 tabular-nums">
                      <span className={n.low_battery ? 'font-semibold text-[#FF6B6B]' : 'text-white'}>
                        {n.battery_pct}%
                      </span>
                    </td>
                    <td className="px-3 py-3 text-xs text-[#A0AEC0] tabular-nums">
                      {formatTimeWib(n.recorded_at)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
