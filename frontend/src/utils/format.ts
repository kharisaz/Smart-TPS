import type { TpsNode } from '../types';

export const STATUS_META: Record<
  TpsNode['status'],
  { label: string; shortLabel: string; color: string; bg: string; border: string; hex: string; halo: string; icon: string }
> = {
  critical: {
    label: 'Penuh (≥80%)',
    shortLabel: 'Penuh',
    color: 'text-[#B91C1C]',
    bg: 'bg-[#FEE2E2]',
    border: 'border-[#FCA5A5]',
    hex: '#EF4444',
    halo: 'rgba(239, 68, 68, 0.34)',
    icon: 'triangle-warning',
  },
  warning: {
    label: 'Waspada (60–79%)',
    shortLabel: 'Waspada',
    color: 'text-[#9A5B04]',
    bg: 'bg-[#FEF3C7]',
    border: 'border-[#FCD34D]',
    hex: '#EAB308',
    halo: 'rgba(234, 179, 8, 0.36)',
    icon: 'exclamation',
  },
  safe: {
    label: 'Aman (<60%)',
    shortLabel: 'Aman',
    color: 'text-[#375534]',
    bg: 'bg-[#E3EED4]',
    border: 'border-[#AEC3B0]',
    hex: '#4E8F56',
    halo: 'rgba(78, 143, 86, 0.34)',
    icon: 'check-circle',
  },
  offline: {
    label: 'Offline (>3 jam)',
    shortLabel: 'Terputus',
    color: 'text-[#475569]',
    bg: 'bg-[#F1F5F9]',
    border: 'border-[#CBD5E1]',
    hex: '#64748B',
    halo: 'rgba(100, 116, 139, 0.32)',
    icon: 'wifi-slash',
  },
  anomaly: {
    label: 'Anomali Sensor',
    shortLabel: 'Anomali',
    color: 'text-[#6D28D9]',
    bg: 'bg-[#F3E8FF]',
    border: 'border-[#D8B4FE]',
    hex: '#8B5CF6',
    halo: 'rgba(139, 92, 246, 0.32)',
    icon: 'signal-stream',
  },
};

export const TRUCK_COLORS = ['#375534', '#0F766E', '#C2410C', '#1D4ED8', '#7E22CE', '#BE123C'];

export function formatTimeWib(iso: string | null | undefined): string {
  if (!iso) return 'Belum ada data';
  try {
    const d = new Date(iso);
    return (
      d.toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }) + ' WIB'
    );
  } catch {
    return iso;
  }
}

export function formatShortHour(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'numeric',
      hour: '2-digit',
      hour12: false,
    });
  } catch {
    return iso;
  }
}
