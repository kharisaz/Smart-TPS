import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from './api';
import { DashboardView } from './components/DashboardView';
import { SimulatorDrawer, TelegramDrawer } from './components/Drawers';
import { KonfigurasiView } from './components/KonfigurasiView';
import { Logo } from './components/Logo';
import { PetugasView } from './components/PetugasView';
import { SatuDataView } from './components/SatuDataView';
import { Uicon } from './components/Uicon';
import { VrpView } from './components/VrpView';
import { WargaView } from './components/WargaView';
import type { CitizenReport, NavTab, OverviewResponse, TpsNode, UserRole } from './types';

const ROLE_META: Record<
  UserRole,
  { label: string; badge: string; defaultTab: NavTab; allowed: NavTab[] }
> = {
  admin: {
    label: 'Admin DLH',
    badge: 'DLH',
    defaultTab: 'dashboard',
    allowed: ['dashboard', 'vrp', 'petugas', 'warga', 'satudata', 'konfigurasi'],
  },
  petugas: {
    label: 'Petugas Lapangan',
    badge: 'PTG',
    defaultTab: 'petugas',
    allowed: ['petugas', 'vrp'],
  },
  warga: {
    label: 'Warga Malang',
    badge: 'WRG',
    defaultTab: 'warga',
    allowed: ['warga', 'satudata'],
  },
};

const NAV_ITEMS: { id: NavTab; label: string; title: string; icon: string }[] = [
  { id: 'dashboard', label: 'Dashboard TPS', title: 'Smart-TPS', icon: 'apps' },
  { id: 'vrp', label: 'Rute Pengangkutan', title: 'Optimasi Rute', icon: 'route' },
  { id: 'petugas', label: 'Tugas Petugas', title: 'Tugas Lapangan', icon: 'truck-side' },
  { id: 'warga', label: 'Lapor Warga', title: 'Lapor Warga', icon: 'comment-exclamation' },
  { id: 'satudata', label: 'Satu Data Malang', title: 'Satu Data Malang', icon: 'database' },
  { id: 'konfigurasi', label: 'Pengaturan & Log', title: 'Pengaturan IoT', icon: 'settings-sliders' },
];

export default function App() {
  const [role, setRole] = useState<UserRole>('admin');
  const [tab, setTab] = useState<NavTab>('dashboard');
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [nodes, setNodes] = useState<TpsNode[]>([]);
  const [reports, setReports] = useState<CitizenReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);

  const [kelurahanFilter, setKelurahanFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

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
  const activeNavMeta = NAV_ITEMS.find((n) => n.id === tab) ?? NAV_ITEMS[0];

  const kelurahanOptions = useMemo(() => {
    const unique = Array.from(new Set(nodes.map((n) => n.kelurahan))).sort();
    return unique;
  }, [nodes]);

  return (
    <div className="min-h-screen p-2 sm:p-3.5 lg:p-5">
      <div className="mx-auto flex min-h-[calc(100vh-2.5rem)] max-w-[1600px] flex-col gap-3 lg:flex-row lg:gap-5">
        {/* Sidebar navigasi (Vision UI glass) */}
        <aside className="vui-sidebar flex shrink-0 items-center gap-3 px-3 py-3 lg:sticky lg:top-5 lg:h-[calc(100vh-2.5rem)] lg:w-[264px] lg:flex-col lg:items-stretch lg:gap-0 lg:px-4 lg:py-7">
          {/* Emblem brand */}
          <button
            type="button"
            onClick={() => {
              if (ROLE_META[role].allowed.includes('dashboard')) setTab('dashboard');
            }}
            className="flex shrink-0 items-center justify-center rounded-2xl transition-transform duration-200 hover:scale-105 lg:mx-auto lg:mb-5"
            title="Smart-TPS DLH Kota Malang"
            aria-label="Beranda Smart-TPS"
          >
            <Logo size={46} />
          </button>

          {/* Navigation Icons */}
          <nav
            aria-label="Navigasi utama"
            className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto lg:flex-none lg:flex-col lg:items-stretch lg:gap-1 lg:overflow-visible lg:border-t lg:border-white/10 lg:pt-5"
          >
            {allowedNav.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  title={item.label}
                  aria-label={item.label}
                  aria-current={active ? 'page' : undefined}
                  className={`group relative flex shrink-0 items-center gap-3 rounded-[15px] px-2.5 py-2 text-left text-sm font-medium text-white transition-colors duration-200 lg:px-3 lg:py-2.5 ${
                    active ? 'bg-vui-chip shadow-[0_3.5px_5.5px_rgba(0,0,0,0.02)]' : 'hover:bg-white/5'
                  }`}
                >
                  <Uicon
                    name={item.icon}
                    variant={active ? 'sr' : 'rr'}
                    className={`h-[30px] w-[30px] rounded-[12px] text-[14px] ${
                      active ? 'bg-vui-blue text-white' : 'bg-vui-chip text-vui-blue'
                    }`}
                  />
                  <span className="whitespace-nowrap max-sm:sr-only">{item.label}</span>
                  {/* Tooltip lama (rail ikon) tidak dipakai karena label sudah terlihat */}
                  <span className="hidden">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Bottom Utility Icons */}
          <div className="hidden items-center justify-center gap-2.5 lg:mt-auto lg:flex">
            <button
              type="button"
              onClick={() => setSimOpen(true)}
              title="Simulasi Sensor IoT"
              aria-label="Buka Simulasi Sensor IoT"
              className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-vui-chip text-vui-blue transition-colors hover:bg-white/10 hover:text-vui-cyan"
            >
              <Uicon name="microchip" className="text-[16px]" />
            </button>
            <button
              type="button"
              onClick={loadAll}
              title="Segarkan Data"
              aria-label="Segarkan Data"
              className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-vui-chip text-vui-blue transition-colors hover:bg-white/10 hover:text-vui-cyan"
            >
              <Uicon name="refresh" className="text-[15px]" />
            </button>
          </div>
        </aside>

        {/* Main Workspace Area */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Header atas: judul halaman, filter wilayah, peran, pencarian, aksi */}
          <header className="flex flex-wrap items-center justify-between gap-3 px-1 pt-2 pb-1 lg:px-0">
            <div className="flex flex-wrap items-center gap-3">
              <Logo size={34} withWordmark className="border-r border-white/10 pr-4 max-md:hidden lg:hidden" />
              <h1 className="text-lg font-bold text-white sm:text-xl">
                {activeNavMeta.title}
              </h1>

              {/* Area / Kelurahan Pill Selector */}
              {tab === 'dashboard' ? (
                <div className="relative inline-flex items-center">
                  <label htmlFor="kelurahan-header-filter" className="sr-only">
                    Filter wilayah kelurahan
                  </label>
                  <select
                    id="kelurahan-header-filter"
                    value={kelurahanFilter}
                    onChange={(e) => setKelurahanFilter(e.target.value)}
                    className="appearance-none border py-2 pr-8 pl-4 text-xs font-semibold text-white transition-colors hover:bg-white/10"
                  >
                    <option value="ALL">Kec. Kedungkandang (20 TPS)</option>
                    {kelurahanOptions.map((kel) => (
                      <option key={kel} value={kel}>
                        Kel. {kel}
                      </option>
                    ))}
                  </select>
                  <Uicon
                    name="angle-down"
                    className="pointer-events-none absolute right-3 text-[11px] text-vui-cyan"
                  />
                </div>
              ) : (
                <span className="rounded-[12px] border border-vui-blue/30 bg-vui-blue/15 px-3.5 py-1.5 text-xs font-semibold text-vui-cyan">
                  DLH Kota Malang · Pilot Kedungkandang
                </span>
              )}
            </div>

            {/* Right Header Controls */}
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Role Filter Switcher Pill */}
              <div
                className="inline-flex items-center gap-1 rounded-[15px] border border-white/15 bg-vui-navy-deep/60 p-1"
                role="group"
                aria-label="Pilih peran pengguna"
              >
                <span className="hidden pl-2.5 text-vui-gray sm:inline-flex" title="Peran Akses">
                  <Uicon name="filters" className="text-xs" />
                </span>
                {(['admin', 'petugas', 'warga'] as UserRole[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => handleRoleSwitch(r)}
                    className={`rounded-[11px] px-3 py-1.5 text-xs font-medium transition-colors duration-200 ${
                      role === r
                        ? 'bg-vui-blue text-white shadow-[0_4px_12px_rgba(0,117,255,0.4)]'
                        : 'text-vui-gray hover:text-white'
                    }`}
                  >
                    {ROLE_META[r].label}
                  </button>
                ))}
              </div>

              {/* Pill Search Bar */}
              <div className="relative hidden sm:block">
                <label htmlFor="global-tps-search" className="sr-only">
                  Cari TPS atau kelurahan
                </label>
                <Uicon
                  name="search"
                  className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-xs text-vui-gray"
                />
                <input
                  id="global-tps-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    if (tab !== 'dashboard' && ROLE_META[role].allowed.includes('dashboard')) {
                      setTab('dashboard');
                    }
                  }}
                  placeholder="Cari TPS, kode, kelurahan..."
                  className="w-48 border py-2 pr-4 pl-9 text-xs font-medium text-white placeholder:text-vui-gray-dark transition-colors xl:w-60"
                />
              </div>

              {/* Sensor Simulator Circular Action */}
              <button
                type="button"
                onClick={() => setSimOpen(true)}
                title="Simulasi Sensor Lapangan"
                aria-label="Buka panel simulasi sensor"
                className="flex h-10 w-10 items-center justify-center rounded-[15px] bg-vui-blue text-white shadow-[0_4px_14px_rgba(0,117,255,0.4)] transition-colors hover:bg-vui-blue-dark"
              >
                <Uicon name="microchip" className="text-[15px]" />
              </button>

              {/* Settings Shortcut */}
              {ROLE_META[role].allowed.includes('konfigurasi') ? (
                <button
                  type="button"
                  onClick={() => setTab('konfigurasi')}
                  title="Pengaturan Sensor & Log"
                  aria-label="Buka pengaturan sensor"
                  className={`flex h-10 w-10 items-center justify-center rounded-[15px] border transition-colors ${
                    tab === 'konfigurasi'
                      ? 'border-vui-blue/40 bg-vui-blue/15 text-vui-cyan'
                      : 'border-white/15 bg-white/5 text-vui-cyan hover:bg-white/10'
                  }`}
                >
                  <Uicon name="settings" className="text-[15px]" />
                </button>
              ) : null}

              {/* Notification Bell (Telegram Bot Logs) */}
              <button
                type="button"
                onClick={() => setTgOpen(true)}
                title="Notifikasi Telegram Petugas DLH"
                aria-label="Buka notifikasi Telegram"
                className="relative flex h-10 w-10 items-center justify-center rounded-[15px] border border-white/15 bg-white/5 text-vui-cyan transition-colors hover:bg-white/10"
              >
                <Uicon name="bell" className="text-[15px]" />
                {overview && overview.summary.active_alarm_count > 0 ? (
                  <span className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-vui-red px-1 text-[10px] font-bold text-white shadow-xs tabular-nums">
                    {overview.summary.active_alarm_count}
                  </span>
                ) : null}
              </button>

              {/* Active Role Avatar */}
              <div
                title={`Masuk sebagai ${ROLE_META[role].label}`}
                className="flex h-10 w-10 items-center justify-center rounded-[15px] bg-gradient-to-br from-vui-blue to-vui-cyan text-[11px] font-extrabold tracking-wider text-white shadow-[0_4px_12px_rgba(0,117,255,0.35)] select-none"
              >
                {ROLE_META[role].badge}
              </div>
            </div>
          </header>

          {/* Main Content Body */}
          <main className="w-full flex-1 py-3 lg:py-4">
            {apiError ? (
              <div className="mb-4 flex items-center gap-3 rounded-[20px] border border-vui-red/40 bg-vui-red/10 px-4 py-3 text-xs text-[#FF8E8E]">
                <Uicon name="triangle-warning" className="text-base text-[#FF6B6B]" />
                <div>
                  <strong>Koneksi server terputus:</strong> {apiError}
                </div>
              </div>
            ) : null}

            {loading ? (
              <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
                <div className="space-y-4 xl:col-span-7">
                  <div className="vui-card h-12 animate-pulse" />
                  <div className="grid grid-cols-2 gap-4">
                    <div className="vui-card h-44 animate-pulse" />
                    <div className="vui-card h-44 animate-pulse" />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="vui-card h-60 animate-pulse" />
                    <div className="vui-card h-60 animate-pulse" />
                  </div>
                </div>
                <div className="vui-card h-[540px] animate-pulse xl:col-span-5" />
              </div>
            ) : tab === 'dashboard' ? (
              <DashboardView
                overview={overview}
                nodes={nodes}
                reports={reports}
                kelurahanFilter={kelurahanFilter}
                searchQuery={searchQuery}
                onClearFilters={() => {
                  setKelurahanFilter('ALL');
                  setSearchQuery('');
                }}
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
