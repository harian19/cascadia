import { hexKey, neighbors, parseHexKey } from './hex.ts';
import { getTileDef } from './tiles.ts';
import type { Hex, PlayerBoard, Wildlife } from './types.ts';

function compareHex(a: Hex, b: Hex): number {
  return a.r - b.r || a.q - b.q;
}

/** R7: empty hexes that touch at least one of the board's tiles. Sorted for determinism. */
export function legalTileHexes(board: PlayerBoard): Hex[] {
  const out = new Map<string, Hex>();
  for (const key of Object.keys(board.tiles)) {
    for (const n of neighbors(parseHexKey(key))) {
      const k = hexKey(n);
      if (!board.tiles[k] && !out.has(k)) out.set(k, n);
    }
  }
  return [...out.values()].sort(compareHex);
}

export function isLegalTileHex(board: PlayerBoard, at: Hex): boolean {
  if (board.tiles[hexKey(at)]) return false;
  return neighbors(at).some((n) => board.tiles[hexKey(n)] !== undefined);
}

/**
 * R8: tiles without a token that show this wildlife. `pending` is a tile being placed this turn
 * (it isn't on the board yet but can take the token).
 */
export function legalTokenHexes(
  board: PlayerBoard,
  wildlife: Wildlife,
  pending?: { at: Hex; tileId: string },
): Hex[] {
  const out: Hex[] = [];
  for (const [key, placed] of Object.entries(board.tiles)) {
    if (placed.token === null && getTileDef(placed.tileId).wildlife.includes(wildlife)) {
      out.push(parseHexKey(key));
    }
  }
  if (pending && getTileDef(pending.tileId).wildlife.includes(wildlife)) out.push(pending.at);
  return out.sort(compareHex);
}
