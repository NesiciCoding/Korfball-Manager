import { useEffect, useRef, useState } from 'react';
import {
  clampSpot,
  playFamiliarity,
  PLAY_BOUNDS,
  PLAY_SLOT_LABELS,
  READY_PLAYS,
  testPlay,
} from '../../engine';
import type { Club, Play, PlaySpot, PlayTestRow, TeamTactics, VakId } from '../../engine';

const MAX_PLAYS = 8;
const MAX_STEPS = 6;
const MAX_PER_VAK = 3;
const SHORT = ['W1', 'W2', 'M1', 'M2'];
const DEFENSE_NAMES = { standard: 'Standard', front: 'Front', zone_switch: 'Zone-switch' };
const BUTTON = 'rounded border px-2 py-1 text-[11px] font-semibold disabled:opacity-40';
const buttonStyle = { borderColor: 'var(--km-border)', backgroundColor: 'var(--km-surface)' };
const muted = { color: 'var(--km-text-muted)' };

const uid = () => `play-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;

const newPlay = (index: number): Play => ({
  id: uid(),
  name: `Play ${index}`,
  steps: [
    {
      ball: 0,
      spots: [
        { towards: 6, side: -4 },
        { towards: 6, side: 4 },
        { towards: -1.5, side: 0 },
        { towards: 8, side: 0 },
      ],
    },
  ],
});

interface Props {
  club: Club;
  opponent: Club | undefined;
  draft: TeamTactics;
  onChange: (next: TeamTactics) => void;
}

/** Half court seen from the centre line, korf at the top. */
function Court({
  play,
  step,
  spots,
  ball,
  onMove,
}: {
  play: Play;
  step: number;
  spots: PlaySpot[];
  ball: number;
  onMove?: (slot: number, spot: PlaySpot) => void;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const dragging = useRef<number | null>(null);
  const before = step > 0 ? play.steps[step - 1] : undefined;
  const top = PLAY_BOUNDS.towards.min - 0.5;

  const toSpot = (clientX: number, clientY: number): PlaySpot | null => {
    const matrix = svg.current?.getScreenCTM();
    if (!matrix) return null;
    const p = new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse());
    return clampSpot({ side: p.x, towards: p.y });
  };

  return (
    <svg
      ref={svg}
      viewBox={`-10 ${top} 20 20`}
      className="w-full max-w-md rounded-lg"
      style={{ backgroundColor: '#2f6fa8', touchAction: 'none', userSelect: 'none' }}
      role="group"
      aria-label="Half court. The korf is near the top, the centre line at the bottom."
      onPointerMove={(e) => {
        if (dragging.current === null || !onMove) return;
        const spot = toSpot(e.clientX, e.clientY);
        if (spot) onMove(dragging.current, spot);
      }}
      onPointerUp={() => (dragging.current = null)}
      onPointerCancel={() => (dragging.current = null)}
    >
      <rect x={-10} y={top} width={20} height={20} fill="none" stroke="#fff" strokeWidth={0.15} />
      <circle cx={0} cy={0} r={0.35} fill="none" stroke="#facc15" strokeWidth={0.18} />
      <circle cx={0} cy={0} r={2.5} fill="none" stroke="#fff" strokeOpacity={0.4} strokeWidth={0.08} strokeDasharray="0.4 0.4" />
      {before &&
        spots.map((s, i) => (
          <line key={i} x1={before.spots[i]!.side} y1={before.spots[i]!.towards} x2={s.side} y2={s.towards} stroke="#fff" strokeWidth={0.12} strokeDasharray="0.35 0.25" />
        ))}
      {before && before.ball !== ball && spots[before.ball] && spots[ball] && (
        <line x1={spots[before.ball]!.side} y1={spots[before.ball]!.towards} x2={spots[ball]!.side} y2={spots[ball]!.towards} stroke="#facc15" strokeWidth={0.18} />
      )}
      {step === play.steps.length - 1 && spots[ball] && (
        <line x1={spots[ball]!.side} y1={spots[ball]!.towards} x2={0} y2={0} stroke="#f87171" strokeWidth={0.18} strokeDasharray="0.6 0.3" />
      )}
      {spots.map((s, i) => (
        <g
          key={i}
          transform={`translate(${s.side} ${s.towards})`}
          tabIndex={onMove ? 0 : undefined}
          role={onMove ? 'button' : undefined}
          aria-label={`${PLAY_SLOT_LABELS[i]}${i === ball ? ', has the ball' : ''}: ${s.towards} metres towards the centre line, ${s.side} metres to the side. Arrow keys move.`}
          style={{ cursor: onMove ? 'grab' : 'default' }}
          onPointerDown={(e) => {
            if (!onMove) return;
            dragging.current = i;
            svg.current?.setPointerCapture(e.pointerId);
          }}
          onKeyDown={(e) => {
            const move = { ArrowUp: [-0.5, 0], ArrowDown: [0.5, 0], ArrowLeft: [0, -0.5], ArrowRight: [0, 0.5] }[e.key];
            if (!move || !onMove) return;
            e.preventDefault();
            onMove(i, clampSpot({ towards: s.towards + move[0]!, side: s.side + move[1]! }));
          }}
        >
          <circle r={0.85} fill={i < 2 ? '#f472b6' : '#f8fafc'} stroke={i === ball ? '#facc15' : '#0f172a'} strokeWidth={i === ball ? 0.3 : 0.1} />
          <text textAnchor="middle" dy={0.28} fontSize={0.75} fontWeight={700} fill="#0f172a" style={{ pointerEvents: 'none' }}>
            {SHORT[i]}
          </text>
        </g>
      ))}
    </svg>
  );
}

export function PlaybookEditor({ club, opponent, draft, onChange }: Props) {
  const playbook = draft.playbook ?? [];
  const [openId, setOpenId] = useState<string | null>(playbook[0]?.id ?? null);
  const [stepIndex, setStepIndex] = useState(0);
  /** Preview position in steps; null when not playing. */
  const [preview, setPreview] = useState<number | null>(null);
  const [test, setTest] = useState<{ id: string; rows: PlayTestRow[] } | null>(null);
  const play = playbook.find((p) => p.id === openId) ?? playbook[0];
  const step = play ? Math.min(stepIndex, play.steps.length - 1) : 0;

  useEffect(() => {
    if (preview === null || !play) return;
    const last = play.steps.length - 1;
    // With reduced motion the preview jumps from step to step.
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(
      () => setPreview(preview >= last + 0.6 ? null : preview + (still ? 1 : 0.04)),
      still ? 1000 : 40,
    );
    return () => window.clearTimeout(timer);
  }, [preview, play]);

  const save = (book: Play[], removedId?: string) => {
    setTest(null);
    const next: TeamTactics = { ...draft, playbook: book };
    if (removedId) {
      const strip = (vak: VakId) => ({
        ...draft.vakTactics[vak],
        plays: draft.vakTactics[vak].plays?.filter((p) => p.id !== removedId),
      });
      next.vakTactics = { vak1: strip('vak1'), vak2: strip('vak2') };
    }
    onChange(next);
  };
  const edit = (change: (p: Play) => void) => {
    if (!play) return;
    const copy = structuredClone(play);
    change(copy);
    save(playbook.map((p) => (p.id === copy.id ? copy : p)));
  };
  const add = (p: Play) => {
    save([...playbook, p]);
    setOpenId(p.id);
    setStepIndex(0);
  };
  const setVakPlay = (vak: VakId, weight: number) => {
    if (!play) return;
    const others = (draft.vakTactics[vak].plays ?? []).filter((p) => p.id !== play.id);
    const plays = weight > 0 ? [...others, { id: play.id, weight }] : others;
    onChange({ ...draft, vakTactics: { ...draft.vakTactics, [vak]: { ...draft.vakTactics[vak], plays } } });
  };

  let spots: PlaySpot[] = play?.steps[step]?.spots ?? [];
  let ball = play?.steps[step]?.ball ?? 0;
  let shownStep = step;
  if (play && preview !== null) {
    const last = play.steps.length - 1;
    const from = Math.min(Math.floor(preview), last);
    const to = Math.min(from + 1, last);
    const share = Math.min(1, preview - from);
    spots = play.steps[from]!.spots.map((s, i) => ({
      towards: s.towards + (play.steps[to]!.spots[i]!.towards - s.towards) * share,
      side: s.side + (play.steps[to]!.spots[i]!.side - s.side) * share,
    }));
    ball = play.steps[share > 0.5 ? to : from]!.ball;
    shownStep = from;
  }

  const unusedReady = READY_PLAYS.filter((r) => !playbook.some((p) => p.id === r.id));

  return (
    <section
      className="km-card rounded-lg border"
      style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
      aria-label="Playbook"
    >
      <h2 className="text-xs font-bold uppercase tracking-wider" style={muted}>
        Playbook
      </h2>
      <p className="mt-1 text-[11px]" style={muted}>
        Design where your four attackers go. The last ball carrier shoots if free; otherwise the team plays on freely.
        New plays are run loosely until practised. Save tactics to keep your changes.
      </p>

      <div className="mt-2 flex flex-wrap gap-1.5">
        {playbook.map((p) => (
          <button
            key={p.id}
            type="button"
            className={BUTTON}
            aria-pressed={p.id === play?.id}
            style={p.id === play?.id ? { backgroundColor: 'var(--km-accent)', color: 'var(--km-accent-ink)', borderColor: 'var(--km-accent)' } : buttonStyle}
            onClick={() => {
              setOpenId(p.id);
              setStepIndex(0);
              setPreview(null);
            }}
          >
            {p.name}
          </button>
        ))}
        <button type="button" className={BUTTON} style={buttonStyle} disabled={playbook.length >= MAX_PLAYS} onClick={() => add(newPlay(playbook.length + 1))}>
          + New play
        </button>
        {unusedReady.map((r) => (
          <button key={r.id} type="button" className={BUTTON} style={buttonStyle} disabled={playbook.length >= MAX_PLAYS} onClick={() => add(structuredClone(r) as Play)}>
            + {r.name}
          </button>
        ))}
      </div>

      {play && (
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <Court
            play={play}
            step={shownStep}
            spots={spots}
            ball={ball}
            onMove={
              preview === null
                ? (slot, spot) => edit((p) => (p.steps[step]!.spots[slot] = spot))
                : undefined
            }
          />
          <div className="space-y-3 text-xs">
            <label className="block">
              <span className="font-semibold">Name</span>
              <input
                value={play.name}
                maxLength={30}
                onChange={(e) => edit((p) => (p.name = e.target.value))}
                className="mt-1 block w-full rounded border px-2 py-1"
                style={buttonStyle}
              />
            </label>
            <div>
              <div className="font-semibold">Steps</div>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {play.steps.map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    className={BUTTON}
                    aria-pressed={i === step}
                    style={i === step ? { backgroundColor: 'var(--km-accent)', color: 'var(--km-accent-ink)', borderColor: 'var(--km-accent)' } : buttonStyle}
                    onClick={() => {
                      setStepIndex(i);
                      setPreview(null);
                    }}
                  >
                    {i + 1}
                  </button>
                ))}
                <button
                  type="button"
                  className={BUTTON}
                  style={buttonStyle}
                  disabled={play.steps.length >= MAX_STEPS}
                  onClick={() => {
                    edit((p) => p.steps.splice(step + 1, 0, structuredClone(p.steps[step]!)));
                    setStepIndex(step + 1);
                  }}
                >
                  + Step
                </button>
                <button
                  type="button"
                  className={BUTTON}
                  style={buttonStyle}
                  disabled={play.steps.length <= 1}
                  onClick={() => {
                    edit((p) => p.steps.splice(step, 1));
                    setStepIndex(Math.max(0, step - 1));
                  }}
                >
                  Remove step
                </button>
                <button type="button" className={BUTTON} style={buttonStyle} disabled={play.steps.length < 2} onClick={() => setPreview(preview === null ? 0 : null)}>
                  {preview === null ? '▶ Preview' : 'Stop preview'}
                </button>
              </div>
            </div>
            <fieldset>
              <legend className="font-semibold">Ball in step {step + 1}</legend>
              <div className="mt-1 flex flex-wrap gap-3">
                {PLAY_SLOT_LABELS.map((label, i) => (
                  <label key={label} className="inline-flex items-center gap-1">
                    <input type="radio" name="play-ball" checked={play.steps[step]!.ball === i} onChange={() => edit((p) => (p.steps[step]!.ball = i))} />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>
            <div>
              <div className="font-semibold">Use in matches</div>
              {(['vak1', 'vak2'] as const).map((vak, i) => {
                const chosen = draft.vakTactics[vak].plays ?? [];
                const weight = chosen.find((p) => p.id === play.id)?.weight ?? 0;
                return (
                  <label key={vak} className="mt-1 flex items-center gap-2">
                    Vak {i + 1}
                    <select
                      value={weight}
                      onChange={(e) => setVakPlay(vak, Number(e.target.value))}
                      className="rounded border px-2 py-1"
                      style={buttonStyle}
                    >
                      <option value={0}>Not used</option>
                      <option value={1} disabled={!weight && chosen.length >= MAX_PER_VAK}>Rarely</option>
                      <option value={2} disabled={!weight && chosen.length >= MAX_PER_VAK}>Sometimes</option>
                      <option value={3} disabled={!weight && chosen.length >= MAX_PER_VAK}>Often</option>
                    </select>
                  </label>
                );
              })}
              <p className="mt-1 text-[11px]" style={muted}>
                Up to {MAX_PER_VAK} plays per vak. Familiarity: {playFamiliarity(club, play.id)}/100.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                className={BUTTON}
                style={buttonStyle}
                disabled={!opponent}
                onClick={() => opponent && setTest({ id: play.id, rows: testPlay(play, club, opponent) })}
              >
                Test against {opponent ? opponent.name : 'next opponent'}
              </button>
              <button
                type="button"
                className={BUTTON}
                style={buttonStyle}
                onClick={() => {
                  save(playbook.filter((p) => p.id !== play.id), play.id);
                  setOpenId(null);
                }}
              >
                Delete play
              </button>
            </div>
            {test?.id === play.id && (
              <table className="w-full text-left" aria-label="Test results over four matches">
                <thead style={muted}>
                  <tr>
                    <th>Defence</th>
                    <th>Called</th>
                    <th>Free shots</th>
                    <th>Goals</th>
                  </tr>
                </thead>
                <tbody>
                  {test.rows.map((r) => (
                    <tr key={r.defense}>
                      <td>{DEFENSE_NAMES[r.defense]}</td>
                      <td>{r.called}</td>
                      <td>{r.freeShots}</td>
                      <td>{r.goals}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
