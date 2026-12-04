import type { TpsNode } from '../types';

export const STATUS_META: Record<
  TpsNode['status'],
  { label: string; color: string; bg: string; border: string; hex: string }
> = {
  critical: {
    label: 'Penuh (≥80%)',
    color: 'text-[#FF6B6B]',
    bg: 'bg-[#E31A1A]/15',
    border: 'border-[#E31A1A]/40',
    hex: '#F5365C',
  },
  warning: {
    label: 'Waspada (60–79%)',
    color: 'text-[#F6AD55]',
    bg: 'bg-[#F6AD55]/15',
    border: 'border-[#F6AD55]/40',
    hex: '#F6AD55',
  },
  safe: {
    label: 'Aman (<60%)',
    color: 'text-[#01B574]',
    bg: 'bg-[#01B574]/20',
    border: 'border-[#01B574]/50',
    hex: '#01B574',
  },
  offline: {
    label: 'Offline (>3 jam)',
    color: 'text-[#A0AEC0]',
    bg: 'bg-white/10',
    border: 'border-white/20',
    hex: '#718096',
  },
  anomaly: {
    label: 'Anomali Sensor',
    color: 'text-[#B794F4]',
    bg: 'bg-[#9F7AEA]/15',
    border: 'border-[#9F7AEA]/40',
    hex: '#9F7AEA',
  },
};

export const TRUCK_COLORS = ['#2CD9FF', '#0075FF', '#F6AD55', '#9F7AEA', '#01B574', '#F5365C'];

export function formatTimeWib(iso: string | null | undefined): string {
  if (!iso) return 'Belum ada data';
  try {
    const d = new Date(iso);
    return d.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }) + ' WIB';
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
