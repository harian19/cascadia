import { ICONS, ICON_VIEWBOX } from './icons.generated.ts';
import type { IconName } from './icons.generated.ts';

export type { IconName };

/** Inline SVG icon for HTML contexts. Decorative unless a `label` is given. */
export function Icon({ name, size = '1.25em', label }: { name: IconName; size?: string | number; label?: string }) {
  return (
    <svg
      viewBox={ICON_VIEWBOX}
      width={size}
      height={size}
      fill="currentColor"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      style={{ verticalAlign: '-0.2em', flex: 'none' }}
    >
      {ICONS[name].paths.map((d, i) => (
        <path key={i} d={d} />
      ))}
    </svg>
  );
}

/** The same icon positioned inside an existing SVG (centred on cx, cy). */
export function SvgIcon({ name, cx, cy, size, color }: { name: IconName; cx: number; cy: number; size: number; color: string }) {
  return (
    <svg x={cx - size / 2} y={cy - size / 2} width={size} height={size} viewBox={ICON_VIEWBOX} fill={color} aria-hidden>
      {ICONS[name].paths.map((d, i) => (
        <path key={i} d={d} />
      ))}
    </svg>
  );
}
