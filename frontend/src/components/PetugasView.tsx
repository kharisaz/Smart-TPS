import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ExternalLink, MapPin, Monitor, Smartphone, Truck } from 'lucide-react';
import { api } from '../api';
import type { RitaseLog, RoutePlanResponse, TpsNode } from '../types';
import { formatTimeWib } from '../utils/format';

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
          <h2 className="text-base font-semibold text-white">
            Aplikasi Tugas Petugas Lapangan
          </h2>
          <p className="mt-0.5 text-xs text-[#A0AEC0]">
            Dirancang sederhana bagi Pasukan Kuning dan sopir truk untuk melihat urutan TPS hari ini
            dan mengonfirmasi pengangkutan dalam satu sentuhan.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMobilePreview(true)}
            className={`inline-flex items-center gap-1.5 rounded-[12px] px-3 py-1.5 text-xs font-medium ${
              mobilePreview
                ? 'bg-[#0075FF] text-white'
                : 'border border-white/10 bg-white/5 text-[#A0AEC0]'
            }`}
          >
            <Smartphone className="h-3.5 w-3.5" /> Tampilan HP
          </button>
          <button
            type="button"
            onClick={() => setMobilePreview(false)}
            className={`inline-flex items-center gap-1.5 rounded-[12px] px-3 py-1.5 text-xs font-medium ${
              !mobilePreview
                ? 'bg-[#0075FF] text-white'
                : 'border border-white/10 bg-white/5 text-[#A0AEC0]'
            }`}
          >
            <Monitor className="h-3.5 w-3.5" /> Layar Penuh
          </button>
        </div>
      </div>

      {toast ? (
        <div className="flex items-center gap-2 rounded-[20px] border border-[#01B574]/40 bg-[#01B574]/15 px-4 py-3 text-xs font-medium text-[#01B574]">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {toast}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className={mobilePreview ? 'flex justify-center lg:col-span-6' : 'lg:col-span-7'}>
          <div
            className={
              mobilePreview
                ? 'w-full max-w-[390px] overflow-hidden rounded-[28px] border-4 border-white bg-white/5 shadow-sm'
                : 'w-full overflow-hidden rounded-[20px] border border-white/10 bg-white/5'
            }
          >
            <div className="bg-[#0075FF] px-4 py-4 text-white">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs text-white/80">DLH Kota Malang — Kedungkandang</div>
                  <div className="text-base font-bold">Daftar Tugas Harian</div>
                </div>
                <Truck className="h-6 w-6 text-white/90" />
              </div>

              {plan && plan.dynamic.routes.length > 0 ? (
                <div className="mt-3 flex gap-1.5 overflow-x-auto pb-0.5">
                  {plan.dynamic.routes.map((r) => (
                    <button
                      key={r.vehicle_id}
                      type="button"
                      onClick={() => setSelectedTruck(r.vehicle_id)}
                      className={`shrink-0 rounded-[12px] px-2.5 py-1 text-xs font-medium transition-colors ${
                        activeRoute?.vehicle_id === r.vehicle_id
                          ? 'bg-white text-[#0060D1]'
                          : 'bg-white/15 text-white hover:bg-white/25'
                      }`}
                    >
                      {r.vehicle_id} ({r.stops.length} TPS)
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            {activeRoute ? (
              <div className="space-y-3 p-3.5">
                <div className="flex items-center justify-between vui-card px-3.5 py-2.5 text-xs">
                  <div>
                    <div className="font-semibold text-white">
                      {activeRoute.plate} ({activeRoute.driver_code})
                    </div>
                    <div className="text-[#A0AEC0]">
                      Perkiraan rute: {activeRoute.distance_km} km (~{activeRoute.est_duration_min}{' '}
                      menit)
                    </div>
                  </div>
                  <div className="text-right tabular-nums">
                    <div className="font-bold text-[#2CD9FF]">{activeRoute.load_m3} m³</div>
                    <div className="text-[11px] text-[#A0AEC0]">
                      kap. {activeRoute.capacity_m3} m³
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {activeRoute.stops.map((st) => {
                    const live = nodeMap.get(st.tps_id);
                    const liveFill = live?.fill_pct ?? st.fill_pct;
                    const alreadyDone = liveFill < 20;
                    const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${st.lat},${st.lng}`;

                    return (
                      <div
                        key={st.tps_id}
                        className={`rounded-[20px] border bg-white/5 p-3.5 ${
                          alreadyDone ? 'border-[#01B574]/40 bg-[#01B574]/10' : 'border-white/10'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2.5">
                            <span
                              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums ${
                                alreadyDone
                                  ? 'bg-[#01B574] text-white'
                                  : 'bg-[#0075FF] text-white'
                              }`}
                            >
                              {st.order}
                            </span>
                            <div>
                              <div className="text-sm font-semibold text-white">{st.name}</div>
                              <div className="text-xs text-[#A0AEC0]">Kel. {st.kelurahan}</div>
                            </div>
                          </div>
                          <span
                            className={`rounded-md px-2 py-0.5 text-xs font-bold tabular-nums ${
                              alreadyDone
                                ? 'bg-[#01B574]/15 text-[#01B574]'
                                : liveFill >= 80
                                  ? 'bg-[#E31A1A]/15 text-[#FF6B6B]'
                                  : 'bg-[#F6AD55]/15 text-[#F6AD55]'
                            }`}
                          >
                            {liveFill}%
                          </span>
                        </div>

                        <div className="mt-3 flex items-center gap-2">
                          <a
                            href={mapsUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[12px] border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-white hover:bg-white/10"
                          >
                            <MapPin className="h-3.5 w-3.5 text-[#2CD9FF]" /> Arah Peta
                            <ExternalLink className="h-3 w-3 text-[#A0AEC0]" />
                          </a>

                          {alreadyDone ? (
                            <div className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[12px] bg-[#01B574]/15 px-3 py-2 text-xs font-semibold text-[#01B574]">
                              <CheckCircle2 className="h-4 w-4" /> Sudah Diangkut
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={submittingId === st.tps_id}
                              onClick={() => handleConfirm(st.tps_id)}
                              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[12px] bg-[#0075FF] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0060D1] disabled:opacity-60"
                            >
                              <CheckCircle2 className="h-4 w-4" />
                              {submittingId === st.tps_id ? 'Menyimpan...' : 'Sudah Diangkut'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="rounded-[12px] bg-white/5 px-3 py-2 text-center text-[11px] text-[#A0AEC0]">
                  Tujuan akhir pembuangan: <strong>TPA Supit Urang</strong>
                </div>
              </div>
            ) : (
              <div className="p-6 text-center text-xs text-[#A0AEC0]">
                Belum ada daftar rute aktif. Susun rute terlebih dahulu di menu Rute Pengangkutan.
              </div>
            )}
          </div>
        </div>

        <div className={mobilePreview ? 'lg:col-span-6' : 'lg:col-span-5'}>
          <div className="overflow-hidden vui-card">
            <div className="border-b border-white/10 px-5 py-3.5">
              <h3 className="text-sm font-semibold text-white">Riwayat Pengangkutan Tercatat</h3>
              <p className="mt-0.5 text-xs text-[#A0AEC0]">
                Setiap konfirmasi petugas tersimpan otomatis dengan kode petugas dan tidak dapat
                diubah kembali.
              </p>
            </div>
            <div className="divide-y divide-white/10">
              {ritase.map((r) => (
                <div key={r.id} className="flex items-start justify-between gap-3 px-5 py-3 text-xs">
                  <div>
                    <div className="font-semibold text-white">{r.tps_name ?? r.tps_id}</div>
                    <div className="mt-0.5 text-[#A0AEC0]">
                      {r.truck_id} | Petugas {r.driver_code} | Sebelum angkut {r.fill_before_pct}% (
                      {r.volume_m3} m³)
                    </div>
                  </div>
                  <div className="shrink-0 text-right text-[11px] text-[#A0AEC0] tabular-nums">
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
