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
      className="fixed inset-0 z-[1000] flex justify-end bg-vui-navy-deep/70 p-3 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Notifikasi Telegram Petugas DLH"
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-md flex-col overflow-hidden rounded-[20px] border border-white/10 bg-vui-navy shadow-2xl"
      >
        <div className="vui-promo flex items-center justify-between px-5 py-4 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/15">
              <Uicon name="telegram" variant="brands" className="text-lg text-white/85" />
            </div>
            <div>
              <div className="text-sm font-extrabold">Notifikasi Telegram Petugas DLH</div>
              <div className="text-[11px] text-white/80">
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

        <div className="flex-1 space-y-3 overflow-y-auto bg-white/5 p-4">
          {logs.length === 0 ? (
            <div className="rounded-2xl bg-white/5 p-5 text-center text-xs text-vui-gray">
              Belum ada pesan peringatan yang terkirim.
            </div>
          ) : (
            logs.map((l) => (
              <div key={l.id} className="rounded-2xl rounded-tl-md bg-white/5 p-4 shadow-2xs">
                <pre className="font-sans text-xs leading-relaxed whitespace-pre-wrap text-white">
                  {l.message}
                </pre>
                <div className="mt-2 flex items-center justify-between border-t border-white/10 pt-2 text-[10px] text-vui-gray">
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
      className="fixed inset-0 z-[1000] flex justify-end bg-vui-navy-deep/70 p-3 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Simulasi Sensor Lapangan"
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-md flex-col overflow-hidden rounded-[20px] border border-white/10 bg-vui-navy shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-vui-blue/15">
              <Uicon name="microchip" className="text-lg text-vui-cyan" />
            </div>
            <div>
              <div className="text-sm font-extrabold text-white">Simulasi Sensor Lapangan</div>
              <div className="text-[11px] text-vui-gray">
                Uji kondisi lapangan untuk melihat respons sistem
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup simulasi"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/5 hover:bg-white/10"
          >
            <Uicon name="cross-small" className="text-lg text-white" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
          {lastMsg ? (
            <div
              role="status"
              aria-live="polite"
              className="rounded-2xl border border-vui-blue/40 bg-vui-blue/15 px-4 py-3 leading-relaxed text-white"
            >
              {lastMsg}
            </div>
          ) : null}

          <div className="space-y-2">
            <div className="font-bold text-white">Simulasi Seluruh Wilayah</div>
            {scen(
              'play',
              'Majukan Waktu 1 Jam',
              'Seluruh sensor aktif mengirim kenaikan volume baru',
              'tick_1hour',
              'border-white/10 bg-white/5 text-white hover:bg-white/10',
              false
            )}
            {scen(
              'shield-exclamation',
              'Uji Gangguan Gateway Utama (12 Sensor Terputus)',
              'Memicu peringatan aktivasi patroli manual cadangan',
              'gateway_down',
              'border-vui-red/40 bg-vui-red/10 text-[#FF8E8E] hover:bg-vui-red/25',
              false
            )}
          </div>

          <div className="space-y-2.5 border-t border-white/10 pt-4">
            <div className="font-bold text-white">Uji Kondisi Pada Satu TPS</div>
            <label className="block">
              <span className="mb-1.5 block text-vui-gray">Pilih TPS</span>
              <select
                value={targetId}
                onChange={(e) => setTargetId(e.target.value)}
                className="w-full rounded-2xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-xs font-medium"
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
                'border-vui-red/40 bg-vui-red/10 text-[#FF6B6B] hover:bg-vui-red/25'
              )}
              {scen(
                'signal-stream',
                'Pembacaan Sensor Tak Wajar (16,5 cm)',
                'Di bawah batas minimum 25 cm — dikecualikan dari rute',
                'anomaly_blindzone',
                'border-vui-purple/40 bg-vui-purple/10 text-[#B794F4] hover:bg-vui-purple/25'
              )}
              {scen(
                'wifi-slash',
                'Sensor Terputus (5 Jam)',
                'Melewati batas normal 3 jam tanpa data',
                'offline',
                'border-white/20 bg-white/5 text-vui-gray hover:bg-white/10'
              )}
              {scen(
                'battery-exclamation',
                'Baterai Panel Surya Lemah (14%)',
                'Memicu peringatan pemeliharaan baterai',
                'low_battery',
                'border-vui-orange/40 bg-vui-orange/10 text-vui-orange hover:bg-vui-orange/25'
              )}
              {scen(
                'check-circle',
                'Pulihkan TPS ke Kondisi Normal',
                'Kepenuhan 35%, baterai 92%, alarm ditutup',
                'recover_node',
                'border-vui-blue/40 bg-vui-blue/15 text-vui-cyan hover:bg-vui-blue/25'
              )}
            </div>
          </div>

          <div className="border-t border-white/10 pt-4">
            <button
              type="button"
              disabled={busy}
              onClick={() => trigger('reset_seed')}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-2 text-xs font-bold text-vui-gray hover:bg-white/5"
            >
              <Uicon name="rotate-left" className="text-xs" /> Kembalikan Semua Data ke Kondisi Awal
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
