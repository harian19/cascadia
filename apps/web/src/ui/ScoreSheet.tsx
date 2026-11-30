import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { HABITATS, WILDLIFE } from '@cascadia/core';
import type { ScoreResult, ScoreSheet as PlayerScore } from '@cascadia/core';
import { HABITAT_COLOR, wildlifeColors } from './hexDraw.tsx';
import { Icon } from './Icon.tsx';

const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);

const wildlifeTotal = (p: PlayerScore) => WILDLIFE.reduce((sum, w) => sum + p.wildlife[w], 0);
const habitatTotal = (p: PlayerScore) => HABITATS.reduce((sum, h) => sum + p.habitat[h].largest + p.habitat[h].bonus, 0);

// The order rows are counted in when the sheet is revealed: the five wildlife, their subtotal,
// the five habitats, their subtotal, nature tokens, the total, and finally who won.
const WILDLIFE_SUM = WILDLIFE.length;
const HABITAT_ROW = WILDLIFE_SUM + 1;
const HABITAT_SUM = HABITAT_ROW + HABITATS.length;
const NATURE = HABITAT_SUM + 1;
const TOTAL = NATURE + 1;
const VERDICT = TOTAL + 1;
const STEPS = VERDICT + 1;

/** Pause before showing step i: a little longer before each sum, and before the winner. */
function delayBefore(i: number): number {
  if (i === 0) return 500;
  if (i === WILDLIFE_SUM || i === HABITAT_SUM) return 700;
  if (i === TOTAL) return 900;
  if (i === VERDICT) return 800;
  return 420;
}

/** How many steps are showing: counts up one at a time, or starts at the end. */
function useReveal(animate: boolean): number {
  const instant =
    !animate || (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const [step, setStep] = useState(instant ? STEPS : 0);
  useEffect(() => {
    if (step >= STEPS) return;
    const t = window.setTimeout(() => setStep((n) => n + 1), delayBefore(step));
    return () => window.clearTimeout(t);
  }, [step]);
  return step;
}

/** End-of-game breakdown laid out like the printed score pad: wildlife, then habitats (largest
 *  area with the majority bonus in the corner), each with a subtotal, then nature tokens and the total.
 *  With `animate`, the rows are filled in one after another, and the winner is named last. */
export function ScoreSheet({ result, names, animate = false }: { result: ScoreResult; names: string[]; animate?: boolean }) {
  const step = useReveal(animate);
  const done = step >= STEPS;
  /** Class for a row: counted already, being counted now, or still to come. */
  const row = (i: number, extra = '') => `${extra} ${step === i + 1 ? 'counting' : step > i ? 'counted' : 'to-count'}`.trim();
  /** A cell's value, once its row has been counted. */
  const cell = (i: number, value: ReactNode) => (step > i ? <span className="score-value">{value}</span> : null);
  const winners = result.ranking[0] ?? [];
  const headline =
    winners.length === 1 ? `${names[winners[0]!]} wins!` : `Shared win: ${winners.map((w) => names[w]).join(' & ')}`;
  // R16: say so when the win came from the nature-token tie-break
  const top = result.players[winners[0] ?? 0]!.total;
  const tieBroken = winners.length === 1 && result.players.filter((p) => p.total === top).length > 1;
  const won = (i: number) => (done && winners.includes(i) ? 'winner' : undefined);

  return (
    <section className="score-sheet" aria-label="Final scores">
      <h2 aria-live="polite">{step > VERDICT - 1 ? headline : 'Counting the scores…'}</h2>
      {tieBroken && done && <p className="muted small">Tied on points; more nature tokens left wins.</p>}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <td />
              {names.map((n, i) => (
                <th scope="col" key={n} className={won(i)}>
                  {n}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {WILDLIFE.map((w, wi) => (
              <tr key={w} className={row(wi)}>
                <th scope="row">
                  <span className="row-label">
                    <span className="score-token" style={{ background: wildlifeColors(w).bg, color: wildlifeColors(w).ink }}>
                      <Icon name={w} />
                    </span>
                    {cap(w)}
                  </span>
                </th>
                {result.players.map((p, i) => (
                  <td key={i}>{cell(wi, p.wildlife[w])}</td>
                ))}
              </tr>
            ))}
            <tr className={row(WILDLIFE_SUM, 'subtotal')}>
              <th scope="row">Wildlife</th>
              {result.players.map((p, i) => (
                <td key={i}>{cell(WILDLIFE_SUM, wildlifeTotal(p))}</td>
              ))}
            </tr>
          </tbody>

          <tbody>
            {HABITATS.map((h, hi) => (
              <tr key={h} className={row(HABITAT_ROW + hi)}>
                <th scope="row">
                  <span className="row-label">
                    <span className="score-hex" style={{ background: HABITAT_COLOR[h] }} />
                    {cap(h)}
                  </span>
                </th>
                {result.players.map((p, i) => (
                  <td key={i}>
                    {cell(
                      HABITAT_ROW + hi,
                      <span className="habitat-cell">
                        <span>{p.habitat[h].largest}</span>
                        <span
                          className={`bonus-box ${p.habitat[h].bonus > 0 ? 'has-bonus' : ''}`}
                          aria-label={p.habitat[h].bonus > 0 ? `plus ${p.habitat[h].bonus} bonus` : 'no bonus'}
                        >
                          {p.habitat[h].bonus > 0 ? p.habitat[h].bonus : '–'}
                        </span>
                      </span>,
                    )}
                  </td>
                ))}
              </tr>
            ))}
            <tr className={row(HABITAT_SUM, 'subtotal')}>
              <th scope="row">Habitats</th>
              {result.players.map((p, i) => (
                <td key={i}>{cell(HABITAT_SUM, habitatTotal(p))}</td>
              ))}
            </tr>
          </tbody>

          <tbody>
            <tr className={row(NATURE)}>
              <th scope="row">
                <span className="row-label">
                  <span className="score-token nature">
                    <Icon name="nature" />
                  </span>
                  Nature tokens
                </span>
              </th>
              {result.players.map((p, i) => (
                <td key={i}>{cell(NATURE, p.nature)}</td>
              ))}
            </tr>
          </tbody>

          <tfoot>
            <tr className={row(TOTAL, 'total')}>
              <th scope="row">Total</th>
              {result.players.map((p, i) => (
                <td key={i} className={won(i)}>
                  {cell(TOTAL, p.total)}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="muted small score-note">
        Habitats: size of your largest connected area, with the bonus for the largest area in the corner.
      </p>
    </section>
  );
}
