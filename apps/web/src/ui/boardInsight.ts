import { getTileDef, habitatCorridors } from '@cascadia/core';
import type { Habitat, HexKey, PlayerBoard } from '@cascadia/core';

/** One habitat of a tile and the corridor it's in (this tile included). */
export interface HabitatInsight {
  habitat: Habitat;
  tiles: HexKey[];
}

export interface TileInsight {
  habitats: HabitatInsight[];
}

/** For each placed tile of one board: the corridor each of its habitats belongs to. */
export function boardInsight(board: PlayerBoard): (key: HexKey) => TileInsight | null {
  const corridors = habitatCorridors(board);
  return (key) => {
    const tile = board.tiles[key];
    if (!tile) return null;
    return {
      habitats: getTileDef(tile.tileId).habitats.map((habitat) => ({
        habitat,
        tiles: corridors[habitat].find((c) => c.includes(key)) ?? [key],
      })),
    };
  };
}
