import type { PlayerCount } from '@cascadia/core';

/** Player counts the home page offers. */
export const PLAYER_COUNTS: readonly PlayerCount[] = [2, 3, 4];
export const DEFAULT_PLAYER_COUNT: PlayerCount = 2;
const LAST_COUNT_KEY = 'cascadia:lastPlayerCount';

/** `?players=N` from a new game's address → a valid count (anything else means the default). */
export function parsePlayerCount(raw: string | null): PlayerCount {
  const n = Number(raw);
  return (PLAYER_COUNTS as readonly number[]).includes(n) ? (n as PlayerCount) : DEFAULT_PLAYER_COUNT;
}

/** The count chosen last time, to pre-select on the home page. */
export function lastPlayerCount(): PlayerCount {
  try {
    return parsePlayerCount(localStorage.getItem(LAST_COUNT_KEY));
  } catch {
    return DEFAULT_PLAYER_COUNT;
  }
}

export function saveLastPlayerCount(count: PlayerCount) {
  try {
    localStorage.setItem(LAST_COUNT_KEY, String(count));
  } catch {
    // storage unavailable: the home page just starts at the default next time
  }
}
