import { useEffect, useState } from 'react';
import { CheckCircle2, FileUp, Radio, Send, ShieldCheck } from 'lucide-react';
import { api } from '../api';
import type { AuditLogItem, DownlinkLogItem, TpsNode } from '../types';
import { formatTimeWib } from '../utils/format';

interface Props {
  nodes: TpsNode[];
  onUpdated: () => void;
}

const ACTION_LABELS: Record<string, string> = {
  INIT_SEED: 'Inisialisasi Sistem',
  RITASE_CONFIRM: 'Konfirmasi Angkut',
  VERIFY_REPORT: 'Verifikasi Laporan',
  UPDATE_CONFIG_DOWNLINK: 'Ubah Pengaturan Sensor',
  EXPORT_CSV: 'Unduh CSV Satu Data',
  GATEWAY_DOWN_DETECTED: 'Deteksi Gangguan Gateway',
};

export function KonfigurasiView({ nodes, onUpdated }: Props) {
  const [alarmThr, setAlarmThr] = useState(80);
  const [warnThr, setWarnThr] = useState(60);
  const [offlineHrs, setOfflineHrs] = useState(3);
  const [battLow, setBattLow] = useState(20);
  const [intervalMin, setIntervalMin] = useState(60);
  const [targetTps, setTargetTps] = useState('ALL');
  const [tgToken, setTgToken] = useState('');
  const [tgChatId, setTgChatId] = useState('');
  const [tgConfigured, setTgConfigured] = useState(false);
  const [downlinks, setDownlinks] = useState<DownlinkLogItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<string | null>(null);

  async function loadCfg() {
    const [res, audit] = await Promise.all([api.getConfig(), api.getAuditLogs(25)]);
    setAlarmThr(res.config.alarm_threshold_pct);
    setWarnThr(res.config.warning_threshold_pct);
    setOfflineHrs(res.config.offline_hours);
    setBattLow(res.config.battery_low_pct);
    setIntervalMin(res.config.telemetry_interval_min);
    setTgChatId(res.config.telegram_chat_id);
    setTgConfigured(res.config.telegram_bot_token_set);
    setDownlinks(res.downlink_logs);
    setAuditLogs(audit.logs);
  }

  useEffect(() => {
    loadCfg();
  }, [nodes]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const payload: Record<string, unknown> = {
        alarm_threshold_pct: alarmThr,
        warning_threshold_pct: warnThr,
        offline_hours: offlineHrs,
        battery_low_pct: battLow,
        telemetry_interval_min: intervalMin,
        target_tps_id: targetTps,
        telegram_chat_id: tgChatId,
      };
      if (tgToken.trim()) payload.telegram_bot_token = tgToken.trim();
      const res = await api.updateConfig(payload);
      setMsg(
        `Pengaturan tersimpan dan dikirim ke sensor (${formatTimeWib(res.downlink_sent_at)}).`
      );
      setTgToken('');
      await loadCfg();
      onUpdated();
    } finally {
      setSaving(false);
    }
  }

  async function handleCsvImport(e: React.FormEvent) {
    e.preventDefault();
    if (!csvFile) return;
    setImporting(true);
    setImportResult(null);
    try {
      const res = await api.importTelemetryCsv(csvFile);
      setImportResult(
        `Berhasil mengimpor ${res.imported_rows} data dari ${res.filename} (${res.anomalies_flagged} pembacaan tak wajar ditandai, ${res.skipped_rows} dilewati).`
      );
      setCsvFile(null);
      await loadCfg();
      onUpdated();
    } catch (err: unknown) {
      setImportResult(err instanceof Error ? err.message : 'Gagal mengimpor file CSV.');
    } finally {
      setImporting(false);
    }
  }

  function downloadSampleCsv() {
    const sample = [
      'tps_id,fill_pct,temp_c,battery_pct',
      'TPS-KD01,91.5,28.2,82',
      'TPS-KD07,84.0,27.5,88',
      'TPS-KD09,48.0,26.9,93',
    ].join('\n');
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'contoh_import_telemetri_smart_tps.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Pengaturan Batas Peringatan & Downlink */}
        <form
          onSubmit={handleSave}
          className="space-y-4 rounded-xl border border-[#DDE3E0] bg-white p-5 lg:col-span-7"
        >
          <div>
            <h2 className="text-base font-semibold text-[#15201D]">
              Pengaturan Batas Peringatan &amp; Sensor Lapangan
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#4B5B56]">
              Ubah batas kepenuhan dan jeda kirim data sensor dari jarak jauh (downlink LoRaWAN).
              Seluruh perubahan tercatat di riwayat aktivitas demi keamanan sistem.
            </p>
          </div>

          {msg ? (
            <div className="flex items-center gap-2 rounded-lg border border-[#86EFAC] bg-[#ECFDF3] px-3 py-2 text-xs text-[#15803D]">
              <CheckCircle2 className="h-4 w-4 shrink-0" /> {msg}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <label className="block text-xs">
              <span className="mb-1 block font-medium text-[#15201D]">Perangkat Tujuan</span>
              <select
                value={targetTps}
                onChange={(e) => setTargetTps(e.target.value)}
                className="w-full rounded-lg border border-[#DDE3E0] bg-white px-3 py-2 text-xs"
              >
                <option value="ALL">Semua 20 Sensor TPS</option>
                {nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.id} — {n.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs">
              <span className="mb-1 block font-medium text-[#15201D]">
                Jeda kirim data sensor (menit)
              </span>
              <input
                type="number"
                min={5}
                max={240}
                value={intervalMin}
                onChange={(e) => setIntervalMin(Number(e.target.value))}
                className="w-full rounded-lg border border-[#DDE3E0] px-3 py-2 text-xs tabular-nums"
              />
            </label>

            <label className="block text-xs">
              <span className="mb-1 block font-medium text-[#15201D]">
                Batas peringatan penuh (%)
              </span>
              <input
                type="number"
                min={50}
                max={98}
                value={alarmThr}
                onChange={(e) => setAlarmThr(Number(e.target.value))}
                className="w-full rounded-lg border border-[#DDE3E0] px-3 py-2 text-xs tabular-nums"
              />
            </label>

            <label className="block text-xs">
              <span className="mb-1 block font-medium text-[#15201D]">
                Batas sensor dianggap terputus (jam)
              </span>
              <input
                type="number"
                min={1}
                max={24}
                value={offlineHrs}
                onChange={(e) => setOfflineHrs(Number(e.target.value))}
                className="w-full rounded-lg border border-[#DDE3E0] px-3 py-2 text-xs tabular-nums"
              />
            </label>

            <label className="block text-xs">
              <span className="mb-1 block font-medium text-[#15201D]">Batas status waspada (%)</span>
              <input
                type="number"
                min={30}
                max={85}
                value={warnThr}
                onChange={(e) => setWarnThr(Number(e.target.value))}
                className="w-full rounded-lg border border-[#DDE3E0] px-3 py-2 text-xs tabular-nums"
              />
            </label>

            <label className="block text-xs">
              <span className="mb-1 block font-medium text-[#15201D]">
                Batas baterai lemah (%)
              </span>
              <input
                type="number"
                min={5}
                max={50}
                value={battLow}
                onChange={(e) => setBattLow(Number(e.target.value))}
                className="w-full rounded-lg border border-[#DDE3E0] px-3 py-2 text-xs tabular-nums"
              />
            </label>
          </div>

          <div className="border-t border-[#EDF1EF] pt-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#15201D]">
                Hubungkan ke Bot Telegram Asli (Opsional)
              </span>
              <span className="text-[11px] text-[#4B5B56]">
                Status: {tgConfigured ? 'Terhubung ke BotFather' : 'Simulasi di Aplikasi'}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-[#4B5B56]">
              Biarkan kosong jika hanya menggunakan panel simulasi notifikasi di pojok kanan atas.
            </p>
            <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="password"
                value={tgToken}
                onChange={(e) => setTgToken(e.target.value)}
                placeholder="Token dari @BotFather (opsional)"
                className="rounded-lg border border-[#DDE3E0] px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={tgChatId}
                onChange={(e) => setTgChatId(e.target.value)}
                placeholder="Chat ID grup petugas (opsional)"
                className="rounded-lg border border-[#DDE3E0] px-3 py-2 text-xs"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F5C4A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A4336] disabled:opacity-60"
          >
            <Send className="h-3.5 w-3.5" /> {saving ? 'Menyimpan...' : 'Simpan & Kirim Pengaturan'}
          </button>
        </form>

        {/* Impor CSV & Riwayat Downlink */}
        <div className="space-y-4 lg:col-span-5">
          <form
            onSubmit={handleCsvImport}
            className="space-y-3 rounded-xl border border-[#DDE3E0] bg-white p-5"
          >
            <div className="flex items-center gap-2">
              <FileUp className="h-4 w-4 text-[#0F5C4A]" />
              <h3 className="text-sm font-semibold text-[#15201D]">Impor Data Sensor dari File CSV</h3>
            </div>
            <p className="text-xs leading-relaxed text-[#4B5B56]">
              Unggah data CSV berisi kolom <code>tps_id</code>, <code>fill_pct</code> (atau{' '}
              <code>distance_cm</code>), <code>temp_c</code>, dan <code>battery_pct</code> untuk
              memasukkan data uji atau data lapangan DLH.
            </p>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => setCsvFile(e.target.files?.[0] ?? null)}
              className="w-full rounded-lg border border-dashed border-[#CBD5E1] bg-[#FAFBFB] p-2.5 text-xs"
            />
            {importResult ? (
              <div className="rounded-lg border border-[#B7E1D5] bg-[#EDF7F4] px-3 py-2 text-xs text-[#0F5C4A]">
                {importResult}
              </div>
            ) : null}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={downloadSampleCsv}
                className="text-xs font-medium text-[#0F5C4A] underline"
              >
                Unduh contoh file CSV
              </button>
              <button
                type="submit"
                disabled={!csvFile || importing}
                className="rounded-lg bg-[#15201D] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#293B36] disabled:opacity-50"
              >
                {importing ? 'Memproses...' : 'Impor Data'}
              </button>
            </div>
          </form>

          <div className="overflow-hidden rounded-xl border border-[#DDE3E0] bg-white">
            <div className="flex items-center gap-2 border-b border-[#DDE3E0] px-4 py-3">
              <Radio className="h-4 w-4 text-[#0F5C4A]" />
              <h3 className="text-sm font-semibold text-[#15201D]">Riwayat Pengiriman ke Sensor</h3>
            </div>
            <div className="divide-y divide-[#EDF1EF]">
              {downlinks.length === 0 ? (
                <div className="p-4 text-xs text-[#4B5B56]">
                  Belum ada perintah pengaturan yang dikirim ke sensor.
                </div>
              ) : (
                downlinks.map((d) => (
                  <div key={d.id} className="px-4 py-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#15201D]">Tujuan: {d.target_tps_id}</span>
                      <span className="text-[11px] text-[#4B5B56] tabular-nums">
                        {formatTimeWib(d.sent_at)}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#4B5B56]">
                      Batas {d.alarm_threshold_pct}% | Jeda {d.interval_min} menit | {d.status}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Riwayat Aktivitas & Keamanan (Audit Log — Risiko #4, #5, #8) */}
      <div className="overflow-hidden rounded-xl border border-[#DDE3E0] bg-white">
        <div className="flex items-center justify-between border-b border-[#DDE3E0] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#0F5C4A]" />
            <div>
              <h3 className="text-sm font-semibold text-[#15201D]">
                Riwayat Aktivitas &amp; Keamanan Sistem (Audit Log)
              </h3>
              <p className="text-xs text-[#4B5B56]">
                Mencatat setiap konfirmasi pengangkutan, verifikasi laporan warga, perubahan batas
                sensor, dan ekspor Satu Data.
              </p>
            </div>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#DDE3E0] bg-[#F8FAF9] text-[#4B5B56]">
              <tr>
                <th className="px-5 py-2.5 font-semibold">Waktu</th>
                <th className="px-3 py-2.5 font-semibold">Pelaku</th>
                <th className="px-3 py-2.5 font-semibold">Jenis Aktivitas</th>
                <th className="px-3 py-2.5 font-semibold">Keterangan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF1EF]">
              {auditLogs.map((log) => (
                <tr key={log.id} className="hover:bg-[#F8FAF9]">
                  <td className="whitespace-nowrap px-5 py-2.5 text-[#4B5B56] tabular-nums">
                    {formatTimeWib(log.created_at)}
                  </td>
                  <td className="px-3 py-2.5 font-medium text-[#15201D]">{log.actor}</td>
                  <td className="px-3 py-2.5">
                    <span className="rounded bg-[#F3F5F4] px-2 py-0.5 text-[11px] font-medium text-[#15201D]">
                      {ACTION_LABELS[log.action] ?? log.action}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-[#4B5B56]">{log.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
