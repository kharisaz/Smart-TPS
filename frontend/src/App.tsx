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
      <div className="mx-auto flex min-h-[calc(100vh-2.5rem)] max-w-[1600px] flex-col overflow-hidden rounded-[28px] border border-white/80 bg-white shadow-[0_24px_70px_rgba(15,42,29,0.12)] lg:flex-row lg:rounded-[34px]">
        {/* Left Slim Icon-Rail Sidebar (Reference Bento Style) */}
        <aside className="flex shrink-0 items-center justify-between border-b border-[#ECF1EA] bg-white px-4 py-3 lg:w-[82px] lg:flex-col lg:border-r lg:border-b-0 lg:px-0 lg:py-6">
          {/* Botanical Leaf Brand Emblem */}
          <button
            type="button"
            onClick={() => {
              if (ROLE_META[role].allowed.includes('dashboard')) setTab('dashboard');
            }}
            className="flex items-center justify-center rounded-2xl transition-transform duration-200 hover:scale-105"
            title="Smart-TPS DLH Kota Malang"
            aria-label="Beranda Smart-TPS"
          >
            <Logo size={46} />
          </button>

          {/* Navigation Icons */}
          <nav
            aria-label="Navigasi utama"
            className="flex items-center gap-1.5 overflow-x-auto px-2 py-1 lg:my-auto lg:flex-col lg:gap-3 lg:overflow-visible lg:px-0"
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
                  className={`group relative flex h-11 items-center gap-2 rounded-full px-3.5 text-xs font-semibold transition-all duration-200 lg:w-11 lg:justify-center lg:px-0 ${
                    active
                      ? 'bg-[#0F2A1D] text-white shadow-[0_8px_20px_rgba(15,42,29,0.25)]'
                      : 'text-[#6B9071] hover:bg-[#F5F7F4] hover:text-[#0F2A1D]'
                  }`}
                >
                  <Uicon
                    name={item.icon}
                    variant={active ? 'sr' : 'rr'}
                    className="text-[17px]"
                  />
                  <span className="whitespace-nowrap lg:hidden">{item.label}</span>
                  {/* Desktop Hover Tooltip */}
                  <span className="pointer-events-none invisible absolute left-[calc(100%+12px)] z-50 hidden whitespace-nowrap rounded-xl bg-[#0F2A1D] px-3 py-1.5 text-xs font-medium text-[#E3EED4] opacity-0 shadow-lg transition-all duration-150 group-hover:visible group-hover:opacity-100 lg:block">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Bottom Utility Icons */}
          <div className="hidden flex-col items-center gap-2.5 lg:flex">
            <button
              type="button"
              onClick={() => setSimOpen(true)}
              title="Simulasi Sensor IoT"
              aria-label="Buka Simulasi Sensor IoT"
              className="flex h-10 w-10 items-center justify-center rounded-full text-[#6B9071] transition-colors hover:bg-[#F5F7F4] hover:text-[#0F2A1D]"
            >
              <Uicon name="microchip" className="text-[17px]" />
            </button>
            <button
              type="button"
              onClick={loadAll}
              title="Segarkan Data"
              aria-label="Segarkan Data"
              className="flex h-10 w-10 items-center justify-center rounded-full text-[#6B9071] transition-colors hover:bg-[#F5F7F4] hover:text-[#0F2A1D]"
            >
              <Uicon name="refresh" className="text-[16px]" />
            </button>
          </div>
        </aside>

        {/* Main Workspace Area */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Header Bar (Matches "My Farm  [North Fields v] ... [Search] [Gear] [Bell] [Avatar]") */}
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F0F4EE] px-5 py-4 lg:px-7">
            <div className="flex flex-wrap items-center gap-3">
              <Logo size={34} withWordmark className="hidden border-r border-[#E5ECE4] pr-4 md:inline-flex" />
              <h1 className="text-xl font-extrabold tracking-tight text-[#0F2A1D] sm:text-[23px]">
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
                    className="appearance-none rounded-full bg-[#F5F7F4] py-2 pr-8 pl-4 text-xs font-semibold text-[#0F2A1D] transition-colors hover:bg-[#E3EED4]/75"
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
                    className="pointer-events-none absolute right-3 text-[11px] text-[#375534]"
                  />
                </div>
              ) : (
                <span className="rounded-full bg-[#E3EED4]/70 px-3.5 py-1.5 text-xs font-semibold text-[#375534]">
                  DLH Kota Malang · Pilot Kedungkandang
                </span>
              )}
            </div>

            {/* Right Header Controls */}
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Role Filter Switcher Pill */}
              <div
                className="inline-flex items-center gap-1 rounded-full bg-[#F5F7F4] p-1"
                role="group"
                aria-label="Pilih peran pengguna"
              >
                <span className="hidden pl-2.5 text-[#6B9071] sm:inline-flex" title="Peran Akses">
                  <Uicon name="filters" className="text-xs" />
                </span>
                {(['admin', 'petugas', 'warga'] as UserRole[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => handleRoleSwitch(r)}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-all duration-200 ${
                      role === r
                        ? 'bg-[#0F2A1D] text-white shadow-xs'
                        : 'text-[#526658] hover:text-[#0F2A1D]'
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
                  className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-xs text-[#6B9071]"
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
                  className="w-48 rounded-full bg-[#F5F7F4] py-2 pr-4 pl-9 text-xs font-medium text-[#0F2A1D] placeholder:text-[#6B9071] transition-colors focus:bg-white xl:w-60"
                />
              </div>

              {/* Sensor Simulator Circular Action */}
              <button
                type="button"
                onClick={() => setSimOpen(true)}
                title="Simulasi Sensor Lapangan"
                aria-label="Buka panel simulasi sensor"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F5F7F4] text-[#0F2A1D] transition-colors hover:bg-[#E3EED4]"
              >
                <Uicon name="microchip" className="text-[15px] text-[#375534]" />
              </button>

              {/* Settings Shortcut */}
              {ROLE_META[role].allowed.includes('konfigurasi') ? (
                <button
                  type="button"
                  onClick={() => setTab('konfigurasi')}
                  title="Pengaturan Sensor & Log"
                  aria-label="Buka pengaturan sensor"
                  className={`flex h-10 w-10 items-center justify-center rounded-full transition-colors ${
                    tab === 'konfigurasi'
                      ? 'bg-[#E3EED4] text-[#0F2A1D]'
                      : 'bg-[#F5F7F4] text-[#0F2A1D] hover:bg-[#E3EED4]'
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
                className="relative flex h-10 w-10 items-center justify-center rounded-full bg-[#F5F7F4] text-[#0F2A1D] transition-colors hover:bg-[#E3EED4]"
              >
                <Uicon name="bell" className="text-[15px]" />
                {overview && overview.summary.active_alarm_count > 0 ? (
                  <span className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#DC2626] px-1 text-[10px] font-bold text-white shadow-xs tabular-nums">
                    {overview.summary.active_alarm_count}
                  </span>
                ) : null}
              </button>

              {/* Active Role Avatar */}
              <div
                title={`Masuk sebagai ${ROLE_META[role].label}`}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-[#375534] to-[#0F2A1D] text-[11px] font-extrabold tracking-wider text-[#E3EED4] shadow-xs select-none"
              >
                {ROLE_META[role].badge}
              </div>
            </div>
          </header>

          {/* Main Content Body */}
          <main className="flex-1 px-4 py-4 sm:px-6 lg:px-7 lg:py-5">
            {apiError ? (
              <div className="mb-4 flex items-center gap-3 rounded-2xl border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-xs text-[#991B1B]">
                <Uicon name="triangle-warning" className="text-base text-[#DC2626]" />
                <div>
                  <strong>Koneksi server terputus:</strong> {apiError}
                </div>
              </div>
            ) : null}

            {loading ? (
              <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
                <div className="space-y-4 xl:col-span-7">
                  <div className="h-12 animate-pulse rounded-full bg-[#F5F7F4]" />
                  <div className="grid grid-cols-2 gap-4">
                    <div className="h-44 animate-pulse rounded-[24px] bg-[#F5F7F4]" />
                    <div className="h-44 animate-pulse rounded-[24px] bg-[#F5F7F4]" />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="h-60 animate-pulse rounded-[24px] bg-[#E3EED4]/60" />
                    <div className="h-60 animate-pulse rounded-[24px] bg-[#F5F7F4]" />
                  </div>
                </div>
                <div className="h-[540px] animate-pulse rounded-[28px] bg-[#E3EED4]/50 xl:col-span-5" />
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
