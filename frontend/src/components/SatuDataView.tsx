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
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DDE3E0] bg-white p-5">
        <div className="max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-[#15201D]">
              Rekapitulasi &amp; Satu Data Kota Malang
            </h2>
            <span className="inline-flex items-center gap-1 rounded-md border border-[#86EFAC] bg-[#ECFDF3] px-2.5 py-0.5 text-[11px] font-medium text-[#15803D]">
              <ShieldCheck className="h-3 w-3" /> Data Publik Tanpa Identitas Pelapor
            </span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[#4B5B56]">
            Menggabungkan data kepenuhan 20 TPS pilot dengan jumlah penduduk resmi per kelurahan
            (Sensus Penduduk BPS) untuk membantu DLH, Diskominfo, dan Bappeda melihat beban tiap
            wilayah.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowJson((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDE3E0] bg-white px-3.5 py-2 text-xs font-medium text-[#15201D] hover:bg-[#F3F5F4]"
          >
            <Code2 className="h-3.5 w-3.5" /> {showJson ? 'Tutup Pratinjau API' : 'Lihat Format API'}
          </button>
          <a
            href="/api/v1/satu-data/export.csv"
            download="smart_tps_kedungkandang_satu_data.csv"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F5C4A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A4336]"
          >
            <Download className="h-3.5 w-3.5" /> Unduh CSV Satu Data
          </a>
        </div>
      </div>

      {/* Ringkasan BPS + Timbulan */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        <div className="rounded-xl border border-[#DDE3E0] bg-white px-4 py-3.5">
          <div className="text-xs font-medium text-[#4B5B56]">Penduduk 12 Kelurahan (BPS)</div>
          <div className="mt-1 text-xl font-bold text-[#15201D] tabular-nums">
            {totalPopBps.toLocaleString('id-ID')} jiwa
          </div>
          <div className="mt-0.5 text-[11px] text-[#4B5B56]">
            Rincian Sensus Penduduk BPS (proyeksi 2025: 219.147 jiwa)
          </div>
        </div>
        <div className="rounded-xl border border-[#DDE3E0] bg-white px-4 py-3.5">
          <div className="text-xs font-medium text-[#4B5B56]">Estimasi Timbulan Harian</div>
          <div className="mt-1 text-xl font-bold text-[#0F5C4A] tabular-nums">
            ~{totalEstTon.toFixed(1)} ton/hari
          </div>
          <div className="mt-0.5 text-[11px] text-[#4B5B56]">
            Dihitung dari rasio 0,75 kg/jiwa/hari (acuan 2024: 164,01 ton/hari)
          </div>
        </div>
        <div className="rounded-xl border border-[#DDE3E0] bg-white px-4 py-3.5">
          <div className="text-xs font-medium text-[#4B5B56]">Kelurahan Terpadat Penduduk</div>
          <div className="mt-1 text-xl font-bold text-[#15201D]">Kotalama (29.760 jiwa)</div>
          <div className="mt-0.5 text-[11px] text-[#4B5B56]">
            Estimasi timbulan ~22,3 ton/hari dengan kapasitas TPS eksisting terbatas
          </div>
        </div>
      </div>

      {/* Grafik Kepenuhan per Kelurahan */}
      <div className="rounded-xl border border-[#DDE3E0] bg-white p-5">
        <div className="mb-3">
          <h3 className="text-sm font-semibold text-[#15201D]">
            Rata-rata Kepenuhan TPS per Kelurahan di Kecamatan Kedungkandang
          </h3>
          <p className="mt-0.5 text-xs text-[#4B5B56]">
            Hanya menghitung sensor yang aktif dan valid; sensor terputus atau tidak wajar dicatat
            terpisah pada kolom pemeriksaan.
          </p>
        </div>
        <div className="h-[280px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={records} margin={{ top: 10, right: 16, left: 0, bottom: 12 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E6ECE9" />
              <XAxis
                dataKey="kelurahan"
                tick={{ fontSize: 11, fill: '#4B5B56' }}
                angle={-25}
                textAnchor="end"
                height={64}
                interval={0}
              />
              <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: '#4B5B56' }} width={40} />
              <Tooltip formatter={(val: unknown) => [`${val}%`, 'Rata-rata Kepenuhan']} />
              <Bar dataKey="rata_rata_keterisian_pct" fill="#0F5C4A" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {showJson ? (
        <div className="overflow-hidden rounded-xl border border-[#DDE3E0] bg-[#15201D] p-4 text-xs text-[#E2ECE9]">
          <div className="mb-2 flex items-center justify-between text-[11px] text-[#94ACA5]">
            <span>GET /api/v1/satu-data/agregat</span>
            <span>{meta?.classification}</span>
          </div>
          <pre className="max-h-64 overflow-auto text-[11px]">
            {JSON.stringify({ ...meta, records }, null, 2)}
          </pre>
        </div>
      ) : null}

      {/* Tabel Rekap 12 Kelurahan */}
      <div className="overflow-hidden rounded-xl border border-[#DDE3E0] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-[#DDE3E0] bg-[#F8FAF9] text-xs text-[#4B5B56]">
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
            <tbody className="divide-y divide-[#EDF1EF] tabular-nums">
              {records.map((r) => (
                <tr key={r.kelurahan} className="hover:bg-[#F8FAF9]">
                  <td className="px-5 py-3 font-semibold text-[#15201D]">{r.kelurahan}</td>
                  <td className="px-3 py-3 text-[#15201D]">
                    {r.penduduk_bps_jiwa.toLocaleString('id-ID')}
                  </td>
                  <td className="px-3 py-3 text-[#4B5B56]">
                    {r.estimasi_timbulan_ton_hari.toFixed(2)} ton/hr
                  </td>
                  <td className="px-3 py-3">{r.jumlah_tps_pilot}</td>
                  <td className="px-3 py-3 font-semibold text-[#0F5C4A]">
                    {r.rata_rata_keterisian_pct}%
                  </td>
                  <td className="px-3 py-3">
                    <span
                      className={
                        r.tps_kritis_ge_80pct > 0 ? 'font-semibold text-[#B91C1C]' : 'text-[#4B5B56]'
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
