import { useEffect, useState } from 'react';
import { CircleMarker, MapContainer, Polyline, Popup, TileLayer } from 'react-leaflet';
import { Fuel, Navigation, Play, Route as RouteIcon, ShieldAlert, Truck } from 'lucide-react';
import { api } from '../api';
import type { RoutePlanResponse } from '../types';
import { TRUCK_COLORS, formatTimeWib } from '../utils/format';

interface Props {
  onRouteUpdated?: () => void;
}

export function VrpView({ onRouteUpdated }: Props) {
  const [plan, setPlan] = useState<RoutePlanResponse | null>(null);
  const [minFill, setMinFill] = useState(60);
  const [numVehicles, setNumVehicles] = useState(3);
  const [truckCapacity, setTruckCapacity] = useState(45);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
      {/* Kontrol Parameter Rute */}
      <div className="rounded-xl border border-[#DDE3E0] bg-white p-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-xl">
            <h2 className="text-base font-semibold text-[#15201D]">
              Rekomendasi Rute Pengangkutan Harian
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#4B5B56]">
              Menentukan urutan kunjungan truk dari TPA Supit Urang menuju TPS yang paling penuh
              dengan mesin optimasi Google OR-Tools. Sensor yang terputus atau tidak wajar otomatis
              dikecualikan.
            </p>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <label className="block text-xs">
              <span className="mb-1 block font-medium text-[#4B5B56]">Prioritas kepenuhan</span>
              <select
                value={minFill}
                onChange={(e) => setMinFill(Number(e.target.value))}
                className="rounded-lg border border-[#DDE3E0] bg-white px-3 py-2 text-xs text-[#15201D]"
              >
                <option value={50}>≥ 50% (Sedang hingga penuh)</option>
                <option value={60}>≥ 60% (Waspada &amp; penuh)</option>
                <option value={75}>≥ 75% (Prioritas tinggi)</option>
                <option value={80}>≥ 80% (Kritis penuh saja)</option>
              </select>
            </label>

            <label className="block text-xs">
              <span className="mb-1 block font-medium text-[#4B5B56]">Armada tersedia</span>
              <select
                value={numVehicles}
                onChange={(e) => setNumVehicles(Number(e.target.value))}
                className="rounded-lg border border-[#DDE3E0] bg-white px-3 py-2 text-xs text-[#15201D]"
              >
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    {n} truk
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs">
              <span className="mb-1 block font-medium text-[#4B5B56]">Kapasitas truk (m³)</span>
              <input
                type="number"
                min={15}
                max={100}
                step={5}
                value={truckCapacity}
                onChange={(e) => setTruckCapacity(Number(e.target.value))}
                className="w-24 rounded-lg border border-[#DDE3E0] bg-white px-3 py-2 text-xs text-[#15201D] tabular-nums"
              />
            </label>

            <button
              type="button"
              onClick={handleOptimize}
              disabled={running}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F5C4A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A4336] disabled:opacity-60"
            >
              <Play className="h-3.5 w-3.5" />
              {running ? 'Menyusun rute...' : 'Susun Rute Sekarang'}
            </button>
          </div>
        </div>
        {error ? (
          <div className="mt-3 rounded-lg border border-[#FCA5A5] bg-[#FEE2E2] px-3 py-2 text-xs text-[#B91C1C]">
            {error}
          </div>
        ) : null}
      </div>

      {plan ? (
        <>
          {/* Kartu Perbandingan Rute */}
          <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
            <div className="rounded-xl border border-[#DDE3E0] bg-white px-4 py-3.5">
              <div className="flex items-center gap-1.5 text-xs font-medium text-[#4B5B56]">
                <RouteIcon className="h-3.5 w-3.5 text-[#0F5C4A]" /> Rute Prioritas Smart-TPS
              </div>
              <div className="mt-1.5 text-2xl font-bold text-[#0F5C4A] tabular-nums">
                {plan.dynamic.total_distance_km} km
              </div>
              <div className="mt-0.5 text-xs text-[#4B5B56]">
                {plan.eligible_count} TPS prioritas, {plan.dynamic.vehicles_used} truk beroperasi
              </div>
            </div>

            <div className="rounded-xl border border-[#DDE3E0] bg-white px-4 py-3.5">
              <div className="flex items-center gap-1.5 text-xs font-medium text-[#4B5B56]">
                <Truck className="h-3.5 w-3.5 text-[#4B5B56]" /> Jadwal Rutin Semua TPS
              </div>
              <div className="mt-1.5 text-2xl font-bold text-[#15201D] tabular-nums">
                {plan.static_baseline.total_distance_km} km
              </div>
              <div className="mt-0.5 text-xs text-[#4B5B56]">
                Jika seluruh {plan.static_baseline.total_tps} TPS dikunjungi
              </div>
            </div>

            <div className="rounded-xl border border-[#86EFAC] bg-[#ECFDF3] px-4 py-3.5">
              <div className="text-xs font-medium text-[#15803D]">Potensi Penghematan Jarak</div>
              <div className="mt-1.5 text-2xl font-bold text-[#15803D] tabular-nums">
                {plan.comparison.saved_km} km ({plan.comparison.saved_pct}%)
              </div>
              <div className="mt-0.5 text-xs text-[#166534]">
                {plan.skipped_low_fill_count} TPS masih aman, kunjungan ditunda
              </div>
            </div>

            <div className="rounded-xl border border-[#DDE3E0] bg-white px-4 py-3.5">
              <div className="flex items-center gap-1.5 text-xs font-medium text-[#4B5B56]">
                <Fuel className="h-3.5 w-3.5 text-[#B45309]" /> Perkiraan Hemat Solar
              </div>
              <div className="mt-1.5 text-2xl font-bold text-[#15201D] tabular-nums">
                {plan.comparison.estimated_fuel_saved_l} liter
              </div>
              <div className="mt-0.5 text-xs text-[#4B5B56]">Estimasi 0,28 liter per km</div>
            </div>
          </div>

          {plan.skipped_stale_or_anomaly.length > 0 ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-[#FCD34D] bg-[#FEF3C7] px-4 py-3 text-xs leading-relaxed text-[#92400E]">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <strong>Dikecualikan dari rute otomatis:</strong>{' '}
                {plan.skipped_stale_or_anomaly
                  .map((s) => `${s.name} (${s.reason === 'offline' ? 'sensor terputus >3 jam' : 'pembacaan tidak wajar'})`)
                  .join(', ')}
                . Mohon petugas memeriksa lokasi tersebut secara langsung agar keputusan tidak
                menggunakan data yang kurang akurat.
              </div>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            {/* Peta Jalur Jalan Raya */}
            <div className="overflow-hidden rounded-xl border border-[#DDE3E0] bg-white xl:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DDE3E0] px-5 py-3.5">
                <div>
                  <div className="text-sm font-semibold text-[#15201D]">
                    Peta Jalur Pengangkutan (TPA Supit Urang ↔ Kedungkandang)
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[#4B5B56]">
                    <Navigation className="h-3 w-3 text-[#0F5C4A]" />
                    Sumber rute: {plan.routing_source ?? 'Jaringan Jalan OpenStreetMap'}
                  </div>
                </div>
                <span className="text-xs text-[#4B5B56] tabular-nums">
                  {formatTimeWib(plan.created_at)}
                </span>
              </div>
              <div className="h-[460px] w-full">
                <MapContainer
                  center={[-7.998, 112.625]}
                  zoom={12}
                  className="h-full w-full"
                  scrollWheelZoom
                >
                  <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  />

                  <CircleMarker
                    center={[plan.depot.lat, plan.depot.lng]}
                    radius={10}
                    pathOptions={{ color: '#FFFFFF', fillColor: '#15201D', fillOpacity: 1, weight: 2 }}
                  >
                    <Popup>
                      <div className="text-xs font-semibold">{plan.depot.name} (Titik Awal &amp; Akhir)</div>
                    </Popup>
                  </CircleMarker>

                  {plan.dynamic.routes.map((route, idx) => {
                    const color = TRUCK_COLORS[idx % TRUCK_COLORS.length];
                    return (
                      <div key={route.vehicle_id}>
                        <Polyline
                          positions={route.polyline}
                          pathOptions={{ color, weight: 4, opacity: 0.88 }}
                        />
                        {route.stops.map((st) => (
                          <CircleMarker
                            key={st.tps_id}
                            center={[st.lat, st.lng]}
                            radius={8}
                            pathOptions={{
                              color: '#FFFFFF',
                              fillColor: color,
                              fillOpacity: 0.95,
                              weight: 2,
                            }}
                          >
                            <Popup>
                              <div className="text-xs leading-relaxed">
                                <div className="font-semibold">
                                  Urutan #{st.order}: {st.name}
                                </div>
                                <div className="text-[#4B5B56]">
                                  Armada {route.vehicle_id} ({route.plate})
                                </div>
                                <div className="mt-1 tabular-nums">
                                  Kepenuhan: <strong>{st.fill_pct}%</strong> (~{st.volume_m3} m³)
                                </div>
                              </div>
                            </Popup>
                          </CircleMarker>
                        ))}
                      </div>
                    );
                  })}
                </MapContainer>
              </div>
            </div>

            {/* Rincian Urutan per Truk */}
            <div className="space-y-3 xl:col-span-5">
              {plan.dynamic.routes.length === 0 ? (
                <div className="rounded-xl border border-[#DDE3E0] bg-white p-6 text-center text-xs text-[#4B5B56]">
                  Tidak ada TPS yang melebihi batas kepenuhan {plan.min_fill_threshold}%. Turunkan
                  batas prioritas untuk menyusun rute.
                </div>
              ) : (
                plan.dynamic.routes.map((route, idx) => {
                  const color = TRUCK_COLORS[idx % TRUCK_COLORS.length];
                  return (
                    <div
                      key={route.vehicle_id}
                      className="overflow-hidden rounded-xl border border-[#DDE3E0] bg-white"
                    >
                      <div className="flex items-center justify-between border-b border-[#EDF1EF] px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="h-3 w-3 shrink-0 rounded-full"
                            style={{ backgroundColor: color }}
                          />
                          <div>
                            <div className="text-xs font-semibold text-[#15201D]">
                              {route.vehicle_id} ({route.plate})
                            </div>
                            <div className="text-[11px] text-[#4B5B56]">
                              Petugas {route.driver_code} | Muatan {route.load_m3} /{' '}
                              {route.capacity_m3} m³ ({route.utilization_pct}%)
                            </div>
                          </div>
                        </div>
                        <div className="text-right text-xs tabular-nums">
                          <div className="font-semibold text-[#15201D]">{route.distance_km} km</div>
                          <div className="text-[11px] text-[#4B5B56]">~{route.est_duration_min} mnt</div>
                        </div>
                      </div>
                      <ol className="divide-y divide-[#F3F5F4] px-4 py-1 text-xs">
                        {route.stops.map((st) => (
                          <li key={st.tps_id} className="flex items-center justify-between py-2.5">
                            <div className="flex items-center gap-2.5">
                              <span
                                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-white tabular-nums"
                                style={{ backgroundColor: color }}
                              >
                                {st.order}
                              </span>
                              <div>
                                <div className="font-medium text-[#15201D]">{st.name}</div>
                                <div className="text-[11px] text-[#4B5B56]">
                                  Kel. {st.kelurahan}
                                </div>
                              </div>
                            </div>
                            <div className="text-right tabular-nums">
                              <div className="font-semibold text-[#B91C1C]">{st.fill_pct}%</div>
                              <div className="text-[11px] text-[#4B5B56]">{st.volume_m3} m³</div>
                            </div>
                          </li>
                        ))}
                      </ol>
                    </div>
                  );
                })
              )}

              <div className="rounded-xl border border-[#DDE3E0] bg-[#FAFBFB] px-4 py-3 text-[11px] leading-relaxed text-[#4B5B56]">
                <strong>Catatan transparansi:</strong> {plan.comparison.disclaimer}
              </div>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
