import { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import type { RitaseLog, RoutePlanResponse, TpsNode } from '../types';
import { formatTimeWib } from '../utils/format';
import { Logo } from './Logo';
import { Uicon } from './Uicon';

interface Props {
  nodes: TpsNode[];
  onConfirmed: () => void;
}

export function PetugasView({ nodes, onConfirmed }: Props) {
  const [plan, setPlan] = useState<RoutePlanResponse | null>(null);
  const [ritase, setRitase] = useState<RitaseLog[]>([]);
  const [selectedTruck, setSelectedTruck] = useState<string>('');
  const [mobilePreview, setMobilePreview] = useState(true);
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  async function loadData() {
    const [rPlan, rLog] = await Promise.all([api.getLatestRoute(), api.listRitase()]);
    setPlan(rPlan);
    setRitase(rLog.ritase);
    if (!selectedTruck && rPlan.dynamic.routes.length > 0) {
      setSelectedTruck(rPlan.dynamic.routes[0].vehicle_id);
    }
  }

  useEffect(() => {
    loadData();
  }, [nodes]);

  const activeRoute = useMemo(
    () =>
      plan?.dynamic.routes.find((r) => r.vehicle_id === selectedTruck) ??
      plan?.dynamic.routes[0] ??
      null,
    [plan, selectedTruck]
  );

  const completedStopsCount = useMemo(() => {
    if (!activeRoute) return 0;
    return activeRoute.stops.filter((st) => (nodeMap.get(st.tps_id)?.fill_pct ?? st.fill_pct) < 20)
      .length;
  }, [activeRoute, nodeMap]);

  async function handleConfirm(tpsId: string) {
    if (!activeRoute) return;
    setSubmittingId(tpsId);
    setToast(null);
    try {
      const res = await api.confirmRitase({
        tps_id: tpsId,
        truck_id: activeRoute.vehicle_id,
        driver_code: activeRoute.driver_code,
      });
      setToast(
        `Pengangkutan ${res.tps_name} tercatat. Kepenuhan bak diperbarui dari ${res.fill_before_pct}% menjadi ${res.fill_after_pct}%.`
      );
      onConfirmed();
      await loadData();
    } finally {
      setSubmittingId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[26px] bg-[#F5F7F4] px-5 py-4">
        <div>
          <h2 className="text-base font-extrabold text-[#0F2A1D]">
            Aplikasi Tugas Petugas Lapangan
          </h2>
          <p className="mt-0.5 text-xs text-[#526658]">
            Dirancang dengan tombol sentuh besar (≥44px) bagi Pasukan Kuning &amp; sopir truk untuk
            melihat urutan TPS dan mengonfirmasi pengangkutan.
          </p>
        </div>

        <div className="inline-flex rounded-full bg-white p-1 shadow-2xs">
          <button
            type="button"
            onClick={() => setMobilePreview(true)}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition-colors ${
              mobilePreview ? 'bg-[#0F2A1D] text-white' : 'text-[#526658] hover:text-[#0F2A1D]'
            }`}
          >
            <Uicon name="smartphone" className="text-xs" /> Tampilan HP
          </button>
          <button
            type="button"
            onClick={() => setMobilePreview(false)}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition-colors ${
              !mobilePreview ? 'bg-[#0F2A1D] text-white' : 'text-[#526658] hover:text-[#0F2A1D]'
            }`}
          >
            <Uicon name="computer" className="text-xs" /> Layar Penuh
          </button>
        </div>
      </div>

      {toast ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2.5 rounded-2xl border border-[#AEC3B0] bg-[#E3EED4] px-4 py-3 text-xs font-semibold text-[#0F2A1D]"
        >
          <Uicon name="check-circle" variant="sr" className="text-base text-[#375534]" /> {toast}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className={mobilePreview ? 'flex justify-center lg:col-span-6' : 'lg:col-span-7'}>
          <div
            className={
              mobilePreview
                ? 'w-full max-w-[400px] overflow-hidden rounded-[34px] border-[5px] border-[#0F2A1D] bg-[#F5F7F4] shadow-xl'
                : 'w-full overflow-hidden rounded-[26px] border border-[#DCE5DC] bg-[#F5F7F4]'
            }
          >
            <div className="bg-soil-card px-5 py-5 text-white">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-medium text-[#E3EED4]">
                    DLH Kota Malang — Kedungkandang
                  </div>
                  <div className="text-lg font-extrabold">Daftar Tugas Harian</div>
                </div>
                <Logo size={42} />
              </div>

              {plan && plan.dynamic.routes.length > 0 ? (
                <div className="mt-3.5 flex gap-2 overflow-x-auto pb-1">
                  {plan.dynamic.routes.map((r) => (
                    <button
                      key={r.vehicle_id}
                      type="button"
                      onClick={() => setSelectedTruck(r.vehicle_id)}
                      className={`min-h-[38px] shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                        activeRoute?.vehicle_id === r.vehicle_id
                          ? 'bg-[#0F2A1D] text-[#E3EED4] shadow-sm'
                          : 'bg-white/18 text-white hover:bg-white/28'
                      }`}
                    >
                      {r.vehicle_id} ({r.stops.length} TPS)
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            {activeRoute ? (
              <div className="space-y-3 p-4">
                {/* Route Summary & Progress Pill */}
                <div className="rounded-2xl bg-white p-3.5 shadow-2xs">
                  <div className="flex items-center justify-between text-xs">
                    <div>
                      <div className="font-extrabold text-[#0F2A1D]">
                        {activeRoute.plate} ({activeRoute.driver_code})
                      </div>
                      <div className="text-[#526658]">
                        {activeRoute.distance_km} km · ~{activeRoute.est_duration_min} menit
                      </div>
                    </div>
                    <div className="text-right tabular-nums">
                      <div className="font-extrabold text-[#375534]">
                        Selesai {completedStopsCount}/{activeRoute.stops.length}
                      </div>
                      <div className="text-[11px] text-[#6B9071]">
                        {activeRoute.load_m3}/{activeRoute.capacity_m3} m³
                      </div>
                    </div>
                  </div>
                  <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#ECF1EA]">
                    <div
                      style={{
                        width: `${Math.round(
                          (completedStopsCount / Math.max(1, activeRoute.stops.length)) * 100
                        )}%`,
                      }}
                      className="h-full rounded-full bg-gradient-to-r from-[#375534] to-[#6B9071] transition-all duration-300"
                    />
                  </div>
                </div>

                {/* Stops List */}
                <div className="space-y-2.5">
                  {activeRoute.stops.map((st) => {
                    const live = nodeMap.get(st.tps_id);
                    const liveFill = live?.fill_pct ?? st.fill_pct;
                    const alreadyDone = liveFill < 20;
                    const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${st.lat},${st.lng}`;

                    return (
                      <div
                        key={st.tps_id}
                        className={`rounded-2xl border p-4 transition-colors ${
                          alreadyDone
                            ? 'border-[#AEC3B0] bg-[#E3EED4]/55'
                            : 'border-[#E5ECE4] bg-white'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-3">
                            <span
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-extrabold tabular-nums ${
                                alreadyDone
                                  ? 'bg-[#375534] text-white'
                                  : 'bg-[#0F2A1D] text-[#E3EED4]'
                              }`}
                            >
                              {st.order}
                            </span>
                            <div>
                              <div className="text-sm font-bold text-[#0F2A1D]">{st.name}</div>
                              <div className="text-xs text-[#526658]">Kel. {st.kelurahan}</div>
                            </div>
                          </div>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold tabular-nums ${
                              alreadyDone
                                ? 'bg-[#E3EED4] text-[#375534]'
                                : liveFill >= 80
                                  ? 'bg-[#FEE2E2] text-[#B91C1C]'
                                  : 'bg-[#FEF3C7] text-[#B45309]'
                            }`}
                          >
                            {liveFill}%
                          </span>
                        </div>

                        {/* 44px+ Thumb-Zone Field Buttons */}
                        <div className="mt-3.5 flex items-center gap-2.5">
                          <a
                            href={mapsUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full border border-[#DCE5DC] bg-[#F5F7F4] px-3 py-2.5 text-xs font-bold text-[#0F2A1D] hover:bg-[#E3EED4]"
                          >
                            <Uicon name="map-marker" className="text-xs text-[#375534]" />
                            Arah Peta
                            <Uicon
                              name="arrow-up-right-from-square"
                              className="text-[10px] text-[#6B9071]"
                            />
                          </a>

                          {alreadyDone ? (
                            <div className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[#E3EED4] px-3 py-2.5 text-xs font-extrabold text-[#375534]">
                              <Uicon name="check-circle" variant="sr" className="text-sm" />
                              Sudah Diangkut
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={submittingId === st.tps_id}
                              onClick={() => handleConfirm(st.tps_id)}
                              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[#0F2A1D] px-3 py-2.5 text-xs font-bold text-white hover:bg-[#375534] disabled:opacity-60"
                            >
                              <Uicon name="check-circle" className="text-sm text-[#E3EED4]" />
                              {submittingId === st.tps_id ? 'Menyimpan...' : 'Sudah Diangkut'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="rounded-full bg-white px-4 py-2.5 text-center text-xs text-[#526658]">
                  Tujuan akhir pembuangan: <strong className="text-[#0F2A1D]">TPA Supit Urang</strong>
                </div>
              </div>
            ) : (
              <div className="p-6 text-center text-xs text-[#526658]">
                Belum ada daftar rute aktif. Susun rute terlebih dahulu di menu Rute Pengangkutan.
              </div>
            )}
          </div>
        </div>

        {/* Recorded Ritase Log */}
        <div className={mobilePreview ? 'lg:col-span-6' : 'lg:col-span-5'}>
          <div className="overflow-hidden rounded-[26px] border border-[#E5ECE4] bg-white">
            <div className="border-b border-[#ECF1EA] bg-[#F5F7F4] px-5 py-4">
              <h3 className="text-sm font-bold text-[#0F2A1D]">Riwayat Pengangkutan Tercatat</h3>
              <p className="mt-0.5 text-xs text-[#526658]">
                Setiap konfirmasi petugas tersimpan otomatis dengan kode petugas di basis data DLH.
              </p>
            </div>
            <div className="max-h-[560px] divide-y divide-[#F0F4EE] overflow-y-auto">
              {ritase.map((r) => (
                <div key={r.id} className="flex items-start justify-between gap-3 px-5 py-3.5 text-xs">
                  <div>
                    <div className="font-bold text-[#0F2A1D]">{r.tps_name ?? r.tps_id}</div>
                    <div className="mt-0.5 text-[#526658]">
                      {r.truck_id} · Petugas {r.driver_code} · Sebelum angkut {r.fill_before_pct}% (
                      {r.volume_m3} m³)
                    </div>
                  </div>
                  <div className="shrink-0 text-right text-[11px] text-[#6B9071] tabular-nums">
                    {formatTimeWib(r.confirmed_at)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
