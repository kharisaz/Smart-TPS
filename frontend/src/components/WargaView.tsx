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
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[26px] bg-[#F5F7F4] px-5 py-4">
        <div>
          <h2 className="text-base font-extrabold text-[#0F2A1D]">
            Layanan Pelaporan Warga Kecamatan Kedungkandang
          </h2>
          <p className="mt-0.5 text-xs text-[#526658]">
            Laporkan TPS meluber atau tumpukan sampah liar di lingkungan Anda. Identitas pelapor
            dilindungi sesuai UU No. 27 Tahun 2022 (UU PDP).
          </p>
        </div>
        <div className="inline-flex rounded-full bg-white p-1 shadow-2xs">
          <button
            type="button"
            onClick={() => setSubTab('form')}
            className={`rounded-full px-4 py-2 text-xs font-bold transition-colors ${
              subTab === 'form' ? 'bg-[#0F2A1D] text-white' : 'text-[#526658] hover:text-[#0F2A1D]'
            }`}
          >
            Buat Laporan Baru
          </button>
          <button
            type="button"
            onClick={() => setSubTab('track')}
            className={`rounded-full px-4 py-2 text-xs font-bold transition-colors ${
              subTab === 'track' ? 'bg-[#0F2A1D] text-white' : 'text-[#526658] hover:text-[#0F2A1D]'
            }`}
          >
            Lacak Status Tiket
          </button>
        </div>
      </div>

      {subTab === 'form' ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Map Location Picker */}
          <div className="overflow-hidden rounded-[26px] border border-[#E5ECE4] bg-white lg:col-span-5">
            <div className="flex items-center justify-between border-b border-[#ECF1EA] px-5 py-3.5">
              <div>
                <div className="text-sm font-bold text-[#0F2A1D]">1. Tandai Lokasi di Peta</div>
                <div className="mt-0.5 text-xs text-[#6B9071]">
                  Klik titik tumpukan sampah pada peta Kedungkandang
                </div>
              </div>
              <button
                type="button"
                onClick={handleLocateMe}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#E3EED4] px-3 py-1.5 text-xs font-bold text-[#0F2A1D] hover:bg-[#AEC3B0]/60"
              >
                <Uicon name="navigation" className="text-xs text-[#375534]" /> GPS Saya
              </button>
            </div>
            <div className="h-[360px] w-full">
              <MapContainer center={[lat, lng]} zoom={13} className="h-full w-full" scrollWheelZoom>
                <TileLayer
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
                    fillColor: '#EF4444',
                    fillOpacity: 0.95,
                    weight: 3,
                  }}
                />
              </MapContainer>
            </div>
            <div className="flex items-center justify-between border-t border-[#ECF1EA] bg-[#F5F7F4] px-5 py-3 text-xs text-[#526658]">
              <span>Koordinat terpilih:</span>
              <strong className="font-mono text-[#0F2A1D] tabular-nums">
                {lat}, {lng}
              </strong>
            </div>
          </div>

          {/* Citizen Report Form */}
          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-[26px] bg-[#F5F7F4] p-5 lg:col-span-7"
          >
            <div className="text-sm font-bold text-[#0F2A1D]">2. Isi Keterangan Laporan</div>

            {submitResult ? (
              <div
                role="status"
                aria-live="polite"
                className="space-y-2 rounded-2xl border border-[#AEC3B0] bg-[#E3EED4] p-4 text-xs text-[#0F2A1D]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
                  <span className="flex items-center gap-2">
                    <Uicon name="check-circle" variant="sr" className="text-base text-[#375534]" />
                    Laporan diterima! Nomor tiket:
                    <span className="rounded-lg bg-white px-2.5 py-1 font-mono text-[#0F2A1D]">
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
                    className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-[11px] font-bold text-[#375534] hover:bg-[#0F2A1D] hover:text-white"
                  >
                    <Uicon name="copy" className="text-[11px]" />
                    {copiedTicket ? 'Tersalin!' : 'Salin Tiket'}
                  </button>
                </div>
                <p className="text-[#375534]">{submitResult.privacy_notice}</p>
                {submitResult.is_duplicate && submitResult.duplicate_of ? (
                  <p className="font-semibold text-[#92400E]">
                    Catatan: sudah ada laporan serupa di sekitar lokasi ini (
                    {submitResult.duplicate_of}) dalam 24 jam terakhir. Admin DLH akan menggabungkan
                    penanganannya.
                  </p>
                ) : null}
              </div>
            ) : null}

            {formError ? (
              <div className="rounded-2xl border border-[#FCA5A5] bg-[#FEE2E2] px-4 py-2.5 text-xs font-medium text-[#B91C1C]">
                {formError}
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <label className="block text-xs">
                <span className="mb-1.5 block font-semibold text-[#0F2A1D]">Kelurahan</span>
                <select
                  value={kelurahan}
                  onChange={(e) => setKelurahan(e.target.value)}
                  className="w-full rounded-2xl border border-[#DCE5DC] bg-white px-3.5 py-2.5 text-xs font-medium text-[#0F2A1D]"
                >
                  {KELURAHAN_LIST.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs">
                <span className="mb-1.5 block font-semibold text-[#0F2A1D]">Jenis keluhan</span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-2xl border border-[#DCE5DC] bg-white px-3.5 py-2.5 text-xs font-medium text-[#0F2A1D]"
                >
                  <option value="TPS Meluber">TPS Meluber</option>
                  <option value="Sampah Liar (Illegal Dumping)">Tumpukan Sampah Liar</option>
                  <option value="Bau / Genangan Lindi">Bau / Genangan Cairan Sampah</option>
                  <option value="Kerusakan Bak / Sensor TPS">Kerusakan Bak atau Perangkat TPS</option>
                </select>
              </label>
            </div>

            <label className="block text-xs">
              <span className="mb-1.5 block font-semibold text-[#0F2A1D]">Keterangan kondisi</span>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Contoh: Sampah di depan pintu masuk TPS meluber hingga ke bahu jalan sejak pagi..."
                className="w-full rounded-2xl border border-[#DCE5DC] bg-white px-3.5 py-2.5 text-xs leading-relaxed text-[#0F2A1D]"
                required
              />
            </label>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div className="text-xs">
                <label className="block">
                  <span className="mb-1.5 block font-semibold text-[#0F2A1D]">
                    Foto lokasi (opsional, maks. 5 MB)
                  </span>
                  <div className="flex items-center gap-2 rounded-2xl border border-dashed border-[#AEC3B0] bg-white px-3.5 py-2.5">
                    <Uicon name="upload" className="text-sm text-[#375534]" />
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => setPhoto(e.target.files?.[0] ?? null)}
                      className="w-full text-[11px] text-[#526658]"
                    />
                  </div>
                </label>
                {photoPreview ? (
                  <div className="mt-2 flex items-center gap-2">
                    <img
                      src={photoPreview}
                      alt="Pratinjau foto laporan"
                      className="h-12 w-16 rounded-xl border border-[#DCE5DC] object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setPhoto(null)}
                      className="text-[11px] font-semibold text-[#B91C1C] hover:underline"
                    >
                      Hapus foto
                    </button>
                  </div>
                ) : (
                  <span className="mt-1 block text-[11px] text-[#9A5B04]">
                    Mohon tidak memotret wajah orang atau pelat nomor kendaraan.
                  </span>
                )}
              </div>

              <label className="block text-xs">
                <span className="mb-1.5 block font-semibold text-[#0F2A1D]">
                  Nomor WhatsApp (opsional)
                </span>
                <input
                  type="tel"
                  inputMode="tel"
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="Boleh dikosongkan"
                  className="w-full rounded-2xl border border-[#DCE5DC] bg-white px-3.5 py-2.5 text-xs text-[#0F2A1D]"
                />
                <span className="mt-1 block text-[11px] text-[#6B9071]">
                  Disamarkan otomatis &amp; dihapus 90 hari setelah tiket selesai.
                </span>
              </label>
            </div>

            <div className="rounded-2xl border border-[#AEC3B0] bg-[#E3EED4]/75 p-4 text-xs text-[#0F2A1D]">
              <div className="flex items-center gap-2 font-bold text-[#375534]">
                <Uicon name="shield-check" variant="sr" className="text-sm" />
                Jaminan Privasi Pelapor (UU PDP No. 27/2022)
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-[#1D3D2B]">
                Data laporan dikelola oleh DLH Kota Malang hanya untuk keperluan penanganan sampah,
                tidak dipublikasikan ke warga lain, dan tidak masuk dalam ekspor Satu Data.
              </p>
              <label className="mt-2.5 flex cursor-pointer items-start gap-2.5 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={hasConsent}
                  onChange={(e) => setHasConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#375534]"
                />
                <span>Saya setuju laporan ini diproses oleh DLH Kota Malang.</span>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="flex items-center gap-2 text-xs">
                <span className="font-semibold text-[#526658]">Verifikasi: 3 + 4 =</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={captchaAns}
                  onChange={(e) => setCaptchaAns(e.target.value)}
                  placeholder="?"
                  className="w-16 rounded-full border border-[#DCE5DC] bg-white px-3 py-2 text-center text-xs font-bold tabular-nums"
                />
              </label>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] rounded-full bg-[#0F2A1D] px-6 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#375534] disabled:opacity-60"
              >
                {submitting ? 'Mengirim...' : 'Kirim Laporan'}
              </button>
            </div>
          </form>
        </div>
      ) : (
        <div className="rounded-[26px] bg-[#F5F7F4] p-5">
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
              className="w-full max-w-sm rounded-full border border-[#DCE5DC] bg-white px-4 py-2.5 font-mono text-xs text-[#0F2A1D]"
            />
            <button
              type="submit"
              className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[#0F2A1D] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#375534]"
            >
              <Uicon name="search" className="text-xs text-[#E3EED4]" /> Cek Status Tiket
            </button>
          </form>

          {trackError ? (
            <div className="mt-3 rounded-2xl border border-[#FCA5A5] bg-[#FEE2E2] px-4 py-2.5 text-xs text-[#B91C1C]">
              {trackError}
            </div>
          ) : null}

          {tracked ? (
            <div className="mt-4 rounded-2xl border border-[#E5ECE4] bg-white p-5 text-xs leading-relaxed">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold text-[#0F2A1D]">
                  <span className="font-mono">{tracked.ticket_no}</span> — {tracked.category} (Kel.{' '}
                  {tracked.kelurahan})
                </div>
                <span className="rounded-full bg-[#E3EED4] px-3 py-1 font-bold text-[#375534]">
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
                          active ? 'bg-[#375534]' : 'bg-[#ECF1EA]'
                        }`}
                      />
                      <div
                        className={`text-[11px] font-semibold ${
                          active ? 'text-[#0F2A1D]' : 'text-[#6B9071]'
                        }`}
                      >
                        {idx + 1}. {label}
                      </div>
                    </div>
                  );
                })}
              </div>

              <p className="mt-3 text-[#0F2A1D]">{tracked.description}</p>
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
                      className="h-36 w-52 rounded-2xl border border-[#DCE5DC] object-cover"
                    />
                  </a>
                </div>
              ) : null}
              {tracked.admin_note ? (
                <div className="mt-3 rounded-2xl bg-[#F5F7F4] p-3.5 text-[#526658]">
                  <strong className="text-[#0F2A1D]">Tindak lanjut DLH:</strong>{' '}
                  {tracked.admin_note}
                </div>
              ) : null}
              <div className="mt-2.5 text-[11px] text-[#6B9071]">
                Dilaporkan: {formatTimeWib(tracked.created_at)} · Pembaruan terakhir:{' '}
                {formatTimeWib(tracked.updated_at)}
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* Admin Verification Queue */}
      {role === 'admin' ? (
        <div className="overflow-hidden rounded-[26px] border border-[#E5ECE4] bg-white">
          <div className="border-b border-[#ECF1EA] bg-[#F5F7F4] px-5 py-4">
            <h3 className="text-[15px] font-bold text-[#0F2A1D]">
              Daftar Verifikasi Laporan Warga (Khusus Admin DLH)
            </h3>
            <p className="mt-0.5 text-xs text-[#526658]">
              Laporan dalam radius 150 meter selama 24 jam otomatis ditandai sebagai potensi
              duplikat sebelum dijadwalkan ke petugas lapangan.
            </p>
          </div>
          <div className="divide-y divide-[#F0F4EE]">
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
                        className="h-16 w-20 rounded-2xl border border-[#DCE5DC] object-cover"
                      />
                    </a>
                  ) : null}
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-[#0F2A1D]">{r.ticket_no}</span>
                      <span className="rounded-full bg-[#F5F7F4] px-2.5 py-0.5 text-[11px] font-semibold text-[#375534]">
                        {r.category}
                      </span>
                      <span className="text-[#526658]">Kel. {r.kelurahan}</span>
                      {r.is_duplicate ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-semibold text-[#B45309]">
                          <Uicon name="copy" className="text-[10px]" /> Potensi Duplikat (
                          {r.duplicate_of})
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 leading-relaxed text-[#0F2A1D]">{r.description}</p>
                    <div className="mt-1 text-[11px] text-[#6B9071]">
                      Kontak tersamar: {r.contact_masked ?? 'Anonim'} ·{' '}
                      {formatTimeWib(r.created_at)}
                      {r.admin_note ? ` · Catatan: ${r.admin_note}` : ''}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-[#F5F7F4] px-3 py-1 text-[11px] font-bold text-[#0F2A1D]">
                    {r.status}
                  </span>
                  {r.status === 'Menunggu Verifikasi' ? (
                    <button
                      type="button"
                      disabled={verifyingTicket === r.ticket_no}
                      onClick={() => handleVerify(r.ticket_no, 'Diverifikasi & Dijadwalkan')}
                      className="rounded-full bg-[#0F2A1D] px-3.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#375534]"
                    >
                      Verifikasi &amp; Jadwalkan
                    </button>
                  ) : null}
                  {r.status !== 'Selesai Ditangani' ? (
                    <button
                      type="button"
                      disabled={verifyingTicket === r.ticket_no}
                      onClick={() => handleVerify(r.ticket_no, 'Selesai Ditangani')}
                      className="rounded-full border border-[#AEC3B0] bg-[#E3EED4] px-3.5 py-1.5 text-[11px] font-bold text-[#375534] hover:bg-[#AEC3B0]/60"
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
