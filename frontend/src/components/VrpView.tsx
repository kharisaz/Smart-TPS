import { useEffect, useMemo, useState } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, Polyline, Popup, TileLayer } from 'react-leaflet';
import { api } from '../api';
import type { RoutePlanResponse } from '../types';
import { TRUCK_COLORS, formatTimeWib } from '../utils/format';
import { Uicon } from './Uicon';

interface Props {
  onRouteUpdated?: () => void;
}

function createStopIcon(order: number, color: string): L.DivIcon {
  return L.divIcon({
    className: 'tps-div-icon',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -14],
    html: `
      <div style="width:28px;height:28px;border-radius:9999px;background:${color};border:2.5px solid #FFFFFF;box-shadow:0 4px 12px rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;color:#FFFFFF;font-size:11px;font-weight:800;">
        ${order}
      </div>
    `,
  });
}

function createDepotPin(): L.DivIcon {
  return L.divIcon({
    className: 'tps-div-icon',
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    popupAnchor: [0, -17],
    html: `
      <div style="width:34px;height:34px;border-radius:12px;background:linear-gradient(135deg,#0075FF 0%,#2CD9FF 140%);border:2.5px solid #FFFFFF;box-shadow:0 6px 16px rgba(0,117,255,0.45);display:flex;align-items:center;justify-content:center;color:#FFFFFF;font-size:10px;font-weight:800;">
        TPA
      </div>
    `,
  });
}

export function VrpView({ onRouteUpdated }: Props) {
  const [plan, setPlan] = useState<RoutePlanResponse | null>(null);
  const [minFill, setMinFill] = useState(60);
  const [numVehicles, setNumVehicles] = useState(3);
  const [truckCapacity, setTruckCapacity] = useState(45);
  const [basemap, setBasemap] = useState<'osm' | 'satellite'>('osm');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const depotIcon = useMemo(() => createDepotPin(), []);

  useEffect(() => {
    api
      .getLatestRoute()
      .then((res) => {
        setPlan(res);
        setMinFill(res.min_fill_threshold);
        setNumVehicles(res.num_vehicles_available);
        setTruckCapacity(res.truck_capacity_m3);
      })
      .catch((e) => setError(e.message));
  }, []);

  async function handleOptimize() {
    setRunning(true);
    setError(null);
    try {
      const res = await api.optimizeRoutes({
        min_fill_threshold: minFill,
        num_vehicles: numVehicles,
        truck_capacity_m3: truckCapacity,
      });
      setPlan(res);
      onRouteUpdated?.();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Gagal menyusun rute pengangkutan.');
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Parameter Bento Bar */}
      <div className="vui-card p-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-xl">
            <h2 className="text-base font-extrabold text-white">
              Rekomendasi Rute Pengangkutan Harian (CVRP OR-Tools)
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-vui-gray">
              Menentukan urutan kunjungan truk dari TPA Supit Urang menuju TPS yang paling penuh
              dengan mesin optimasi Google OR-Tools. Sensor yang terputus atau tidak wajar otomatis
              dikecualikan.
            </p>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <label className="block text-xs">
              <span className="mb-1.5 block font-semibold text-vui-gray">Prioritas kepenuhan</span>
              <select
                value={minFill}
                onChange={(e) => setMinFill(Number(e.target.value))}
                className="rounded-full border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-semibold text-white"
              >
                <option value={50}>≥ 50% (Sedang hingga penuh)</option>
                <option value={60}>≥ 60% (Waspada &amp; penuh)</option>
                <option value={75}>≥ 75% (Prioritas tinggi)</option>
                <option value={80}>≥ 80% (Kritis penuh saja)</option>
              </select>
            </label>

            <label className="block text-xs">
              <span className="mb-1.5 block font-semibold text-vui-gray">Armada tersedia</span>
              <select
                value={numVehicles}
                onChange={(e) => setNumVehicles(Number(e.target.value))}
                className="rounded-full border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-semibold text-white"
              >
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    {n} truk
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs">
              <span className="mb-1.5 block font-semibold text-vui-gray">Kapasitas (m³)</span>
              <input
                type="number"
                min={15}
                max={100}
                step={5}
                value={truckCapacity}
                onChange={(e) => setTruckCapacity(Number(e.target.value))}
                className="w-24 rounded-full border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-semibold text-white tabular-nums"
              />
            </label>

            <button
              type="button"
              onClick={handleOptimize}
              disabled={running}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-[12px] bg-vui-blue px-5 py-2.5 text-xs font-bold text-white shadow-[0_4px_14px_rgba(0,117,255,0.4)] transition-colors hover:bg-vui-blue-dark disabled:opacity-60"
            >
              <Uicon name="play" className="text-xs text-white/85" />
              {running ? 'Menyusun rute...' : 'Susun Rute Sekarang'}
            </button>
          </div>
        </div>
        {error ? (
          <div className="mt-3 rounded-2xl border border-vui-red/40 bg-vui-red/15 px-4 py-2.5 text-xs text-[#FF6B6B]">
            {error}
          </div>
        ) : null}
      </div>

      {plan ? (
        <>
          {/* 4 Bento Comparison Tiles */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="vui-card p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-vui-gray">
                <span>Rute Prioritas Smart-TPS</span>
                <Uicon name="route" className="text-sm text-vui-cyan" />
              </div>
              <div className="mt-2 text-2xl font-extrabold text-white tabular-nums">
                {plan.dynamic.total_distance_km} km
              </div>
              <div className="mt-1 text-xs text-vui-gray">
                {plan.eligible_count} TPS prioritas · {plan.dynamic.vehicles_used} truk aktif
              </div>
            </div>

            <div className="vui-card p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-vui-gray">
                <span>Jadwal Rutin Statis</span>
                <Uicon name="truck-side" className="text-sm text-vui-gray" />
              </div>
              <div className="mt-2 text-2xl font-extrabold text-white tabular-nums">
                {plan.static_baseline.total_distance_km} km
              </div>
              <div className="mt-1 text-xs text-vui-gray">
                Jika seluruh {plan.static_baseline.total_tps} TPS dikunjungi
              </div>
            </div>

            <div className="vui-promo rounded-[24px] p-4 text-white shadow-sm">
              <div className="flex items-center justify-between text-xs font-semibold text-white/85">
                <span>Penghematan Jarak</span>
                <Uicon name="leaf" variant="sr" className="text-sm text-white/85" />
              </div>
              <div className="mt-2 text-2xl font-extrabold text-white tabular-nums">
                {plan.comparison.saved_km} km ({plan.comparison.saved_pct}%)
              </div>
              <div className="mt-1 text-xs text-white/85">
                {plan.skipped_low_fill_count} TPS masih aman, kunjungan ditunda
              </div>
            </div>

            <div className="vui-card p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-vui-gray">
                <span>Estimasi Hemat Solar</span>
                <Uicon name="gas-pump" className="text-sm text-vui-orange" />
              </div>
              <div className="mt-2 text-2xl font-extrabold text-white tabular-nums">
                {plan.comparison.estimated_fuel_saved_l} liter
              </div>
              <div className="mt-1 text-xs text-vui-gray">Asumsi 0,28 liter solar / km</div>
            </div>
          </div>

          {plan.skipped_stale_or_anomaly.length > 0 ? (
            <div className="flex items-start gap-3 rounded-[22px] border border-vui-orange/40 bg-vui-orange/15 px-4 py-3.5 text-xs leading-relaxed text-vui-orange">
              <Uicon name="shield-exclamation" className="mt-0.5 text-base" />
              <div>
                <strong>Dikecualikan dari rute otomatis:</strong>{' '}
                {plan.skipped_stale_or_anomaly
                  .map(
                    (s) =>
                      `${s.name} (${
                        s.reason === 'offline' ? 'sensor terputus >3 jam' : 'pembacaan tidak wajar'
                      })`
                  )
                  .join(', ')}
                . Mohon petugas memeriksa lokasi tersebut secara langsung.
              </div>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            {/* Rounded Route Map */}
            <div className="relative overflow-hidden vui-card xl:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-5 py-3.5">
                <div>
                  <div className="text-sm font-bold text-white">
                    Jalur Jalan Raya Pengangkutan (TPA Supit Urang ↔ Kedungkandang)
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-xs text-vui-gray">
                    <Uicon name="navigation" className="text-xs text-vui-cyan" />
                    Sumber rute: {plan.routing_source ?? 'Jaringan Jalan OpenStreetMap'}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBasemap((b) => (b === 'osm' ? 'satellite' : 'osm'))}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white/5 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10"
                  >
                    <Uicon name="layers" className="text-xs text-vui-cyan" />
                    {basemap === 'osm' ? 'Citra Satelit' : 'Peta Jalan'}
                  </button>
                  <span className="text-xs text-vui-gray tabular-nums">
                    {formatTimeWib(plan.created_at)}
                  </span>
                </div>
              </div>

              <div className="h-[480px] w-full">
                <MapContainer
                  center={[-7.998, 112.625]}
                  zoom={12}
                  className="h-full w-full"
                  scrollWheelZoom
                >
                  {basemap === 'osm' ? (
                    <TileLayer
                      key="osm"
                      className="vui-dark-tiles"
                      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    />
                  ) : (
                    <TileLayer
                      key="satellite"
                      attribution="Tiles &copy; Esri World Imagery"
                      url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
                    />
                  )}

                  <Marker position={[plan.depot.lat, plan.depot.lng]} icon={depotIcon}>
                    <Popup>
                      <div className="text-xs font-bold text-white">
                        {plan.depot.name} (Titik Awal &amp; Akhir)
                      </div>
                    </Popup>
                  </Marker>

                  {plan.dynamic.routes.map((route, idx) => {
                    const color = TRUCK_COLORS[idx % TRUCK_COLORS.length];
                    return (
                      <div key={route.vehicle_id}>
                        <Polyline
                          positions={route.polyline}
                          pathOptions={{ color, weight: 4.5, opacity: 0.9 }}
                        />
                        {route.stops.map((st) => (
                          <Marker
                            key={st.tps_id}
                            position={[st.lat, st.lng]}
                            icon={createStopIcon(st.order, color)}
                          >
                            <Popup>
                              <div className="text-xs leading-relaxed">
                                <div className="font-bold text-white">
                                  Urutan #{st.order}: {st.name}
                                </div>
                                <div className="text-vui-gray">
                                  Armada {route.vehicle_id} ({route.plate})
                                </div>
                                <div className="mt-1 tabular-nums">
                                  Kepenuhan: <strong>{st.fill_pct}%</strong> (~{st.volume_m3} m³)
                                </div>
                              </div>
                            </Popup>
                          </Marker>
                        ))}
                      </div>
                    );
                  })}
                </MapContainer>
              </div>
            </div>

            {/* Ordered Stop Cards per Vehicle */}
            <div className="space-y-3.5 xl:col-span-5">
              {plan.dynamic.routes.length === 0 ? (
                <div className="vui-card p-6 text-center text-xs text-vui-gray">
                  Tidak ada TPS yang melebihi batas kepenuhan {plan.min_fill_threshold}%. Turunkan
                  batas prioritas untuk menyusun rute.
                </div>
              ) : (
                plan.dynamic.routes.map((route, idx) => {
                  const color = TRUCK_COLORS[idx % TRUCK_COLORS.length];
                  return (
                    <div
                      key={route.vehicle_id}
                      className="overflow-hidden vui-card"
                    >
                      <div className="flex items-center justify-between bg-white/5 px-4 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="h-3.5 w-3.5 shrink-0 rounded-full shadow-2xs"
                            style={{ backgroundColor: color }}
                          />
                          <div>
                            <div className="text-xs font-extrabold text-white">
                              {route.vehicle_id} ({route.plate})
                            </div>
                            <div className="text-[11px] text-vui-gray">
                              Petugas {route.driver_code} · Muatan {route.load_m3}/
                              {route.capacity_m3} m³ ({route.utilization_pct}%)
                            </div>
                          </div>
                        </div>
                        <div className="text-right text-xs tabular-nums">
                          <div className="font-extrabold text-white">
                            {route.distance_km} km
                          </div>
                          <div className="text-[11px] text-vui-gray">
                            ~{route.est_duration_min} mnt
                          </div>
                        </div>
                      </div>
                      <ol className="divide-y divide-white/5 px-4 py-1 text-xs">
                        {route.stops.map((st) => (
                          <li key={st.tps_id} className="flex items-center justify-between py-2.5">
                            <div className="flex items-center gap-2.5">
                              <span
                                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white tabular-nums"
                                style={{ backgroundColor: color }}
                              >
                                {st.order}
                              </span>
                              <div>
                                <div className="font-semibold text-white">{st.name}</div>
                                <div className="text-[11px] text-vui-gray">
                                  Kel. {st.kelurahan}
                                </div>
                              </div>
                            </div>
                            <div className="text-right tabular-nums">
                              <div className="font-bold text-[#FF6B6B]">{st.fill_pct}%</div>
                              <div className="text-[11px] text-vui-gray">{st.volume_m3} m³</div>
                            </div>
                          </li>
                        ))}
                      </ol>
                    </div>
                  );
                })
              )}

              <div className="rounded-[22px] bg-white/5 px-4 py-3.5 text-[11px] leading-relaxed text-vui-gray">
                <strong className="text-white">Catatan transparansi:</strong>{' '}
                {plan.comparison.disclaimer}
              </div>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
