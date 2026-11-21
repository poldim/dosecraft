import type { ThemeMode } from './types.js';

export interface ThemeAccentSwatch {
  name: string;
  hex: string;
  lightHex: string;
  preset?: boolean;
}

export const THEME_PRESETS: ThemeAccentSwatch[] = [
  { name: 'Solar Coral', hex: '#F97316', lightHex: '#FB7185', preset: true },
  { name: 'Voyager', hex: '#7C74B8', lightHex: '#9D95E6', preset: true },
  { name: 'Emerald Bio', hex: '#10B981', lightHex: '#34D399', preset: true },
  { name: 'Oceanic Cyan', hex: '#06B6D4', lightHex: '#38BDF8', preset: true },
  { name: 'Titanium Mono', hex: '#7F8A96', lightHex: '#CBD5E1', preset: true }
];

export const PALETTE_24_SWATCHES: ThemeAccentSwatch[] = [
  { name: 'Mauve', hex: '#9B6B9E', lightHex: '#C084FC' },
  { name: 'Lavender', hex: '#8B6CE8', lightHex: '#A78BFA' },
  { name: 'Indigo', hex: '#6E74E8', lightHex: '#818CF8' },
  { name: 'Cobalt', hex: '#4B82D6', lightHex: '#60A5FA' },
  { name: 'Periwinkle', hex: '#6072C8', lightHex: '#93C5FD' },
  { name: 'Cerulean', hex: '#4388B5', lightHex: '#38BDF8' },
  { name: 'Oceanic Cyan', hex: '#06B6D4', lightHex: '#38BDF8' },
  { name: 'Emerald Bio', hex: '#10B981', lightHex: '#34D399' },
  { name: 'Sage', hex: '#4F9459', lightHex: '#6EE7B7' },
  { name: 'Olive', hex: '#7A943B', lightHex: '#A3E635' },
  { name: 'Amber', hex: '#B87344', lightHex: '#FBBF24' },
  { name: 'Solar Coral', hex: '#F97316', lightHex: '#FB7185' },
  { name: 'Terracotta', hex: '#C95B4B', lightHex: '#FCA5A5' },
  { name: 'Rosewood', hex: '#BC6370', lightHex: '#F472B6' },
  { name: 'Berry', hex: '#C25D83', lightHex: '#F472B6' },
  { name: 'Plum', hex: '#A8628E', lightHex: '#E879F9' },
  { name: 'Orchid', hex: '#B550B5', lightHex: '#E879F9' },
  { name: 'Dusty Rose', hex: '#A67683', lightHex: '#F9A8D4' },
  { name: 'Moss', hex: '#7E917A', lightHex: '#A7F3D0' },
  { name: 'Violet', hex: '#846FA8', lightHex: '#C4B5FD' },
  { name: 'Steel', hex: '#7D93A8', lightHex: '#BAE6FD' },
  { name: 'Titanium Mono', hex: '#7F8A96', lightHex: '#CBD5E1' },
  { name: 'Voyager', hex: '#7C74B8', lightHex: '#9D95E6' },
  { name: 'Graphite', hex: '#64748B', lightHex: '#94A3B8' }
];

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(249, 115, 22, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function applyThemeToDocument(
  mode: ThemeMode,
  accentColor: string,
  accentLightColor: string
): void {
  const root = document.documentElement;
  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;

  const isLight = mode === 'light' || (mode === 'system' && !prefersDark);
  root.classList.toggle('light', isLight);
  root.classList.toggle('dark', !isLight);

  root.style.setProperty('--dc-accent', accentColor);
  root.style.setProperty('--dc-accent-light', accentLightColor);
  root.style.setProperty('--dc-accent-soft', hexToRgba(accentColor, 0.18));

  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) {
    themeMeta.setAttribute('content', isLight ? '#F3F4F8' : '#0B0B10');
  }
}
