import { CARD_A_POINTS, getTileDef, habitatCorridors, hexKey, neighbors, parseHexKey, wildlifeBreakdown } from '@cascadia/core';
import type { Habitat, HexKey, PlayerBoard, Wildlife } from '@cascadia/core';

/** One habitat of a tile: the corridor it's in, and how that compares with the board's largest. */
export interface HabitatInsight {
  habitat: Habitat;
  /** The corridor's tiles (this tile included). */
  tiles: HexKey[];
  /** Size of the board's largest corridor of this habitat: the one that scores. */
  largest: number;
}

/** What the wildlife card makes of the animal on a tile. */
export interface WildlifeInsight {
  species: Wildlife;
  /** e.g. "Bear pair", "Elk line of 3". */
  title: string;
  /** e.g. "Scores only as part of a pair". */
  detail: string;
  /** The tokens counted together with this one (this one included). */
  hexes: HexKey[];
  /** The card's total on this board. */
  cardTotal: number;
}

export interface TileInsight {
  habitats: HabitatInsight[];
  wildlife: WildlifeInsight | null;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const pts = (n: number) => plural(n, 'pt', 'pts');

/**
 * Everything the hover card says about the tiles of one board. Built once per board; the
 * numbers are the live, partial ones (no majority bonuses, which depend on everyone's boards).
 */
export function boardInsight(board: PlayerBoard): (key: HexKey) => TileInsight | null {
  const corridors = habitatCorridors(board);
  const cards = wildlifeBreakdown(board);

  const habitatsOf = (key: HexKey): HabitatInsight[] =>
    getTileDef(board.tiles[key]!.tileId).habitats.map((habitat) => ({
      habitat,
      tiles: corridors[habitat].find((c) => c.includes(key)) ?? [key],
      largest: Math.max(0, ...corridors[habitat].map((c) => c.length)),
    }));

  const wildlifeOf = (key: HexKey, species: Wildlife): WildlifeInsight => {
    const base = { species, cardTotal: cards[species].points };
    switch (species) {
      case 'bear': {
        const { groups, pairs, points } = cards.bear;
        const group = groups.find((g) => g.includes(key)) ?? [key];
        const total = `${plural(pairs, 'pair')} on this board: ${pts(points)}${pairs > 4 ? ' (counts up to 4 pairs)' : ''}`;
        if (group.length === 2) return { ...base, title: 'Bear pair', detail: total, hexes: group };
        return {
          ...base,
          title: group.length === 1 ? 'Lone bear' : `Group of ${group.length} bears`,
          detail: `Only groups of exactly 2 score. ${total}`,
          hexes: group,
        };
      }
      case 'elk': {
        const line = cards.elk.lines.find((l) => l.includes(key)) ?? [key];
        const worth = CARD_A_POINTS.elk[line.length] ?? 0;
        return {
          ...base,
          title: line.length === 1 ? 'Single elk' : `Elk line of ${line.length}`,
          detail: `${pts(worth)} for this line. Elk counted in the best lines of up to 4: ${pts(cards.elk.points)}`,
          hexes: line,
        };
      }
      case 'salmon': {
        const run = cards.salmon.runs.find((r) => r.hexes.includes(key)) ?? { hexes: [key], counts: true, points: 0 };
        return run.counts
          ? { ...base, title: `Salmon run of ${run.hexes.length}`, detail: `${pts(run.points)} for this run. All salmon: ${pts(cards.salmon.points)}`, hexes: run.hexes }
          : {
              ...base,
              title: `Salmon group of ${run.hexes.length}`,
              detail: 'A salmon in it touches 3 or more others, so the group scores 0',
              hexes: run.hexes,
            };
      }
      case 'hawk': {
        const { hawks, alone, points } = cards.hawk;
        const me = hawks.find((h) => h.hex === key);
        const total = `${plural(alone, 'lone hawk')} on this board: ${pts(points)}`;
        const touching = neighbors(parseHexKey(key))
          .map(hexKey)
          .filter((k) => board.tiles[k]?.token === 'hawk');
        return me?.alone
          ? { ...base, title: 'Lone hawk', detail: total, hexes: [key] }
          : { ...base, title: 'Hawk next to a hawk', detail: `Doesn't count. ${total}`, hexes: [key, ...touching] };
      }
      case 'fox': {
        const fox = cards.fox.foxes.find((f) => f.hex === key);
        const species = fox?.species ?? [];
        const around = neighbors(parseHexKey(key))
          .map(hexKey)
          .filter((k) => board.tiles[k]?.token);
        return {
          ...base,
          title: species.length ? `Fox next to ${plural(species.length, 'kind')} of animal` : 'Fox with no animals next to it',
          detail: `${species.length ? `${species.join(', ')}: ` : ''}${pts(fox?.points ?? 0)}. All foxes: ${pts(cards.fox.points)}`,
          hexes: [key, ...around],
        };
      }
    }
  };

  return (key) => {
    const tile = board.tiles[key];
    if (!tile) return null;
    return { habitats: habitatsOf(key), wildlife: tile.token ? wildlifeOf(key, tile.token) : null };
  };
}
