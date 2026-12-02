import { useCallback, useEffect, useState } from 'react';
import {
  Bot,
  Cpu,
  Database,
  Map as MapIcon,
  MessageSquareWarning,
  Route as RouteIcon,
  Sliders,
  Truck,
} from 'lucide-react';
import { api } from './api';
import { DashboardView } from './components/DashboardView';
import { SimulatorDrawer, TelegramDrawer } from './components/Drawers';
import { KonfigurasiView } from './components/KonfigurasiView';
import { PetugasView } from './components/PetugasView';
import { SatuDataView } from './components/SatuDataView';
import { VrpView } from './components/VrpView';
import { WargaView } from './components/WargaView';
import type { CitizenReport, NavTab, OverviewResponse, TpsNode, UserRole } from './types';

const ROLE_META: Record<UserRole, { label: string; defaultTab: NavTab; allowed: NavTab[] }> = {
  admin: {
    label: 'Admin DLH',
    defaultTab: 'dashboard',
    allowed: ['dashboard', 'vrp', 'petugas', 'warga', 'satudata', 'konfigurasi'],
  },
  petugas: {
    label: 'Petugas Lapangan',
    defaultTab: 'petugas',
    allowed: ['petugas', 'vrp'],
  },
  warga: {
    label: 'Warga',
    defaultTab: 'warga',
    allowed: ['warga', 'satudata'],
  },
};

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof MapIcon }[] = [
  { id: 'dashboard', label: 'Peta Pemantauan', icon: MapIcon },
  { id: 'vrp', label: 'Rute Pengangkutan', icon: RouteIcon },
  { id: 'petugas', label: 'Tugas Petugas', icon: Truck },
  { id: 'warga', label: 'Lapor Warga', icon: MessageSquareWarning },
  { id: 'satudata', label: 'Satu Data Malang', icon: Database },
  { id: 'konfigurasi', label: 'Pengaturan & Log', icon: Sliders },
];

export default function App() {
  const [role, setRole] = useState<UserRole>('admin');
  const [tab, setTab] = useState<NavTab>('dashboard');
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [nodes, setNodes] = useState<TpsNode[]>([]);
  const [reports, setReports] = useState<CitizenReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);

  const [tgOpen, setTgOpen] = useState(false);
  const [simOpen, setSimOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const loadAll = useCallback(async () => {
    try {
      const [ov, tpsRes, repRes] = await Promise.all([
        api.getOverview(),
        api.listTps(),
        api.listReports('admin'),
      ]);
      setOverview(ov);
      setNodes(tpsRes.nodes);
      setReports(repRes.reports);
      setApiError(null);
      setRefreshKey((k) => k + 1);
    } catch (e: unknown) {
      setApiError(
        e instanceof Error
          ? e.message
          : 'Tidak dapat terhubung ke server Smart-TPS. Pastikan backend berjalan di port 8000.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  function handleRoleSwitch(nextRole: UserRole) {
    setRole(nextRole);
    if (!ROLE_META[nextRole].allowed.includes(tab)) {
      setTab(ROLE_META[nextRole].defaultTab);
    }
  }

  const allowedNav = NAV_ITEMS.filter((item) => ROLE_META[role].allowed.includes(item.id));

  return (
    <div className="flex min-h-screen flex-col bg-[#F3F5F4] text-[#15201D] lg:flex-row">
      {/* Sidebar Navigasi */}
      <aside className="flex shrink-0 flex-col border-b border-[#DDE3E0] bg-white lg:w-[244px] lg:border-r lg:border-b-0">
        <div className="flex items-center gap-3 border-b border-[#EDF1EF] px-5 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F5C4A] text-sm font-bold text-white">
            ST
          </div>
          <div>
            <div className="text-[15px] font-bold tracking-tight text-[#15201D]">Smart-TPS</div>
            <div className="text-xs text-[#4B5B56]">DLH Kota Malang</div>
          </div>
        </div>

        <nav className="flex gap-1 overflow-x-auto p-3 lg:flex-1 lg:flex-col">
          {allowedNav.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3.5 py-2.5 text-[13px] font-medium transition-colors ${
                  active
                    ? 'bg-[#EDF7F4] font-semibold text-[#0F5C4A]'
                    : 'text-[#4B5B56] hover:bg-[#F3F5F4] hover:text-[#15201D]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="hidden border-t border-[#EDF1EF] p-4 text-xs text-[#4B5B56] lg:block">
          <div className="font-semibold text-[#15201D]">Wilayah Pilot Kedungkandang</div>
          <p className="mt-1 leading-relaxed text-[11px]">
            20 titik TPS terpantau otomatis. Timbulan 164,01 ton/hari (Satu Data Kota Malang, 2024).
          </p>
        </div>
      </aside>

      {/* Area Konten Utama */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DDE3E0] bg-white px-4 py-3 lg:px-6">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-medium text-[#4B5B56]">Tampilan sebagai:</span>
            <div className="inline-flex rounded-lg border border-[#DDE3E0] bg-[#F3F5F4] p-0.5">
              {(['admin', 'petugas', 'warga'] as UserRole[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => handleRoleSwitch(r)}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                    role === r
                      ? 'bg-white text-[#0F5C4A] shadow-2xs'
                      : 'text-[#4B5B56] hover:text-[#15201D]'
                  }`}
                >
                  {ROLE_META[r].label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTgOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDE3E0] bg-white px-3 py-1.5 text-xs font-medium text-[#15201D] hover:bg-[#F3F5F4]"
            >
              <Bot className="h-3.5 w-3.5 text-[#0F5C4A]" />
              Notifikasi Telegram
              {overview && overview.summary.active_alarm_count > 0 ? (
                <span className="rounded-full bg-[#B91C1C] px-1.5 py-0.2 text-[10px] font-bold text-white tabular-nums">
                  {overview.summary.active_alarm_count}
                </span>
              ) : null}
            </button>

            <button
              type="button"
              onClick={() => setSimOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#15201D] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#293B36]"
            >
              <Cpu className="h-3.5 w-3.5" /> Simulasi Sensor
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 lg:p-6">
          {apiError ? (
            <div className="mb-4 rounded-xl border border-[#FCA5A5] bg-[#FEE2E2] px-4 py-3 text-xs text-[#B91C1C]">
              <strong>Koneksi server terputus:</strong> {apiError}
            </div>
          ) : null}

          {loading ? (
            <div className="flex h-64 items-center justify-center text-sm text-[#4B5B56]">
              Memuat data 20 TPS Kecamatan Kedungkandang...
            </div>
          ) : tab === 'dashboard' ? (
            <DashboardView
              overview={overview}
              nodes={nodes}
              reports={reports}
              onRefresh={loadAll}
              onJumpToVrp={() => setTab('vrp')}
              onJumpToWarga={() => setTab('warga')}
            />
          ) : tab === 'vrp' ? (
            <VrpView onRouteUpdated={loadAll} />
          ) : tab === 'petugas' ? (
            <PetugasView nodes={nodes} onConfirmed={loadAll} />
          ) : tab === 'warga' ? (
            <WargaView role={role} onReportChanged={loadAll} />
          ) : tab === 'satudata' ? (
            <SatuDataView />
          ) : (
            <KonfigurasiView nodes={nodes} onUpdated={loadAll} />
          )}
        </main>
      </div>

      <TelegramDrawer open={tgOpen} onClose={() => setTgOpen(false)} refreshKey={refreshKey} />
      <SimulatorDrawer
        open={simOpen}
        onClose={() => setSimOpen(false)}
        nodes={nodes}
        onSimulated={() => loadAll()}
      />
    </div>
  );
}
