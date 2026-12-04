import { useEffect, useState } from 'react';
import { api } from '../api';
import type { AuditLogItem, DownlinkLogItem, TpsNode } from '../types';
import { formatTimeWib } from '../utils/format';
import { Uicon } from './Uicon';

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

const inputCls =
  'w-full rounded-2xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-xs font-medium text-white tabular-nums';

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
      setMsg(`Pengaturan tersimpan dan dikirim ke sensor (${formatTimeWib(res.downlink_sent_at)}).`);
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

  const num = (label: string, v: number, set: (n: number) => void, min: number, max: number) => (
    <label className="block text-xs">
      <span className="mb-1.5 block font-semibold text-white">{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        value={v}
        onChange={(e) => set(Number(e.target.value))}
        className={inputCls}
      />
    </label>
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <form
          onSubmit={handleSave}
          className="space-y-4 vui-card p-5 lg:col-span-7"
        >
          <div>
            <h2 className="text-base font-extrabold text-white">
              Pengaturan Batas Peringatan &amp; Sensor Lapangan
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-vui-gray">
              Ubah batas kepenuhan dan jeda kirim data sensor dari jarak jauh (downlink LoRaWAN).
              Seluruh perubahan tercatat di riwayat aktivitas.
            </p>
          </div>

          {msg ? (
            <div
              role="status"
              aria-live="polite"
              className="flex items-center gap-2 rounded-2xl border border-vui-blue/40 bg-vui-blue/15 px-4 py-2.5 text-xs font-semibold text-white"
            >
              <Uicon name="check-circle" variant="sr" className="text-base text-vui-cyan" /> {msg}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <label className="block text-xs">
              <span className="mb-1.5 block font-semibold text-white">Perangkat Tujuan</span>
              <select
                value={targetTps}
                onChange={(e) => setTargetTps(e.target.value)}
                className={inputCls}
              >
                <option value="ALL">Semua 20 Sensor TPS</option>
                {nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.id} — {n.name}
                  </option>
                ))}
              </select>
            </label>
            {num('Jeda kirim data sensor (menit)', intervalMin, setIntervalMin, 5, 240)}
            {num('Batas peringatan penuh (%)', alarmThr, setAlarmThr, 50, 98)}
            {num('Batas sensor terputus (jam)', offlineHrs, setOfflineHrs, 1, 24)}
            {num('Batas status waspada (%)', warnThr, setWarnThr, 30, 85)}
            {num('Batas baterai lemah (%)', battLow, setBattLow, 5, 50)}
          </div>

          <div className="border-t border-white/10 pt-3.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-xs font-bold text-white">
                <Uicon name="telegram" variant="brands" className="text-sm text-vui-cyan" />
                Hubungkan ke Bot Telegram Asli (Opsional)
              </span>
              <span className="text-[11px] font-medium text-vui-gray">
                Status: {tgConfigured ? 'Terhubung ke BotFather' : 'Simulasi di Aplikasi'}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-vui-gray">
              Biarkan kosong jika hanya memakai panel notifikasi simulasi di header.
            </p>
            <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label>
                <span className="sr-only">Token BotFather</span>
                <input
                  type="password"
                  value={tgToken}
                  onChange={(e) => setTgToken(e.target.value)}
                  placeholder="Token dari @BotFather (opsional)"
                  className={inputCls}
                />
              </label>
              <label>
                <span className="sr-only">Chat ID grup petugas</span>
                <input
                  type="text"
                  value={tgChatId}
                  onChange={(e) => setTgChatId(e.target.value)}
                  placeholder="Chat ID grup petugas (opsional)"
                  className={inputCls}
                />
              </label>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] bg-vui-blue px-6 py-2.5 text-xs font-bold text-white hover:bg-vui-blue-dark disabled:opacity-60"
          >
            <Uicon name="paper-plane" className="text-xs text-white/85" />
            {saving ? 'Menyimpan...' : 'Simpan & Kirim Pengaturan'}
          </button>
        </form>

        <div className="space-y-4 lg:col-span-5">
          <form
            onSubmit={handleCsvImport}
            className="space-y-3 vui-card p-5"
          >
            <div className="flex items-center gap-2">
              <Uicon name="upload" className="text-sm text-vui-cyan" />
              <h3 className="text-sm font-bold text-white">Impor Data Sensor dari File CSV</h3>
            </div>
            <p className="text-xs leading-relaxed text-vui-gray">
              Unggah CSV berisi kolom <code className="font-mono">tps_id</code>,{' '}
              <code className="font-mono">fill_pct</code> (atau{' '}
              <code className="font-mono">distance_cm</code>), <code className="font-mono">temp_c</code>,
              dan <code className="font-mono">battery_pct</code>.
            </p>
            <label className="block">
              <span className="sr-only">Pilih file CSV</span>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => setCsvFile(e.target.files?.[0] ?? null)}
                className="w-full rounded-2xl border border-dashed border-vui-blue/40 bg-white/5 p-3 text-xs"
              />
            </label>
            {importResult ? (
              <div
                role="status"
                aria-live="polite"
                className="rounded-2xl border border-vui-blue/40 bg-vui-blue/15 px-3.5 py-2.5 text-xs text-white"
              >
                {importResult}
              </div>
            ) : null}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={downloadSampleCsv}
                className="text-xs font-bold text-vui-cyan underline"
              >
                Unduh contoh file CSV
              </button>
              <button
                type="submit"
                disabled={!csvFile || importing}
                className="min-h-[40px] rounded-[12px] bg-vui-blue px-5 py-2 text-xs font-bold text-white hover:bg-vui-blue-dark disabled:opacity-50"
              >
                {importing ? 'Memproses...' : 'Impor Data'}
              </button>
            </div>
          </form>

          <div className="overflow-hidden vui-card">
            <div className="flex items-center gap-2 border-b border-white/10 bg-white/5 px-4 py-3.5">
              <Uicon name="signal-stream" className="text-sm text-vui-cyan" />
              <h3 className="text-sm font-bold text-white">Riwayat Pengiriman ke Sensor</h3>
            </div>
            <div className="max-h-64 divide-y divide-white/5 overflow-y-auto">
              {downlinks.length === 0 ? (
                <div className="p-4 text-xs text-vui-gray">
                  Belum ada perintah pengaturan yang dikirim ke sensor.
                </div>
              ) : (
                downlinks.map((d) => (
                  <div key={d.id} className="px-4 py-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white">Tujuan: {d.target_tps_id}</span>
                      <span className="text-[11px] text-vui-gray tabular-nums">
                        {formatTimeWib(d.sent_at)}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-vui-gray">
                      Batas {d.alarm_threshold_pct}% · Jeda {d.interval_min} menit · {d.status}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="overflow-hidden vui-card">
        <div className="flex items-center gap-3 border-b border-white/10 bg-white/5 px-5 py-4">
          <Uicon name="shield-check" variant="sr" className="text-base text-vui-cyan" />
          <div>
            <h3 className="text-sm font-bold text-white">
              Riwayat Aktivitas &amp; Keamanan Sistem (Audit Log)
            </h3>
            <p className="text-xs text-vui-gray">
              Mencatat konfirmasi pengangkutan, verifikasi laporan, perubahan batas sensor, dan
              ekspor Satu Data.
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 bg-white/5 text-vui-gray">
              <tr>
                <th className="px-5 py-2.5 font-semibold">Waktu</th>
                <th className="px-3 py-2.5 font-semibold">Pelaku</th>
                <th className="px-3 py-2.5 font-semibold">Jenis Aktivitas</th>
                <th className="px-3 py-2.5 font-semibold">Keterangan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {auditLogs.map((log) => (
                <tr key={log.id} className="hover:bg-white/5">
                  <td className="px-5 py-2.5 whitespace-nowrap text-vui-gray tabular-nums">
                    {formatTimeWib(log.created_at)}
                  </td>
                  <td className="px-3 py-2.5 font-semibold text-white">{log.actor}</td>
                  <td className="px-3 py-2.5">
                    <span className="rounded-full bg-vui-blue/15 px-2.5 py-0.5 text-[11px] font-semibold text-vui-cyan">
                      {ACTION_LABELS[log.action] ?? log.action}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-vui-gray">{log.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
