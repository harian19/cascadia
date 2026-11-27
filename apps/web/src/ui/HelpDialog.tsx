import { Dialog } from './Dialog.tsx';
import { HowATurnWorks, Legend } from './Legend.tsx';

const CONTROLS: [keys: string, what: string][] = [
  ['Click', 'Pick from the market, then click a highlighted space to place'],
  ['Drag a piece', "Drag a market tile or token onto a highlighted space; drag this turn's tile or token to move it"],
  ['R / Shift+R', 'Turn the tile clockwise / anticlockwise (also while dragging)'],
  ['Esc', 'Start your turn again'],
  ['Drag the board, scroll, pinch', 'Move and zoom the board (or use + / − / fit)'],
  ['Tab, Enter', 'Play with the keyboard: move between spaces and choose'],
  ['Hover', 'Point at any tile or token to see what it is'],
];

/** "How to play": the turn steps, a full legend, and the controls. */
export function HelpDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="How to play" wide>
      <section className="help-section">
        <h3>A turn</h3>
        <HowATurnWorks />
      </section>
      <section className="help-section">
        <h3>What you see</h3>
        <Legend detailed />
      </section>
      <section className="help-section">
        <h3>Controls</h3>
        <table className="controls-table">
          <tbody>
            {CONTROLS.map(([keys, what]) => (
              <tr key={keys}>
                <th scope="row">
                  <kbd>{keys}</kbd>
                </th>
                <td>{what}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <p className="muted small">Scoring cards: click any card in the left column for its rules and points.</p>
    </Dialog>
  );
}
