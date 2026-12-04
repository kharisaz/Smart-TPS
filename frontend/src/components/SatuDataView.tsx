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
  if (pct >= 80) return '#EF4444';
  if (pct >= 60) return '#EAB308';
  return '#375534';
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
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[26px] bg-[#F5F7F4] p-5">
        <div className="max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-extrabold text-[#0F2A1D]">
              Rekapitulasi &amp; Satu Data Kota Malang
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#E3EED4] px-2.5 py-1 text-[11px] font-bold text-[#375534]">
              <Uicon name="shield-check" variant="sr" className="text-[11px]" /> Data Publik Tanpa
              Identitas Pelapor
            </span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[#526658]">
            Menggabungkan data kepenuhan 20 TPS pilot dengan jumlah penduduk resmi per kelurahan
            (Sensus Penduduk BPS) untuk membantu DLH, Diskominfo, dan Bappeda melihat beban tiap
            wilayah.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowJson((v) => !v)}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-bold text-[#0F2A1D] hover:bg-[#E3EED4]"
          >
            <Uicon name="code-simple" className="text-xs text-[#375534]" />
            {showJson ? 'Tutup Pratinjau API' : 'Lihat Format API'}
          </button>
          <a
            href="/api/v1/satu-data/export.csv"
            download="smart_tps_kedungkandang_satu_data.csv"
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-[#0F2A1D] px-5 py-2 text-xs font-bold text-white hover:bg-[#375534]"
          >
            <Uicon name="download" className="text-xs text-[#E3EED4]" /> Unduh CSV Satu Data
          </a>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-[24px] bg-[#F5F7F4] p-4">
          <div className="text-xs font-semibold text-[#6B9071]">Penduduk 12 Kelurahan (BPS)</div>
          <div className="mt-2 text-2xl font-extrabold text-[#0F2A1D] tabular-nums">
            {totalPopBps.toLocaleString('id-ID')} jiwa
          </div>
          <div className="mt-1 text-[11px] text-[#526658]">
            Rincian Sensus Penduduk BPS (proyeksi 2025: 219.147 jiwa)
          </div>
        </div>
        <div className="bg-soil-card rounded-[24px] p-4 text-white">
          <div className="text-xs font-semibold text-[#E3EED4]">Estimasi Timbulan Harian</div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums">
            ~{totalEstTon.toFixed(1)} ton/hari
          </div>
          <div className="mt-1 text-[11px] text-[#E3EED4]/90">
            Rasio 0,75 kg/jiwa/hari (acuan 2024: 164,01 ton/hari)
          </div>
        </div>
        <div className="rounded-[24px] bg-[#F5F7F4] p-4">
          <div className="text-xs font-semibold text-[#6B9071]">Kelurahan Terpadat Penduduk</div>
          <div className="mt-2 text-xl font-extrabold text-[#0F2A1D]">Kotalama (29.760 jiwa)</div>
          <div className="mt-1 text-[11px] text-[#526658]">
            Estimasi timbulan ~22,3 ton/hari dengan kapasitas TPS eksisting terbatas
          </div>
        </div>
      </div>

      <div className="rounded-[26px] border border-[#E5ECE4] bg-white p-5">
        <div className="mb-3">
          <h3 className="text-sm font-bold text-[#0F2A1D]">
            Rata-rata Kepenuhan TPS per Kelurahan (Urut Tertinggi)
          </h3>
          <p className="mt-0.5 text-xs text-[#526658]">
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
              <CartesianGrid strokeDasharray="3 3" stroke="#E6ECE5" horizontal={false} />
              <XAxis
                type="number"
                domain={[0, 100]}
                unit="%"
                tick={{ fontSize: 11, fill: '#526658' }}
              />
              <YAxis
                type="category"
                dataKey="kelurahan"
                width={104}
                tick={{ fontSize: 11, fill: '#0F2A1D' }}
              />
              <Tooltip formatter={(val: unknown) => [`${val}%`, 'Rata-rata Kepenuhan']} />
              <ReferenceLine x={80} stroke="#EF4444" strokeDasharray="4 4" />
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
        <div className="overflow-hidden rounded-[24px] bg-[#0F2A1D] p-4 text-xs text-[#E3EED4]">
          <div className="mb-2 flex items-center justify-between text-[11px] text-[#AEC3B0]">
            <span className="font-mono">GET /api/v1/satu-data/agregat</span>
            <span>{meta?.classification}</span>
          </div>
          <pre className="max-h-64 overflow-auto font-mono text-[11px]">
            {JSON.stringify({ ...meta, records }, null, 2)}
          </pre>
        </div>
      ) : null}

      <div className="overflow-hidden rounded-[26px] border border-[#E5ECE4] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-[#ECF1EA] bg-[#F5F7F4] text-xs text-[#526658]">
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
            <tbody className="divide-y divide-[#F0F4EE] tabular-nums">
              {records.map((r) => (
                <tr key={r.kelurahan} className="hover:bg-[#F5F7F4]">
                  <td className="px-5 py-3 font-bold text-[#0F2A1D]">{r.kelurahan}</td>
                  <td className="px-3 py-3 text-[#0F2A1D]">
                    {r.penduduk_bps_jiwa.toLocaleString('id-ID')}
                  </td>
                  <td className="px-3 py-3 text-[#526658]">
                    {r.estimasi_timbulan_ton_hari.toFixed(2)} ton/hr
                  </td>
                  <td className="px-3 py-3">{r.jumlah_tps_pilot}</td>
                  <td className="px-3 py-3 font-bold text-[#375534]">
                    {r.rata_rata_keterisian_pct}%
                  </td>
                  <td className="px-3 py-3">
                    <span
                      className={
                        r.tps_kritis_ge_80pct > 0
                          ? 'font-bold text-[#B91C1C]'
                          : 'text-[#526658]'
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
