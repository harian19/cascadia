import { useCallback, useMemo, useSyncExternalStore } from 'react';

/**
 * Player display names. They aren't part of the game rules (online they'll come from each
 * player's profile), so they're kept beside the game in localStorage, per game seed. Every tab
 * of a game sees a rename through the browser's `storage` event.
 */

export const MAX_NAME_LENGTH = 20;
export const LAST_NAMES_KEY = 'cascadia:lastNames';
const gameKey = (seed: string) => `cascadia:names:${seed}`;

export const defaultName = (seat: number) => `Player ${seat + 1}`;

/** Collapses whitespace and caps the length. An empty result means "use the default". */
export function cleanName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH).trim();
}

/** Saved value (anything) → one display name per seat, falling back to "Player N". */
export function resolveNames(saved: unknown, count: number): string[] {
  const list = Array.isArray(saved) ? saved : [];
  return Array.from({ length: count }, (_, i) => {
    const raw = list[i];
    const name = typeof raw === 'string' ? cleanName(raw) : '';
    return name || defaultName(i);
  });
}

/** Saved value → the names as typed (blank where none), for filling in form fields. */
export function savedNameList(saved: unknown, count: number): string[] {
  const list = Array.isArray(saved) ? saved : [];
  return Array.from({ length: count }, (_, i) => (typeof list[i] === 'string' ? cleanName(list[i]) : ''));
}

/** Returns a copy of `saved` with one seat renamed (blank clears it back to the default). */
export function withName(saved: unknown, count: number, seat: number, name: string): string[] {
  const next = savedNameList(saved, Math.max(count, seat + 1));
  next[seat] = cleanName(name);
  return next;
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function parse(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

// The storage event only reaches *other* tabs, so this tab's own writes notify these directly.
const sameTab = new Set<() => void>();

function write(key: string, names: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(names.map(cleanName)));
  } catch {
    // storage unavailable: names fall back to the defaults
  }
  for (const listener of sameTab) listener();
}

function subscribe(listener: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key.startsWith('cascadia:names:') || e.key === LAST_NAMES_KEY) listener();
  };
  sameTab.add(listener);
  window.addEventListener('storage', onStorage);
  return () => {
    sameTab.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

/** Names last typed on the home page, to pre-fill the next game. */
export function lastUsedNames(count: number): string[] {
  return savedNameList(parse(read(LAST_NAMES_KEY)), count);
}

/** Saves the names chosen when starting a game, for that game and as the next game's defaults. */
export function saveStartingNames(seed: string, names: string[]) {
  write(gameKey(seed), names);
  write(LAST_NAMES_KEY, names);
}

/** Remembers names as the next game's defaults (online rooms keep their names on the server). */
export function saveLastUsedNames(names: string[]) {
  write(LAST_NAMES_KEY, names);
}

/** This game's display names, kept in sync across tabs, and a way to rename a seat. */
export function useGameNames(seed: string, count: number) {
  const key = gameKey(seed);
  // The raw string is a stable snapshot: it only changes when the saved names do.
  const raw = useSyncExternalStore(subscribe, () => read(key));
  const names = useMemo(() => resolveNames(parse(raw), count), [raw, count]);
  const typed = useMemo(() => savedNameList(parse(raw), count), [raw, count]);
  const rename = useCallback(
    (seat: number, name: string) => write(key, withName(parse(read(key)), count, seat, name)),
    [key, count],
  );
  return { names, typed, rename };
}
