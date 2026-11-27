import { randInt } from './rng.ts';
import { SLOTS, WILDLIFE } from './types.ts';
import type { GameEvent, GameState, Market, SlotIndex, Wildlife } from './types.ts';

// Market operations (R5, R6b). These mutate the given state; callers pass a fresh clone.

export function bagTotal(bag: Record<Wildlife, number>): number {
  return WILDLIFE.reduce((n, w) => n + bag[w], 0);
}

/** Draws one random token from the bag (R5.1). */
export function drawToken(state: GameState): Wildlife {
  const total = bagTotal(state.bag);
  if (total === 0) throw new Error('Token bag is empty');
  let pick = randInt(state.rng, total);
  for (const w of WILDLIFE) {
    if (pick < state.bag[w]) {
      state.bag[w]--;
      return w;
    }
    pick -= state.bag[w];
  }
  throw new Error('unreachable');
}

/** The species shown on exactly 3 of the 4 tokens, if any (R5.3). */
export function overpopulatedWildlife(market: Market): Wildlife | null {
  for (const w of WILDLIFE) {
    if (market.filter((s) => s.token === w).length === 3) return w;
  }
  return null;
}

/**
 * Wipe procedure (R5): set the tokens aside, draw replacements one at a time in slot order,
 * then return the set-aside tokens to the bag. So a wipe can't redraw the tokens it removed.
 */
export function wipeSlots(
  state: GameState,
  slots: readonly SlotIndex[],
  reason: 'four' | 'three' | 'nature',
  events: GameEvent[],
): void {
  const ordered = [...slots].sort((a, b) => a - b);
  const setAside: Wildlife[] = [];
  for (const s of ordered) {
    const t = state.market[s].token;
    if (t) setAside.push(t);
    state.market[s].token = null;
  }
  for (const s of ordered) state.market[s].token = drawToken(state);
  for (const t of setAside) state.bag[t]++;
  events.push({ type: 'tokensWiped', slots: ordered, reason });
}

/**
 * R5.2: while all 4 tokens match, wipe all 4. Stops if the bag holds no other species,
 * because then no wipe could change the result (open question 10).
 */
export function resolveFourOfAKind(state: GameState, events: GameEvent[]): void {
  for (let guard = 0; guard < 1000; guard++) {
    const first = state.market[0].token;
    if (!first || !state.market.every((s) => s.token === first)) return;
    const others = WILDLIFE.some((w) => w !== first && state.bag[w] > 0);
    if (!others) return;
    wipeSlots(state, SLOTS, 'four', events);
  }
}
