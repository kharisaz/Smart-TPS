import { useCallback, useEffect, useState } from 'react';
import {
  Bot,
  Cpu,
  Database,
  Map as MapIcon,
  MapPin,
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
  const currentNav = NAV_ITEMS.find((item) => item.id === tab);

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      {/* Sidebar Navigasi */}
      <aside className="vui-sidebar flex shrink-0 flex-col max-lg:m-2.5 lg:sticky lg:top-2.5 lg:m-2.5 lg:h-[calc(100vh-20px)] lg:w-[264px]">
        <div className="px-6 pt-7 pb-5 text-center">
          <div className="bg-linear-to-br from-white from-70% to-white/0 bg-clip-text text-sm font-medium tracking-[0.2em] text-transparent">
            SMART-TPS
          </div>
          <div className="mt-1 text-[11px] text-[#A0AEC0]">DLH Kota Malang</div>
        </div>
        <div className="mx-6 h-px bg-linear-to-r from-transparent via-white/40 to-transparent" />

        <nav className="flex gap-1 overflow-x-auto px-4 py-5 lg:flex-1 lg:flex-col lg:overflow-y-auto">
          {allowedNav.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex shrink-0 items-center gap-3 rounded-[15px] px-3 py-2.5 text-left text-sm font-medium text-white transition-colors ${
                  active ? 'bg-[#1A1F37] shadow-[0_3.5px_5.5px_rgba(0,0,0,0.02)]' : 'hover:bg-white/5'
                }`}
              >
                <span
                  className={`flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[12px] ${
                    active ? 'bg-[#0075FF]' : 'bg-[#1A1F37]'
                  }`}
                >
                  <Icon className={`h-[15px] w-[15px] ${active ? 'text-white' : 'text-[#0075FF]'}`} />
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="hidden p-4 lg:block">
          <div className="vui-promo p-4 text-white">
            <div className="flex h-9 w-9 items-center justify-center rounded-[12px] bg-white">
              <MapPin className="h-5 w-5 text-[#0075FF]" />
            </div>
            <div className="mt-3 text-sm font-bold">Wilayah Pilot Kedungkandang</div>
            <p className="mt-1 text-[11px] leading-relaxed text-white/85">
              20 titik TPS terpantau otomatis. Timbulan 164,01 ton/hari (Satu Data Kota Malang, 2024).
            </p>
          </div>
        </div>
      </aside>

      {/* Area Konten Utama */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 px-4 pt-5 pb-1 lg:px-6">
          <div>
            <div className="text-xs text-[#A0AEC0]">
              Halaman / <span className="text-white">{currentNav?.label}</span>
            </div>
            <h1 className="mt-0.5 text-base font-bold text-white">{currentNav?.label}</h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2.5">
              <span className="text-xs font-medium text-[#A0AEC0]">Tampilan sebagai:</span>
              <div className="inline-flex rounded-[15px] border border-white/15 bg-[#060B28]/60 p-1">
                {(['admin', 'petugas', 'warga'] as UserRole[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => handleRoleSwitch(r)}
                    className={`rounded-[11px] px-3 py-1.5 text-xs font-medium transition-colors ${
                      role === r
                        ? 'bg-[#0075FF] text-white shadow-[0_4px_12px_rgba(0,117,255,0.4)]'
                        : 'text-[#A0AEC0] hover:text-white'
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
                className="inline-flex items-center gap-1.5 rounded-[15px] border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/10"
              >
                <Bot className="h-3.5 w-3.5 text-[#2CD9FF]" />
                Notifikasi Telegram
                {overview && overview.summary.active_alarm_count > 0 ? (
                  <span className="rounded-full bg-[#E31A1A] px-1.5 py-0.5 text-[10px] leading-none font-bold text-white tabular-nums">
                    {overview.summary.active_alarm_count}
                  </span>
                ) : null}
              </button>

              <button
                type="button"
                onClick={() => setSimOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-[15px] bg-[#0075FF] px-3.5 py-2 text-xs font-bold text-white shadow-[0_4px_14px_rgba(0,117,255,0.4)] hover:bg-[#0060D1]"
              >
                <Cpu className="h-3.5 w-3.5" /> Simulasi Sensor
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 lg:p-6">
          {apiError ? (
            <div className="mb-4 rounded-[20px] border border-[#E31A1A]/40 bg-[#E31A1A]/15 px-4 py-3 text-xs text-[#FF8E8E]">
              <strong>Koneksi server terputus:</strong> {apiError}
            </div>
          ) : null}

          {loading ? (
            <div className="flex h-64 items-center justify-center text-sm text-[#A0AEC0]">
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
