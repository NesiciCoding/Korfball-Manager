import type { ReactNode } from 'react';

/** Isometric projection in metres: x runs right-down, z runs left-down, y is up. */
export function iso(x: number, y: number, z: number): [number, number] {
  return [(x - z) * 0.866, (x + z) * 0.5 - y];
}

const pts = (list: Array<[number, number, number]>) => list.map((p) => iso(...p).map((n) => n.toFixed(2)).join(',')).join(' ');

export function Quad({ points, fill, stroke = 'none', opacity, dash }: {
  points: Array<[number, number, number]>;
  fill: string;
  stroke?: string;
  opacity?: number;
  dash?: string;
}) {
  return <polygon points={pts(points)} fill={fill} stroke={stroke} strokeWidth={0.18} opacity={opacity} strokeDasharray={dash} />;
}

/** A box seen from the front-right: top, the +z face and the +x face. */
export function Box({ x, z, w, d, y = 0, h, color, opacity }: {
  x: number;
  z: number;
  w: number;
  d: number;
  y?: number;
  h: number;
  color: string;
  opacity?: number;
}) {
  const x1 = x + w;
  const z1 = z + d;
  const top = y + h;
  return (
    <g opacity={opacity}>
      <Quad points={[[x, top, z], [x1, top, z], [x1, top, z1], [x, top, z1]]} fill={color} />
      <Quad points={[[x, y, z1], [x1, y, z1], [x1, top, z1], [x, top, z1]]} fill={color} />
      <Quad points={[[x, y, z1], [x1, y, z1], [x1, top, z1], [x, top, z1]]} fill="#000" opacity={0.22} />
      <Quad points={[[x1, y, z], [x1, y, z1], [x1, top, z1], [x1, top, z]]} fill={color} />
      <Quad points={[[x1, y, z], [x1, y, z1], [x1, top, z1], [x1, top, z]]} fill="#000" opacity={0.38} />
    </g>
  );
}

export function Line({ from, to, color, width = 0.2, dash }: {
  from: [number, number, number];
  to: [number, number, number];
  color: string;
  width?: number;
  dash?: string;
}) {
  const [x1, y1] = iso(...from);
  const [x2, y2] = iso(...to);
  return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={width} strokeDasharray={dash} strokeLinecap="round" />;
}

/** A clickable, keyboard-focusable part of the drawing. Unbuilt parts are drawn as ghosts. */
export function Hotspot({ label, selected, onSelect, anchor, icon, built, children }: {
  label: string;
  selected: boolean;
  onSelect: () => void;
  anchor: [number, number, number];
  icon: string;
  built: boolean;
  children?: ReactNode;
}) {
  const [cx, cy] = iso(...anchor);
  return (
    <g
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-pressed={selected}
      className="km-hotspot"
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect();
        }
      }}
    >
      <title>{label}</title>
      {children}
      <circle cx={cx} cy={cy} r={1.9} fill={selected ? 'var(--km-accent)' : 'var(--km-bg-elevated)'} stroke={built ? 'var(--km-accent)' : 'var(--km-text-muted)'} strokeWidth={0.3} strokeDasharray={built ? undefined : '0.8 0.5'} />
      <text x={cx} y={cy + 0.75} textAnchor="middle" fontSize={2.1}>{icon}</text>
    </g>
  );
}
