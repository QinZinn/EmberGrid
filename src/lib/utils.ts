import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function formatTempC(c: number): string {
  const rounded = Math.round(c * 10) / 10;
  const sign = rounded < 0 ? '−' : '';
  return `${sign}${Math.abs(rounded).toFixed(rounded % 1 === 0 ? 0 : 1)}°C`;
}

export function formatPercent(value: number): string {
  if (!Number.isFinite(value)) return '0%';
  return `${Math.round(value * 10) / 10}%`;
}

export function formatHourLabel(hour: number): string {
  const clamped = Math.max(0, Math.min(24, Math.round(hour)));
  return clamped === 0 ? 'NOW' : `+${clamped}H`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
