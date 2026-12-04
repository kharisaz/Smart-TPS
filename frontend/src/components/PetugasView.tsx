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
      <div className="flex flex-wrap items-center justify-between gap-3 vui-card px-5 py-4">
        <div>
          <h2 className="text-base font-extrabold text-white">
            Aplikasi Tugas Petugas Lapangan
          </h2>
          <p className="mt-0.5 text-xs text-vui-gray">
            Dirancang dengan tombol sentuh besar (≥44px) bagi Pasukan Kuning &amp; sopir truk untuk
            melihat urutan TPS dan mengonfirmasi pengangkutan.
          </p>
        </div>

        <div className="inline-flex rounded-[15px] border border-white/15 bg-vui-navy-deep/60 p-1">
          <button
            type="button"
            onClick={() => setMobilePreview(true)}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition-colors ${
              mobilePreview ? 'bg-vui-blue text-white' : 'text-vui-gray hover:text-white'
            }`}
          >
            <Uicon name="smartphone" className="text-xs" /> Tampilan HP
          </button>
          <button
            type="button"
            onClick={() => setMobilePreview(false)}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition-colors ${
              !mobilePreview ? 'bg-vui-blue text-white' : 'text-vui-gray hover:text-white'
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
          className="flex items-center gap-2.5 rounded-2xl border border-vui-blue/40 bg-vui-blue/15 px-4 py-3 text-xs font-semibold text-white"
        >
          <Uicon name="check-circle" variant="sr" className="text-base text-vui-cyan" /> {toast}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className={mobilePreview ? 'flex justify-center lg:col-span-6' : 'lg:col-span-7'}>
          <div
            className={
              mobilePreview
                ? 'w-full max-w-[400px] overflow-hidden rounded-[34px] border-[5px] border-vui-chip bg-vui-navy shadow-xl'
                : 'w-full overflow-hidden vui-card'
            }
          >
            <div className="vui-promo px-5 py-5 text-white">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-medium text-white/85">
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
                          ? 'bg-vui-blue text-white/85 shadow-sm'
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
                <div className="rounded-2xl bg-white/5 p-3.5 shadow-2xs">
                  <div className="flex items-center justify-between text-xs">
                    <div>
                      <div className="font-extrabold text-white">
                        {activeRoute.plate} ({activeRoute.driver_code})
                      </div>
                      <div className="text-vui-gray">
                        {activeRoute.distance_km} km · ~{activeRoute.est_duration_min} menit
                      </div>
                    </div>
                    <div className="text-right tabular-nums">
                      <div className="font-extrabold text-vui-cyan">
                        Selesai {completedStopsCount}/{activeRoute.stops.length}
                      </div>
                      <div className="text-[11px] text-vui-gray">
                        {activeRoute.load_m3}/{activeRoute.capacity_m3} m³
                      </div>
                    </div>
                  </div>
                  <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      style={{
                        width: `${Math.round(
                          (completedStopsCount / Math.max(1, activeRoute.stops.length)) * 100
                        )}%`,
                      }}
                      className="h-full rounded-full bg-gradient-to-r from-vui-blue to-vui-cyan transition-all duration-300"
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
                            ? 'border-vui-blue/40 bg-vui-blue/10'
                            : 'border-white/10 bg-white/5'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-3">
                            <span
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-extrabold tabular-nums ${
                                alreadyDone
                                  ? 'bg-vui-blue text-white'
                                  : 'bg-vui-blue text-white/85'
                              }`}
                            >
                              {st.order}
                            </span>
                            <div>
                              <div className="text-sm font-bold text-white">{st.name}</div>
                              <div className="text-xs text-vui-gray">Kel. {st.kelurahan}</div>
                            </div>
                          </div>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold tabular-nums ${
                              alreadyDone
                                ? 'bg-vui-blue/15 text-vui-cyan'
                                : liveFill >= 80
                                  ? 'bg-vui-red/15 text-[#FF6B6B]'
                                  : 'bg-vui-orange/15 text-vui-orange'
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
                            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-2.5 text-xs font-bold text-white hover:bg-white/10"
                          >
                            <Uicon name="map-marker" className="text-xs text-vui-cyan" />
                            Arah Peta
                            <Uicon
                              name="arrow-up-right-from-square"
                              className="text-[10px] text-vui-gray"
                            />
                          </a>

                          {alreadyDone ? (
                            <div className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full bg-vui-blue/15 px-3 py-2.5 text-xs font-extrabold text-vui-cyan">
                              <Uicon name="check-circle" variant="sr" className="text-sm" />
                              Sudah Diangkut
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={submittingId === st.tps_id}
                              onClick={() => handleConfirm(st.tps_id)}
                              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-[12px] bg-vui-blue px-3 py-2.5 text-xs font-bold text-white hover:bg-vui-blue-dark disabled:opacity-60"
                            >
                              <Uicon name="check-circle" className="text-sm text-white/85" />
                              {submittingId === st.tps_id ? 'Menyimpan...' : 'Sudah Diangkut'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="rounded-full bg-white/5 px-4 py-2.5 text-center text-xs text-vui-gray">
                  Tujuan akhir pembuangan: <strong className="text-white">TPA Supit Urang</strong>
                </div>
              </div>
            ) : (
              <div className="p-6 text-center text-xs text-vui-gray">
                Belum ada daftar rute aktif. Susun rute terlebih dahulu di menu Rute Pengangkutan.
              </div>
            )}
          </div>
        </div>

        {/* Recorded Ritase Log */}
        <div className={mobilePreview ? 'lg:col-span-6' : 'lg:col-span-5'}>
          <div className="overflow-hidden vui-card">
            <div className="border-b border-white/10 bg-white/5 px-5 py-4">
              <h3 className="text-sm font-bold text-white">Riwayat Pengangkutan Tercatat</h3>
              <p className="mt-0.5 text-xs text-vui-gray">
                Setiap konfirmasi petugas tersimpan otomatis dengan kode petugas di basis data DLH.
              </p>
            </div>
            <div className="max-h-[560px] divide-y divide-white/5 overflow-y-auto">
              {ritase.map((r) => (
                <div key={r.id} className="flex items-start justify-between gap-3 px-5 py-3.5 text-xs">
                  <div>
                    <div className="font-bold text-white">{r.tps_name ?? r.tps_id}</div>
                    <div className="mt-0.5 text-vui-gray">
                      {r.truck_id} · Petugas {r.driver_code} · Sebelum angkut {r.fill_before_pct}% (
                      {r.volume_m3} m³)
                    </div>
                  </div>
                  <div className="shrink-0 text-right text-[11px] text-vui-gray tabular-nums">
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
