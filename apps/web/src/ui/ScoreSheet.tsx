import { HABITATS, WILDLIFE } from '@cascadia/core';
import type { ScoreResult, ScoreSheet as PlayerScore } from '@cascadia/core';
import { HABITAT_COLOR, wildlifeColors } from './hexDraw.tsx';
import { Icon } from './Icon.tsx';

const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);

const wildlifeTotal = (p: PlayerScore) => WILDLIFE.reduce((sum, w) => sum + p.wildlife[w], 0);
const habitatTotal = (p: PlayerScore) => HABITATS.reduce((sum, h) => sum + p.habitat[h].largest + p.habitat[h].bonus, 0);

/** End-of-game breakdown laid out like the printed score pad: wildlife, then habitats (largest
 *  area with the majority bonus in the corner), each with a subtotal, then nature tokens and the total. */
export function ScoreSheet({ result, names }: { result: ScoreResult; names: string[] }) {
  const winners = result.ranking[0] ?? [];
  const headline =
    winners.length === 1 ? `${names[winners[0]!]} wins!` : `Shared win: ${winners.map((w) => names[w]).join(' & ')}`;
  // R16: say so when the win came from the nature-token tie-break
  const top = result.players[winners[0] ?? 0]!.total;
  const tieBroken = winners.length === 1 && result.players.filter((p) => p.total === top).length > 1;
  const won = (i: number) => (winners.includes(i) ? 'winner' : undefined);

  return (
    <section className="score-sheet" aria-label="Final scores">
      <h2>{headline}</h2>
      {tieBroken && <p className="muted small">Tied on points; more nature tokens left wins.</p>}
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
            {WILDLIFE.map((w) => (
              <tr key={w}>
                <th scope="row">
                  <span className="row-label">
                    <span className="score-token" style={{ background: wildlifeColors(w).bg, color: wildlifeColors(w).ink }}>
                      <Icon name={w} />
                    </span>
                    {cap(w)}
                  </span>
                </th>
                {result.players.map((p, i) => (
                  <td key={i}>{p.wildlife[w]}</td>
                ))}
              </tr>
            ))}
            <tr className="subtotal">
              <th scope="row">Wildlife</th>
              {result.players.map((p, i) => (
                <td key={i}>{wildlifeTotal(p)}</td>
              ))}
            </tr>
          </tbody>

          <tbody>
            {HABITATS.map((h) => (
              <tr key={h}>
                <th scope="row">
                  <span className="row-label">
                    <span className="score-hex" style={{ background: HABITAT_COLOR[h] }} />
                    {cap(h)}
                  </span>
                </th>
                {result.players.map((p, i) => (
                  <td key={i}>
                    <span className="habitat-cell">
                      <span>{p.habitat[h].largest}</span>
                      <span
                        className={`bonus-box ${p.habitat[h].bonus > 0 ? 'has-bonus' : ''}`}
                        aria-label={p.habitat[h].bonus > 0 ? `plus ${p.habitat[h].bonus} bonus` : 'no bonus'}
                      >
                        {p.habitat[h].bonus > 0 ? p.habitat[h].bonus : '–'}
                      </span>
                    </span>
                  </td>
                ))}
              </tr>
            ))}
            <tr className="subtotal">
              <th scope="row">Habitats</th>
              {result.players.map((p, i) => (
                <td key={i}>{habitatTotal(p)}</td>
              ))}
            </tr>
          </tbody>

          <tbody>
            <tr>
              <th scope="row">
                <span className="row-label">
                  <span className="score-token nature">
                    <Icon name="nature" />
                  </span>
                  Nature tokens
                </span>
              </th>
              {result.players.map((p, i) => (
                <td key={i}>{p.nature}</td>
              ))}
            </tr>
          </tbody>

          <tfoot>
            <tr className="total">
              <th scope="row">Total</th>
              {result.players.map((p, i) => (
                <td key={i} className={won(i)}>
                  {p.total}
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
