import { useState } from 'react';
import type { CSSProperties } from 'react';
import { CARD_A_POINTS, WILDLIFE, hexKey, neighbors } from '@cascadia/core';
import type { Hex, Wildlife } from '@cascadia/core';
import { Dialog } from './Dialog.tsx';
import { Icon, SvgIcon } from './Icon.tsx';
import { hexCenter, hexPoints, wildlifeColors } from './hexDraw.tsx';

interface CardInfo {
  title: string;
  summary: string;
  rule: string;
  countLabel: string;
  example: { at: Hex; w: Wildlife }[];
  exampleCaption: string;
  /** Cross out the empty spaces around the example: no other animal of this kind may be there. */
  crossOut?: boolean;
}

// Rule text in our own words (see docs/RULES.md R10–R14).
const CARDS: Record<Wildlife, CardInfo> = {
  bear: {
    title: 'Bear · pairs',
    summary: 'Pairs of bears',
    rule: 'Score for the number of bear pairs: groups of exactly two bears next to each other, with no other bear touching them.',
    countLabel: 'Pairs',
    example: [
      { at: { q: 0, r: 0 }, w: 'bear' },
      { at: { q: 1, r: 0 }, w: 'bear' },
    ],
    exampleCaption: 'One pair. No other bear may touch it.',
    crossOut: true,
  },
  elk: {
    title: 'Elk · straight lines',
    summary: 'Straight lines of elk',
    rule: 'Score each straight line of elk by its length. Lines can run in any of the three directions, and each elk counts in only one line.',
    countLabel: 'Line length',
    example: [
      { at: { q: 0, r: 0 }, w: 'elk' },
      { at: { q: 1, r: 0 }, w: 'elk' },
      { at: { q: 2, r: 0 }, w: 'elk' },
    ],
    exampleCaption: 'A line of three.',
  },
  salmon: {
    title: 'Salmon · runs',
    summary: 'Runs of salmon',
    rule: 'Score each run by its length. In a run every salmon touches at most two others, and no other salmon may be attached to it.',
    countLabel: 'Run length',
    example: [
      { at: { q: 0, r: 0 }, w: 'salmon' },
      { at: { q: 1, r: 0 }, w: 'salmon' },
      { at: { q: 1, r: 1 }, w: 'salmon' },
      { at: { q: 1, r: 2 }, w: 'salmon' },
    ],
    exampleCaption: 'A run of four. Runs may bend, but no other salmon may touch them.',
    crossOut: true,
  },
  hawk: {
    title: 'Hawk · loners',
    summary: 'Lone hawks',
    rule: 'Score for the number of hawks that are not next to any other hawk.',
    countLabel: 'Lonely hawks',
    example: [
      { at: { q: 0, r: 0 }, w: 'hawk' },
      { at: { q: 2, r: 0 }, w: 'hawk' },
      { at: { q: 0, r: 2 }, w: 'hawk' },
    ],
    exampleCaption: 'Three hawks, none touching another hawk.',
    crossOut: true,
  },
  fox: {
    title: 'Fox · variety',
    summary: 'Variety of neighbours',
    rule: 'Each fox scores for the number of different species next to it. Other foxes count as a species too.',
    countLabel: 'Species next to it',
    example: [
      { at: { q: 0, r: 0 }, w: 'fox' },
      { at: { q: 1, r: 0 }, w: 'bear' },
      { at: { q: 0, r: 1 }, w: 'elk' },
      { at: { q: -1, r: 1 }, w: 'salmon' },
    ],
    exampleCaption: 'This fox scores 3.',
  },
};

const NAMES: Record<Wildlife, string> = { bear: 'Bear', elk: 'Elk', salmon: 'Salmon', hawk: 'Hawk', fox: 'Fox' };

/** The card's example, drawn like the printed cards: hexes in each animal's colour, with the
 *  spaces where this animal may not go shown faded and crossed out. */
function Diagram({ wildlife, cells, crossOut }: { wildlife: Wildlife; cells: { at: Hex; w: Wildlife }[]; crossOut?: boolean }) {
  const size = 30;
  const taken = new Set(cells.map((c) => hexKey(c.at)));
  const crossed = new Map<string, Hex>();
  if (crossOut) {
    for (const c of cells) for (const n of neighbors(c.at)) if (!taken.has(hexKey(n))) crossed.set(hexKey(n), n);
  }
  const all = [...cells.map((c) => c.at), ...crossed.values()].map((h) => hexCenter(h, size));
  const pad = size * 1.05;
  const minX = Math.min(...all.map((p) => p.x)) - pad;
  const minY = Math.min(...all.map((p) => p.y)) - pad;
  const w = Math.max(...all.map((p) => p.x)) - minX + pad;
  const h = Math.max(...all.map((p) => p.y)) - minY + pad;
  const { bg } = wildlifeColors(wildlife);
  return (
    <svg viewBox={`${minX} ${minY} ${w} ${h}`} width={w} height={h} className="card-diagram" aria-hidden>
      {[...crossed.values()].map((n) => {
        const c = hexCenter(n, size);
        const d = size * 0.38;
        return (
          <g key={hexKey(n)}>
            <polygon points={hexPoints(c.x, c.y, size - 1.5)} fill={bg} fillOpacity={0.22} stroke={bg} strokeOpacity={0.45} />
            <path
              d={`M${c.x - d} ${c.y - d}L${c.x + d} ${c.y + d}M${c.x + d} ${c.y - d}L${c.x - d} ${c.y + d}`}
              // mixed with the muted text colour so dark animals (bear) still show on the dark theme
              style={{ stroke: `color-mix(in srgb, ${bg} 55%, var(--ink-muted))` }}
              strokeWidth={2}
              strokeLinecap="round"
            />
          </g>
        );
      })}
      {cells.map((cell) => {
        const c = hexCenter(cell.at, size);
        const col = wildlifeColors(cell.w);
        return (
          <g key={hexKey(cell.at)}>
            <polygon points={hexPoints(c.x, c.y, size - 1.5)} fill={col.bg} stroke="var(--wl-rim)" strokeWidth={1.5} />
            <SvgIcon name={cell.w} cx={c.x} cy={c.y} size={size * 1.05} color={col.ink} />
          </g>
        );
      })}
    </svg>
  );
}

const PLUS_LAST: readonly Wildlife[] = ['bear', 'salmon', 'hawk'];

function PointsTable({ wildlife }: { wildlife: Wildlife }) {
  const table = CARD_A_POINTS[wildlife];
  // "+" where larger counts score the same as the last column (elk lines split; foxes max out at 5)
  const last = PLUS_LAST.includes(wildlife) ? table.length - 1 : -1;
  return (
    <div className="table-wrap">
      <table className="points-table">
        <tbody>
          <tr>
            <th scope="row">{CARDS[wildlife].countLabel}</th>
            {table.slice(1).map((_, i) => (
              <td key={i}>{i + 1 === last ? `${last}+` : i + 1}</td>
            ))}
          </tr>
          <tr>
            <th scope="row">Points</th>
            {table.slice(1).map((p, i) => (
              <td key={i} className="num">
                {wildlife === 'fox' ? `${p} each` : p}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/** The five wildlife scoring cards; each opens a dialog with the rule, an example and the points. */
export function ScoringCards({ layout = 'list', bare }: { layout?: 'list' | 'grid'; bare?: boolean }) {
  const [open, setOpen] = useState<Wildlife | null>(null);
  const content = (
    <>
      <ul className={`card-list ${layout}`}>
        {WILDLIFE.map((w) => (
          <li key={w}>
            <button type="button" className="card-face" style={{ '--card': wildlifeColors(w).bg } as CSSProperties} onClick={() => setOpen(w)}>
              <span className="card-icon" style={{ background: wildlifeColors(w).bg, color: wildlifeColors(w).ink }}>
                <Icon name={w} size="1.6em" />
              </span>
              <span className="card-text">
                <span className="card-name">{NAMES[w]}</span>
                <span className="card-summary">{CARDS[w].summary}</span>
              </span>
              <span className="card-tag">A</span>
            </button>
          </li>
        ))}
      </ul>
      {open && (
        <Dialog open onOpenChange={(o) => !o && setOpen(null)} title={CARDS[open].title} description="Scoring card A">
          <p>{CARDS[open].rule}</p>
          <figure className="card-figure" style={{ '--card': wildlifeColors(open).bg } as CSSProperties}>
            <Diagram wildlife={open} cells={CARDS[open].example} crossOut={CARDS[open].crossOut} />
            <figcaption className="muted small">{CARDS[open].exampleCaption}</figcaption>
          </figure>
          <PointsTable wildlife={open} />
        </Dialog>
      )}
    </>
  );
  // `bare`: just the cards, for a host panel that has its own heading (the game's side tabs).
  if (bare) return content;
  return (
    <section className="scoring-cards panel" aria-label="Scoring cards">
      <h2 className="panel-title">Scoring cards</h2>
      {content}
    </section>
  );
}
