import { useState } from 'react';
import { CARD_A_POINTS, WILDLIFE } from '@cascadia/core';
import type { Hex, Wildlife } from '@cascadia/core';
import { Dialog } from './Dialog.tsx';
import { Icon } from './Icon.tsx';
import { TokenDisc, hexCenter, hexPoints, wildlifeColors } from './hexDraw.tsx';

interface CardInfo {
  title: string;
  summary: string;
  rule: string;
  countLabel: string;
  example: { at: Hex; w: Wildlife }[];
  exampleCaption: string;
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
    exampleCaption: 'One pair.',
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
    exampleCaption: 'A run of four. Runs may bend.',
  },
  hawk: {
    title: 'Hawk · loners',
    summary: 'Hawks with no hawk neighbour',
    rule: 'Score for the number of hawks that are not next to any other hawk.',
    countLabel: 'Lonely hawks',
    example: [
      { at: { q: 0, r: 0 }, w: 'hawk' },
      { at: { q: 2, r: 0 }, w: 'hawk' },
      { at: { q: 0, r: 2 }, w: 'hawk' },
    ],
    exampleCaption: 'Three hawks, none touching.',
  },
  fox: {
    title: 'Fox · variety',
    summary: 'Different animals next to each fox',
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

function Diagram({ cells }: { cells: { at: Hex; w: Wildlife }[] }) {
  const size = 30;
  const pts = cells.map((c) => hexCenter(c.at, size));
  const pad = size * 1.1;
  const minX = Math.min(...pts.map((p) => p.x)) - pad;
  const minY = Math.min(...pts.map((p) => p.y)) - pad;
  const w = Math.max(...pts.map((p) => p.x)) - minX + pad;
  const h = Math.max(...pts.map((p) => p.y)) - minY + pad;
  return (
    <svg viewBox={`${minX} ${minY} ${w} ${h}`} width={w} height={h} className="card-diagram" aria-hidden>
      {cells.map((c, i) => (
        <g key={i}>
          <polygon points={hexPoints(pts[i]!.x, pts[i]!.y, size - 1)} fill="var(--panel-sunk)" stroke="var(--border-strong)" />
          <TokenDisc wildlife={c.w} cx={pts[i]!.x} cy={pts[i]!.y} r={size * 0.45} />
        </g>
      ))}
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
export function ScoringCards({ layout = 'list' }: { layout?: 'list' | 'grid' }) {
  const [open, setOpen] = useState<Wildlife | null>(null);
  return (
    <section className="scoring-cards panel" aria-label="Scoring cards">
      <h2 className="panel-title">Scoring cards</h2>
      <ul className={`card-list ${layout}`}>
        {WILDLIFE.map((w) => (
          <li key={w}>
            <button type="button" className={`card-face card-${w}`} onClick={() => setOpen(w)}>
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
          <figure className="card-figure">
            <Diagram cells={CARDS[open].example} />
            <figcaption className="muted small">{CARDS[open].exampleCaption}</figcaption>
          </figure>
          <PointsTable wildlife={open} />
        </Dialog>
      )}
    </section>
  );
}
