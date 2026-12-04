import { useEffect, useState } from 'react';
import { api } from '../api';
import type { TelegramLogItem, TpsNode } from '../types';
import { formatTimeWib } from '../utils/format';
import { Uicon } from './Uicon';

function useEscape(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
}

export function TelegramDrawer({
  open,
  onClose,
  refreshKey,
}: {
  open: boolean;
  onClose: () => void;
  refreshKey: number;
}) {
  const [logs, setLogs] = useState<TelegramLogItem[]>([]);
  useEscape(open, onClose);

  useEffect(() => {
    if (!open) return;
    api.getTelegramLogs().then((res) => setLogs(res.logs));
  }, [open, refreshKey]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[1000] flex justify-end bg-[#0F2A1D]/40 p-3 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Notifikasi Telegram Petugas DLH"
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-md flex-col overflow-hidden rounded-[28px] bg-white shadow-2xl"
      >
        <div className="bg-soil-card flex items-center justify-between px-5 py-4 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/15">
              <Uicon name="telegram" variant="brands" className="text-lg text-[#E3EED4]" />
            </div>
            <div>
              <div className="text-sm font-extrabold">Notifikasi Telegram Petugas DLH</div>
              <div className="text-[11px] text-[#E3EED4]/85">
                Grup Operasional Kedungkandang — tanpa data pribadi pelapor
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel Telegram"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 hover:bg-white/25"
          >
            <Uicon name="cross-small" className="text-lg" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto bg-[#F5F7F4] p-4">
          {logs.length === 0 ? (
            <div className="rounded-2xl bg-white p-5 text-center text-xs text-[#526658]">
              Belum ada pesan peringatan yang terkirim.
            </div>
          ) : (
            logs.map((l) => (
              <div key={l.id} className="rounded-2xl rounded-tl-md bg-white p-4 shadow-2xs">
                <pre className="font-sans text-xs leading-relaxed whitespace-pre-wrap text-[#0F2A1D]">
                  {l.message}
                </pre>
                <div className="mt-2 flex items-center justify-between border-t border-[#ECF1EA] pt-2 text-[10px] text-[#6B9071]">
                  <span>{l.delivery_mode}</span>
                  <span className="tabular-nums">{formatTimeWib(l.sent_at)}</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export function SimulatorDrawer({
  open,
  onClose,
  nodes,
  onSimulated,
}: {
  open: boolean;
  onClose: () => void;
  nodes: TpsNode[];
  onSimulated: (feedback: string) => void;
}) {
  const [targetId, setTargetId] = useState('TPS-KD07');
  const [busy, setBusy] = useState(false);
  const [lastMsg, setLastMsg] = useState<string | null>(null);
  useEscape(open, onClose);

  if (!open) return null;

  async function trigger(scenario: string, tpsId?: string) {
    setBusy(true);
    setLastMsg(null);
    try {
      const res = await api.runScenario(scenario, tpsId);
      setLastMsg(res.message);
      onSimulated(res.message);
    } finally {
      setBusy(false);
    }
  }

  const scen = (
    icon: string,
    title: string,
    desc: string,
    key: string,
    cls: string,
    perTps = true
  ) => (
    <button
      type="button"
      disabled={busy}
      onClick={() => trigger(key, perTps ? targetId : undefined)}
      className={`flex min-h-[56px] w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left disabled:opacity-50 ${cls}`}
    >
      <Uicon name={icon} className="text-base" />
      <div>
        <div className="font-bold">{title}</div>
        <div className="text-[11px] opacity-85">{desc}</div>
      </div>
    </button>
  );

  return (
    <div
      className="fixed inset-0 z-[1000] flex justify-end bg-[#0F2A1D]/40 p-3 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Simulasi Sensor Lapangan"
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-md flex-col overflow-hidden rounded-[28px] bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#ECF1EA] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#E3EED4]">
              <Uicon name="microchip" className="text-lg text-[#375534]" />
            </div>
            <div>
              <div className="text-sm font-extrabold text-[#0F2A1D]">Simulasi Sensor Lapangan</div>
              <div className="text-[11px] text-[#526658]">
                Uji kondisi lapangan untuk melihat respons sistem
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup simulasi"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F5F7F4] hover:bg-[#E3EED4]"
          >
            <Uicon name="cross-small" className="text-lg text-[#0F2A1D]" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
          {lastMsg ? (
            <div
              role="status"
              aria-live="polite"
              className="rounded-2xl border border-[#AEC3B0] bg-[#E3EED4] px-4 py-3 leading-relaxed text-[#0F2A1D]"
            >
              {lastMsg}
            </div>
          ) : null}

          <div className="space-y-2">
            <div className="font-bold text-[#0F2A1D]">Simulasi Seluruh Wilayah</div>
            {scen(
              'play',
              'Majukan Waktu 1 Jam',
              'Seluruh sensor aktif mengirim kenaikan volume baru',
              'tick_1hour',
              'border-[#DCE5DC] bg-[#F5F7F4] text-[#0F2A1D] hover:bg-[#E3EED4]',
              false
            )}
            {scen(
              'shield-exclamation',
              'Uji Gangguan Gateway Utama (12 Sensor Terputus)',
              'Memicu peringatan aktivasi patroli manual cadangan',
              'gateway_down',
              'border-[#FCA5A5] bg-[#FEF2F2] text-[#991B1B] hover:bg-[#FEE2E2]',
              false
            )}
          </div>

          <div className="space-y-2.5 border-t border-[#ECF1EA] pt-4">
            <div className="font-bold text-[#0F2A1D]">Uji Kondisi Pada Satu TPS</div>
            <label className="block">
              <span className="mb-1.5 block text-[#526658]">Pilih TPS</span>
              <select
                value={targetId}
                onChange={(e) => setTargetId(e.target.value)}
                className="w-full rounded-2xl border border-[#DCE5DC] bg-white px-3.5 py-2.5 text-xs font-medium"
              >
                {nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.id} — {n.name} ({n.fill_pct}%)
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-1 gap-2">
              {scen(
                'triangle-warning',
                'TPS Penuh Meluber (94%)',
                'Memicu alarm merah dan pesan Telegram otomatis',
                'overflow',
                'border-[#FCA5A5] bg-[#FEF2F2] text-[#B91C1C] hover:bg-[#FEE2E2]'
              )}
              {scen(
                'signal-stream',
                'Pembacaan Sensor Tak Wajar (16,5 cm)',
                'Di bawah batas minimum 25 cm — dikecualikan dari rute',
                'anomaly_blindzone',
                'border-[#D8B4FE] bg-[#FAF5FF] text-[#7E22CE] hover:bg-[#F3E8FF]'
              )}
              {scen(
                'wifi-slash',
                'Sensor Terputus (5 Jam)',
                'Melewati batas normal 3 jam tanpa data',
                'offline',
                'border-[#CBD5E1] bg-[#F8FAFC] text-[#334155] hover:bg-[#F1F5F9]'
              )}
              {scen(
                'battery-exclamation',
                'Baterai Panel Surya Lemah (14%)',
                'Memicu peringatan pemeliharaan baterai',
                'low_battery',
                'border-[#FCD34D] bg-[#FFFBEB] text-[#B45309] hover:bg-[#FEF3C7]'
              )}
              {scen(
                'check-circle',
                'Pulihkan TPS ke Kondisi Normal',
                'Kepenuhan 35%, baterai 92%, alarm ditutup',
                'recover_node',
                'border-[#AEC3B0] bg-[#E3EED4] text-[#375534] hover:bg-[#AEC3B0]/60'
              )}
            </div>
          </div>

          <div className="border-t border-[#ECF1EA] pt-4">
            <button
              type="button"
              disabled={busy}
              onClick={() => trigger('reset_seed')}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-[#DCE5DC] bg-white px-3 py-2 text-xs font-bold text-[#526658] hover:bg-[#F5F7F4]"
            >
              <Uicon name="rotate-left" className="text-xs" /> Kembalikan Semua Data ke Kondisi Awal
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
