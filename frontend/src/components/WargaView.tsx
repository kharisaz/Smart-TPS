import { useEffect, useState } from 'react';
import { CircleMarker, MapContainer, TileLayer, useMapEvents } from 'react-leaflet';
import { CheckCircle2, Copy, Search, ShieldCheck, Upload } from 'lucide-react';
import { api } from '../api';
import type { CitizenReport, UserRole } from '../types';
import { formatTimeWib } from '../utils/format';

interface Props {
  role: UserRole;
  onReportChanged?: () => void;
}

const KELURAHAN_LIST = [
  'Arjowinangun',
  'Bumiayu',
  'Buring',
  'Cemorokandang',
  'Kedungkandang',
  'Kotalama',
  'Lesanpuro',
  'Madyopuro',
  'Mergosono',
  'Sawojajar',
  'Tlogowaru',
  'Wonokoyo',
];

function MapClickPicker({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onPick(Number(e.latlng.lat.toFixed(5)), Number(e.latlng.lng.toFixed(5)));
    },
  });
  return null;
}

export function WargaView({ role, onReportChanged }: Props) {
  const [subTab, setSubTab] = useState<'form' | 'track'>('form');
  const [kelurahan, setKelurahan] = useState('Arjowinangun');
  const [lat, setLat] = useState(-8.03615);
  const [lng, setLng] = useState(112.64238);
  const [category, setCategory] = useState('TPS Meluber');
  const [description, setDescription] = useState('');
  const [contact, setContact] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [hasConsent, setHasConsent] = useState(false);
  const [captchaAns, setCaptchaAns] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitResult, setSubmitResult] = useState<{
    ticket_no: string;
    is_duplicate: boolean;
    duplicate_of: string | null;
    privacy_notice: string;
  } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [trackInput, setTrackInput] = useState('TKT-2026-0001');
  const [tracked, setTracked] = useState<CitizenReport | null>(null);
  const [trackError, setTrackError] = useState<string | null>(null);

  const [reports, setReports] = useState<CitizenReport[]>([]);
  const [verifyingTicket, setVerifyingTicket] = useState<string | null>(null);

  async function loadReports() {
    const res = await api.listReports(role);
    setReports(res.reports);
  }

  useEffect(() => {
    loadReports();
  }, [role]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSubmitResult(null);

    if (captchaAns.trim() !== '7') {
      setFormError('Jawaban verifikasi belum tepat (3 + 4 = 7).');
      return;
    }
    if (!hasConsent) {
      setFormError('Centang persetujuan pemrosesan data terlebih dahulu.');
      return;
    }
    if (description.trim().length < 10) {
      setFormError('Tuliskan keterangan kondisi lokasi minimal 10 karakter.');
      return;
    }

    const fd = new FormData();
    fd.append('kelurahan', kelurahan);
    fd.append('lat', String(lat));
    fd.append('lng', String(lng));
    fd.append('category', category);
    fd.append('description', description.trim());
    if (contact.trim()) fd.append('contact', contact.trim());
    fd.append('has_consent', 'true');
    if (photo) fd.append('photo', photo);

    setSubmitting(true);
    try {
      const res = await api.submitReport(fd);
      setSubmitResult({
        ticket_no: res.ticket_no,
        is_duplicate: res.is_duplicate,
        duplicate_of: res.duplicate_of,
        privacy_notice: res.privacy_notice,
      });
      setTrackInput(res.ticket_no);
      setDescription('');
      setContact('');
      setPhoto(null);
      setCaptchaAns('');
      await loadReports();
      onReportChanged?.();
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Laporan gagal dikirim.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleTrack(e: React.FormEvent) {
    e.preventDefault();
    setTrackError(null);
    setTracked(null);
    try {
      const res = await api.trackReport(trackInput);
      setTracked(res);
    } catch (err: unknown) {
      setTrackError(err instanceof Error ? err.message : 'Nomor tiket tidak ditemukan.');
    }
  }

  async function handleVerify(ticketNo: string, newStatus: string) {
    setVerifyingTicket(ticketNo);
    try {
      await api.verifyReport(ticketNo, {
        status: newStatus,
        admin_note:
          newStatus === 'Diverifikasi & Dijadwalkan'
            ? 'Laporan diverifikasi admin DLH dan diteruskan ke jadwal pengangkutan.'
            : newStatus === 'Selesai Ditangani'
              ? 'Penanganan selesai dikonfirmasi oleh tim lapangan DLH.'
              : 'Laporan tidak memenuhi verifikasi lokasi.',
      });
      await loadReports();
      onReportChanged?.();
    } finally {
      setVerifyingTicket(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 vui-card px-5 py-4">
        <div>
          <h2 className="text-base font-semibold text-white">
            Layanan Pelaporan Warga Kecamatan Kedungkandang
          </h2>
          <p className="mt-0.5 text-xs text-[#A0AEC0]">
            Laporkan TPS yang meluber atau tumpukan sampah liar di lingkungan Anda. Identitas
            pelapor dilindungi sesuai UU No. 27 Tahun 2022.
          </p>
        </div>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setSubTab('form')}
            className={`rounded-[12px] px-3.5 py-2 text-xs font-medium ${
              subTab === 'form'
                ? 'bg-[#0075FF] text-white'
                : 'border border-white/10 bg-white/5 text-[#A0AEC0]'
            }`}
          >
            Buat Laporan Baru
          </button>
          <button
            type="button"
            onClick={() => setSubTab('track')}
            className={`rounded-[12px] px-3.5 py-2 text-xs font-medium ${
              subTab === 'track'
                ? 'bg-[#0075FF] text-white'
                : 'border border-white/10 bg-white/5 text-[#A0AEC0]'
            }`}
          >
            Lacak Status Tiket
          </button>
        </div>
      </div>

      {subTab === 'form' ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="overflow-hidden vui-card lg:col-span-5">
            <div className="border-b border-white/10 px-5 py-3.5">
              <div className="text-sm font-semibold text-white">1. Tandai Lokasi di Peta</div>
              <div className="mt-0.5 text-xs text-[#A0AEC0]">
                Klik pada peta di area Kecamatan Kedungkandang tempat tumpukan sampah berada.
              </div>
            </div>
            <div className="h-[360px] w-full">
              <MapContainer center={[lat, lng]} zoom={13} className="h-full w-full" scrollWheelZoom>
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                <MapClickPicker
                  onPick={(la, ln) => {
                    setLat(la);
                    setLng(ln);
                  }}
                />
                <CircleMarker
                  center={[lat, lng]}
                  radius={10}
                  pathOptions={{ color: '#FFFFFF', fillColor: '#F5365C', fillOpacity: 0.95, weight: 2 }}
                />
              </MapContainer>
            </div>
            <div className="flex items-center justify-between border-t border-white/10 bg-white/[0.03] px-5 py-2.5 text-xs tabular-nums text-[#A0AEC0]">
              <span>Titik koordinat terpilih:</span>
              <strong className="text-white">
                {lat}, {lng}
              </strong>
            </div>
          </div>

          <form
            onSubmit={handleSubmit}
            className="space-y-4 vui-card p-5 lg:col-span-7"
          >
            <div className="text-sm font-semibold text-white">2. Isi Keterangan Laporan</div>

            {submitResult ? (
              <div className="space-y-1.5 rounded-[20px] border border-[#01B574]/40 bg-[#01B574]/15 p-4 text-xs text-[#01B574]">
                <div className="flex flex-wrap items-center gap-2 font-semibold">
                  <CheckCircle2 className="h-4 w-4" /> Laporan diterima. Nomor tiket Anda:{' '}
                  <span className="rounded bg-white/5 px-2 py-0.5 text-white tabular-nums">
                    {submitResult.ticket_no}
                  </span>
                </div>
                <p className="text-[#01B574]">{submitResult.privacy_notice}</p>
                {submitResult.is_duplicate && submitResult.duplicate_of ? (
                  <p className="font-medium text-[#F6AD55]">
                    Catatan: sudah ada laporan serupa di sekitar lokasi ini ({submitResult.duplicate_of})
                    dalam 24 jam terakhir. Admin DLH akan menggabungkan penanganannya.
                  </p>
                ) : null}
              </div>
            ) : null}

            {formError ? (
              <div className="rounded-[12px] border border-[#E31A1A]/40 bg-[#E31A1A]/15 px-3 py-2 text-xs text-[#FF6B6B]">
                {formError}
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <label className="block text-xs">
                <span className="mb-1 block font-medium text-white">Kelurahan</span>
                <select
                  value={kelurahan}
                  onChange={(e) => setKelurahan(e.target.value)}
                  className="w-full rounded-[12px] border border-white/10 bg-white/5 px-3 py-2 text-xs"
                >
                  {KELURAHAN_LIST.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs">
                <span className="mb-1 block font-medium text-white">Jenis keluhan</span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-[12px] border border-white/10 bg-white/5 px-3 py-2 text-xs"
                >
                  <option value="TPS Meluber">TPS Meluber</option>
                  <option value="Sampah Liar (Illegal Dumping)">Tumpukan Sampah Liar</option>
                  <option value="Bau / Genangan Lindi">Bau / Genangan Cairan Sampah</option>
                  <option value="Kerusakan Bak / Sensor TPS">Kerusakan Bak atau Perangkat TPS</option>
                </select>
              </label>
            </div>

            <label className="block text-xs">
              <span className="mb-1 block font-medium text-white">Keterangan kondisi</span>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Contoh: Sampah di depan pintu masuk TPS meluber hingga ke bahu jalan sejak pagi..."
                className="w-full rounded-[12px] border border-white/10 bg-white/5 px-3 py-2 text-xs leading-relaxed"
                required
              />
            </label>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <label className="block text-xs">
                <span className="mb-1 block font-medium text-white">
                  Foto lokasi (opsional, maks. 5 MB)
                </span>
                <div className="flex items-center gap-2 rounded-[12px] border border-dashed border-white/20 bg-white/[0.03] px-3 py-2">
                  <Upload className="h-4 w-4 text-[#A0AEC0]" />
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => setPhoto(e.target.files?.[0] ?? null)}
                    className="w-full text-[11px] text-[#A0AEC0]"
                  />
                </div>
                <span className="mt-1 block text-[11px] text-[#F6AD55]">
                  Mohon tidak memotret wajah orang atau pelat nomor kendaraan.
                </span>
              </label>

              <label className="block text-xs">
                <span className="mb-1 block font-medium text-white">
                  Nomor WhatsApp (opsional)
                </span>
                <input
                  type="text"
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="Boleh dikosongkan"
                  className="w-full rounded-[12px] border border-white/10 bg-white/5 px-3 py-2 text-xs"
                />
                <span className="mt-1 block text-[11px] text-[#A0AEC0]">
                  Disamarkan otomatis &amp; dihapus 90 hari setelah tiket selesai.
                </span>
              </label>
            </div>

            <div className="rounded-[20px] border border-[#0075FF]/40 bg-[#0075FF]/15 p-3.5 text-xs text-white">
              <div className="flex items-center gap-1.5 font-semibold text-[#2CD9FF]">
                <ShieldCheck className="h-4 w-4" /> Jaminan Privasi Pelapor (UU PDP No. 27/2022)
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-[#E2E8F0]">
                Data laporan dikelola oleh DLH Kota Malang hanya untuk keperluan penanganan sampah,
                tidak dipublikasikan ke warga lain, dan tidak masuk dalam ekspor Satu Data.
              </p>
              <label className="mt-2.5 flex cursor-pointer items-start gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={hasConsent}
                  onChange={(e) => setHasConsent(e.target.checked)}
                  className="mt-0.5 h-3.5 w-3.5 accent-[#0075FF]"
                />
                <span>Saya setuju laporan ini diproses oleh DLH Kota Malang.</span>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="flex items-center gap-2 text-xs">
                <span className="font-medium text-[#A0AEC0]">Verifikasi: 3 + 4 =</span>
                <input
                  type="text"
                  value={captchaAns}
                  onChange={(e) => setCaptchaAns(e.target.value)}
                  placeholder="?"
                  className="w-16 rounded-[12px] border border-white/10 px-2.5 py-1.5 text-center text-xs tabular-nums"
                />
              </label>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-[12px] bg-[#0075FF] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0060D1] disabled:opacity-60"
              >
                {submitting ? 'Mengirim...' : 'Kirim Laporan'}
              </button>
            </div>
          </form>
        </div>
      ) : (
        <div className="vui-card p-5">
          <form onSubmit={handleTrack} className="flex flex-wrap items-center gap-2.5">
            <input
              type="text"
              value={trackInput}
              onChange={(e) => setTrackInput(e.target.value)}
              placeholder="Masukkan nomor tiket (contoh: TKT-2026-0001)"
              className="w-full max-w-sm rounded-[12px] border border-white/10 px-3.5 py-2 text-xs"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-[12px] bg-[#0075FF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0060D1]"
            >
              <Search className="h-3.5 w-3.5" /> Cek Status Tiket
            </button>
          </form>

          {trackError ? (
            <div className="mt-3 rounded-[12px] border border-[#E31A1A]/40 bg-[#E31A1A]/15 px-3 py-2 text-xs text-[#FF6B6B]">
              {trackError}
            </div>
          ) : null}

          {tracked ? (
            <div className="mt-4 rounded-[20px] border border-white/10 bg-white/[0.03] p-4 text-xs leading-relaxed">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold text-white">
                  {tracked.ticket_no} — {tracked.category} (Kel. {tracked.kelurahan})
                </div>
                <span className="rounded-md bg-[#0075FF]/15 px-2.5 py-1 font-semibold text-[#2CD9FF]">
                  {tracked.status}
                </span>
              </div>
              <p className="mt-2 text-white">{tracked.description}</p>
              {tracked.photo_filename ? (
                <div className="mt-3">
                  <a
                    href={`/uploads/${tracked.photo_filename}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block"
                  >
                    <img
                      src={`/uploads/${tracked.photo_filename}`}
                      alt={`Foto laporan ${tracked.ticket_no}`}
                      className="h-36 w-52 rounded-[12px] border border-white/10 object-cover"
                    />
                  </a>
                </div>
              ) : null}
              {tracked.admin_note ? (
                <div className="mt-3 rounded-[12px] bg-white/5 p-3 text-[#A0AEC0]">
                  <strong>Tindak lanjut DLH:</strong> {tracked.admin_note}
                </div>
              ) : null}
              <div className="mt-2 text-[11px] text-[#718096]">
                Dilaporkan: {formatTimeWib(tracked.created_at)} | Pembaruan terakhir:{' '}
                {formatTimeWib(tracked.updated_at)}
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* Antrean Verifikasi Khusus Admin DLH */}
      {role === 'admin' ? (
        <div className="overflow-hidden vui-card">
          <div className="border-b border-white/10 px-5 py-3.5">
            <h3 className="text-[17px] font-bold text-white">
              Daftar Verifikasi Laporan Warga (Khusus Admin DLH)
            </h3>
            <p className="mt-0.5 text-xs text-[#A0AEC0]">
              Setiap laporan diverifikasi terlebih dahulu sebelum dijadwalkan ke petugas lapangan.
              Laporan dalam radius 150 meter selama 24 jam otomatis ditandai sebagai potensi
              duplikat.
            </p>
          </div>
          <div className="divide-y divide-white/10">
            {reports.map((r) => (
              <div
                key={r.ticket_no}
                className="flex flex-wrap items-start justify-between gap-4 px-5 py-3.5 text-xs"
              >
                <div className="flex max-w-2xl items-start gap-3">
                  {r.photo_filename ? (
                    <a
                      href={`/uploads/${r.photo_filename}`}
                      target="_blank"
                      rel="noreferrer"
                      className="shrink-0"
                    >
                      <img
                        src={`/uploads/${r.photo_filename}`}
                        alt={`Lampiran ${r.ticket_no}`}
                        className="h-16 w-20 rounded-[12px] border border-white/10 object-cover"
                      />
                    </a>
                  ) : null}
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-white tabular-nums">{r.ticket_no}</span>
                      <span className="rounded bg-white/5 px-2 py-0.5 text-[11px] font-medium text-[#A0AEC0]">
                        {r.category}
                      </span>
                      <span className="text-[#A0AEC0]">Kel. {r.kelurahan}</span>
                      {r.is_duplicate ? (
                        <span className="inline-flex items-center gap-1 rounded bg-[#F6AD55]/15 px-2 py-0.5 text-[11px] font-medium text-[#F6AD55]">
                          <Copy className="h-3 w-3" /> Potensi Duplikat ({r.duplicate_of})
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 leading-relaxed text-white">{r.description}</p>
                    <div className="mt-1 text-[11px] text-[#718096]">
                      Kontak tersamar: {r.contact_masked ?? 'Anonim'} |{' '}
                      {formatTimeWib(r.created_at)}
                      {r.admin_note ? ` | Catatan: ${r.admin_note}` : ''}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-md border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] font-semibold text-white">
                    {r.status}
                  </span>
                  {r.status === 'Menunggu Verifikasi' ? (
                    <button
                      type="button"
                      disabled={verifyingTicket === r.ticket_no}
                      onClick={() => handleVerify(r.ticket_no, 'Diverifikasi & Dijadwalkan')}
                      className="rounded-[12px] bg-[#0075FF] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#0060D1]"
                    >
                      Verifikasi &amp; Jadwalkan
                    </button>
                  ) : null}
                  {r.status !== 'Selesai Ditangani' ? (
                    <button
                      type="button"
                      disabled={verifyingTicket === r.ticket_no}
                      onClick={() => handleVerify(r.ticket_no, 'Selesai Ditangani')}
                      className="rounded-[12px] border border-[#01B574]/40 bg-[#01B574]/15 px-2.5 py-1 text-[11px] font-medium text-[#01B574]"
                    >
                      Tandai Selesai
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
