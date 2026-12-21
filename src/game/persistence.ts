import { GameState } from './types';

const SAVE_KEY = 'biashara_kenya_save_v1';
const BEST_KEY = 'biashara_kenya_best_nw_v1';
const MUTE_KEY = 'biashara_kenya_muted_v1';

export function saveGame(state: GameState): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSavedGame(): GameState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GameState;
    if (!parsed || !Array.isArray(parsed.players) || !parsed.properties) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearSavedGame(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // Ignore
  }
}

export function loadBestNetWorth(): number {
  try {
    const raw = localStorage.getItem(BEST_KEY);
    return raw ? Number(raw) || 0 : 0;
  } catch {
    return 0;
  }
}

export function saveBestNetWorth(amount: number): void {
  try {
    const prev = loadBestNetWorth();
    if (amount > prev) {
      localStorage.setItem(BEST_KEY, String(Math.round(amount)));
    }
  } catch {
    // Ignore
  }
}

export function loadMutedPref(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveMutedPref(val: boolean): void {
  try {
    localStorage.setItem(MUTE_KEY, val ? '1' : '0');
  } catch {
    // Ignore
  }
}
