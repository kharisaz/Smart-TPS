import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../api';
import type { CitizenReport, OverviewResponse, TelemetryPoint, TpsNode } from '../types';
import { STATUS_META, formatShortHour, formatTimeWib } from '../utils/format';
import { Uicon } from './Uicon';

interface Props {
  overview: OverviewResponse | null;
  nodes: TpsNode[];
  reports: CitizenReport[];
  kelurahanFilter: string;
  searchQuery: string;
  onClearFilters: () => void;
  onRefresh: () => void;
  onJumpToVrp: () => void;
  onJumpToWarga: () => void;
}

type BasemapMode = 'satellite' | 'osm';

const BASEMAPS: Record<BasemapMode, { label: string; url: string; attribution: string }> = {
  satellite: {
    label: 'Citra Satelit',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri World Imagery',
  },
  osm: {
    label: 'Peta Jalan',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  },
};

const KEDUNGKANDANG_CENTER: [number, number] = [-8.002, 112.654];

/** Creates the concentric glowing halo pin + optional frosted callout badge (Reference Map Style) */
function createTpsMarkerIcon(
  node: TpsNode,
  isSelected: boolean,
  calloutText: string | null
): L.DivIcon {
  const meta = STATUS_META[node.status];
  const pulse =
    node.status === 'critical'
      ? `<span class="tps-pulse-ring" style="position:absolute;inset:-6px;border-radius:9999px;background:${meta.hex};"></span>`
      : '';
  const ringBorder = isSelected ? '3px solid #0F2A1D' : '2.5px solid #FFFFFF';
  const size = isSelected ? 30 : 24;
  const dotSize = isSelected ? 11 : 9;

  const calloutHtml = calloutText
    ? `<div style="position:absolute;top:50%;right:calc(100% + 10px);transform:translateY(-50%);white-space:nowrap;padding:5px 11px;border-radius:13px;background:rgba(255,255,255,0.84);backdrop-filter:blur(8px);border:1px solid rgba(255,255,255,0.9);box-shadow:0 8px 20px rgba(15,42,29,0.18);font-size:11px;font-weight:700;color:#0F2A1D;pointer-events:none;">
        ${calloutText}
      </div>`
    : '';

  return L.divIcon({
    className: 'tps-div-icon',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
    html: `
      <div style="position:relative;width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;">
        ${pulse}
        <span style="position:absolute;inset:0;border-radius:9999px;background:${meta.halo};border:${ringBorder};box-shadow:0 4px 12px rgba(15,42,29,0.28);"></span>
        <span style="position:relative;width:${dotSize}px;height:${dotSize}px;border-radius:9999px;background:${meta.hex};"></span>
        ${calloutHtml}
      </div>
    `,
  });
}

function createDepotIcon(): L.DivIcon {
  return L.divIcon({
    className: 'tps-div-icon',
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -16],
    html: `
      <div style="width:32px;height:32px;border-radius:11px;background:#0F2A1D;border:2.5px solid #E3EED4;box-shadow:0 6px 16px rgba(15,42,29,0.35);display:flex;align-items:center;justify-content:center;color:#E3EED4;font-size:10px;font-weight:800;">
        TPA
      </div>
    `,
  });
}

function createReportIcon(): L.DivIcon {
  return L.divIcon({
    className: 'tps-div-icon',
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    popupAnchor: [0, -11],
    html: `
      <div style="width:22px;height:22px;border-radius:9999px;background:rgba(59,130,246,0.32);border:2px solid #FFFFFF;box-shadow:0 4px 10px rgba(29,78,216,0.3);display:flex;align-items:center;justify-content:center;">
        <span style="width:8px;height:8px;border-radius:9999px;background:#2563EB;"></span>
      </div>
    `,
  });
}

/** Custom floating map controller matching the bottom-right zoom pill & center action in the reference */
function MapCustomControls({
  center,
  showReports,
  onToggleReports,
  reportsCount,
}: {
  center: [number, number];
  showReports: boolean;
  onToggleReports: () => void;
  reportsCount: number;
}) {
  const map = useMap();

  return (
    <div className="pointer-events-auto absolute right-3.5 bottom-4 z-[450] flex flex-col items-center gap-2.5">
      <button
        type="button"
        onClick={onToggleReports}
        title={`Layer Laporan Warga (${reportsCount} aktif)`}
        aria-label="Tampilkan atau sembunyikan titik laporan warga"
        className={`flex h-10 w-10 items-center justify-center rounded-full shadow-lg transition-colors ${
          showReports
            ? 'bg-[#0F2A1D] text-[#E3EED4]'
            : 'bg-white/95 text-[#0F2A1D] hover:bg-[#E3EED4]'
        }`}
      >
        <Uicon name="comment-exclamation" className="text-sm" />
      </button>

      <button
        type="button"
        onClick={() => map.setView(center, 13, { animate: true })}
        title="Pusatkan peta ke Kec. Kedungkandang"
        aria-label="Pusatkan peta"
        className="flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-[#0F2A1D] shadow-lg transition-colors hover:bg-[#E3EED4]"
      >
        <Uicon name="navigation" className="text-sm text-[#375534]" />
      </button>

      <div className="flex flex-col overflow-hidden rounded-full bg-white/95 shadow-lg">
        <button
          type="button"
          onClick={() => map.zoomIn()}
          aria-label="Perbesar peta"
          className="flex h-10 w-10 items-center justify-center border-b border-[#ECF1EA] text-sm font-bold text-[#0F2A1D] hover:bg-[#F5F7F4]"
        >
          <Uicon name="plus-small" className="text-base" />
        </button>
        <button
          type="button"
          onClick={() => map.zoomOut()}
          aria-label="Perkecil peta"
          className="flex h-10 w-10 items-center justify-center text-lg font-medium text-[#0F2A1D] hover:bg-[#F5F7F4]"
        >
          −
        </button>
      </div>
    </div>
  );
}

export function DashboardView({
  overview,
  nodes,
  reports,
  kelurahanFilter,
  searchQuery,
  onClearFilters,
  onRefresh,
  onJumpToVrp,
  onJumpToWarga,
}: Props) {
  const [statusFilter, setStatusFilter] = useState<'all' | TpsNode['status']>('all');
  const [basemap, setBasemap] = useState<BasemapMode>('satellite');
  const [showReportsLayer, setShowReportsLayer] = useState(true);
  const [expandedMap, setExpandedMap] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [history, setHistory] = useState<TelemetryPoint[]>([]);
  const [loadingHist, setLoadingHist] = useState(false);

  const tableSectionRef = useRef<HTMLDivElement | null>(null);

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedId) ?? null,
    [nodes, selectedId]
  );

  const filteredNodes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return nodes.filter((n) => {
      if (statusFilter !== 'all' && n.status !== statusFilter) return false;
      if (kelurahanFilter !== 'ALL' && n.kelurahan !== kelurahanFilter) return false;
      if (
        q &&
        !n.name.toLowerCase().includes(q) &&
        !n.id.toLowerCase().includes(q) &&
        !n.kelurahan.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [nodes, statusFilter, kelurahanFilter, searchQuery]);

  const activeReports = useMemo(
    () =>
      reports.filter(
        (r) => r.status !== 'Selesai Ditangani' && r.status !== 'Ditolak' && r.lat && r.lng
      ),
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

  const totalTps = overview?.summary.total_tps ?? (nodes.length || 20);
  const attentionCount = counts.critical + counts.warning + counts.offline + counts.anomaly;
  const activeSensorCount = Math.max(0, totalTps - counts.offline - counts.anomaly);
  const safeRatioPct = Math.round((counts.safe / Math.max(1, totalTps)) * 100);

  // Aggregate IoT environmental telemetry
  const { avgTemp, avgBattery, topPriorityNodes } = useMemo(() => {
    const valid = nodes.filter((n) => n.status !== 'offline');
    const tempSum = valid.reduce((acc, n) => acc + (n.temp_c || 28), 0);
    const battSum = nodes.reduce((acc, n) => acc + (n.battery_pct || 85), 0);
    const sorted = [...nodes]
      .filter((n) => n.status !== 'offline' && n.status !== 'anomaly')
      .sort((a, b) => b.fill_pct - a.fill_pct)
      .slice(0, 3);
    return {
      avgTemp: valid.length ? (tempSum / valid.length).toFixed(1) : '28.0',
      avgBattery: nodes.length ? Math.round(battSum / nodes.length) : 88,
      topPriorityNodes: sorted,
    };
  }, [nodes]);

  // Donut Performance Segments (Botanical Palette)
  const donutData = useMemo(() => {
    const safe = counts.safe;
    const warn = counts.warning;
    const action = counts.critical + counts.offline + counts.anomaly;
    return [
      { name: 'Aman (<60%)', value: Math.max(safe, 0), color: '#375534' },
      { name: 'Waspada', value: Math.max(warn, 0), color: '#6B9071' },
      { name: 'Perlu Tindakan', value: Math.max(action, 0), color: '#AEC3B0' },
    ];
  }, [counts]);

  const serviceScorePct = useMemo(() => {
    // Weighted operational readiness score
    const weighted = counts.safe * 100 + counts.warning * 68 + counts.critical * 20;
    return Math.round(weighted / Math.max(1, totalTps));
  }, [counts, totalTps]);

  // Pick up to 3 representative map callout labels (just like reference map floating badges)
  const calloutByTpsId = useMemo(() => {
    const map = new Map<string, string>();
    const topCrit = filteredNodes.find((n) => n.status === 'critical');
    const topWarn = filteredNodes.find((n) => n.status === 'warning');
    const topSafe = filteredNodes.find((n) => n.status === 'safe');
    if (topCrit) {
      map.set(
        topCrit.id,
        counts.critical > 1
          ? `${counts.critical} TPS perlu angkut`
          : `Penuh: ${topCrit.fill_pct}%`
      );
    }
    if (topWarn) map.set(topWarn.id, `Waspada: ${topWarn.fill_pct}%`);
    if (topSafe) map.set(topSafe.id, `Aman: ${topSafe.fill_pct}%`);
    if (selectedNode) {
      map.set(selectedNode.id, `${selectedNode.name}: ${selectedNode.fill_pct}%`);
    }
    return map;
  }, [filteredNodes, counts.critical, selectedNode]);

  const depotIcon = useMemo(() => createDepotIcon(), []);
  const reportIcon = useMemo(() => createReportIcon(), []);

  return (
    <div className="space-y-6">
      {/* LoRaWAN Gateway Outage Alert Banner */}
      {overview?.summary.gateway_down ? (
        <div className="flex flex-wrap items-start justify-between gap-3 rounded-[22px] border border-[#FCA5A5] bg-[#FEF2F2] px-5 py-4 text-sm text-[#991B1B]">
          <div className="flex items-start gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#FEE2E2] text-[#DC2626]">
              <Uicon name="shield-exclamation" className="text-lg" />
            </div>
            <div>
              <div className="font-bold">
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

      {/* PRIMARY SPLIT BENTO + ROUNDED MAP WORKSPACE (Matches Reference Image 1:1) */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* LEFT BENTO COLUMN */}
        <div
          className={`flex flex-col gap-4 ${
            expandedMap ? 'xl:col-span-5' : 'xl:col-span-7'
          }`}
        >
          {/* Top Progress Pill + Dark CTA Button */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="bg-hatched-track flex min-h-[48px] flex-1 items-center justify-between rounded-full border border-[#E2EBE0] p-1">
              <button
                type="button"
                onClick={() => setStatusFilter(statusFilter === 'safe' ? 'all' : 'safe')}
                style={{ width: `${Math.min(72, Math.max(44, safeRatioPct))}%` }}
                className="flex h-10 items-center justify-between rounded-full bg-gradient-to-r from-[#375534] to-[#6B9071] px-4 text-xs font-semibold text-white shadow-xs transition-transform hover:brightness-105"
              >
                <span className="truncate">TPS Aman Terkendali</span>
                <span className="ml-2 font-bold tabular-nums">{counts.safe}</span>
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter(statusFilter === 'critical' ? 'all' : 'critical')}
                className="flex flex-1 items-center justify-between px-4 text-xs font-semibold text-[#0F2A1D] hover:text-[#375534]"
              >
                <span className="truncate text-[#526658]">Perlu Perhatian</span>
                <span className="ml-2 font-extrabold text-[#0F2A1D] tabular-nums">
                  {attentionCount}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={onJumpToVrp}
              className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2.5 rounded-full bg-[#0F2A1D] px-5 py-2.5 text-xs font-bold text-white shadow-[0_10px_24px_rgba(15,42,29,0.2)] transition-all hover:bg-[#375534]"
            >
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-[#0F2A1D]">
                <Uicon name="plus-small" className="text-sm font-bold" />
              </span>
              Susun Rute Truk
            </button>
          </div>

          {/* Row 1: 2x2 Bento KPI Grid + IoT Microclimate/Threshold Card */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
            {/* 2x2 Mini Bento Stat Tiles */}
            <div className="grid grid-cols-2 gap-3.5 md:col-span-5">
              <button
                type="button"
                onClick={() => setStatusFilter(statusFilter === 'critical' ? 'all' : 'critical')}
                className={`flex flex-col justify-between rounded-[22px] p-4 text-left transition-colors ${
                  statusFilter === 'critical'
                    ? 'bg-[#FEE2E2]/80 ring-2 ring-[#EF4444]'
                    : 'bg-[#F5F7F4] hover:bg-[#ECF2EA]'
                }`}
              >
                <div className="flex w-full items-center justify-between text-xs font-medium text-[#6B9071]">
                  <span>TPS Penuh</span>
                  <Uicon name="menu-dots" className="text-xs text-[#0F2A1D]" />
                </div>
                <div className="mt-4 flex items-baseline gap-1.5">
                  <span
                    className={`text-[28px] leading-none font-extrabold tabular-nums ${
                      counts.critical > 0 ? 'text-[#B91C1C]' : 'text-[#0F2A1D]'
                    }`}
                  >
                    {counts.critical}
                  </span>
                  <span className="text-xs font-medium text-[#6B9071]">
                    Titik ≥{overview?.config.alarm_threshold_pct ?? 80}%
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter(statusFilter === 'warning' ? 'all' : 'warning')}
                className={`flex flex-col justify-between rounded-[22px] p-4 text-left transition-colors ${
                  statusFilter === 'warning'
                    ? 'bg-[#FEF3C7] ring-2 ring-[#EAB308]'
                    : 'bg-[#F5F7F4] hover:bg-[#ECF2EA]'
                }`}
              >
                <div className="flex w-full items-center justify-between text-xs font-medium text-[#6B9071]">
                  <span>Hampir Penuh</span>
                  <Uicon name="menu-dots" className="text-xs text-[#0F2A1D]" />
                </div>
                <div className="mt-4 flex items-baseline gap-1.5">
                  <span className="text-[28px] leading-none font-extrabold text-[#0F2A1D] tabular-nums">
                    {counts.warning}
                  </span>
                  <span className="text-xs font-medium text-[#6B9071]">Waspada</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className="flex flex-col justify-between rounded-[22px] bg-[#F5F7F4] p-4 text-left transition-colors hover:bg-[#ECF2EA]"
              >
                <div className="flex w-full items-center justify-between text-xs font-medium text-[#6B9071]">
                  <span>Volume Terisi</span>
                  <Uicon name="menu-dots" className="text-xs text-[#0F2A1D]" />
                </div>
                <div className="mt-4 flex items-baseline gap-1.5">
                  <span className="text-[26px] leading-none font-extrabold text-[#0F2A1D] tabular-nums">
                    {overview?.summary.estimated_volume_m3 ?? 0}
                  </span>
                  <span className="text-xs font-medium text-[#6B9071]">m³ Sampah</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter(statusFilter === 'offline' ? 'all' : 'offline')}
                className={`flex flex-col justify-between rounded-[22px] p-4 text-left transition-colors ${
                  statusFilter === 'offline'
                    ? 'bg-[#E3EED4] ring-2 ring-[#375534]'
                    : 'bg-[#F5F7F4] hover:bg-[#ECF2EA]'
                }`}
              >
                <div className="flex w-full items-center justify-between text-xs font-medium text-[#6B9071]">
                  <span>Sensor Aktif</span>
                  <Uicon name="menu-dots" className="text-xs text-[#0F2A1D]" />
                </div>
                <div className="mt-4 flex items-baseline gap-1.5">
                  <span className="text-[28px] leading-none font-extrabold text-[#0F2A1D] tabular-nums">
                    {activeSensorCount}
                  </span>
                  <span className="text-xs font-medium text-[#6B9071]">/ {totalTps} Unit</span>
                </div>
              </button>
            </div>

            {/* IoT Microclimate & Threshold Spectrum Card (Matches "Weather 30°" Card) */}
            <div className="flex flex-col justify-between rounded-[24px] bg-[#F5F7F4] p-5 md:col-span-7">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-[#0F2A1D]">Telemetri &amp; Iklim Bak</h2>
                  <p className="mt-0.5 text-[11px] text-[#6B9071]">
                    Rata-rata kepenuhan &amp; kondisi sensor surya
                  </p>
                </div>

                <div className="space-y-1.5 text-xs font-semibold text-[#0F2A1D]">
                  <div className="flex items-center gap-2">
                    <Uicon name="clouds-sun" className="text-sm text-[#6B9071]" />
                    <span className="tabular-nums">{avgTemp}°C Suhu Bak</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Uicon name="wind" className="text-sm text-[#6B9071]" />
                    <span>{overview?.summary.gateway_down ? 'LoRa Gangguan' : 'LoRaWAN Stabil'}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Uicon name="battery-bolt" className="text-sm text-[#375534]" />
                    <span className="tabular-nums">{avgBattery}% Surya</span>
                  </div>
                </div>
              </div>

              <div className="my-2 text-center">
                <div className="text-3xl font-extrabold tracking-tight text-[#0F2A1D] tabular-nums">
                  {overview?.summary.avg_fill_pct ?? 0}%
                </div>
                <div className="text-[11px] font-medium text-[#6B9071]">
                  Rata-rata keterisian 20 TPS Pilot
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between px-1 text-[11px] font-semibold text-[#526658] tabular-nums">
                  <span>0%</span>
                  <span>40%</span>
                  <span>60%</span>
                  <span>≥{overview?.config.alarm_threshold_pct ?? 80}%</span>
                </div>
                <div className="flex h-8 w-full gap-1.5">
                  <div
                    style={{ width: `${Math.max(25, safeRatioPct)}%` }}
                    title={`${counts.safe} TPS Aman (<60%)`}
                    className="bg-hatched-green h-full rounded-full shadow-inner transition-all duration-300"
                  />
                  <div
                    style={{ width: `${Math.max(25, 100 - safeRatioPct)}%` }}
                    title={`${attentionCount} TPS Waspada / Penuh`}
                    className="bg-hatched-amber h-full rounded-full shadow-inner transition-all duration-300"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Row 2: Signature Sage Gradient Bar Card ("Soil Health") + Donut Ring Card ("Farm Performance") */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
            {/* Left: Botanical Sage Gradient Priority Capacity Card */}
            <div className="bg-soil-card flex flex-col justify-between rounded-[26px] p-5 text-white shadow-[0_14px_30px_rgba(55,85,52,0.18)] md:col-span-6">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-white">Kapasitas TPS Prioritas</h3>
                  <p className="text-[11px] text-[#E3EED4]/85">
                    Klik baris untuk inspeksi grafik 48 jam
                  </p>
                </div>
                <Uicon name="menu-dots" className="text-sm text-white/90" />
              </div>

              <div className="mt-4 space-y-4">
                {topPriorityNodes.map((item) => {
                  const pct = Math.min(100, Math.max(8, item.fill_pct));
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      className="block w-full rounded-xl p-1 text-left transition-colors hover:bg-white/10"
                    >
                      <div className="relative h-6 w-full overflow-hidden rounded-md bg-white/10">
                        <div
                          style={{
                            width: `${pct}%`,
                            background:
                              'linear-gradient(90deg, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0.96) 100%)',
                          }}
                          className="relative h-full transition-all duration-300"
                        >
                          <span className="absolute top-0 right-0 h-full w-[2.5px] bg-[#0F2A1D]" />
                        </div>
                      </div>
                      <div className="ruler-ticks mt-1 h-1.5 w-full opacity-80" />
                      <div className="mt-1 flex items-center justify-between text-xs">
                        <span className="truncate font-semibold text-[#E3EED4]">
                          {item.name}
                        </span>
                        <span className="ml-2 shrink-0 font-mono text-[11px] font-bold text-white tabular-nums">
                          {item.fill_pct}% · {item.volume_m3} m³
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right: Donut Service Readiness Card */}
            <div className="flex flex-col justify-between rounded-[26px] bg-[#F5F7F4] p-5 md:col-span-6">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-[#0F2A1D]">Kinerja Layanan TPS</h3>
                  <p className="text-[11px] text-[#6B9071]">Proporsi kesiapan daya tampung</p>
                </div>
                <Uicon name="menu-dots" className="text-sm text-[#0F2A1D]" />
              </div>

              <div className="relative mx-auto my-2 h-[185px] w-full max-w-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={donutData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={54}
                      outerRadius={80}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {donutData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: unknown, name: unknown) => [`${val} TPS`, String(name)]}
                    />
                  </PieChart>
                </ResponsiveContainer>

                {/* Center Score Label */}
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-[10px] font-semibold text-[#6B9071]">Skor Layanan</span>
                  <span className="text-2xl font-extrabold text-[#0F2A1D] tabular-nums">
                    {serviceScorePct}%
                  </span>
                </div>

                {/* Floating Callout Badges Around Ring */}
                <span className="pointer-events-none absolute top-3 left-1 rounded-xl bg-white px-2 py-1 text-[11px] font-bold text-[#375534] shadow-xs tabular-nums">
                  {safeRatioPct}%
                </span>
                <span className="pointer-events-none absolute top-4 right-1 rounded-xl bg-white px-2 py-1 text-[11px] font-bold text-[#0F2A1D] shadow-xs tabular-nums">
                  {Math.round((counts.warning / Math.max(1, totalTps)) * 100)}%
                </span>
                <span className="pointer-events-none absolute right-2 bottom-3 rounded-xl bg-white px-2 py-1 text-[11px] font-bold text-[#526658] shadow-xs tabular-nums">
                  {Math.round(
                    ((counts.critical + counts.offline + counts.anomaly) / Math.max(1, totalTps)) *
                      100
                  )}
                  %
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-4 text-[11px] font-semibold text-[#526658]">
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#375534]" /> Aman ({counts.safe})
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#6B9071]" /> Waspada ({counts.warning})
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#AEC3B0]" /> Tindakan (
                  {counts.critical + counts.offline + counts.anomaly})
                </span>
              </div>
            </div>
          </div>

          {/* Row 3: 3 Visual Status Action Cards (Matches Bottom Visual Cards in Reference) */}
          <div className="grid grid-cols-1 gap-3 rounded-[26px] bg-[#F5F7F4] p-3.5 sm:grid-cols-3">
            {/* Card 1: Active Alarms */}
            <button
              type="button"
              onClick={() => {
                if (topPriorityNodes[0]) setSelectedId(topPriorityNodes[0].id);
              }}
              className="group relative flex h-32 flex-col justify-between overflow-hidden rounded-[20px] bg-gradient-to-br from-[#1D3D2B] via-[#375534] to-[#0F2A1D] p-3.5 text-left text-white shadow-xs transition-transform duration-200 hover:-translate-y-0.5"
            >
              <Uicon
                name="recycle"
                className="pointer-events-none absolute -right-3 -bottom-3 text-7xl text-white/10 transition-transform duration-300 group-hover:scale-110"
              />
              <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[#E3EED4] px-2.5 py-1 text-[11px] font-bold text-[#0F2A1D]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#375534]" />
                {overview?.summary.active_alarm_count ?? 0} Alarm Aktif
              </span>
              <div className="relative z-10">
                <div className="text-xs font-bold leading-snug text-white">
                  Pemantauan Sensor Ultrasonik
                </div>
                <div className="mt-0.5 text-[11px] text-[#E3EED4]/80">
                  Klik cek TPS tertinggi
                </div>
              </div>
            </button>

            {/* Card 2: Citizen Reports */}
            <button
              type="button"
              onClick={onJumpToWarga}
              className="group relative flex h-32 flex-col justify-between overflow-hidden rounded-[20px] bg-gradient-to-br from-[#5B4621] via-[#7A5E2B] to-[#2B2415] p-3.5 text-left text-white shadow-xs transition-transform duration-200 hover:-translate-y-0.5"
            >
              <Uicon
                name="comment-exclamation"
                className="pointer-events-none absolute -right-2 -bottom-2 text-7xl text-white/10 transition-transform duration-300 group-hover:scale-110"
              />
              <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[#FEF3C7] px-2.5 py-1 text-[11px] font-bold text-[#78350F]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#D97706]" />
                {overview?.summary.pending_reports_count ?? 0} Laporan Baru
              </span>
              <div className="relative z-10">
                <div className="text-xs font-bold leading-snug text-white">
                  Verifikasi Aduan Warga
                </div>
                <div className="mt-0.5 text-[11px] text-white/75">
                  Tumpukan liar &amp; bak meluber
                </div>
              </div>
            </button>

            {/* Card 3: Jump to 20-TPS Table */}
            <button
              type="button"
              onClick={() => tableSectionRef.current?.scrollIntoView({ behavior: 'smooth' })}
              className="group relative flex h-32 flex-col justify-between overflow-hidden rounded-[20px] bg-gradient-to-br from-[#0F2A1D] via-[#274635] to-[#6B9071] p-3.5 text-left text-white shadow-xs transition-transform duration-200 hover:-translate-y-0.5"
            >
              <Uicon
                name="truck-side"
                className="pointer-events-none absolute -right-2 -bottom-2 text-7xl text-white/12 transition-transform duration-300 group-hover:scale-110"
              />
              <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-[#0F2A1D]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#0F2A1D]" />
                {filteredNodes.length} Titik TPS
              </span>
              <div className="relative z-10">
                <div className="text-xs font-bold leading-snug text-white">
                  Tabel Pilot Kedungkandang
                </div>
                <div className="mt-0.5 text-[11px] text-[#E3EED4]/85">
                  Lihat rincian semua sensor
                </div>
              </div>
            </button>
          </div>
        </div>

        {/* RIGHT TALL ROUNDED GIS MAP COLUMN (Matches Reference Right Map Panel) */}
        <div
          className={`relative flex min-h-[540px] flex-col overflow-hidden rounded-[28px] border border-[#DCE5DC] bg-[#E3EED4]/40 shadow-sm xl:min-h-[670px] ${
            expandedMap ? 'xl:col-span-7' : 'xl:col-span-5'
          }`}
        >
          {/* Floating Top-Left Basemap Pill + Status Filter Pills */}
          <div className="pointer-events-auto absolute top-4 left-4 z-[450] flex max-w-[calc(100%-4.5rem)] flex-wrap items-center gap-2">
            <div className="relative inline-flex items-center">
              <label htmlFor="basemap-select" className="sr-only">
                Pilih tampilan peta
              </label>
              <select
                id="basemap-select"
                value={basemap}
                onChange={(e) => setBasemap(e.target.value as BasemapMode)}
                className="appearance-none rounded-full bg-white/95 py-2 pr-8 pl-4 text-xs font-bold text-[#0F2A1D] shadow-md backdrop-blur-md"
              >
                <option value="satellite">Satelit</option>
                <option value="osm">Peta Jalan</option>
              </select>
              <Uicon
                name="angle-down"
                className="pointer-events-none absolute right-3 text-[11px] text-[#0F2A1D]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1 rounded-full bg-white/90 p-1 shadow-md backdrop-blur-md">
              {(
                [
                  ['all', 'Semua'],
                  ['critical', 'Penuh'],
                  ['warning', 'Waspada'],
                  ['safe', 'Aman'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(key)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors ${
                    statusFilter === key
                      ? 'bg-[#0F2A1D] text-white'
                      : 'text-[#375534] hover:bg-[#E3EED4]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Floating Top-Right Expand Map Toggle (Matches Reference Top-Right Square Button) */}
          <button
            type="button"
            onClick={() => setExpandedMap((v) => !v)}
            title={expandedMap ? 'Kembalikan ukuran peta' : 'Perlebar panel peta'}
            aria-label={expandedMap ? 'Perkecil panel peta' : 'Perlebar panel peta'}
            className="pointer-events-auto absolute top-4 right-4 z-[450] flex h-10 w-10 items-center justify-center rounded-2xl bg-white/95 text-[#0F2A1D] shadow-md backdrop-blur-md transition-colors hover:bg-[#E3EED4]"
          >
            <Uicon name={expandedMap ? 'compress' : 'expand'} className="text-sm" />
          </button>

          {/* Leaflet Map Canvas */}
          <div className="h-full min-h-[540px] w-full flex-1">
            <MapContainer
              center={KEDUNGKANDANG_CENTER}
              zoom={13}
              zoomControl={false}
              className="h-full w-full"
              scrollWheelZoom
            >
              <TileLayer
                key={basemap}
                attribution={BASEMAPS[basemap].attribution}
                url={BASEMAPS[basemap].url}
              />

              <MapCustomControls
                center={KEDUNGKANDANG_CENTER}
                showReports={showReportsLayer}
                onToggleReports={() => setShowReportsLayer((v) => !v)}
                reportsCount={activeReports.length}
              />

              {/* Depot TPA Supit Urang */}
              {overview?.depot ? (
                <Marker
                  position={[overview.depot.lat, overview.depot.lng]}
                  icon={depotIcon}
                >
                  <Popup>
                    <div className="text-xs leading-relaxed">
                      <div className="font-bold text-[#0F2A1D]">{overview.depot.name}</div>
                      <div className="text-[#526658]">Kel. {overview.depot.kelurahan}</div>
                      <div className="mt-1 text-[11px] text-[#375534]">
                        Tujuan akhir pengangkutan sampah Kota Malang
                      </div>
                    </div>
                  </Popup>
                </Marker>
              ) : null}

              {/* Active Citizen Reports Layer */}
              {showReportsLayer
                ? activeReports.map((rep) => (
                    <Marker
                      key={rep.ticket_no}
                      position={[rep.lat!, rep.lng!]}
                      icon={reportIcon}
                    >
                      <Popup>
                        <div className="min-w-[190px] text-xs leading-relaxed">
                          <div className="font-bold text-[#1D4ED8]">
                            Laporan Warga ({rep.ticket_no})
                          </div>
                          <div className="font-medium text-[#0F2A1D]">
                            {rep.category} — Kel. {rep.kelurahan}
                          </div>
                          <p className="mt-1 text-[11px] text-[#526658]">{rep.description}</p>
                          <div className="mt-1.5 inline-block rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[10px] font-bold text-[#1D4ED8]">
                            {rep.status}
                          </div>
                        </div>
                      </Popup>
                    </Marker>
                  ))
                : null}

              {/* 20 Pilot TPS Glowing Halo Markers */}
              {filteredNodes.map((tps) => {
                const meta = STATUS_META[tps.status];
                const isSelected = tps.id === selectedId;
                const callout = calloutByTpsId.get(tps.id) ?? null;
                return (
                  <Marker
                    key={tps.id}
                    position={[tps.lat, tps.lng]}
                    icon={createTpsMarkerIcon(tps, isSelected, callout)}
                    eventHandlers={{
                      click: () => setSelectedId(tps.id),
                    }}
                  >
                    <Popup>
                      <div className="min-w-[200px] text-xs leading-relaxed">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#0F2A1D]">{tps.name}</span>
                          <span className="font-mono text-[11px] font-semibold text-[#6B9071]">
                            {tps.id}
                          </span>
                        </div>
                        <div className="text-[#526658]">Kel. {tps.kelurahan}</div>
                        <div className="mt-2 grid grid-cols-2 gap-1.5 border-t border-[#ECF1EA] pt-2">
                          <div>
                            <span className="text-[#6B9071]">Isi bak:</span>{' '}
                            <strong className="tabular-nums">{tps.fill_pct}%</strong>
                          </div>
                          <div>
                            <span className="text-[#6B9071]">Jarak:</span>{' '}
                            <strong className="tabular-nums">{tps.distance_cm} cm</strong>
                          </div>
                          <div>
                            <span className="text-[#6B9071]">Baterai:</span>{' '}
                            <strong className="tabular-nums">{tps.battery_pct}%</strong>
                          </div>
                          <div>
                            <span className="text-[#6B9071]">Status:</span>{' '}
                            <strong>{meta.shortLabel}</strong>
                          </div>
                        </div>
                      </div>
                    </Popup>
                  </Marker>
                );
              })}
            </MapContainer>
          </div>

          {/* Floating Bottom-Left Mini Basemap Switcher Tile (Matches Reference Inset Thumbnail) */}
          {!selectedNode ? (
            <button
              type="button"
              onClick={() => setBasemap((prev) => (prev === 'satellite' ? 'osm' : 'satellite'))}
              title="Ganti gaya peta (Satelit / Peta Jalan)"
              className="pointer-events-auto absolute bottom-4 left-4 z-[450] flex h-16 w-16 flex-col justify-between overflow-hidden rounded-2xl border-2 border-white bg-gradient-to-br from-[#375534] via-[#6B9071] to-[#0F2A1D] p-2 text-left text-white shadow-xl transition-transform hover:scale-105"
            >
              <Uicon name="layers" className="text-xs text-[#E3EED4]" />
              <span className="text-[10px] font-bold leading-tight">
                {basemap === 'satellite' ? 'Peta' : 'Satelit'}
              </span>
            </button>
          ) : null}

          {/* Selected TPS Glass Inspector Sheet (Overlay at Bottom of Map) */}
          {selectedNode ? (
            <div className="pointer-events-auto absolute inset-x-3 bottom-3 z-[460] max-h-[68%] overflow-y-auto rounded-[24px] border border-white/80 bg-white/95 p-4 shadow-2xl backdrop-blur-md">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-extrabold text-[#0F2A1D]">{selectedNode.name}</h3>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                        STATUS_META[selectedNode.status].bg
                      } ${STATUS_META[selectedNode.status].color} ${
                        STATUS_META[selectedNode.status].border
                      }`}
                    >
                      {selectedNode.status_label}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#526658]">
                    Kel. {selectedNode.kelurahan} ·{' '}
                    <span className="font-mono text-[11px]">{selectedNode.id}</span> ·{' '}
                    {selectedNode.address}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  aria-label="Tutup panel inspeksi TPS"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F5F7F4] text-[#0F2A1D] hover:bg-[#E3EED4]"
                >
                  <Uicon name="cross-small" className="text-base" />
                </button>
              </div>

              {selectedNode.anomaly_reason ? (
                <div className="mt-2.5 rounded-xl border border-[#D8B4FE] bg-[#F3E8FF] px-3 py-2 text-xs text-[#6B21A8]">
                  <strong>Pembacaan tidak wajar:</strong> {selectedNode.anomaly_reason}. Dikecualikan
                  otomatis dari rute truk sampai sensor diperiksa.
                </div>
              ) : null}

              <div className="mt-3 grid grid-cols-4 gap-2 text-xs">
                <div className="rounded-2xl bg-[#F5F7F4] p-2.5">
                  <div className="text-[10px] font-medium text-[#6B9071]">Isi Bak</div>
                  <div className="mt-0.5 text-base font-extrabold text-[#0F2A1D] tabular-nums">
                    {selectedNode.fill_pct}%
                  </div>
                  <div className="text-[10px] text-[#526658] tabular-nums">
                    {selectedNode.volume_m3}/{selectedNode.capacity_m3} m³
                  </div>
                </div>
                <div className="rounded-2xl bg-[#F5F7F4] p-2.5">
                  <div className="text-[10px] font-medium text-[#6B9071]">Ultrasonik</div>
                  <div className="mt-0.5 text-base font-extrabold text-[#0F2A1D] tabular-nums">
                    {selectedNode.distance_cm} cm
                  </div>
                  <div className="text-[10px] text-[#526658] tabular-nums">
                    Bak {selectedNode.bin_height_cm} cm
                  </div>
                </div>
                <div className="rounded-2xl bg-[#F5F7F4] p-2.5">
                  <div className="text-[10px] font-medium text-[#6B9071]">Baterai</div>
                  <div
                    className={`mt-0.5 text-base font-extrabold tabular-nums ${
                      selectedNode.low_battery ? 'text-[#B91C1C]' : 'text-[#375534]'
                    }`}
                  >
                    {selectedNode.battery_pct}%
                  </div>
                  <div className="text-[10px] text-[#526658]">Panel surya</div>
                </div>
                <div className="rounded-2xl bg-[#F5F7F4] p-2.5">
                  <div className="text-[10px] font-medium text-[#6B9071]">Suhu / LoRa</div>
                  <div className="mt-0.5 text-base font-extrabold text-[#0F2A1D] tabular-nums">
                    {selectedNode.temp_c}°C
                  </div>
                  <div className="text-[10px] text-[#526658] tabular-nums">
                    {selectedNode.rssi_dbm} dBm
                  </div>
                </div>
              </div>

              {/* 48-Hour Area Chart */}
              <div className="mt-3">
                <div className="mb-1.5 flex items-center justify-between text-[11px]">
                  <span className="font-bold text-[#0F2A1D]">Tren keterisian 48 jam terakhir</span>
                  <span className="font-mono text-[10px] text-[#6B9071]">
                    {selectedNode.dev_eui} · {formatTimeWib(selectedNode.recorded_at)}
                  </span>
                </div>
                <div className="h-[135px] w-full rounded-2xl bg-[#F5F7F4] p-2">
                  {loadingHist ? (
                    <div className="flex h-full items-center justify-center text-xs text-[#6B9071]">
                      Memuat riwayat telemetri...
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={history}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#DCE5DC" />
                        <XAxis
                          dataKey="recorded_at"
                          tickFormatter={formatShortHour}
                          tick={{ fontSize: 10, fill: '#526658' }}
                          minTickGap={28}
                        />
                        <YAxis
                          domain={[0, 100]}
                          tick={{ fontSize: 10, fill: '#526658' }}
                          unit="%"
                          width={32}
                        />
                        <Tooltip
                          labelFormatter={(v) => formatTimeWib(String(v))}
                          formatter={(val: unknown) => [`${val}%`, 'Kepenuhan']}
                        />
                        <ReferenceLine
                          y={selectedNode.alarm_threshold_pct}
                          stroke="#EF4444"
                          strokeDasharray="4 4"
                        />
                        <Area
                          type="monotone"
                          dataKey="fill_pct"
                          stroke="#375534"
                          fill="#6B9071"
                          fillOpacity={0.25}
                          strokeWidth={2}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* LOWER SECTION: ACTIVE ALARMS + 20 PILOT TPS DATA TABLE */}
      <div ref={tableSectionRef} className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Active Alarms Feed */}
        <div className="flex flex-col overflow-hidden rounded-[26px] border border-[#E5ECE4] bg-[#F5F7F4] xl:col-span-4">
          <div className="flex items-center justify-between border-b border-[#E5ECE4] bg-white px-5 py-4">
            <div>
              <h3 className="text-sm font-bold text-[#0F2A1D]">Peringatan Perlu Tindakan</h3>
              <p className="mt-0.5 text-xs text-[#6B9071]">
                Otomatis saat bak ≥{overview?.config.alarm_threshold_pct ?? 80}%, terputus &gt;
                {overview?.config.offline_hours ?? 3} jam, atau baterai lemah
              </p>
            </div>
            <button
              type="button"
              onClick={onJumpToVrp}
              className="shrink-0 rounded-full bg-[#0F2A1D] px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-[#375534]"
            >
              Susun Rute
            </button>
          </div>

          <div className="max-h-[420px] flex-1 divide-y divide-[#E5ECE4] overflow-y-auto">
            {(overview?.active_alarms ?? []).length === 0 ? (
              <div className="p-8 text-center text-xs text-[#526658]">
                Seluruh 20 TPS dalam kondisi aman dan terpantau aktif.
              </div>
            ) : (
              overview!.active_alarms.map((al) => (
                <button
                  key={al.id}
                  type="button"
                  onClick={() => setSelectedId(al.tps_id)}
                  className="flex w-full items-start gap-3 bg-white/60 px-5 py-3.5 text-left transition-colors hover:bg-[#E3EED4]/55"
                >
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white shadow-2xs">
                    {al.alarm_type === 'FULL_THRESHOLD' ? (
                      <Uicon name="triangle-warning" className="text-sm text-[#DC2626]" />
                    ) : al.alarm_type === 'OFFLINE' ? (
                      <Uicon name="wifi-slash" className="text-sm text-[#475569]" />
                    ) : al.alarm_type === 'LOW_BATTERY' ? (
                      <Uicon name="battery-exclamation" className="text-sm text-[#B45309]" />
                    ) : (
                      <Uicon name="signal-stream" className="text-sm text-[#7E22CE]" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-bold text-[#0F2A1D]">
                        {al.tps_name}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] font-semibold text-[#6B9071]">
                        {al.tps_id}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-[#526658]">{al.message}</p>
                    <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[#6B9071]">
                      <Uicon name="clock" className="text-[11px]" /> Kel. {al.kelurahan}
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* 20 Pilot TPS Data Table */}
        <div className="overflow-hidden rounded-[26px] border border-[#E5ECE4] bg-white xl:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECF1EA] px-5 py-4">
            <div>
              <h3 className="text-[15px] font-bold text-[#0F2A1D]">
                Daftar 20 TPS Wilayah Pilot Kedungkandang
              </h3>
              <p className="mt-0.5 text-xs text-[#6B9071]">
                Menampilkan {filteredNodes.length} dari {nodes.length} titik TPS · klik baris untuk
                melihat detail sensor di peta
              </p>
            </div>
            <div className="flex items-center gap-2">
              {statusFilter !== 'all' || kelurahanFilter !== 'ALL' || searchQuery ? (
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('all');
                    onClearFilters();
                  }}
                  className="rounded-full bg-[#E3EED4] px-3.5 py-1.5 text-xs font-semibold text-[#0F2A1D] hover:bg-[#AEC3B0]/60"
                >
                  Reset Filter
                </button>
              ) : null}
              <button
                type="button"
                onClick={onRefresh}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#F5F7F4] px-3.5 py-2 text-xs font-semibold text-[#0F2A1D] hover:bg-[#E3EED4]"
              >
                <Uicon name="refresh" className="text-xs text-[#375534]" /> Segarkan
              </button>
            </div>
          </div>

          <div className="max-h-[420px] overflow-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="sticky top-0 z-10 border-b border-[#ECF1EA] bg-[#F5F7F4] text-xs text-[#526658]">
                <tr>
                  <th className="px-5 py-3 font-semibold">Nama TPS</th>
                  <th className="px-3 py-3 font-semibold">Kelurahan</th>
                  <th className="px-3 py-3 font-semibold">Kondisi</th>
                  <th className="px-3 py-3 font-semibold">Kepenuhan</th>
                  <th className="px-3 py-3 font-semibold">Jarak Sensor</th>
                  <th className="px-3 py-3 font-semibold">Baterai</th>
                  <th className="px-3 py-3 font-semibold">Pembaruan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F4EE]">
                {filteredNodes.map((n) => {
                  const meta = STATUS_META[n.status];
                  const isSel = selectedId === n.id;
                  return (
                    <tr
                      key={n.id}
                      tabIndex={0}
                      role="button"
                      aria-selected={isSel}
                      onClick={() => setSelectedId(n.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedId(n.id);
                        }
                      }}
                      className={`cursor-pointer transition-colors hover:bg-[#F5F7F4] ${
                        isSel ? 'bg-[#E3EED4]/65' : ''
                      }`}
                    >
                      <td className="px-5 py-3">
                        <div className="font-bold text-[#0F2A1D]">{n.name}</div>
                        <div className="font-mono text-[11px] text-[#6B9071]">{n.id}</div>
                      </td>
                      <td className="px-3 py-3 text-[#0F2A1D]">{n.kelurahan}</td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.bg} ${meta.color} ${meta.border}`}
                        >
                          <Uicon name={meta.icon} className="text-[10px]" />
                          {meta.shortLabel}
                        </span>
                      </td>
                      <td className="px-3 py-3 tabular-nums">
                        <div className="flex items-center gap-2.5">
                          <div className="h-2 w-16 overflow-hidden rounded-full bg-[#E6ECE5]">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${Math.min(100, n.fill_pct)}%`,
                                backgroundColor: meta.hex,
                              }}
                            />
                          </div>
                          <span className="font-bold text-[#0F2A1D]">{n.fill_pct}%</span>
                        </div>
                      </td>
                      <td className="px-3 py-3 font-mono text-xs text-[#0F2A1D] tabular-nums">
                        {n.distance_cm} cm
                      </td>
                      <td className="px-3 py-3 tabular-nums">
                        <span
                          className={
                            n.low_battery ? 'font-bold text-[#B91C1C]' : 'font-medium text-[#375534]'
                          }
                        >
                          {n.battery_pct}%
                        </span>
                      </td>
                      <td className="px-3 py-3 text-xs text-[#6B9071] tabular-nums">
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
    </div>
  );
}
