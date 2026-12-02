import { useEffect, useState } from 'react';

/**
 * Warm / cool look for the whole suite. Cool = cyan, violet, magenta.
 * Warm = yellow, orange, red. The choice is saved on this device and shared by
 * every app on the site (same origin), so it carries from Grocery to Sprouts to Pastry.
 */
export type Theme = 'cool' | 'warm';
const KEY = 'vx-theme';

export const getTheme = (): Theme =>
  typeof document !== 'undefined' && document.documentElement.dataset.theme === 'warm' ? 'warm' : 'cool';

export function setTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem(KEY, theme); } catch { /* storage blocked: still switches for this visit */ }
  window.dispatchEvent(new Event('vx-theme'));
}

/** Call once before the app renders so there is no flash of the wrong colors. */
export function initTheme() {
  let theme: Theme = 'cool';
  try { if (localStorage.getItem(KEY) === 'warm') theme = 'warm'; } catch { /* default */ }
  document.documentElement.dataset.theme = theme;
}

export function useTheme(): [Theme, (t: Theme) => void] {
  const [theme, set] = useState<Theme>(getTheme);
  useEffect(() => {
    const on = () => set(getTheme());
    window.addEventListener('vx-theme', on);
    window.addEventListener('storage', on);
    return () => { window.removeEventListener('vx-theme', on); window.removeEventListener('storage', on); };
  }, []);
  return [theme, setTheme];
}

const PALETTES = {
  cool: {
    c1: '#00f0ff', c2: '#8b5cff', c3: '#ff2bd6', hot: '#ffd1f6',
    rgb1: '0,240,255', rgb2: '139,92,255', rgb3: '255,43,214',
    hues: [184, 265, 312], hueBase: 184, hueSpan: 130,
    sky0: '#020204', sky1: '#08030f', sky2: '#1a0526', floor: '#12031c',
  },
  warm: {
    c1: '#ffd23f', c2: '#ff7a1a', c3: '#ff2d3d', hot: '#fff3c4',
    rgb1: '255,210,63', rgb2: '255,122,26', rgb3: '255,45,61',
    hues: [48, 24, 356], hueBase: 52, hueSpan: -56,
    sky0: '#040202', sky1: '#100604', sky2: '#2a0a04', floor: '#1e0804',
  },
} as const;

/** The colors the canvas visuals draw with, for the current theme. */
export const pal = () => PALETTES[getTheme()];
