import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Code2, Download, ShieldCheck } from 'lucide-react';
import { api } from '../api';
import type { SatuDataRecord } from '../types';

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

  const totalPopBps = records.reduce((acc, r) => acc + r.penduduk_bps_jiwa, 0);
  const totalEstTon = records.reduce((acc, r) => acc + r.estimasi_timbulan_ton_hari, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 vui-card p-5">
        <div className="max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-white">
              Rekapitulasi &amp; Satu Data Kota Malang
            </h2>
            <span className="inline-flex items-center gap-1 rounded-md border border-[#01B574]/40 bg-[#01B574]/15 px-2.5 py-0.5 text-[11px] font-medium text-[#01B574]">
              <ShieldCheck className="h-3 w-3" /> Data Publik Tanpa Identitas Pelapor
            </span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[#A0AEC0]">
            Menggabungkan data kepenuhan 20 TPS pilot dengan jumlah penduduk resmi per kelurahan
            (Sensus Penduduk BPS) untuk membantu DLH, Diskominfo, dan Bappeda melihat beban tiap
            wilayah.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowJson((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-[12px] border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/10"
          >
            <Code2 className="h-3.5 w-3.5" /> {showJson ? 'Tutup Pratinjau API' : 'Lihat Format API'}
          </button>
          <a
            href="/api/v1/satu-data/export.csv"
            download="smart_tps_kedungkandang_satu_data.csv"
            className="inline-flex items-center gap-1.5 rounded-[12px] bg-[#0075FF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0060D1]"
          >
            <Download className="h-3.5 w-3.5" /> Unduh CSV Satu Data
          </a>
        </div>
      </div>

      {/* Ringkasan BPS + Timbulan */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        <div className="vui-card px-4 py-3.5">
          <div className="text-xs font-medium text-[#A0AEC0]">Penduduk 12 Kelurahan (BPS)</div>
          <div className="mt-1 text-xl font-bold text-white tabular-nums">
            {totalPopBps.toLocaleString('id-ID')} jiwa
          </div>
          <div className="mt-0.5 text-[11px] text-[#A0AEC0]">
            Rincian Sensus Penduduk BPS (proyeksi 2025: 219.147 jiwa)
          </div>
        </div>
        <div className="vui-card px-4 py-3.5">
          <div className="text-xs font-medium text-[#A0AEC0]">Estimasi Timbulan Harian</div>
          <div className="mt-1 text-xl font-bold text-[#2CD9FF] tabular-nums">
            ~{totalEstTon.toFixed(1)} ton/hari
          </div>
          <div className="mt-0.5 text-[11px] text-[#A0AEC0]">
            Dihitung dari rasio 0,75 kg/jiwa/hari (acuan 2024: 164,01 ton/hari)
          </div>
        </div>
        <div className="vui-card px-4 py-3.5">
          <div className="text-xs font-medium text-[#A0AEC0]">Kelurahan Terpadat Penduduk</div>
          <div className="mt-1 text-xl font-bold text-white">Kotalama (29.760 jiwa)</div>
          <div className="mt-0.5 text-[11px] text-[#A0AEC0]">
            Estimasi timbulan ~22,3 ton/hari dengan kapasitas TPS eksisting terbatas
          </div>
        </div>
      </div>

      {/* Grafik Kepenuhan per Kelurahan */}
      <div className="vui-card p-5">
        <div className="mb-3">
          <h3 className="text-sm font-semibold text-white">
            Rata-rata Kepenuhan TPS per Kelurahan di Kecamatan Kedungkandang
          </h3>
          <p className="mt-0.5 text-xs text-[#A0AEC0]">
            Hanya menghitung sensor yang aktif dan valid; sensor terputus atau tidak wajar dicatat
            terpisah pada kolom pemeriksaan.
          </p>
        </div>
        <div className="h-[280px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={records} margin={{ top: 10, right: 16, left: 0, bottom: 12 }}>
              <defs>
                <linearGradient id="vuiBar" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#2CD9FF" />
                  <stop offset="100%" stopColor="#0075FF" stopOpacity={0.5} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
              <XAxis
                dataKey="kelurahan"
                tick={{ fontSize: 11, fill: '#A0AEC0' }}
                angle={-25}
                textAnchor="end"
                height={64}
                interval={0}
              />
              <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: '#A0AEC0' }} width={40} />
              <Tooltip formatter={(val: unknown) => [`${val}%`, 'Rata-rata Kepenuhan']} />
              <Bar dataKey="rata_rata_keterisian_pct" fill="url(#vuiBar)" barSize={26} radius={[8, 8, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {showJson ? (
        <div className="overflow-hidden rounded-[20px] border border-white/10 bg-[#060B28]/80 p-4 text-xs text-[#E2E8F0]">
          <div className="mb-2 flex items-center justify-between text-[11px] text-[#718096]">
            <span>GET /api/v1/satu-data/agregat</span>
            <span>{meta?.classification}</span>
          </div>
          <pre className="max-h-64 overflow-auto text-[11px]">
            {JSON.stringify({ ...meta, records }, null, 2)}
          </pre>
        </div>
      ) : null}

      {/* Tabel Rekap 12 Kelurahan */}
      <div className="overflow-hidden vui-card">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-white/10 text-[10px] uppercase tracking-wider text-[#A0AEC0]">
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
            <tbody className="divide-y divide-white/10 tabular-nums">
              {records.map((r) => (
                <tr key={r.kelurahan} className="hover:bg-white/5">
                  <td className="px-5 py-3 font-semibold text-white">{r.kelurahan}</td>
                  <td className="px-3 py-3 text-white">
                    {r.penduduk_bps_jiwa.toLocaleString('id-ID')}
                  </td>
                  <td className="px-3 py-3 text-[#A0AEC0]">
                    {r.estimasi_timbulan_ton_hari.toFixed(2)} ton/hr
                  </td>
                  <td className="px-3 py-3">{r.jumlah_tps_pilot}</td>
                  <td className="px-3 py-3 font-semibold text-[#2CD9FF]">
                    {r.rata_rata_keterisian_pct}%
                  </td>
                  <td className="px-3 py-3">
                    <span
                      className={
                        r.tps_kritis_ge_80pct > 0 ? 'font-semibold text-[#FF6B6B]' : 'text-[#A0AEC0]'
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
