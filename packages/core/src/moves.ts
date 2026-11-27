import { hexKey } from './hex.ts';
import { drawToken, overpopulatedWildlife, resolveFourOfAKind, wipeSlots } from './market.ts';
import { isLegalTileHex } from './placement.ts';
import { getTileDef, isKeystone, isKnownTile } from './tiles.ts';
import type {
  GameEvent,
  GameState,
  GameView,
  Hex,
  Move,
  MoveError,
  MoveErrorCode,
  Result,
  SlotIndex,
} from './types.ts';

const OK: Result<void> = { ok: true, value: undefined };

function fail(code: MoveErrorCode, message: string): { ok: false; error: MoveError } {
  return { ok: false, error: { code, message } };
}

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
const isSlot = (v: unknown): v is SlotIndex => isInt(v) && v >= 0 && v <= 3;
const isHex = (v: unknown): v is Hex =>
  typeof v === 'object' && v !== null && isInt((v as Hex).q) && isInt((v as Hex).r);
const isRotation = (v: unknown): boolean => isInt(v) && v >= 0 && v <= 5;

/** Shape check for untrusted input (the server receives moves as JSON). */
function checkShape(view: GameView, move: unknown): Result<void> {
  if (typeof move !== 'object' || move === null) return fail('BAD_MOVE', 'Move must be an object');
  const m = move as Record<string, unknown>;
  if (!isInt(m.by) || m.by < 0 || m.by >= view.players.length) return fail('BAD_MOVE', 'Unknown player seat');
  switch (m.type) {
    case 'overpopulationWipe':
      return OK;
    case 'natureWipe': {
      const slots = m.slots;
      if (!Array.isArray(slots) || slots.length === 0 || !slots.every(isSlot)) {
        return fail('BAD_MOVE', 'natureWipe needs 1–4 slot indexes');
      }
      if (new Set(slots).size !== slots.length) return fail('BAD_MOVE', 'Duplicate slots');
      return OK;
    }
    case 'takeTurn': {
      const pick = m.pick as Record<string, unknown> | null | undefined;
      const pickOk =
        typeof pick === 'object' &&
        pick !== null &&
        ((pick.kind === 'pair' && isSlot(pick.slot)) ||
          (pick.kind === 'nature' && isSlot(pick.tileSlot) && isSlot(pick.tokenSlot)));
      if (!pickOk) return fail('BAD_MOVE', 'Bad pick');
      const tile = m.tile as Record<string, unknown> | null | undefined;
      if (typeof tile !== 'object' || tile === null || !isHex(tile.at) || !isRotation(tile.rotation)) {
        return fail('BAD_MOVE', 'Bad tile placement');
      }
      const token = m.token as Record<string, unknown> | null | undefined;
      if (token !== null && (typeof token !== 'object' || !isHex(token.at))) {
        return fail('BAD_MOVE', 'Bad token placement');
      }
      return OK;
    }
    default:
      return fail('BAD_MOVE', 'Unknown move type');
  }
}

/** Legality check (no randomness, never mutates). Works on the public view too. */
export function validateMove(view: GameView, move: Move): Result<void> {
  const shape = checkShape(view, move);
  if (!shape.ok) return shape;
  if (view.status !== 'playing') return fail('GAME_OVER', 'The game is over');
  if (move.by !== view.currentPlayer) return fail('NOT_YOUR_TURN', "It isn't your turn");
  const board = view.players[move.by]!;

  switch (move.type) {
    case 'overpopulationWipe': {
      if (overpopulatedWildlife(view.market) === null) {
        return fail('NO_OVERPOPULATION', 'Exactly 3 matching tokens are needed');
      }
      if (view.turn.overpopulationWipeUsed) return fail('WIPE_ALREADY_USED', 'Already wiped this turn');
      if (view.turn.natureSpentThisTurn > 0) {
        return fail('OVERPOPULATION_AFTER_NATURE', 'Wipe overpopulation before spending nature tokens');
      }
      return OK;
    }
    case 'natureWipe': {
      if (board.natureTokens < 1) return fail('NO_NATURE_TOKENS', 'No nature tokens left');
      if (move.slots.some((s) => view.market[s].token === null)) return fail('BAD_SLOT', 'Empty token slot');
      return OK;
    }
    case 'takeTurn': {
      const { pick } = move;
      const tileSlot = pick.kind === 'pair' ? pick.slot : pick.tileSlot;
      const tokenSlot = pick.kind === 'pair' ? pick.slot : pick.tokenSlot;
      if (pick.kind === 'nature') {
        if (board.natureTokens < 1) return fail('NO_NATURE_TOKENS', 'No nature tokens left');
        if (tileSlot === tokenSlot) {
          return fail('SAME_SLOT_NOT_ALLOWED', 'Take a normal pair instead of spending a nature token');
        }
      }
      const tileId = view.market[tileSlot].tileId;
      const wildlife = view.market[tokenSlot].token;
      if (tileId === null || !isKnownTile(tileId) || wildlife === null) {
        return fail('BAD_SLOT', 'That market slot is empty');
      }
      const at = move.tile.at;
      if (board.tiles[hexKey(at)]) return fail('HEX_OCCUPIED', 'There is already a tile there');
      if (!isLegalTileHex(board, at)) return fail('NOT_ADJACENT', 'The tile must touch one of your tiles');

      if (move.token) {
        const k = hexKey(move.token.at);
        const target = k === hexKey(at) ? { tileId, token: null } : board.tiles[k];
        if (!target) return fail('TOKEN_NO_TILE', 'There is no tile there');
        if (target.token !== null) return fail('TOKEN_TILE_FULL', 'That tile already has a token');
        if (!getTileDef(target.tileId).wildlife.includes(wildlife)) {
          return fail('TOKEN_WILDLIFE_MISMATCH', `That tile can't hold a ${wildlife}`);
        }
      }
      return OK;
    }
  }
}

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

/** Validates, then returns a new state. The input state is never mutated. */
export function applyMove(state: GameState, move: Move): Result<{ state: GameState; events: GameEvent[] }> {
  const valid = validateMove(state, move);
  if (!valid.ok) return valid;
  const s = clone(state);
  const events: GameEvent[] = [];
  const board = s.players[move.by]!;

  switch (move.type) {
    case 'overpopulationWipe': {
      const w = overpopulatedWildlife(s.market)!;
      const slots = ([0, 1, 2, 3] as const).filter((i) => s.market[i].token === w);
      wipeSlots(s, slots, 'three', events);
      s.turn.overpopulationWipeUsed = true;
      resolveFourOfAKind(s, events);
      break;
    }
    case 'natureWipe': {
      board.natureTokens--;
      s.turn.natureSpentThisTurn++;
      wipeSlots(s, move.slots, 'nature', events);
      resolveFourOfAKind(s, events);
      break;
    }
    case 'takeTurn': {
      const { pick } = move;
      const tileSlot = pick.kind === 'pair' ? pick.slot : pick.tileSlot;
      const tokenSlot = pick.kind === 'pair' ? pick.slot : pick.tokenSlot;
      if (pick.kind === 'nature') {
        board.natureTokens--;
        s.turn.natureSpentThisTurn++;
      }
      const tileId = s.market[tileSlot].tileId!;
      const wildlife = s.market[tokenSlot].token!;
      s.market[tileSlot].tileId = null;
      s.market[tokenSlot].token = null;

      const def = getTileDef(tileId);
      board.tiles[hexKey(move.tile.at)] = {
        tileId,
        rotation: isKeystone(def) ? 0 : move.tile.rotation,
        token: null,
      };

      if (move.token) {
        const target = board.tiles[hexKey(move.token.at)]!;
        target.token = wildlife;
        if (isKeystone(getTileDef(target.tileId))) {
          board.natureTokens++;
          events.push({ type: 'natureTokenGained', player: move.by });
        }
      } else {
        s.bag[wildlife]++;
      }

      s.turnsTaken[move.by] = (s.turnsTaken[move.by] ?? 0) + 1;

      // R3: the game ends when the taken tile can't be replaced.
      const nextTile = s.tileStack.shift();
      if (nextTile === undefined) {
        s.status = 'finished';
        events.push({ type: 'gameFinished' });
        break;
      }
      s.market[tileSlot].tileId = nextTile;
      s.market[tokenSlot].token = drawToken(s);

      s.currentPlayer = (move.by + 1) % s.players.length;
      s.turn = { overpopulationWipeUsed: false, natureSpentThisTurn: 0 };
      resolveFourOfAKind(s, events);
      events.push({ type: 'turnEnded', next: s.currentPlayer });
      break;
    }
  }
  return { ok: true, value: { state: s, events } };
}
