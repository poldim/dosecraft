import { MEDICATIONS } from '../lib/clinical-data.js';
import type { MedicationId } from '../lib/types.js';

interface DoseBadgeProps {
  medication: MedicationId;
  dosageMg: number;
  doseColors: Record<string, Record<string, string>>;
  size?: 'sm' | 'md' | 'lg';
}

export const VIBRANT_DOSE_PALETTE = [
  '#06B6D4',
  '#8B5CF6',
  '#10B981',
  '#3B82F6',
  '#EC4899',
  '#F59E0B',
  '#F97316',
  '#D946EF',
  '#14B8A6',
  '#EF4444'
];

const LEGACY_GRAYSCALE = new Set(['#52525b', '#a1a1aa']);

export function getDoseColor(
  medication: MedicationId,
  dosageMg: number,
  doseColors: Record<string, Record<string, string>>
): string {
  const key = String(dosageMg);
  const stored = doseColors?.[medication]?.[key];
  if (stored && !LEGACY_GRAYSCALE.has(stored.toLowerCase())) {
    return stored;
  }
  const medDefault = MEDICATIONS[medication]?.defaultColors?.[key];
  if (medDefault) {
    return medDefault;
  }
  const idx = Math.abs(Math.round(dosageMg * 10)) % VIBRANT_DOSE_PALETTE.length;
  return VIBRANT_DOSE_PALETTE[idx];
}

export function DoseBadge({ medication, dosageMg, doseColors, size = 'md' }: DoseBadgeProps) {
  const fill = getDoseColor(medication, dosageMg, doseColors);
  const dim = size === 'sm' ? 'w-3.5 h-3.5' : size === 'lg' ? 'w-6 h-6' : 'w-4.5 h-4.5';
  return (
    <span className="dose-ring inline-flex shrink-0 items-center justify-center" title={`${dosageMg} mg`}>
      <span className={`block rounded-full ${dim}`} style={{ backgroundColor: fill }} />
    </span>
  );
}
