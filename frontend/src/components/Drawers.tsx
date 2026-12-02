import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BatteryLow,
  Bot,
  Cpu,
  Play,
  Radio,
  RotateCcw,
  ShieldAlert,
  WifiOff,
  X,
} from 'lucide-react';
import { api } from '../api';
import type { TelegramLogItem, TpsNode } from '../types';
import { formatTimeWib } from '../utils/format';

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

  useEffect(() => {
    if (!open) return;
    api.getTelegramLogs().then((res) => setLogs(res.logs));
  }, [open, refreshKey]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[1000] flex justify-end bg-[#15201D]/30 backdrop-blur-[1px]">
      <div className="flex h-full w-full max-w-md flex-col border-l border-[#DDE3E0] bg-white">
        <div className="flex items-center justify-between border-b border-[#DDE3E0] bg-[#0F5C4A] px-4 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <Bot className="h-5 w-5" />
            <div>
              <div className="text-sm font-semibold">Notifikasi Telegram Petugas DLH</div>
              <div className="text-[11px] text-white/80">
                Grup Operasional Kedungkandang — tanpa data pribadi pelapor
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-white/80 hover:bg-white/15"
            aria-label="Tutup panel Telegram"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto bg-[#ECEFF1] p-4">
          {logs.length === 0 ? (
            <div className="rounded-xl bg-white p-4 text-center text-xs text-[#4B5B56]">
              Belum ada pesan peringatan yang terkirim.
            </div>
          ) : (
            logs.map((l) => (
              <div key={l.id} className="rounded-2xl rounded-tl-sm bg-white p-3.5 shadow-xs">
                <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-[#15201D]">
                  {l.message}
                </pre>
                <div className="mt-2 flex items-center justify-between border-t border-[#F1F5F4] pt-1.5 text-[10px] text-[#6B7B76]">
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

  return (
    <div className="fixed inset-0 z-[1000] flex justify-end bg-[#15201D]/30 backdrop-blur-[1px]">
      <div className="flex h-full w-full max-w-md flex-col border-l border-[#DDE3E0] bg-white">
        <div className="flex items-center justify-between border-b border-[#DDE3E0] px-4 py-3.5">
          <div className="flex items-center gap-2">
            <Cpu className="h-5 w-5 text-[#0F5C4A]" />
            <div>
              <div className="text-sm font-semibold text-[#15201D]">Simulasi Sensor Lapangan</div>
              <div className="text-[11px] text-[#4B5B56]">
                Uji berbagai kondisi lapangan untuk melihat respons sistem
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[#4B5B56] hover:bg-[#F3F5F4]"
            aria-label="Tutup simulasi"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
          {lastMsg ? (
            <div className="rounded-lg border border-[#B7E1D5] bg-[#EDF7F4] px-3 py-2.5 leading-relaxed text-[#0F5C4A]">
              {lastMsg}
            </div>
          ) : null}

          <div className="space-y-2">
            <div className="font-semibold text-[#15201D]">Simulasi Seluruh Wilayah</div>
            <button
              type="button"
              disabled={busy}
              onClick={() => trigger('tick_1hour')}
              className="flex w-full items-center justify-between rounded-xl border border-[#DDE3E0] bg-[#FAFBFB] px-3.5 py-2.5 text-left hover:bg-[#EDF7F4] disabled:opacity-50"
            >
              <div>
                <div className="font-semibold text-[#15201D]">Majukan Waktu 1 Jam</div>
                <div className="text-[11px] text-[#4B5B56]">
                  Seluruh sensor aktif mengirim kenaikan volume sampah baru
                </div>
              </div>
              <Play className="h-4 w-4 shrink-0 text-[#0F5C4A]" />
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => trigger('gateway_down')}
              className="flex w-full items-center justify-between rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-3.5 py-2.5 text-left text-[#991B1B] hover:bg-[#FEE2E2] disabled:opacity-50"
            >
              <div>
                <div className="font-semibold">Uji Gangguan Gateway Utama (12 Sensor Terputus)</div>
                <div className="text-[11px] opacity-85">
                  Memicu peringatan khusus aktivasi patroli manual cadangan
                </div>
              </div>
              <ShieldAlert className="h-4 w-4 shrink-0" />
            </button>
          </div>

          <div className="space-y-2.5 border-t border-[#EDF1EF] pt-3">
            <div className="font-semibold text-[#15201D]">Uji Kondisi Pada Satu TPS</div>
            <label className="block">
              <span className="mb-1 block text-[#4B5B56]">Pilih TPS</span>
              <select
                value={targetId}
                onChange={(e) => setTargetId(e.target.value)}
                className="w-full rounded-lg border border-[#DDE3E0] bg-white px-3 py-2 text-xs"
              >
                {nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.id} — {n.name} ({n.fill_pct}%)
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => trigger('overflow', targetId)}
                className="flex items-center gap-2.5 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-3 py-2.5 text-left text-[#B91C1C] hover:bg-[#FEE2E2]"
              >
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <div>
                  <div className="font-semibold">TPS Penuh Meluber (94%)</div>
                  <div className="text-[11px] opacity-85">
                    Memicu alarm merah dan pesan Telegram otomatis
                  </div>
                </div>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => trigger('anomaly_blindzone', targetId)}
                className="flex items-center gap-2.5 rounded-xl border border-[#D8B4FE] bg-[#FAF5FF] px-3 py-2.5 text-left text-[#7E22CE] hover:bg-[#F3E8FF]"
              >
                <Radio className="h-4 w-4 shrink-0" />
                <div>
                  <div className="font-semibold">Pembacaan Sensor Tak Wajar (16,5 cm)</div>
                  <div className="text-[11px] opacity-85">
                    Di bawah batas minimum 25 cm — dikecualikan dari rute truk
                  </div>
                </div>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => trigger('offline', targetId)}
                className="flex items-center gap-2.5 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2.5 text-left text-[#334155] hover:bg-[#F1F5F9]"
              >
                <WifiOff className="h-4 w-4 shrink-0" />
                <div>
                  <div className="font-semibold">Sensor Terputus (5 Jam)</div>
                  <div className="text-[11px] opacity-85">Melewati batas normal 3 jam tanpa data</div>
                </div>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => trigger('low_battery', targetId)}
                className="flex items-center gap-2.5 rounded-xl border border-[#FCD34D] bg-[#FFFBEB] px-3 py-2.5 text-left text-[#B45309] hover:bg-[#FEF3C7]"
              >
                <BatteryLow className="h-4 w-4 shrink-0" />
                <div>
                  <div className="font-semibold">Baterai Panel Surya Lemah (14%)</div>
                  <div className="text-[11px] opacity-85">Memicu peringatan pemeliharaan baterai</div>
                </div>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => trigger('recover_node', targetId)}
                className="flex items-center gap-2.5 rounded-xl border border-[#86EFAC] bg-[#ECFDF3] px-3 py-2.5 text-left text-[#15803D] hover:bg-[#DCFCE7]"
              >
                <Play className="h-4 w-4 shrink-0" />
                <div>
                  <div className="font-semibold">Pulihkan TPS ke Kondisi Normal</div>
                  <div className="text-[11px] opacity-85">Kepenuhan 35%, baterai 92%, alarm ditutup</div>
                </div>
              </button>
            </div>
          </div>

          <div className="border-t border-[#EDF1EF] pt-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => trigger('reset_seed')}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#DDE3E0] bg-white px-3 py-2 text-xs font-medium text-[#4B5B56] hover:bg-[#F3F5F4]"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Kembalikan Semua Data ke Kondisi Awal
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
