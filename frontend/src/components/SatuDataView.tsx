import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../api';
import type { SatuDataRecord } from '../types';
import { Uicon } from './Uicon';

function barColor(pct: number): string {
  if (pct >= 80) return '#F5365C';
  if (pct >= 60) return '#F6AD55';
  return '#01B574';
}

export function SatuDataView() {
  const [records, setRecords] = useState<SatuDataRecord[]>([]);
  const [meta, setMeta] = useState<{
    dataset: string;
    classification: string;
    generated_at: string;
  } | null>(null);
  const [showJson, setShowJson] = useState(false);

  useEffect(() => {
    api.getSatuData().then((res) => {
      setRecords(res.records);
      setMeta({
        dataset: res.dataset,
        classification: res.classification,
        generated_at: res.generated_at,
      });
    });
  }, []);

  const sorted = useMemo(
    () => [...records].sort((a, b) => b.rata_rata_keterisian_pct - a.rata_rata_keterisian_pct),
    [records]
  );

  const totalPopBps = records.reduce((acc, r) => acc + r.penduduk_bps_jiwa, 0);
  const totalEstTon = records.reduce((acc, r) => acc + r.estimasi_timbulan_ton_hari, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 vui-card p-5">
        <div className="max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-extrabold text-white">
              Rekapitulasi &amp; Satu Data Kota Malang
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-vui-blue/15 px-2.5 py-1 text-[11px] font-bold text-vui-cyan">
              <Uicon name="shield-check" variant="sr" className="text-[11px]" /> Data Publik Tanpa
              Identitas Pelapor
            </span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-vui-gray">
            Menggabungkan data kepenuhan 20 TPS pilot dengan jumlah penduduk resmi per kelurahan
            (Sensus Penduduk BPS) untuk membantu DLH, Diskominfo, dan Bappeda melihat beban tiap
            wilayah.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowJson((v) => !v)}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-white/5 px-4 py-2 text-xs font-bold text-white hover:bg-white/10"
          >
            <Uicon name="code-simple" className="text-xs text-vui-cyan" />
            {showJson ? 'Tutup Pratinjau API' : 'Lihat Format API'}
          </button>
          <a
            href="/api/v1/satu-data/export.csv"
            download="smart_tps_kedungkandang_satu_data.csv"
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-[12px] bg-vui-blue px-5 py-2 text-xs font-bold text-white hover:bg-vui-blue-dark"
          >
            <Uicon name="download" className="text-xs text-white/85" /> Unduh CSV Satu Data
          </a>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="vui-card p-4">
          <div className="text-xs font-semibold text-vui-gray">Penduduk 12 Kelurahan (BPS)</div>
          <div className="mt-2 text-2xl font-extrabold text-white tabular-nums">
            {totalPopBps.toLocaleString('id-ID')} jiwa
          </div>
          <div className="mt-1 text-[11px] text-vui-gray">
            Rincian Sensus Penduduk BPS (proyeksi 2025: 219.147 jiwa)
          </div>
        </div>
        <div className="vui-promo rounded-[24px] p-4 text-white">
          <div className="text-xs font-semibold text-white/85">Estimasi Timbulan Harian</div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums">
            ~{totalEstTon.toFixed(1)} ton/hari
          </div>
          <div className="mt-1 text-[11px] text-white/85">
            Rasio 0,75 kg/jiwa/hari (acuan 2024: 164,01 ton/hari)
          </div>
        </div>
        <div className="vui-card p-4">
          <div className="text-xs font-semibold text-vui-gray">Kelurahan Terpadat Penduduk</div>
          <div className="mt-2 text-xl font-extrabold text-white">Kotalama (29.760 jiwa)</div>
          <div className="mt-1 text-[11px] text-vui-gray">
            Estimasi timbulan ~22,3 ton/hari dengan kapasitas TPS eksisting terbatas
          </div>
        </div>
      </div>

      <div className="vui-card p-5">
        <div className="mb-3">
          <h3 className="text-sm font-bold text-white">
            Rata-rata Kepenuhan TPS per Kelurahan (Urut Tertinggi)
          </h3>
          <p className="mt-0.5 text-xs text-vui-gray">
            Warna batang: hijau &lt;60%, kuning 60–79%, merah ≥80%. Sensor terputus atau tidak
            wajar dicatat terpisah.
          </p>
        </div>
        <div className="h-[340px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={sorted}
              layout="vertical"
              margin={{ top: 4, right: 28, left: 8, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" horizontal={false} />
              <XAxis
                type="number"
                domain={[0, 100]}
                unit="%"
                tick={{ fontSize: 11, fill: '#A0AEC0' }}
              />
              <YAxis
                type="category"
                dataKey="kelurahan"
                width={104}
                tick={{ fontSize: 11, fill: '#FFFFFF' }}
              />
              <Tooltip formatter={(val: unknown) => [`${val}%`, 'Rata-rata Kepenuhan']} />
              <ReferenceLine x={80} stroke="#F5365C" strokeDasharray="4 4" />
              <Bar dataKey="rata_rata_keterisian_pct" radius={[0, 8, 8, 0]}>
                {sorted.map((r) => (
                  <Cell key={r.kelurahan} fill={barColor(r.rata_rata_keterisian_pct)} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {showJson ? (
        <div className="overflow-hidden rounded-[20px] border border-white/10 bg-vui-navy-deep/80 p-4 text-xs text-[#E2E8F0]">
          <div className="mb-2 flex items-center justify-between text-[11px] text-vui-gray-dark">
            <span className="font-mono">GET /api/v1/satu-data/agregat</span>
            <span>{meta?.classification}</span>
          </div>
          <pre className="max-h-64 overflow-auto font-mono text-[11px]">
            {JSON.stringify({ ...meta, records }, null, 2)}
          </pre>
        </div>
      ) : null}

      <div className="overflow-hidden vui-card">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-white/10 bg-white/5 text-xs text-vui-gray">
              <tr>
                <th className="px-5 py-3 font-semibold">Kelurahan</th>
                <th className="px-3 py-3 font-semibold">Penduduk (BPS)</th>
                <th className="px-3 py-3 font-semibold">Est. Timbulan</th>
                <th className="px-3 py-3 font-semibold">TPS Pilot</th>
                <th className="px-3 py-3 font-semibold">Rata-rata Isi</th>
                <th className="px-3 py-3 font-semibold">TPS Penuh</th>
                <th className="px-3 py-3 font-semibold">Volume / Kapasitas</th>
                <th className="px-3 py-3 font-semibold">Ritase</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 tabular-nums">
              {records.map((r) => (
                <tr key={r.kelurahan} className="hover:bg-white/5">
                  <td className="px-5 py-3 font-bold text-white">{r.kelurahan}</td>
                  <td className="px-3 py-3 text-white">
                    {r.penduduk_bps_jiwa.toLocaleString('id-ID')}
                  </td>
                  <td className="px-3 py-3 text-vui-gray">
                    {r.estimasi_timbulan_ton_hari.toFixed(2)} ton/hr
                  </td>
                  <td className="px-3 py-3">{r.jumlah_tps_pilot}</td>
                  <td className="px-3 py-3 font-bold text-vui-cyan">
                    {r.rata_rata_keterisian_pct}%
                  </td>
                  <td className="px-3 py-3">
                    <span
                      className={
                        r.tps_kritis_ge_80pct > 0
                          ? 'font-bold text-[#FF6B6B]'
                          : 'text-vui-gray'
                      }
                    >
                      {r.tps_kritis_ge_80pct}
                    </span>
                  </td>
                  <td className="px-3 py-3">
                    {r.estimasi_volume_terisi_m3} / {r.total_kapasitas_m3} m³
                  </td>
                  <td className="px-3 py-3">{r.total_ritase_tercatat}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
