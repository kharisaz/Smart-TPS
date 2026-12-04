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
      <div style="width:28px;height:28px;border-radius:9999px;background:${color};border:2.5px solid #FFFFFF;box-shadow:0 4px 12px rgba(15,42,29,0.28);display:flex;align-items:center;justify-content:center;color:#FFFFFF;font-size:11px;font-weight:800;">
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
      <div style="width:34px;height:34px;border-radius:12px;background:#0F2A1D;border:2.5px solid #E3EED4;box-shadow:0 6px 16px rgba(15,42,29,0.35);display:flex;align-items:center;justify-content:center;color:#E3EED4;font-size:10px;font-weight:800;">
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
      <div className="rounded-[26px] bg-[#F5F7F4] p-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-xl">
            <h2 className="text-base font-extrabold text-[#0F2A1D]">
              Rekomendasi Rute Pengangkutan Harian (CVRP OR-Tools)
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#526658]">
              Menentukan urutan kunjungan truk dari TPA Supit Urang menuju TPS yang paling penuh
              dengan mesin optimasi Google OR-Tools. Sensor yang terputus atau tidak wajar otomatis
              dikecualikan.
            </p>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <label className="block text-xs">
              <span className="mb-1.5 block font-semibold text-[#526658]">Prioritas kepenuhan</span>
              <select
                value={minFill}
                onChange={(e) => setMinFill(Number(e.target.value))}
                className="rounded-full border border-[#DCE5DC] bg-white px-4 py-2.5 text-xs font-semibold text-[#0F2A1D]"
              >
                <option value={50}>≥ 50% (Sedang hingga penuh)</option>
                <option value={60}>≥ 60% (Waspada &amp; penuh)</option>
                <option value={75}>≥ 75% (Prioritas tinggi)</option>
                <option value={80}>≥ 80% (Kritis penuh saja)</option>
              </select>
            </label>

            <label className="block text-xs">
              <span className="mb-1.5 block font-semibold text-[#526658]">Armada tersedia</span>
              <select
                value={numVehicles}
                onChange={(e) => setNumVehicles(Number(e.target.value))}
                className="rounded-full border border-[#DCE5DC] bg-white px-4 py-2.5 text-xs font-semibold text-[#0F2A1D]"
              >
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    {n} truk
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs">
              <span className="mb-1.5 block font-semibold text-[#526658]">Kapasitas (m³)</span>
              <input
                type="number"
                min={15}
                max={100}
                step={5}
                value={truckCapacity}
                onChange={(e) => setTruckCapacity(Number(e.target.value))}
                className="w-24 rounded-full border border-[#DCE5DC] bg-white px-4 py-2.5 text-xs font-semibold text-[#0F2A1D] tabular-nums"
              />
            </label>

            <button
              type="button"
              onClick={handleOptimize}
              disabled={running}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[#0F2A1D] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#375534] disabled:opacity-60"
            >
              <Uicon name="play" className="text-xs text-[#E3EED4]" />
              {running ? 'Menyusun rute...' : 'Susun Rute Sekarang'}
            </button>
          </div>
        </div>
        {error ? (
          <div className="mt-3 rounded-2xl border border-[#FCA5A5] bg-[#FEE2E2] px-4 py-2.5 text-xs text-[#B91C1C]">
            {error}
          </div>
        ) : null}
      </div>

      {plan ? (
        <>
          {/* 4 Bento Comparison Tiles */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-[24px] bg-[#F5F7F4] p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-[#6B9071]">
                <span>Rute Prioritas Smart-TPS</span>
                <Uicon name="route" className="text-sm text-[#375534]" />
              </div>
              <div className="mt-2 text-2xl font-extrabold text-[#0F2A1D] tabular-nums">
                {plan.dynamic.total_distance_km} km
              </div>
              <div className="mt-1 text-xs text-[#526658]">
                {plan.eligible_count} TPS prioritas · {plan.dynamic.vehicles_used} truk aktif
              </div>
            </div>

            <div className="rounded-[24px] bg-[#F5F7F4] p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-[#6B9071]">
                <span>Jadwal Rutin Statis</span>
                <Uicon name="truck-side" className="text-sm text-[#6B9071]" />
              </div>
              <div className="mt-2 text-2xl font-extrabold text-[#0F2A1D] tabular-nums">
                {plan.static_baseline.total_distance_km} km
              </div>
              <div className="mt-1 text-xs text-[#526658]">
                Jika seluruh {plan.static_baseline.total_tps} TPS dikunjungi
              </div>
            </div>

            <div className="bg-soil-card rounded-[24px] p-4 text-white shadow-sm">
              <div className="flex items-center justify-between text-xs font-semibold text-[#E3EED4]">
                <span>Penghematan Jarak</span>
                <Uicon name="leaf" variant="sr" className="text-sm text-[#E3EED4]" />
              </div>
              <div className="mt-2 text-2xl font-extrabold text-white tabular-nums">
                {plan.comparison.saved_km} km ({plan.comparison.saved_pct}%)
              </div>
              <div className="mt-1 text-xs text-[#E3EED4]/90">
                {plan.skipped_low_fill_count} TPS masih aman, kunjungan ditunda
              </div>
            </div>

            <div className="rounded-[24px] bg-[#F5F7F4] p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-[#6B9071]">
                <span>Estimasi Hemat Solar</span>
                <Uicon name="gas-pump" className="text-sm text-[#B45309]" />
              </div>
              <div className="mt-2 text-2xl font-extrabold text-[#0F2A1D] tabular-nums">
                {plan.comparison.estimated_fuel_saved_l} liter
              </div>
              <div className="mt-1 text-xs text-[#526658]">Asumsi 0,28 liter solar / km</div>
            </div>
          </div>

          {plan.skipped_stale_or_anomaly.length > 0 ? (
            <div className="flex items-start gap-3 rounded-[22px] border border-[#FCD34D] bg-[#FEF3C7] px-4 py-3.5 text-xs leading-relaxed text-[#92400E]">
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
            <div className="relative overflow-hidden rounded-[28px] border border-[#DCE5DC] bg-white xl:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECF1EA] px-5 py-3.5">
                <div>
                  <div className="text-sm font-bold text-[#0F2A1D]">
                    Jalur Jalan Raya Pengangkutan (TPA Supit Urang ↔ Kedungkandang)
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[#6B9071]">
                    <Uicon name="navigation" className="text-xs text-[#375534]" />
                    Sumber rute: {plan.routing_source ?? 'Jaringan Jalan OpenStreetMap'}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBasemap((b) => (b === 'osm' ? 'satellite' : 'osm'))}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#F5F7F4] px-3 py-1.5 text-xs font-semibold text-[#0F2A1D] hover:bg-[#E3EED4]"
                  >
                    <Uicon name="layers" className="text-xs text-[#375534]" />
                    {basemap === 'osm' ? 'Citra Satelit' : 'Peta Jalan'}
                  </button>
                  <span className="text-xs text-[#6B9071] tabular-nums">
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
                      <div className="text-xs font-bold text-[#0F2A1D]">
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
                                <div className="font-bold text-[#0F2A1D]">
                                  Urutan #{st.order}: {st.name}
                                </div>
                                <div className="text-[#526658]">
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
                <div className="rounded-[24px] bg-[#F5F7F4] p-6 text-center text-xs text-[#526658]">
                  Tidak ada TPS yang melebihi batas kepenuhan {plan.min_fill_threshold}%. Turunkan
                  batas prioritas untuk menyusun rute.
                </div>
              ) : (
                plan.dynamic.routes.map((route, idx) => {
                  const color = TRUCK_COLORS[idx % TRUCK_COLORS.length];
                  return (
                    <div
                      key={route.vehicle_id}
                      className="overflow-hidden rounded-[24px] border border-[#E5ECE4] bg-white"
                    >
                      <div className="flex items-center justify-between bg-[#F5F7F4] px-4 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="h-3.5 w-3.5 shrink-0 rounded-full shadow-2xs"
                            style={{ backgroundColor: color }}
                          />
                          <div>
                            <div className="text-xs font-extrabold text-[#0F2A1D]">
                              {route.vehicle_id} ({route.plate})
                            </div>
                            <div className="text-[11px] text-[#526658]">
                              Petugas {route.driver_code} · Muatan {route.load_m3}/
                              {route.capacity_m3} m³ ({route.utilization_pct}%)
                            </div>
                          </div>
                        </div>
                        <div className="text-right text-xs tabular-nums">
                          <div className="font-extrabold text-[#0F2A1D]">
                            {route.distance_km} km
                          </div>
                          <div className="text-[11px] text-[#6B9071]">
                            ~{route.est_duration_min} mnt
                          </div>
                        </div>
                      </div>
                      <ol className="divide-y divide-[#F0F4EE] px-4 py-1 text-xs">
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
                                <div className="font-semibold text-[#0F2A1D]">{st.name}</div>
                                <div className="text-[11px] text-[#6B9071]">
                                  Kel. {st.kelurahan}
                                </div>
                              </div>
                            </div>
                            <div className="text-right tabular-nums">
                              <div className="font-bold text-[#B91C1C]">{st.fill_pct}%</div>
                              <div className="text-[11px] text-[#526658]">{st.volume_m3} m³</div>
                            </div>
                          </li>
                        ))}
                      </ol>
                    </div>
                  );
                })
              )}

              <div className="rounded-[22px] bg-[#F5F7F4] px-4 py-3.5 text-[11px] leading-relaxed text-[#526658]">
                <strong className="text-[#0F2A1D]">Catatan transparansi:</strong>{' '}
                {plan.comparison.disclaimer}
              </div>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
