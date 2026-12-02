import type { TpsNode } from '../types';

export const STATUS_META: Record<
  TpsNode['status'],
  { label: string; color: string; bg: string; border: string; hex: string }
> = {
  critical: {
    label: 'Penuh (≥80%)',
    color: 'text-[#B91C1C]',
    bg: 'bg-[#FEE2E2]',
    border: 'border-[#FCA5A5]',
    hex: '#DC2626',
  },
  warning: {
    label: 'Waspada (60–79%)',
    color: 'text-[#B45309]',
    bg: 'bg-[#FEF3C7]',
    border: 'border-[#FCD34D]',
    hex: '#D97706',
  },
  safe: {
    label: 'Aman (<60%)',
    color: 'text-[#15803D]',
    bg: 'bg-[#ECFDF3]',
    border: 'border-[#86EFAC]',
    hex: '#16A34A',
  },
  offline: {
    label: 'Offline (>3 jam)',
    color: 'text-[#475569]',
    bg: 'bg-[#F1F5F9]',
    border: 'border-[#CBD5E1]',
    hex: '#64748B',
  },
  anomaly: {
    label: 'Anomali Sensor',
    color: 'text-[#7E22CE]',
    bg: 'bg-[#F3E8FF]',
    border: 'border-[#D8B4FE]',
    hex: '#9333EA',
  },
};

export const TRUCK_COLORS = ['#0F5C4A', '#1D4ED8', '#C2410C', '#7E22CE', '#0369A1', '#BE123C'];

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
