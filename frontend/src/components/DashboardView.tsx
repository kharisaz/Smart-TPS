import { useEffect, useMemo, useState } from 'react';
import { CircleMarker, MapContainer, Popup, TileLayer } from 'react-leaflet';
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
  Clock,
  MessageSquareWarning,
  Radio,
  ShieldAlert,
  Thermometer,
  WifiOff,
  X,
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

const KEDUNGKANDANG_CENTER: [number, number] = [-8.002, 112.654];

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
        <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3.5 text-sm text-[#991B1B]">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#DC2626]" />
            <div>
              <div className="font-semibold">
                Dugaan Gangguan Jaringan Utama (Gateway LoRaWAN)
              </div>
              <p className="mt-0.5 text-xs leading-relaxed text-[#7F1D1D]">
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
        <div className="rounded-xl border border-[#DDE3E0] bg-white px-4 py-3.5">
          <div className="text-xs font-medium text-[#4B5B56]">
            TPS Penuh (≥{overview?.config.alarm_threshold_pct ?? 80}%)
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-[#B91C1C] tabular-nums">{counts.critical}</span>
            <span className="text-xs text-[#4B5B56]">perlu segera diangkut</span>
          </div>
        </div>

        <div className="rounded-xl border border-[#DDE3E0] bg-white px-4 py-3.5">
          <div className="text-xs font-medium text-[#4B5B56]">TPS Hampir Penuh</div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-[#B45309] tabular-nums">{counts.warning}</span>
            <span className="text-xs text-[#4B5B56]">Aman: {counts.safe} TPS</span>
          </div>
        </div>

        <div className="rounded-xl border border-[#DDE3E0] bg-white px-4 py-3.5">
          <div className="text-xs font-medium text-[#4B5B56]">Perlu Cek Sensor</div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-[#475569] tabular-nums">
              {counts.offline + counts.anomaly}
            </span>
            <span className="text-xs text-[#4B5B56]">
              {counts.offline} terputus, {counts.anomaly} tak wajar
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-[#DDE3E0] bg-white px-4 py-3.5">
          <div className="text-xs font-medium text-[#4B5B56]">Rata-rata Kepenuhan</div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-[#15201D] tabular-nums">
              {overview?.summary.avg_fill_pct ?? 0}%
            </span>
            <span className="text-xs text-[#4B5B56] tabular-nums">
              ~{overview?.summary.estimated_volume_m3 ?? 0} m³
            </span>
          </div>
        </div>

        <div className="col-span-2 rounded-xl border border-[#DDE3E0] bg-white px-4 py-3.5 lg:col-span-1">
          <div className="text-xs font-medium text-[#4B5B56]">Peringatan &amp; Laporan</div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-[#0F5C4A] tabular-nums">
              {overview?.summary.active_alarm_count ?? 0}
            </span>
            <button
              type="button"
              onClick={onJumpToWarga}
              className="text-xs font-medium text-[#0F5C4A] hover:underline"
            >
              {overview?.summary.pending_reports_count ?? 0} laporan baru
            </button>
          </div>
        </div>
      </div>

      {/* Peta GIS + Panel Detail */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="flex flex-col overflow-hidden rounded-xl border border-[#DDE3E0] bg-white xl:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DDE3E0] px-5 py-3.5">
            <div>
              <h2 className="text-[15px] font-semibold text-[#15201D]">
                Peta Kondisi 20 TPS Kecamatan Kedungkandang
              </h2>
              <p className="mt-0.5 text-xs text-[#4B5B56]">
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
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                    statusFilter === key
                      ? 'bg-[#0F5C4A] text-white'
                      : 'bg-[#F3F5F4] text-[#4B5B56] hover:bg-[#E6ECE9]'
                  }`}
                >
                  {label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setShowReportsLayer((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                  showReportsLayer
                    ? 'border-[#93C5FD] bg-[#EFF6FF] text-[#1D4ED8]'
                    : 'border-[#DDE3E0] bg-white text-[#4B5B56]'
                }`}
              >
                <MessageSquareWarning className="h-3 w-3" />
                Laporan Warga ({activeReports.length})
              </button>
            </div>
          </div>

          <div className="relative h-[480px] w-full">
            <MapContainer
              center={KEDUNGKANDANG_CENTER}
              zoom={13}
              className="h-full w-full"
              scrollWheelZoom
            >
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
                    color: '#0A4336',
                    fillColor: '#0F5C4A',
                    fillOpacity: 0.92,
                    weight: 2,
                  }}
                >
                  <Popup>
                    <div className="text-xs leading-relaxed">
                      <div className="font-semibold text-[#0F5C4A]">{overview.depot.name}</div>
                      <div className="text-[#4B5B56]">{overview.depot.kelurahan}</div>
                      <div className="mt-1 text-[11px] text-[#4B5B56]">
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
                        color: '#1D4ED8',
                        fillColor: '#60A5FA',
                        fillOpacity: 0.9,
                        weight: 2,
                        dashArray: '3 2',
                      }}
                    >
                      <Popup>
                        <div className="min-w-[190px] text-xs leading-relaxed">
                          <div className="font-semibold text-[#1D4ED8]">
                            Laporan Warga ({rep.ticket_no})
                          </div>
                          <div className="text-[#15201D]">
                            {rep.category} — Kel. {rep.kelurahan}
                          </div>
                          <p className="mt-1 text-[11px] text-[#4B5B56]">{rep.description}</p>
                          <div className="mt-1.5 inline-block rounded bg-[#EFF6FF] px-2 py-0.5 text-[11px] font-medium text-[#1D4ED8]">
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
                      color: isSelected ? '#15201D' : '#FFFFFF',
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
                          <span className="font-semibold text-[#15201D]">{tps.name}</span>
                          <span className="text-[11px] font-medium text-[#4B5B56] tabular-nums">
                            {tps.id}
                          </span>
                        </div>
                        <div className="text-[#4B5B56]">Kel. {tps.kelurahan}</div>
                        <div className="mt-2 grid grid-cols-2 gap-1.5 border-t border-[#E6ECE9] pt-2">
                          <div>
                            <span className="text-[#4B5B56]">Isi bak:</span>{' '}
                            <strong className="tabular-nums">{tps.fill_pct}%</strong>
                          </div>
                          <div>
                            <span className="text-[#4B5B56]">Jarak:</span>{' '}
                            <strong className="tabular-nums">{tps.distance_cm} cm</strong>
                          </div>
                          <div>
                            <span className="text-[#4B5B56]">Baterai:</span>{' '}
                            <strong className="tabular-nums">{tps.battery_pct}%</strong>
                          </div>
                          <div>
                            <span className="text-[#4B5B56]">Status:</span>{' '}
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
            <div className="pointer-events-auto absolute bottom-3 left-3 z-[400] flex flex-wrap items-center gap-3 rounded-lg border border-[#DDE3E0] bg-white/95 px-3 py-1.5 text-[11px] text-[#15201D] backdrop-blur-sm">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#DC2626]" /> Penuh
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#D97706]" /> Waspada
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#16A34A]" /> Aman
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#64748B]" /> Terputus
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#9333EA]" /> Anomali
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full border border-[#1D4ED8] bg-[#60A5FA]" />{' '}
                Laporan Warga
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#0F5C4A]" /> TPA Supit Urang
              </span>
            </div>
          </div>
        </div>

        {/* Panel Kanan: Detail TPS terpilih atau Daftar Peringatan */}
        <div className="flex flex-col overflow-hidden rounded-xl border border-[#DDE3E0] bg-white xl:col-span-4">
          {selectedNode ? (
            <div className="flex h-full flex-col">
              <div className="flex items-start justify-between border-b border-[#DDE3E0] px-4 py-3.5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-[#15201D]">{selectedNode.name}</h3>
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
                  <p className="mt-1 text-xs text-[#4B5B56]">
                    Kel. {selectedNode.kelurahan} ({selectedNode.id})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="rounded-lg p-1 text-[#4B5B56] hover:bg-[#F3F5F4]"
                  aria-label="Tutup detail TPS"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto p-4">
                {selectedNode.anomaly_reason ? (
                  <div className="rounded-lg border border-[#D8B4FE] bg-[#F3E8FF] px-3 py-2.5 text-xs leading-relaxed text-[#6B21A8]">
                    <strong>Pembacaan tidak wajar:</strong> {selectedNode.anomaly_reason}. Titik ini
                    dikecualikan otomatis dari rute truk sampai sensor diperiksa.
                  </div>
                ) : null}

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-lg bg-[#F3F5F4] p-3">
                    <div className="text-[11px] text-[#4B5B56]">Kepenuhan Bak</div>
                    <div className="mt-0.5 text-lg font-bold text-[#15201D] tabular-nums">
                      {selectedNode.fill_pct}%
                    </div>
                    <div className="text-[11px] text-[#4B5B56] tabular-nums">
                      {selectedNode.volume_m3} dari {selectedNode.capacity_m3} m³
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#F3F5F4] p-3">
                    <div className="text-[11px] text-[#4B5B56]">Jarak ke Sampah</div>
                    <div className="mt-0.5 text-lg font-bold text-[#15201D] tabular-nums">
                      {selectedNode.distance_cm} cm
                    </div>
                    <div className="text-[11px] text-[#4B5B56] tabular-nums">
                      Tinggi bak {selectedNode.bin_height_cm} cm
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#F3F5F4] p-3">
                    <div className="flex items-center gap-1 text-[11px] text-[#4B5B56]">
                      {selectedNode.low_battery ? (
                        <BatteryLow className="h-3.5 w-3.5 text-[#B91C1C]" />
                      ) : (
                        <BatteryMedium className="h-3.5 w-3.5 text-[#0F5C4A]" />
                      )}
                      Daya Baterai Surya
                    </div>
                    <div
                      className={`mt-0.5 text-base font-semibold tabular-nums ${
                        selectedNode.low_battery ? 'text-[#B91C1C]' : 'text-[#15201D]'
                      }`}
                    >
                      {selectedNode.battery_pct}%
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#F3F5F4] p-3">
                    <div className="flex items-center gap-1 text-[11px] text-[#4B5B56]">
                      <Thermometer className="h-3.5 w-3.5 text-[#0F5C4A]" />
                      Suhu &amp; Sinyal Radio
                    </div>
                    <div className="mt-0.5 text-base font-semibold text-[#15201D] tabular-nums">
                      {selectedNode.temp_c}°C
                    </div>
                    <div className="text-[11px] text-[#4B5B56] tabular-nums">
                      {selectedNode.rssi_dbm} dBm (SNR {selectedNode.snr_db})
                    </div>
                  </div>
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#15201D]">
                      Tren kepenuhan 48 jam terakhir
                    </span>
                    <span className="text-[11px] text-[#4B5B56]">
                      {formatTimeWib(selectedNode.recorded_at)}
                    </span>
                  </div>
                  <div className="h-[175px] w-full rounded-lg border border-[#DDE3E0] bg-[#FAFBFB] p-2">
                    {loadingHist ? (
                      <div className="flex h-full items-center justify-center text-xs text-[#4B5B56]">
                        Memuat riwayat...
                      </div>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={history}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E6ECE9" />
                          <XAxis
                            dataKey="recorded_at"
                            tickFormatter={formatShortHour}
                            tick={{ fontSize: 10, fill: '#4B5B56' }}
                            minTickGap={26}
                          />
                          <YAxis
                            domain={[0, 100]}
                            tick={{ fontSize: 10, fill: '#4B5B56' }}
                            unit="%"
                            width={34}
                          />
                          <Tooltip
                            labelFormatter={(v) => formatTimeWib(String(v))}
                            formatter={(val: unknown) => [`${val}%`, 'Kepenuhan']}
                          />
                          <ReferenceLine
                            y={selectedNode.alarm_threshold_pct}
                            stroke="#DC2626"
                            strokeDasharray="4 4"
                          />
                          <Area
                            type="monotone"
                            dataKey="fill_pct"
                            stroke="#0F5C4A"
                            fill="#0F5C4A"
                            fillOpacity={0.14}
                            strokeWidth={2}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>

                <div className="space-y-1 rounded-lg border border-[#DDE3E0] bg-[#FAFBFB] px-3 py-2.5 text-[11px] leading-relaxed text-[#4B5B56]">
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
              <div className="flex items-center justify-between border-b border-[#DDE3E0] px-4 py-3.5">
                <div>
                  <h3 className="text-sm font-semibold text-[#15201D]">Peringatan Perlu Tindakan</h3>
                  <p className="mt-0.5 text-xs text-[#4B5B56]">
                    Otomatis saat bak ≥{overview?.config.alarm_threshold_pct ?? 80}%, terputus &gt;
                    {overview?.config.offline_hours ?? 3} jam, atau baterai lemah
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onJumpToVrp}
                  className="shrink-0 rounded-lg bg-[#0F5C4A] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0A4336]"
                >
                  Susun Rute
                </button>
              </div>

              <div className="flex-1 divide-y divide-[#EDF1EF] overflow-y-auto">
                {(overview?.active_alarms ?? []).length === 0 ? (
                  <div className="p-6 text-center text-xs text-[#4B5B56]">
                    Seluruh 20 TPS dalam kondisi aman dan terpantau aktif.
                  </div>
                ) : (
                  overview!.active_alarms.map((al) => (
                    <button
                      key={al.id}
                      type="button"
                      onClick={() => setSelectedId(al.tps_id)}
                      className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-[#F8FAF9]"
                    >
                      <div className="mt-0.5">
                        {al.alarm_type === 'FULL_THRESHOLD' ? (
                          <AlertTriangle className="h-4 w-4 text-[#B91C1C]" />
                        ) : al.alarm_type === 'OFFLINE' ? (
                          <WifiOff className="h-4 w-4 text-[#475569]" />
                        ) : al.alarm_type === 'LOW_BATTERY' ? (
                          <BatteryLow className="h-4 w-4 text-[#B45309]" />
                        ) : (
                          <Radio className="h-4 w-4 text-[#7E22CE]" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-semibold text-[#15201D]">
                            {al.tps_name}
                          </span>
                          <span className="shrink-0 text-[11px] font-medium text-[#4B5B56] tabular-nums">
                            {al.tps_id}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs leading-relaxed text-[#4B5B56]">{al.message}</p>
                        <div className="mt-1 flex items-center gap-1 text-[11px] text-[#6B7B76]">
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
      <div className="overflow-hidden rounded-xl border border-[#DDE3E0] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DDE3E0] px-5 py-3.5">
          <div>
            <h3 className="text-[15px] font-semibold text-[#15201D]">
              Daftar 20 TPS Wilayah Pilot Kedungkandang
            </h3>
            <p className="mt-0.5 text-xs text-[#4B5B56]">
              Terdiri dari 10 TPS eksisting hasil pemetaan Malang dan 10 titik perluasan pada
              kelurahan prioritas
            </p>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="rounded-lg border border-[#DDE3E0] bg-white px-3 py-1.5 text-xs font-medium text-[#15201D] hover:bg-[#F3F5F4]"
          >
            Segarkan data
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-[#DDE3E0] bg-[#F8FAF9] text-xs text-[#4B5B56]">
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
            <tbody className="divide-y divide-[#EDF1EF]">
              {filteredNodes.map((n) => {
                const meta = STATUS_META[n.status];
                return (
                  <tr
                    key={n.id}
                    onClick={() => setSelectedId(n.id)}
                    className={`cursor-pointer transition-colors hover:bg-[#F8FAF9] ${
                      selectedId === n.id ? 'bg-[#EDF7F4]' : ''
                    }`}
                  >
                    <td className="px-5 py-3">
                      <div className="font-semibold text-[#15201D]">{n.name}</div>
                      <div className="text-[11px] text-[#4B5B56]">{n.id}</div>
                    </td>
                    <td className="px-3 py-3 text-[#15201D]">{n.kelurahan}</td>
                    <td className="px-3 py-3">
                      <span
                        className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-medium ${meta.bg} ${meta.color} ${meta.border}`}
                      >
                        {n.status_label}
                      </span>
                    </td>
                    <td className="px-3 py-3 tabular-nums">
                      <div className="flex items-center gap-2.5">
                        <div className="h-2 w-16 overflow-hidden rounded-full bg-[#E6ECE9]">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.min(100, n.fill_pct)}%`,
                              backgroundColor: meta.hex,
                            }}
                          />
                        </div>
                        <span className="font-semibold text-[#15201D]">{n.fill_pct}%</span>
                      </div>
                    </td>
                    <td className="px-3 py-3 tabular-nums text-[#15201D]">{n.distance_cm} cm</td>
                    <td className="px-3 py-3 tabular-nums">
                      <span className={n.low_battery ? 'font-semibold text-[#B91C1C]' : 'text-[#15201D]'}>
                        {n.battery_pct}%
                      </span>
                    </td>
                    <td className="px-3 py-3 text-xs text-[#4B5B56] tabular-nums">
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
