import { hexKey } from './hex.ts';
import { resolveFourOfAKind, drawToken } from './market.ts';
import { randInt, seedRng, shuffled } from './rng.ts';
import { HABITAT_TILES, STARTERS } from './tiles.ts';
import { WILDLIFE } from './types.ts';
import type { CardId, GameConfig, GameState, Market, PlayerBoard, PlayerCount, PlayerIndex, Wildlife } from './types.ts';

export const TURNS_PER_PLAYER = 20;
export const TOKENS_PER_SPECIES = 20;

export interface CreateGameOptions {
  cards?: Partial<Record<Wildlife, CardId>>;
  firstPlayer?: PlayerIndex;
}

/** R2: deterministic setup from a seed. */
export function createGame(seed: string, playerCount: PlayerCount, opts: CreateGameOptions = {}): GameState {
  if (playerCount !== 2 && playerCount !== 3 && playerCount !== 4) {
    throw new Error(`playerCount must be 2, 3 or 4 (got ${String(playerCount)})`);
  }
  if (
    opts.firstPlayer !== undefined &&
    !(Number.isInteger(opts.firstPlayer) && opts.firstPlayer >= 0 && opts.firstPlayer < playerCount)
  ) {
    throw new Error(`firstPlayer must be a seat from 0 to ${playerCount - 1}`);
  }

  const rng = seedRng(seed);
  const tileCount = TURNS_PER_PLAYER * playerCount + 3;
  const tileStack = shuffled(
    rng,
    HABITAT_TILES.map((t) => t.id),
  ).slice(0, tileCount);

  const starters = shuffled(rng, STARTERS).slice(0, playerCount);
  const players: PlayerBoard[] = starters.map((s) => ({
    tiles: Object.fromEntries(
      s.parts.map((p) => [hexKey(p.at), { tileId: p.tile.id, rotation: p.rotation, token: null }]),
    ),
    natureTokens: 0,
  }));

  const config: GameConfig = {
    playerCount,
    cards: { bear: 'A', elk: 'A', salmon: 'A', hawk: 'A', fox: 'A', ...opts.cards },
  };

  const bag = Object.fromEntries(WILDLIFE.map((w) => [w, TOKENS_PER_SPECIES])) as Record<Wildlife, number>;
  const emptyMarket: Market = [
    { tileId: null, token: null },
    { tileId: null, token: null },
    { tileId: null, token: null },
    { tileId: null, token: null },
  ];

  const state: GameState = {
    schema: 1,
    config,
    rng,
    tileStack,
    bag,
    market: emptyMarket,
    players,
    currentPlayer: 0,
    turnsTaken: players.map(() => 0),
    turn: { overpopulationWipeUsed: false, natureSpentThisTurn: 0 },
    status: 'playing',
  };

  for (const slot of state.market) slot.tileId = state.tileStack.shift() ?? null;
  for (const slot of state.market) slot.token = drawToken(state);
  state.currentPlayer = opts.firstPlayer ?? randInt(rng, playerCount);
  resolveFourOfAKind(state, []);
  return state;
}
