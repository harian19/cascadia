import { HABITATS, WILDLIFE } from '@cascadia/core';
import type { ScoreResult } from '@cascadia/core';
import { HABITAT_COLOR } from './hexDraw.tsx';
import { Icon } from './Icon.tsx';

const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);

export function ScoreSheet({ result, names }: { result: ScoreResult; names: string[] }) {
  const winners = result.ranking[0] ?? [];
  const headline =
    winners.length === 1 ? `${names[winners[0]!]} wins!` : `Shared win: ${winners.map((w) => names[w]).join(' & ')}`;
  // R16: say so when the win came from the nature-token tie-break
  const top = result.players[winners[0] ?? 0]!.total;
  const tieBroken = winners.length === 1 && result.players.filter((p) => p.total === top).length > 1;
  return (
    <section className="score-sheet" aria-label="Final scores">
      <h2>{headline}</h2>
      {tieBroken && <p className="muted small">Tied on points; more nature tokens left wins.</p>}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Category</th>
              {names.map((n) => (
                <th scope="col" key={n}>
                  {n}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {WILDLIFE.map((w) => (
              <tr key={w}>
                <th scope="row">
                  <Icon name={w} /> {cap(w)}
                </th>
                {result.players.map((p, i) => (
                  <td key={i}>{p.wildlife[w]}</td>
                ))}
              </tr>
            ))}
            {HABITATS.map((h) => (
              <tr key={h}>
                <th scope="row">
                  <span className="swatch" style={{ background: HABITAT_COLOR[h] }} /> {cap(h)}
                </th>
                {result.players.map((p, i) => (
                  <td key={i}>
                    {p.habitat[h].largest}
                    {p.habitat[h].bonus > 0 && <span className="bonus"> +{p.habitat[h].bonus}</span>}
                  </td>
                ))}
              </tr>
            ))}
            <tr>
              <th scope="row">Nature tokens</th>
              {result.players.map((p, i) => (
                <td key={i}>{p.nature}</td>
              ))}
            </tr>
            <tr className="total">
              <th scope="row">Total</th>
              {result.players.map((p, i) => (
                <td key={i}>{p.total}</td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}
