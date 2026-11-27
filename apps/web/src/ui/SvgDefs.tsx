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

        {/* Terrain textures, drawn over each habitat's colour (see TileShape). Faint on purpose,
            so tokens and chips stay easy to read. */}
        <pattern id="tex-mountain" width="22" height="18" patternUnits="userSpaceOnUse">
          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d="M1 15 L6.5 6 L12 15" stroke="rgba(30,35,40,0.28)" strokeWidth="1.2" />
            <path d="M4.6 9 L6.5 6 L8.4 9" stroke="rgba(255,255,255,0.6)" strokeWidth="1.2" />
            <path d="M11 9 L15 3 L19 9" stroke="rgba(30,35,40,0.22)" strokeWidth="1" />
            <path d="M13.8 5 L15 3 L16.2 5" stroke="rgba(255,255,255,0.5)" strokeWidth="1" />
          </g>
        </pattern>
        <pattern id="tex-forest" width="18" height="16" patternUnits="userSpaceOnUse">
          <g fill="rgba(10,35,20,0.32)">
            <path d="M4.5 1.5 L8 8 L1 8 Z" />
            <rect x="4" y="8" width="1" height="2" />
            <path d="M13.5 8.5 L17 15 L10 15 Z" />
          </g>
          <path d="M4.5 3 L6.3 6.4" stroke="rgba(255,255,255,0.12)" strokeWidth="0.8" />
        </pattern>
        <pattern id="tex-prairie" width="16" height="12" patternUnits="userSpaceOnUse">
          <g stroke="rgba(110,80,20,0.35)" strokeWidth="0.9" strokeLinecap="round" fill="none">
            <path d="M3 10 Q3.3 7 2.2 5.5" />
            <path d="M4.5 10 Q4.6 6.5 5.6 5" />
            <path d="M11 5 Q11.2 2.5 10.3 1.2" />
            <path d="M12.3 5 Q12.4 2.2 13.4 1" />
          </g>
        </pattern>
        <pattern id="tex-wetland" width="20" height="16" patternUnits="userSpaceOnUse">
          <g stroke="rgba(30,60,30,0.38)" strokeWidth="0.9" strokeLinecap="round" fill="none">
            <path d="M4 13 L4 5" />
            <path d="M6.5 13 Q6.5 8 8.5 6" />
          </g>
          <ellipse cx="4" cy="5.5" rx="1" ry="2" fill="rgba(90,55,30,0.5)" />
          <path d="M11 14 h6 M13 11.5 h4" stroke="rgba(255,255,255,0.35)" strokeWidth="0.9" strokeLinecap="round" />
        </pattern>
        <pattern id="tex-river" width="18" height="10" patternUnits="userSpaceOnUse">
          <path
            d="M0 5 Q4.5 2 9 5 T18 5"
            fill="none"
            stroke="rgba(255,255,255,0.35)"
            strokeWidth="1"
            strokeLinecap="round"
          />
        </pattern>
      </defs>
    </svg>
  );
}
