/**
 * Shared SVG definitions (filters, patterns), mounted once per page. Every inline <svg> in the
 * document can refer to them by id, e.g. filter="url(#token-shadow)".
 * Kept in a zero-size svg rather than display:none, which stops patterns rendering in some browsers.
 */
export function SvgDefs() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden focusable="false">
      <defs>
        {/* Soft shadow under a wooden token, so it reads as sitting on top of the tile. */}
        <filter id="token-shadow" x="-50%" y="-50%" width="200%" height="200%">
          <feDropShadow dx="0" dy="1.6" stdDeviation="1.6" floodColor="#000" floodOpacity="0.55" />
        </filter>
      </defs>
    </svg>
  );
}
