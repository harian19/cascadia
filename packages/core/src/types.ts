// All game data is plain JSON: objects, arrays, strings, numbers, booleans, null.
// No classes, Maps, Sets or Dates, because GameState is stored in a database.

export type Habitat = 'mountain' | 'forest' | 'prairie' | 'wetland' | 'river';
export type Wildlife = 'bear' | 'elk' | 'salmon' | 'hawk' | 'fox';

export const HABITATS: readonly Habitat[] = ['mountain', 'forest', 'prairie', 'wetland', 'river'];
export const WILDLIFE: readonly Wildlife[] = ['bear', 'elk', 'salmon', 'hawk', 'fox'];

export type PlayerCount = 2 | 3 | 4;
/** Seat index 0..playerCount-1. Seat order is turn order. */
export type PlayerIndex = number;
export type SlotIndex = 0 | 1 | 2 | 3;
export const SLOTS: readonly SlotIndex[] = [0, 1, 2, 3];

/** Pointy-top axial hex coordinates. */
export interface Hex {
  q: number;
  r: number;
}
/** `${q},${r}` */
export type HexKey = string;
/** Clockwise from north-east: NE, E, SE, SW, W, NW. */
export type Direction = 0 | 1 | 2 | 3 | 4 | 5;
/** Clockwise 60° steps. */
export type Rotation = 0 | 1 | 2 | 3 | 4 | 5;

export interface TileDef {
  id: string;
  /** Length 1 = keystone tile. For two habitats, habitats[0] covers edges rot, rot+1, rot+2. */
  habitats: [Habitat] | [Habitat, Habitat];
  wildlife: Wildlife[];
}

export interface PlacedTile {
  tileId: string;
  rotation: Rotation;
  token: Wildlife | null;
}

export interface PlayerBoard {
  tiles: Record<HexKey, PlacedTile>;
  natureTokens: number;
}

export interface MarketSlot {
  tileId: string | null;
  token: Wildlife | null;
}
export type Market = [MarketSlot, MarketSlot, MarketSlot, MarketSlot];

export type CardId = 'A';
export interface GameConfig {
  playerCount: PlayerCount;
  cards: Record<Wildlife, CardId>;
}

export type RngState = [number, number, number, number];

export interface TurnState {
  overpopulationWipeUsed: boolean;
  natureSpentThisTurn: number;
}

export interface GameState {
  schema: 1;
  config: GameConfig;
  /** SECRET: seeded PRNG state. Knowing it reveals every future draw. */
  rng: RngState;
  /** SECRET: face-down tile order. */
  tileStack: string[];
  bag: Record<Wildlife, number>;
  market: Market;
  players: PlayerBoard[];
  currentPlayer: PlayerIndex;
  turnsTaken: number[];
  turn: TurnState;
  status: 'playing' | 'finished';
}

/** Everything that doesn't need the secret fields (validation, scoring, rendering). */
export type GameView = Omit<GameState, 'rng' | 'tileStack'>;
/** What a client is allowed to see. */
export type PublicGameState = GameView & { tilesRemaining: number };

export type Pick =
  | { kind: 'pair'; slot: SlotIndex }
  | { kind: 'nature'; tileSlot: SlotIndex; tokenSlot: SlotIndex };

export type Move =
  | { type: 'overpopulationWipe'; by: PlayerIndex }
  | { type: 'natureWipe'; by: PlayerIndex; slots: SlotIndex[] }
  | {
      type: 'takeTurn';
      by: PlayerIndex;
      pick: Pick;
      tile: { at: Hex; rotation: Rotation };
      /** null = don't place the token; it goes back to the bag. */
      token: { at: Hex } | null;
    };

export type GameEvent =
  | { type: 'tokensWiped'; slots: SlotIndex[]; reason: 'four' | 'three' | 'nature' }
  | { type: 'natureTokenGained'; player: PlayerIndex }
  | { type: 'turnEnded'; next: PlayerIndex }
  | { type: 'gameFinished' };

export type MoveErrorCode =
  | 'BAD_MOVE'
  | 'GAME_OVER'
  | 'NOT_YOUR_TURN'
  | 'NO_OVERPOPULATION'
  | 'WIPE_ALREADY_USED'
  | 'OVERPOPULATION_AFTER_NATURE'
  | 'NO_NATURE_TOKENS'
  | 'BAD_SLOT'
  | 'SAME_SLOT_NOT_ALLOWED'
  | 'HEX_OCCUPIED'
  | 'NOT_ADJACENT'
  | 'TOKEN_NO_TILE'
  | 'TOKEN_TILE_FULL'
  | 'TOKEN_WILDLIFE_MISMATCH';

export interface MoveError {
  code: MoveErrorCode;
  message: string;
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: MoveError };

export interface ScoreSheet {
  wildlife: Record<Wildlife, number>;
  habitat: Record<Habitat, { largest: number; bonus: number }>;
  nature: number;
  total: number;
}

export interface ScoreResult {
  players: ScoreSheet[];
  /** Groups of seats, best first. Seats in the same group are tied (shared place). */
  ranking: PlayerIndex[][];
}
