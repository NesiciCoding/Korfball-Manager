import type { ClubIdentity, Gender } from '../../engine';

export function ClubBadge({
  identity,
  size = 28,
}: {
  identity: ClubIdentity;
  size?: number;
}) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-md font-bold tracking-tight shadow-sm select-none"
      style={{
        width: size,
        height: size,
        fontSize: Math.max(8, Math.round(size * 0.34)),
        backgroundColor: identity.primaryColor,
        color: identity.secondaryColor,
        border: '1px solid rgba(255,255,255,0.22)',
      }}
      aria-hidden="true"
    >
      {identity.code}
    </span>
  );
}

export function GenderBadge({
  gender,
  showSymbol = true,
}: {
  gender: Gender;
  showSymbol?: boolean;
}) {
  const isF = gender === 'F';
  return (
    <span
      className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide"
      style={{
        backgroundColor: isF ? 'rgba(244,114,182,0.16)' : 'rgba(56,189,248,0.16)',
        color: isF ? 'var(--km-female)' : 'var(--km-male)',
        border: `1px solid ${isF ? 'var(--km-female)' : 'var(--km-male)'}`,
      }}
      title={isF ? 'Female' : 'Male'}
      aria-label={isF ? 'Female' : 'Male'}
    >
      {showSymbol && <span aria-hidden="true">{isF ? '♀' : '♂'}</span>}
      <span>{gender}</span>
    </span>
  );
}

export function RatingPill({ value }: { value: number }) {
  let bg = 'rgba(148,163,184,0.18)';
  let color = 'var(--km-text)';
  if (value >= 75) {
    bg = 'rgba(34,197,94,0.2)';
    color = 'var(--km-good)';
  } else if (value >= 63) {
    bg = 'rgba(245,158,11,0.2)';
    color = 'var(--km-warn)';
  } else if (value < 52) {
    bg = 'rgba(239,68,68,0.16)';
    color = 'var(--km-bad)';
  }
  return (
    <span
      className="inline-flex min-w-[2rem] items-center justify-center rounded px-1.5 py-0.5 font-mono text-xs font-bold tabular-nums"
      style={{ backgroundColor: bg, color }}
    >
      {value}
    </span>
  );
}

export function MatchRatingPill({ value }: { value: number }) {
  let bg = 'rgba(148,163,184,0.18)';
  let color = 'var(--km-text)';
  if (value >= 7.5) {
    bg = 'rgba(34,197,94,0.2)';
    color = 'var(--km-good)';
  } else if (value >= 6.5) {
    bg = 'rgba(245,158,11,0.2)';
    color = 'var(--km-warn)';
  } else if (value < 5.5) {
    bg = 'rgba(239,68,68,0.16)';
    color = 'var(--km-bad)';
  }
  return (
    <span
      className="inline-flex min-w-[2.4rem] items-center justify-center rounded px-1.5 py-0.5 font-mono text-xs font-bold tabular-nums"
      style={{ backgroundColor: bg, color }}
      title="Match rating (1.0 to 10.0)"
    >
      {value.toFixed(1)}
    </span>
  );
}

export function RoleTag({ role }: { role: string }) {
  const labels: Record<string, { short: string; label: string }> = {
    shooter: { short: 'SHT', label: 'Shooter' },
    rebounder: { short: 'REB', label: 'Rebounder' },
    playmaker: { short: 'PLY', label: 'Playmaker' },
    allrounder: { short: 'ALL', label: 'All-rounder' },
  };
  const info = labels[role] ?? { short: role.slice(0, 3).toUpperCase(), label: role };
  return (
    <span
      className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
      style={{
        backgroundColor: 'var(--km-surface-hover)',
        color: 'var(--km-text-muted)',
        border: '1px solid var(--km-border)',
      }}
      title={info.label}
    >
      {info.short}
    </span>
  );
}
