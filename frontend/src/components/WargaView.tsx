import { useEffect, useState } from 'react';
import { CircleMarker, MapContainer, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import { api } from '../api';
import type { CitizenReport, UserRole } from '../types';
import { formatTimeWib } from '../utils/format';
import { Uicon } from './Uicon';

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

function MapClickPicker({
  lat,
  lng,
  onPick,
}: {
  lat: number;
  lng: number;
  onPick: (lat: number, lng: number) => void;
}) {
  const map = useMap();
  useEffect(() => {
    map.setView([lat, lng], map.getZoom(), { animate: true });
  }, [lat, lng, map]);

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
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [hasConsent, setHasConsent] = useState(false);
  const [captchaAns, setCaptchaAns] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [copiedTicket, setCopiedTicket] = useState(false);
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

  useEffect(() => {
    if (!photo) {
      setPhotoPreview(null);
      return;
    }
    const objUrl = URL.createObjectURL(photo);
    setPhotoPreview(objUrl);
    return () => URL.revokeObjectURL(objUrl);
  }, [photo]);

  function handleLocateMe() {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      setLat(Number(pos.coords.latitude.toFixed(5)));
      setLng(Number(pos.coords.longitude.toFixed(5)));
    });
  }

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

  const trackedStep =
    tracked?.status === 'Selesai Ditangani'
      ? 3
      : tracked?.status === 'Diverifikasi & Dijadwalkan'
        ? 2
        : 1;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 vui-card px-5 py-4">
        <div>
          <h2 className="text-base font-extrabold text-white">
            Layanan Pelaporan Warga Kecamatan Kedungkandang
          </h2>
          <p className="mt-0.5 text-xs text-vui-gray">
            Laporkan TPS meluber atau tumpukan sampah liar di lingkungan Anda. Identitas pelapor
            dilindungi sesuai UU No. 27 Tahun 2022 (UU PDP).
          </p>
        </div>
        <div className="inline-flex rounded-[15px] border border-white/15 bg-vui-navy-deep/60 p-1">
          <button
            type="button"
            onClick={() => setSubTab('form')}
            className={`rounded-full px-4 py-2 text-xs font-bold transition-colors ${
              subTab === 'form' ? 'bg-vui-blue text-white' : 'text-vui-gray hover:text-white'
            }`}
          >
            Buat Laporan Baru
          </button>
          <button
            type="button"
            onClick={() => setSubTab('track')}
            className={`rounded-full px-4 py-2 text-xs font-bold transition-colors ${
              subTab === 'track' ? 'bg-vui-blue text-white' : 'text-vui-gray hover:text-white'
            }`}
          >
            Lacak Status Tiket
          </button>
        </div>
      </div>

      {subTab === 'form' ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Map Location Picker */}
          <div className="overflow-hidden vui-card lg:col-span-5">
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
              <div>
                <div className="text-sm font-bold text-white">1. Tandai Lokasi di Peta</div>
                <div className="mt-0.5 text-xs text-vui-gray">
                  Klik titik tumpukan sampah pada peta Kedungkandang
                </div>
              </div>
              <button
                type="button"
                onClick={handleLocateMe}
                className="inline-flex items-center gap-1.5 rounded-full bg-vui-blue/15 px-3 py-1.5 text-xs font-bold text-white hover:bg-vui-blue/25"
              >
                <Uicon name="navigation" className="text-xs text-vui-cyan" /> GPS Saya
              </button>
            </div>
            <div className="h-[360px] w-full">
              <MapContainer center={[lat, lng]} zoom={13} className="h-full w-full" scrollWheelZoom>
                <TileLayer
                  className="vui-dark-tiles"
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                <MapClickPicker
                  lat={lat}
                  lng={lng}
                  onPick={(la, ln) => {
                    setLat(la);
                    setLng(ln);
                  }}
                />
                <CircleMarker
                  center={[lat, lng]}
                  radius={11}
                  pathOptions={{
                    color: '#FFFFFF',
                    fillColor: '#F5365C',
                    fillOpacity: 0.95,
                    weight: 3,
                  }}
                />
              </MapContainer>
            </div>
            <div className="flex items-center justify-between border-t border-white/10 bg-white/5 px-5 py-3 text-xs text-vui-gray">
              <span>Koordinat terpilih:</span>
              <strong className="font-mono text-white tabular-nums">
                {lat}, {lng}
              </strong>
            </div>
          </div>

          {/* Citizen Report Form */}
          <form
            onSubmit={handleSubmit}
            className="space-y-4 vui-card p-5 lg:col-span-7"
          >
            <div className="text-sm font-bold text-white">2. Isi Keterangan Laporan</div>

            {submitResult ? (
              <div
                role="status"
                aria-live="polite"
                className="space-y-2 rounded-2xl border border-vui-blue/40 bg-vui-blue/15 p-4 text-xs text-white"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
                  <span className="flex items-center gap-2">
                    <Uicon name="check-circle" variant="sr" className="text-base text-vui-cyan" />
                    Laporan diterima! Nomor tiket:
                    <span className="rounded-lg bg-white/5 px-2.5 py-1 font-mono text-white">
                      {submitResult.ticket_no}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(submitResult.ticket_no);
                      setCopiedTicket(true);
                      setTimeout(() => setCopiedTicket(false), 2000);
                    }}
                    className="inline-flex items-center gap-1 rounded-full bg-white/5 px-3 py-1 text-[11px] font-bold text-vui-cyan hover:bg-vui-blue-dark hover:text-white"
                  >
                    <Uicon name="copy" className="text-[11px]" />
                    {copiedTicket ? 'Tersalin!' : 'Salin Tiket'}
                  </button>
                </div>
                <p className="text-vui-cyan">{submitResult.privacy_notice}</p>
                {submitResult.is_duplicate && submitResult.duplicate_of ? (
                  <p className="font-semibold text-vui-orange">
                    Catatan: sudah ada laporan serupa di sekitar lokasi ini (
                    {submitResult.duplicate_of}) dalam 24 jam terakhir. Admin DLH akan menggabungkan
                    penanganannya.
                  </p>
                ) : null}
              </div>
            ) : null}

            {formError ? (
              <div className="rounded-2xl border border-vui-red/40 bg-vui-red/15 px-4 py-2.5 text-xs font-medium text-[#FF6B6B]">
                {formError}
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <label className="block text-xs">
                <span className="mb-1.5 block font-semibold text-white">Kelurahan</span>
                <select
                  value={kelurahan}
                  onChange={(e) => setKelurahan(e.target.value)}
                  className="w-full rounded-2xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-xs font-medium text-white"
                >
                  {KELURAHAN_LIST.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs">
                <span className="mb-1.5 block font-semibold text-white">Jenis keluhan</span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-2xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-xs font-medium text-white"
                >
                  <option value="TPS Meluber">TPS Meluber</option>
                  <option value="Sampah Liar (Illegal Dumping)">Tumpukan Sampah Liar</option>
                  <option value="Bau / Genangan Lindi">Bau / Genangan Cairan Sampah</option>
                  <option value="Kerusakan Bak / Sensor TPS">Kerusakan Bak atau Perangkat TPS</option>
                </select>
              </label>
            </div>

            <label className="block text-xs">
              <span className="mb-1.5 block font-semibold text-white">Keterangan kondisi</span>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Contoh: Sampah di depan pintu masuk TPS meluber hingga ke bahu jalan sejak pagi..."
                className="w-full rounded-2xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-xs leading-relaxed text-white"
                required
              />
            </label>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div className="text-xs">
                <label className="block">
                  <span className="mb-1.5 block font-semibold text-white">
                    Foto lokasi (opsional, maks. 5 MB)
                  </span>
                  <div className="flex items-center gap-2 rounded-2xl border border-dashed border-vui-blue/40 bg-white/5 px-3.5 py-2.5">
                    <Uicon name="upload" className="text-sm text-vui-cyan" />
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => setPhoto(e.target.files?.[0] ?? null)}
                      className="w-full text-[11px] text-vui-gray"
                    />
                  </div>
                </label>
                {photoPreview ? (
                  <div className="mt-2 flex items-center gap-2">
                    <img
                      src={photoPreview}
                      alt="Pratinjau foto laporan"
                      className="h-12 w-16 rounded-xl border border-white/10 object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setPhoto(null)}
                      className="text-[11px] font-semibold text-[#FF6B6B] hover:underline"
                    >
                      Hapus foto
                    </button>
                  </div>
                ) : (
                  <span className="mt-1 block text-[11px] text-vui-orange">
                    Mohon tidak memotret wajah orang atau pelat nomor kendaraan.
                  </span>
                )}
              </div>

              <label className="block text-xs">
                <span className="mb-1.5 block font-semibold text-white">
                  Nomor WhatsApp (opsional)
                </span>
                <input
                  type="tel"
                  inputMode="tel"
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="Boleh dikosongkan"
                  className="w-full rounded-2xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-xs text-white"
                />
                <span className="mt-1 block text-[11px] text-vui-gray">
                  Disamarkan otomatis &amp; dihapus 90 hari setelah tiket selesai.
                </span>
              </label>
            </div>

            <div className="rounded-2xl border border-vui-blue/40 bg-vui-blue/15 p-4 text-xs text-white">
              <div className="flex items-center gap-2 font-bold text-vui-cyan">
                <Uicon name="shield-check" variant="sr" className="text-sm" />
                Jaminan Privasi Pelapor (UU PDP No. 27/2022)
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-white">
                Data laporan dikelola oleh DLH Kota Malang hanya untuk keperluan penanganan sampah,
                tidak dipublikasikan ke warga lain, dan tidak masuk dalam ekspor Satu Data.
              </p>
              <label className="mt-2.5 flex cursor-pointer items-start gap-2.5 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={hasConsent}
                  onChange={(e) => setHasConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-vui-blue"
                />
                <span>Saya setuju laporan ini diproses oleh DLH Kota Malang.</span>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="flex items-center gap-2 text-xs">
                <span className="font-semibold text-vui-gray">Verifikasi: 3 + 4 =</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={captchaAns}
                  onChange={(e) => setCaptchaAns(e.target.value)}
                  placeholder="?"
                  className="w-16 rounded-full border border-white/10 bg-white/5 px-3 py-2 text-center text-xs font-bold tabular-nums"
                />
              </label>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] rounded-[12px] bg-vui-blue px-6 py-2.5 text-xs font-bold text-white transition-colors hover:bg-vui-blue-dark disabled:opacity-60"
              >
                {submitting ? 'Mengirim...' : 'Kirim Laporan'}
              </button>
            </div>
          </form>
        </div>
      ) : (
        <div className="vui-card p-5">
          <form onSubmit={handleTrack} className="flex flex-wrap items-center gap-2.5">
            <label htmlFor="track-ticket-input" className="sr-only">
              Nomor tiket laporan warga
            </label>
            <input
              id="track-ticket-input"
              type="text"
              value={trackInput}
              onChange={(e) => setTrackInput(e.target.value)}
              placeholder="Masukkan nomor tiket (contoh: TKT-2026-0001)"
              className="w-full max-w-sm rounded-full border border-white/10 bg-white/5 px-4 py-2.5 font-mono text-xs text-white"
            />
            <button
              type="submit"
              className="inline-flex min-h-[42px] items-center gap-2 rounded-[12px] bg-vui-blue px-5 py-2.5 text-xs font-bold text-white hover:bg-vui-blue-dark"
            >
              <Uicon name="search" className="text-xs text-white/85" /> Cek Status Tiket
            </button>
          </form>

          {trackError ? (
            <div className="mt-3 rounded-2xl border border-vui-red/40 bg-vui-red/15 px-4 py-2.5 text-xs text-[#FF6B6B]">
              {trackError}
            </div>
          ) : null}

          {tracked ? (
            <div className="mt-4 rounded-2xl border border-white/10 bg-white/5 p-5 text-xs leading-relaxed">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold text-white">
                  <span className="font-mono">{tracked.ticket_no}</span> — {tracked.category} (Kel.{' '}
                  {tracked.kelurahan})
                </div>
                <span className="rounded-full bg-vui-blue/15 px-3 py-1 font-bold text-vui-cyan">
                  {tracked.status}
                </span>
              </div>

              {/* 3-Step Visual Progress Tracker */}
              <div className="mt-4 grid grid-cols-3 gap-2">
                {['Laporan Diterima', 'Diverifikasi DLH', 'Selesai Ditangani'].map((label, idx) => {
                  const active = idx + 1 <= trackedStep;
                  return (
                    <div key={label} className="space-y-1.5">
                      <div
                        className={`h-2 rounded-full ${
                          active ? 'bg-vui-blue' : 'bg-white/10'
                        }`}
                      />
                      <div
                        className={`text-[11px] font-semibold ${
                          active ? 'text-white' : 'text-vui-gray'
                        }`}
                      >
                        {idx + 1}. {label}
                      </div>
                    </div>
                  );
                })}
              </div>

              <p className="mt-3 text-white">{tracked.description}</p>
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
                      className="h-36 w-52 rounded-2xl border border-white/10 object-cover"
                    />
                  </a>
                </div>
              ) : null}
              {tracked.admin_note ? (
                <div className="mt-3 rounded-2xl bg-white/5 p-3.5 text-vui-gray">
                  <strong className="text-white">Tindak lanjut DLH:</strong>{' '}
                  {tracked.admin_note}
                </div>
              ) : null}
              <div className="mt-2.5 text-[11px] text-vui-gray">
                Dilaporkan: {formatTimeWib(tracked.created_at)} · Pembaruan terakhir:{' '}
                {formatTimeWib(tracked.updated_at)}
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* Admin Verification Queue */}
      {role === 'admin' ? (
        <div className="overflow-hidden vui-card">
          <div className="border-b border-white/10 bg-white/5 px-5 py-4">
            <h3 className="text-[15px] font-bold text-white">
              Daftar Verifikasi Laporan Warga (Khusus Admin DLH)
            </h3>
            <p className="mt-0.5 text-xs text-vui-gray">
              Laporan dalam radius 150 meter selama 24 jam otomatis ditandai sebagai potensi
              duplikat sebelum dijadwalkan ke petugas lapangan.
            </p>
          </div>
          <div className="divide-y divide-white/5">
            {reports.map((r) => (
              <div
                key={r.ticket_no}
                className="flex flex-wrap items-start justify-between gap-4 px-5 py-4 text-xs"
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
                        className="h-16 w-20 rounded-2xl border border-white/10 object-cover"
                      />
                    </a>
                  ) : null}
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-white">{r.ticket_no}</span>
                      <span className="rounded-full bg-white/5 px-2.5 py-0.5 text-[11px] font-semibold text-vui-cyan">
                        {r.category}
                      </span>
                      <span className="text-vui-gray">Kel. {r.kelurahan}</span>
                      {r.is_duplicate ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-vui-orange/15 px-2.5 py-0.5 text-[11px] font-semibold text-vui-orange">
                          <Uicon name="copy" className="text-[10px]" /> Potensi Duplikat (
                          {r.duplicate_of})
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 leading-relaxed text-white">{r.description}</p>
                    <div className="mt-1 text-[11px] text-vui-gray">
                      Kontak tersamar: {r.contact_masked ?? 'Anonim'} ·{' '}
                      {formatTimeWib(r.created_at)}
                      {r.admin_note ? ` · Catatan: ${r.admin_note}` : ''}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-white/5 px-3 py-1 text-[11px] font-bold text-white">
                    {r.status}
                  </span>
                  {r.status === 'Menunggu Verifikasi' ? (
                    <button
                      type="button"
                      disabled={verifyingTicket === r.ticket_no}
                      onClick={() => handleVerify(r.ticket_no, 'Diverifikasi & Dijadwalkan')}
                      className="rounded-[12px] bg-vui-blue px-3.5 py-1.5 text-[11px] font-bold text-white hover:bg-vui-blue-dark"
                    >
                      Verifikasi &amp; Jadwalkan
                    </button>
                  ) : null}
                  {r.status !== 'Selesai Ditangani' ? (
                    <button
                      type="button"
                      disabled={verifyingTicket === r.ticket_no}
                      onClick={() => handleVerify(r.ticket_no, 'Selesai Ditangani')}
                      className="rounded-full border border-vui-blue/40 bg-vui-blue/15 px-3.5 py-1.5 text-[11px] font-bold text-vui-cyan hover:bg-vui-blue/25"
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
