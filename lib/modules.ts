/**
 * The paid modules. Prices are set by what each one contributes to Grocery's
 * promise: turn rough recordings into music people want to listen to.
 *   Pastry  finishes the song (mix and master)       -> biggest contribution
 *   Beet    makes the backing track from scratch     -> next
 *   Sprouts Pro upgrades the free vocal recorder     -> smallest of the three
 * Diced is not built yet, so it cannot be bought.
 */
export type ModuleId = 'pastry' | 'beet' | 'sprouts' | 'diced';

export interface ModuleInfo {
  id: ModuleId;
  name: string;
  tagline: string;
  why: string;
  priceCents: number | null; // null = not for sale yet
  status: 'live' | 'soon';
}

export const MODULES: ModuleInfo[] = [
  {
    id: 'pastry', name: 'Pastry', tagline: 'Mix and master',
    why: 'Turns a rough recording into a finished, release-ready master. The biggest step toward music people want to hear.',
    priceCents: 599, status: 'live',
  },
  {
    // Not finished: Beet becomes a full DAW later. Not built into the site and not for sale.
    id: 'beet', name: 'Beet', tagline: 'DAW, coming later',
    why: 'A full DAW for making beats. Coming later.',
    priceCents: null, status: 'soon',
  },
  {
    id: 'sprouts', name: 'Sprouts Pro', tagline: 'Pro vocals',
    why: 'Free Sprouts records one vocal over your beat. Pro adds every style of vocal template, doubles, ad-libs and backups, vocal effects, Levels and more tracks.',
    priceCents: 399, status: 'live',
  },
  {
    id: 'diced', name: 'Diced', tagline: 'Sampler and loops',
    why: 'Chop samples and build loops. Coming soon.',
    priceCents: null, status: 'soon',
  },
];

/** Folders behind the paywall. Sprouts is open to everyone: its free version is gated in the app, and Pro unlocks the rest. */
export const PAID_PATHS: ModuleId[] = ['pastry', 'beet'];  // /beet is not built; kept locked in case it is reached

export const getModule = (id: unknown): ModuleInfo | undefined => MODULES.find((m) => m.id === id);
export const isBuyable = (m: ModuleInfo | undefined): m is ModuleInfo & { priceCents: number } =>
  !!m && m.status === 'live' && m.priceCents !== null;

/** '/pastry/assets/x.js' -> 'pastry'. Anything that is not a paid module returns null. */
export function moduleForPath(pathname: string): ModuleId | null {
  const first = pathname.split('/')[1]?.toLowerCase();
  return (PAID_PATHS as string[]).includes(first) ? (first as ModuleId) : null;
}

/**
 * TESTING SWITCH. While true, every module is open to everyone: Pastry and Beet
 * are not behind the paywall and Sprouts shows all its Pro features. Set it to
 * false to turn the free / paid split back on. Nothing else needs to change.
 */
export const FREE_FOR_TESTING = true;
