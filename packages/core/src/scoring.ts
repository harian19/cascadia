import { ALL_DIRECTIONS, edgeHabitat, hexKey, neighbor, neighbors, opposite, parseHexKey } from './hex.ts';
import { getTileDef } from './tiles.ts';
import { HABITATS, WILDLIFE } from './types.ts';
import type { Direction, GameView, Habitat, HexKey, PlayerBoard, PlayerIndex, ScoreResult, ScoreSheet, Wildlife } from './types.ts';

// ---------- habitat corridors (R9) ----------

/** Size of the largest corridor for each habitat. Tiles join a corridor via matching edges. */
export function largestCorridors(board: PlayerBoard): Record<Habitat, number> {
  const out = Object.fromEntries(HABITATS.map((h) => [h, 0])) as Record<Habitat, number>;
  const showsOn = (key: HexKey, d: Direction): Habitat | null => {
    const t = board.tiles[key];
    return t ? edgeHabitat(getTileDef(t.tileId), t.rotation, d) : null;
  };
  for (const habitat of HABITATS) {
    const seen = new Set<HexKey>();
    for (const [start, placed] of Object.entries(board.tiles)) {
      if (seen.has(start) || !getTileDef(placed.tileId).habitats.includes(habitat)) continue;
      let size = 0;
      const queue = [start];
      seen.add(start);
      while (queue.length) {
        const key = queue.pop()!;
        size++;
        const here = parseHexKey(key);
        for (const d of ALL_DIRECTIONS) {
          if (showsOn(key, d) !== habitat) continue;
          const nk = hexKey(neighbor(here, d));
          if (!seen.has(nk) && showsOn(nk, opposite(d)) === habitat) {
            seen.add(nk);
            queue.push(nk);
          }
        }
      }
      out[habitat] = Math.max(out[habitat], size);
    }
  }
  return out;
}

/**
 * Majority bonus for one habitat (R9.1 / R9.2). Nobody gets a bonus for a corridor of size 0.
 */
export function majorityBonuses(sizes: readonly number[]): number[] {
  const bonus = sizes.map(() => 0);
  const distinct = [...new Set(sizes.filter((n) => n > 0))].sort((a, b) => b - a);
  const first = distinct[0];
  if (first === undefined) return bonus;
  const firstSeats = sizes.flatMap((n, i) => (n === first ? [i] : []));

  if (sizes.length === 2) {
    for (const i of firstSeats) bonus[i] = firstSeats.length === 1 ? 2 : 1;
    return bonus;
  }
  if (firstSeats.length === 1) {
    bonus[firstSeats[0]!] = 3;
    const second = distinct[1];
    if (second !== undefined) sizes.forEach((n, i) => n === second && (bonus[i] = 1));
  } else {
    for (const i of firstSeats) bonus[i] = firstSeats.length === 2 ? 2 : 1;
  }
  return bonus;
}

// ---------- wildlife, scoring cards A (R10–R14) ----------

export type TokenMap = Record<HexKey, Wildlife>;

export function tokenMap(board: PlayerBoard): TokenMap {
  const out: TokenMap = {};
  for (const [k, t] of Object.entries(board.tiles)) if (t.token) out[k] = t.token;
  return out;
}

function keysOf(tokens: TokenMap, w: Wildlife): HexKey[] {
  return Object.keys(tokens).filter((k) => tokens[k] === w);
}

function sameNeighbors(tokens: TokenMap, key: HexKey, w: Wildlife): HexKey[] {
  return neighbors(parseHexKey(key))
    .map(hexKey)
    .filter((k) => tokens[k] === w);
}

/** Connected groups of one species. */
function groups(tokens: TokenMap, w: Wildlife): HexKey[][] {
  const seen = new Set<HexKey>();
  const out: HexKey[][] = [];
  for (const start of keysOf(tokens, w)) {
    if (seen.has(start)) continue;
    const group: HexKey[] = [];
    const queue = [start];
    seen.add(start);
    while (queue.length) {
      const k = queue.pop()!;
      group.push(k);
      for (const n of sameNeighbors(tokens, k, w)) {
        if (!seen.has(n)) {
          seen.add(n);
          queue.push(n);
        }
      }
    }
    out.push(group);
  }
  return out;
}

const BEAR_A = [0, 4, 11, 19, 27];
const ELK_A = [0, 2, 5, 9, 13];
const SALMON_A = [0, 2, 4, 7, 11, 15, 20, 26];
const HAWK_A = [0, 2, 5, 8, 11, 14, 18, 22, 26];
const FOX_A = [0, 1, 2, 3, 4, 5];

/**
 * Points tables for the A cards, for display. Index = count (pairs, line length, run length,
 * lonely hawks, species next to a fox); the last entry also applies to anything larger.
 */
export const CARD_A_POINTS: Readonly<Record<Wildlife, readonly number[]>> = {
  bear: BEAR_A,
  elk: ELK_A,
  salmon: SALMON_A,
  hawk: HAWK_A,
  fox: FOX_A,
};

/** R10 Bear A: groups of exactly 2. More than 4 pairs scores as 4 (open question 3). */
export function scoreBearA(tokens: TokenMap): number {
  const pairs = groups(tokens, 'bear').filter((g) => g.length === 2).length;
  return BEAR_A[Math.min(pairs, 4)]!;
}

/**
 * R11 Elk A: split the elk into straight lines (length 1–4) so the total is as high as possible.
 * Exact search over partitions, memoized on the set of elk already used.
 */
export function scoreElkA(tokens: TokenMap): number {
  const elk = keysOf(tokens, 'elk').sort();
  if (elk.length === 0) return 0;
  // A board has at most 23 tiles, so a 30-bit mask is plenty.
  if (elk.length > 30) throw new Error('Too many elk to score');
  const index = new Map(elk.map((k, i) => [k, i]));
  const full = (1 << elk.length) - 1;
  const memo = new Map<number, number>();
  const AXES: Direction[] = [1, 2, 3]; // E, SE, SW (their opposites give the other half of each line)

  const solve = (used: number): number => {
    if (used === full) return 0;
    const cached = memo.get(used);
    if (cached !== undefined) return cached;
    let i = 0;
    while (used & (1 << i)) i++;
    const start = parseHexKey(elk[i]!);
    let best = 0;
    for (const axis of AXES) {
      const back: number[] = [];
      for (let h = neighbor(start, opposite(axis)); ; h = neighbor(h, opposite(axis))) {
        const j = index.get(hexKey(h));
        if (j === undefined || used & (1 << j)) break;
        back.unshift(j);
      }
      const fwd: number[] = [];
      for (let h = neighbor(start, axis); ; h = neighbor(h, axis)) {
        const j = index.get(hexKey(h));
        if (j === undefined || used & (1 << j)) break;
        fwd.push(j);
      }
      const line = [...back, i, ...fwd];
      const p = back.length;
      for (let len = 1; len <= 4 && len <= line.length; len++) {
        for (let from = Math.max(0, p - len + 1); from <= Math.min(p, line.length - len); from++) {
          let mask = used;
          for (const j of line.slice(from, from + len)) mask |= 1 << j;
          best = Math.max(best, ELK_A[len]! + solve(mask));
        }
      }
    }
    memo.set(used, best);
    return best;
  };
  return solve(0);
}

/**
 * R12 Salmon A: a group scores as a run only if every salmon in it touches at most 2 others.
 * A group that breaks this scores 0 (open question 5).
 */
export function scoreSalmonA(tokens: TokenMap): number {
  let total = 0;
  for (const g of groups(tokens, 'salmon')) {
    if (g.every((k) => sameNeighbors(tokens, k, 'salmon').length <= 2)) {
      total += SALMON_A[Math.min(g.length, 7)]!;
    }
  }
  return total;
}

/** R13 Hawk A: hawks with no adjacent hawk. */
export function scoreHawkA(tokens: TokenMap): number {
  const lonely = keysOf(tokens, 'hawk').filter((k) => sameNeighbors(tokens, k, 'hawk').length === 0).length;
  return HAWK_A[Math.min(lonely, 8)]!;
}

/** R14 Fox A: for each fox, 1 point per distinct species next to it (foxes included). */
export function scoreFoxA(tokens: TokenMap): number {
  let total = 0;
  for (const k of keysOf(tokens, 'fox')) {
    const kinds = new Set<Wildlife>();
    for (const n of neighbors(parseHexKey(k))) {
      const w = tokens[hexKey(n)];
      if (w) kinds.add(w);
    }
    total += kinds.size;
  }
  return total;
}

const WILDLIFE_A: Record<Wildlife, (t: TokenMap) => number> = {
  bear: scoreBearA,
  elk: scoreElkA,
  salmon: scoreSalmonA,
  hawk: scoreHawkA,
  fox: scoreFoxA,
};

// ---------- totals and winner (R15, R16) ----------

export function score(view: GameView): ScoreResult {
  const corridors = view.players.map(largestCorridors);
  const bonuses = Object.fromEntries(
    HABITATS.map((h) => [h, majorityBonuses(corridors.map((c) => c[h]))]),
  ) as Record<Habitat, number[]>;

  const players: ScoreSheet[] = view.players.map((board, seat) => {
    const tokens = tokenMap(board);
    const wildlife = Object.fromEntries(WILDLIFE.map((w) => [w, WILDLIFE_A[w](tokens)])) as Record<Wildlife, number>;
    const habitat = Object.fromEntries(
      HABITATS.map((h) => [h, { largest: corridors[seat]![h], bonus: bonuses[h][seat]! }]),
    ) as ScoreSheet['habitat'];
    const nature = board.natureTokens;
    const total =
      WILDLIFE.reduce((n, w) => n + wildlife[w], 0) +
      HABITATS.reduce((n, h) => n + habitat[h].largest + habitat[h].bonus, 0) +
      nature;
    return { wildlife, habitat, nature, total };
  });

  // R16: most points; tie -> most nature tokens; still tied -> shared place.
  const seats: PlayerIndex[] = players.map((_, i) => i);
  seats.sort((a, b) => players[b]!.total - players[a]!.total || players[b]!.nature - players[a]!.nature || a - b);
  const ranking: PlayerIndex[][] = [];
  for (const seat of seats) {
    const last = ranking[ranking.length - 1];
    const prev = last?.[0];
    if (prev !== undefined && players[prev]!.total === players[seat]!.total && players[prev]!.nature === players[seat]!.nature) {
      last!.push(seat);
    } else {
      ranking.push([seat]);
    }
  }
  return { players, ranking };
}
