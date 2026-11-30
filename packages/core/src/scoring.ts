import { ALL_DIRECTIONS, edgeHabitat, hexKey, neighbor, neighbors, opposite, parseHexKey } from './hex.ts';
import { getTileDef } from './tiles.ts';
import { HABITATS, WILDLIFE } from './types.ts';
import type { Direction, GameView, Habitat, HexKey, PlayerBoard, PlayerIndex, ScoreResult, ScoreSheet, Wildlife } from './types.ts';

// ---------- habitat corridors (R9) ----------

/**
 * Every corridor of every habitat, as lists of tiles. Tiles join a corridor via matching edges;
 * a dual tile can be in one corridor of each of its habitats.
 */
export function habitatCorridors(board: PlayerBoard): Record<Habitat, HexKey[][]> {
  const out = Object.fromEntries(HABITATS.map((h) => [h, []])) as unknown as Record<Habitat, HexKey[][]>;
  const showsOn = (key: HexKey, d: Direction): Habitat | null => {
    const t = board.tiles[key];
    return t ? edgeHabitat(getTileDef(t.tileId), t.rotation, d) : null;
  };
  for (const habitat of HABITATS) {
    const seen = new Set<HexKey>();
    for (const [start, placed] of Object.entries(board.tiles)) {
      if (seen.has(start) || !getTileDef(placed.tileId).habitats.includes(habitat)) continue;
      const corridor: HexKey[] = [];
      const queue = [start];
      seen.add(start);
      while (queue.length) {
        const key = queue.pop()!;
        corridor.push(key);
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
      out[habitat].push(corridor);
    }
  }
  return out;
}

/** Size of the largest corridor for each habitat (R9). */
export function largestCorridors(board: PlayerBoard): Record<Habitat, number> {
  const all = habitatCorridors(board);
  return Object.fromEntries(HABITATS.map((h) => [h, Math.max(0, ...all[h].map((c) => c.length))])) as Record<Habitat, number>;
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

// Each card's breakdown says which tokens it counted together, for showing the score on the board.

export interface BearBreakdown {
  /** Every group of bears; only groups of exactly 2 are pairs. */
  groups: HexKey[][];
  pairs: number;
  points: number;
}

/** R10 Bear A: groups of exactly 2. More than 4 pairs scores as 4 (open question 3). */
export function bearA(tokens: TokenMap): BearBreakdown {
  const all = groups(tokens, 'bear');
  const pairs = all.filter((g) => g.length === 2).length;
  return { groups: all, pairs, points: BEAR_A[Math.min(pairs, 4)]! };
}
export const scoreBearA = (tokens: TokenMap) => bearA(tokens).points;

export interface ElkBreakdown {
  /** The straight lines (1–4 elk) of the best split, each elk in exactly one. */
  lines: HexKey[][];
  points: number;
}

/**
 * R11 Elk A: split the elk into straight lines (length 1–4) so the total is as high as possible.
 * Exact search over partitions, memoized on the set of elk already used.
 */
export function elkA(tokens: TokenMap): ElkBreakdown {
  const elk = keysOf(tokens, 'elk').sort();
  if (elk.length === 0) return { lines: [], points: 0 };
  // A board has at most 23 tiles, so a 30-bit mask is plenty.
  if (elk.length > 30) throw new Error('Too many elk to score');
  const index = new Map(elk.map((k, i) => [k, i]));
  const full = (1 << elk.length) - 1;
  // For each set of used elk: the best score for the rest, and the line taken first to get it.
  const memo = new Map<number, { best: number; take: number[] }>();
  const AXES: Direction[] = [1, 2, 3]; // E, SE, SW (their opposites give the other half of each line)

  const solve = (used: number): number => {
    if (used === full) return 0;
    const cached = memo.get(used);
    if (cached !== undefined) return cached.best;
    let i = 0;
    while (used & (1 << i)) i++;
    const start = parseHexKey(elk[i]!);
    let best = -1;
    let take: number[] = [];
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
          const part = line.slice(from, from + len);
          let mask = used;
          for (const j of part) mask |= 1 << j;
          const total = ELK_A[len]! + solve(mask);
          if (total > best) {
            best = total;
            take = part;
          }
        }
      }
    }
    memo.set(used, { best, take });
    return best;
  };
  const points = solve(0);
  const lines: HexKey[][] = [];
  for (let used = 0; used !== full; ) {
    const { take } = memo.get(used)!;
    lines.push(take.map((j) => elk[j]!));
    for (const j of take) used |= 1 << j;
  }
  return { lines, points };
}
export const scoreElkA = (tokens: TokenMap) => elkA(tokens).points;

/**
 * R12 Salmon A: a group scores as a run only if every salmon in it touches at most 2 others.
 * A group that breaks this scores 0 (open question 5).
 */
export interface SalmonBreakdown {
  runs: { hexes: HexKey[]; counts: boolean; points: number }[];
  points: number;
}

export function salmonA(tokens: TokenMap): SalmonBreakdown {
  const runs = groups(tokens, 'salmon').map((hexes) => {
    const counts = hexes.every((k) => sameNeighbors(tokens, k, 'salmon').length <= 2);
    return { hexes, counts, points: counts ? SALMON_A[Math.min(hexes.length, 7)]! : 0 };
  });
  return { runs, points: runs.reduce((n, r) => n + r.points, 0) };
}
export const scoreSalmonA = (tokens: TokenMap) => salmonA(tokens).points;

/** R13 Hawk A: hawks with no adjacent hawk. */
export interface HawkBreakdown {
  hawks: { hex: HexKey; alone: boolean }[];
  alone: number;
  points: number;
}

export function hawkA(tokens: TokenMap): HawkBreakdown {
  const hawks = keysOf(tokens, 'hawk').map((hex) => ({ hex, alone: sameNeighbors(tokens, hex, 'hawk').length === 0 }));
  const alone = hawks.filter((h) => h.alone).length;
  return { hawks, alone, points: HAWK_A[Math.min(alone, 8)]! };
}
export const scoreHawkA = (tokens: TokenMap) => hawkA(tokens).points;

/** R14 Fox A: for each fox, 1 point per distinct species next to it (foxes included). */
export interface FoxBreakdown {
  /** Each fox, the different animals next to it, and its points (one per animal kind). */
  foxes: { hex: HexKey; species: Wildlife[]; points: number }[];
  points: number;
}

export function foxA(tokens: TokenMap): FoxBreakdown {
  const foxes = keysOf(tokens, 'fox').map((hex) => {
    const kinds = new Set<Wildlife>();
    for (const n of neighbors(parseHexKey(hex))) {
      const w = tokens[hexKey(n)];
      if (w) kinds.add(w);
    }
    const species = WILDLIFE.filter((w) => kinds.has(w));
    return { hex, species, points: species.length };
  });
  return { foxes, points: foxes.reduce((n, f) => n + f.points, 0) };
}
export const scoreFoxA = (tokens: TokenMap) => foxA(tokens).points;

export interface WildlifeBreakdown {
  bear: BearBreakdown;
  elk: ElkBreakdown;
  salmon: SalmonBreakdown;
  hawk: HawkBreakdown;
  fox: FoxBreakdown;
}

/** How each wildlife card (A) scores this board, group by group. */
export function wildlifeBreakdown(board: PlayerBoard): WildlifeBreakdown {
  const tokens = tokenMap(board);
  return { bear: bearA(tokens), elk: elkA(tokens), salmon: salmonA(tokens), hawk: hawkA(tokens), fox: foxA(tokens) };
}

// ---------- totals and winner (R15, R16) ----------

export function score(view: GameView): ScoreResult {
  const corridors = view.players.map(largestCorridors);
  const bonuses = Object.fromEntries(
    HABITATS.map((h) => [h, majorityBonuses(corridors.map((c) => c[h]))]),
  ) as Record<Habitat, number[]>;

  const players: ScoreSheet[] = view.players.map((board, seat) => {
    const cards = wildlifeBreakdown(board);
    const wildlife = Object.fromEntries(WILDLIFE.map((w) => [w, cards[w].points])) as Record<Wildlife, number>;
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
