import { useEffect, useRef, useState } from 'react';
import { SLIDER_HINTS } from '../sliderHints';
import {
  homeCrowd,
  venueEffects,
  buildDefaultTactics,
  findClubById,
  findCompetitionForFixture,
  findFixture,
  formatClock,
  getCupCompetition,
  isDerbyClubs,
  KorfballMatchSimulator,
  RULES,
  validateTeamTactics,
} from '../../engine';
import type {
  AttackStyle,
  Club,
  DefenseStyle,
  Fixture,
  FreePassPlay,
  MatchEvent,
  MatchResult,
  Player,
  TeamTactics,
  VakId,
} from '../../engine';
import { useGameStore } from '../../state/gameStore';
import { ClubBadge, GenderBadge, MatchRatingPill } from '../components/Badges';
import { IconPause, IconPlay } from '../components/Icons';
import { PitchCanvas } from '../pitch/PitchCanvas';
import { Match3D } from '../match3d/Match3D';
import { timeLeft } from '../match3d/motion';
import { webglAvailable } from '../webgl';

type SpeedMultiplier = 1 | 2 | 4 | 10;

/** Real milliseconds between two simulation ticks at each speed. */
const TICK_MS: Record<SpeedMultiplier, number> = { 1: 650, 2: 320, 4: 150, 10: 55 };

interface BannerState {
  id: number;
  label: string;
  sub: string;
  tone: 'goal' | 'swap' | 'info';
}

function buildSeed(worldSeed: number, fixtureId: string): number {
  let h = worldSeed ^ 0x9e3779b9;
  for (let i = 0; i < fixtureId.length; i++) {
    h = Math.imul(h ^ fixtureId.charCodeAt(i), 0x85ebca6b);
  }
  return (h >>> 0) || 424242;
}

export function MatchDayView() {
  const activeSave = useGameStore((s) => s.activeSave);
  const settings = useGameStore((s) => s.settings);
  const liveFixtureId = useGameStore((s) => s.liveFixtureId);
  const getNextFixture = useGameStore((s) => s.getNextFixtureForManagedClub);
  const recordCompletedMatch = useGameStore((s) => s.recordCompletedMatch);
  const setActiveTab = useGameStore((s) => s.setActiveTab);

  const simRef = useRef<KorfballMatchSimulator | null>(null);
  const lastEventRef = useRef<MatchEvent | undefined>(undefined);
  const bannerCounterRef = useRef(0);

  const [tick, setTick] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<SpeedMultiplier>(4);
  const [eventFilter, setEventFilter] = useState<'all' | 'key'>('key');
  const [completedResult, setCompletedResult] = useState<MatchResult | null>(null);
  const [savedFlag, setSavedFlag] = useState(false);
  const [banner, setBanner] = useState<BannerState | null>(null);
  const [camera3d, setCamera3d] = useState<'broadcast' | 'orbit'>('broadcast');
  const [no3d, setNo3d] = useState(false);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const [flashKind, setFlashKind] = useState<'goal_home' | 'goal_away' | 'defended' | 'vak_swap' | null>(null);
  const [coachTab, setCoachTab] = useState<'tactics' | 'subs' | 'matchups'>('tactics');
  const [subVak, setSubVak] = useState<VakId>('vak1');
  const [subOutId, setSubOutId] = useState<string>('');
  const [subInId, setSubInId] = useState<string>('');
  const [coachNotice, setCoachNotice] = useState<string | null>(null);

  // Locate active fixture in any competition (league, playoffs or cup).
  let fixture: Fixture | null = null;
  if (activeSave) {
    const targetId = liveFixtureId ?? getNextFixture()?.id ?? null;
    if (targetId) {
      fixture = findFixture(activeSave.world, targetId) ?? null;
    }
  }

  const cupName = activeSave ? (getCupCompetition(activeSave.world)?.name ?? 'National Cup') : 'National Cup';
  const fixtureComp = activeSave && fixture ? findCompetitionForFixture(activeSave.world, fixture.id) : undefined;
  const homeClub = activeSave && fixture ? findClubById(activeSave.world, fixture!.homeClubId) ?? null : null;
  const awayClub = activeSave && fixture ? findClubById(activeSave.world, fixture!.awayClubId) ?? null : null;
  const managedSide: 'home' | 'away' | null =
    activeSave && fixture
      ? fixture.homeClubId === activeSave.managedClubId
        ? 'home'
        : fixture.awayClubId === activeSave.managedClubId
          ? 'away'
          : null
      : null;

  // Initialize simulator once per fixture launch.
  useEffect(() => {
    if (!activeSave || !fixture || !homeClub || !awayClub || fixture.played) {
      simRef.current = null;
      return;
    }
    const healthyM = (c: Club) => c.roster.filter((p) => p.gender === 'M' && p.injuryMatches === 0).length;
    const healthyF = (c: Club) => c.roster.filter((p) => p.gender === 'F' && p.injuryMatches === 0).length;
    const homeTactics = validateTeamTactics(homeClub.roster, homeClub.defaultTactics).valid
      ? homeClub.defaultTactics
      : healthyM(homeClub) >= 4 && healthyF(homeClub) >= 4
        ? buildDefaultTactics(homeClub.roster, homeClub.defaultTactics)
        : undefined;
    const awayTactics = validateTeamTactics(awayClub.roster, awayClub.defaultTactics).valid
      ? awayClub.defaultTactics
      : healthyM(awayClub) >= 4 && healthyF(awayClub) >= 4
        ? buildDefaultTactics(awayClub.roster, awayClub.defaultTactics)
        : undefined;
    let sim: KorfballMatchSimulator;
    try {
      sim = new KorfballMatchSimulator(
        homeClub,
        awayClub,
        {
          seed: buildSeed(activeSave.world.seed, fixture.id),
          allowDraw: fixture.stage === 'regular',
          recordFrames: false,
          autoSubsHome: managedSide !== 'home',
          autoSubsAway: managedSide !== 'away',
        },
        homeTactics,
        awayTactics,
      );
    } catch (e) {
      simRef.current = null;
      setCoachNotice(e instanceof Error ? e.message : 'Could not start this match. Check your squad for injuries.');
      return;
    }
    simRef.current = sim;
    lastEventRef.current = undefined;
    setCompletedResult(null);
    setSavedFlag(false);
    setPlaying(false);
    setBanner(null);
    setFlashKind(null);
    setCoachNotice(null);
    setTick((t) => t + 1);
  }, [fixture?.id, activeSave?.id]);

  // Helper to detect dramatic broadcast events.
  const inspectNewEvents = (events: MatchEvent[]) => {
    // The live state only holds the last 60 events, so compare the newest one, not the count.
    const latest = events[events.length - 1];
    if (!latest || latest === lastEventRef.current) return;
    lastEventRef.current = latest;

    if (latest.type === 'goal' || latest.type === 'penalty_scored') {
      const teamName = latest.team === 'home' ? homeClub?.name : awayClub?.name;
      bannerCounterRef.current++;
      setBanner({
        id: bannerCounterRef.current,
        label: latest.type === 'penalty_scored' ? 'PENALTY GOAL!' : 'GOAL!',
        sub: `${teamName ?? ''} · ${latest.homeGoals}–${latest.awayGoals}`,
        tone: 'goal',
      });
      setFlashKind(latest.team === 'home' ? 'goal_home' : 'goal_away');
    } else if (latest.type === 'vak_swap') {
      bannerCounterRef.current++;
      setBanner({
        id: bannerCounterRef.current,
        label: 'VAK SWAP',
        sub: 'Both teams switch attack & defense!',
        tone: 'swap',
      });
      setFlashKind('vak_swap');
    } else if (latest.type === 'defended_shot') {
      setFlashKind('defended');
    } else if (latest.type === 'halftime') {
      bannerCounterRef.current++;
      setBanner({
        id: bannerCounterRef.current,
        label: 'HALFTIME',
        sub: `${latest.homeGoals}–${latest.awayGoals} · Ends swapped`,
        tone: 'info',
      });
    } else if (latest.type === 'overtime_start') {
      bannerCounterRef.current++;
      setBanner({
        id: bannerCounterRef.current,
        label: 'GOLDEN GOAL',
        sub: 'Next goal wins!',
        tone: 'swap',
      });
    } else if (latest.type === 'throw_off') {
      bannerCounterRef.current++;
      setBanner({
        id: bannerCounterRef.current,
        label: 'START MATCH',
        sub: `Throw-off · ${homeClub?.identity.code} vs ${awayClub?.identity.code}`,
        tone: 'info',
      });
    } else if (latest.type === 'timeout') {
      bannerCounterRef.current++;
      setBanner({
        id: bannerCounterRef.current,
        label: 'TIMEOUT',
        sub: 'Clock stopped for 1 minute · make your changes',
        tone: 'info',
      });
    } else if (latest.type === 'timeout_end') {
      bannerCounterRef.current++;
      setBanner({
        id: bannerCounterRef.current,
        label: 'PLAY ON',
        sub: 'Timeout over · clock restarts',
        tone: 'swap',
      });
    }
  };

  // Clear flash effect smoothly.
  useEffect(() => {
    if (!flashKind) return;
    const id = window.setTimeout(() => setFlashKind(null), 900);
    return () => window.clearTimeout(id);
  }, [flashKind]);

  // Main live playback timer.
  useEffect(() => {
    if (!playing || !simRef.current || completedResult) return;
    const intervalMs = TICK_MS[speed];
    const stepsPerTick = speed === 10 ? 3 : 1;

    const timer = window.setInterval(() => {
      const sim = simRef.current;
      if (!sim) return;
      for (let i = 0; i < stepsPerTick; i++) {
        const ongoing = sim.step();
        if (!ongoing) {
          setPlaying(false);
          const res = sim.getResult();
          setCompletedResult(res);
          break;
        }
      }
      const st = sim.getLiveState();
      inspectNewEvents(st.recentEvents);
      setTick((t) => t + 1);
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [playing, speed, completedResult]);

  // Keyboard shortcuts: Space = pause/resume, 1-4 = speed, T = timeout.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      const sim = simRef.current;
      if (!sim || !activeSave || !fixture) return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (!completedResult) setPlaying((p) => !p);
      } else if (e.key === '1') setSpeed(1);
      else if (e.key === '2') setSpeed(2);
      else if (e.key === '3') setSpeed(4);
      else if (e.key === '4') setSpeed(10);
      else if (e.key.toLowerCase() === 't' && managedSide && !completedResult) {
        const st = sim.getLiveState();
        if (st.phase !== 'timeout') {
          const ok = sim.callTimeout(managedSide);
          if (ok) {
            setPlaying(false);
            setCoachNotice('Timeout — the match clock is stopped for 1 minute.');
            setTick((t) => t + 1);
          }
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeSave?.id, fixture?.id, managedSide, completedResult]);

  if (!activeSave || !fixture || !homeClub || !awayClub) {
    return (
      <div
        className="rounded-lg border p-6 text-center"
        style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
      >
        <h1 className="text-base font-bold">No Upcoming Match Selected</h1>
        <p className="mt-1 text-xs" style={{ color: 'var(--km-text-muted)' }}>
          Return to Dashboard or League to launch your next fixture.
        </p>
        <button
          type="button"
          onClick={() => setActiveTab('dashboard')}
          className="mt-3 rounded px-4 py-2 text-xs font-bold"
          style={{ backgroundColor: 'var(--km-accent)', color: 'var(--km-accent-ink)' }}
        >
          Go to Dashboard
        </button>
      </div>
    );
  }

  const sim = simRef.current;
  if (!sim) return null;

  const live = sim.getLiveState();
  const frame = sim.getLiveFrame();
  void tick;

  const show3d = settings.matchView === '3d' && !no3d;
  const toggle = (label: string, active: boolean, onClick: () => void) => (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className="rounded border px-2 py-1 text-[11px] font-bold"
      style={{
        backgroundColor: active ? 'var(--km-accent)' : 'var(--km-surface)',
        color: active ? 'var(--km-accent-ink)' : 'var(--km-text)',
        borderColor: 'var(--km-border)',
      }}
    >
      {label}
    </button>
  );

  const handleInstantSim = () => {
    setPlaying(false);
    const res = sim.runToCompletion();
    setCompletedResult(res);
    setTick((t) => t + 1);
  };

  const handleSaveAndContinue = async () => {
    if (!completedResult || savedFlag) return;
    await recordCompletedMatch(fixture!.id, completedResult);
    setSavedFlag(true);
    setActiveTab('dashboard');
  };

  const managedClub = managedSide === 'home' ? homeClub : managedSide === 'away' ? awayClub : null;
  const managedTactics: TeamTactics | null =
    managedSide === 'home' ? live.homeTactics : managedSide === 'away' ? live.awayTactics : null;
  const managedStats = managedSide ? live.teamStats[managedSide] : null;

  const applyLiveVakPatch = (
    vak: VakId,
    patch: Partial<TeamTactics['vakTactics'][VakId]>,
  ) => {
    if (!managedSide || !managedTactics) return;
    const next = structuredClone(managedTactics);
    next.vakTactics[vak] = { ...next.vakTactics[vak], ...patch };
    sim.updateTactics(managedSide, next);
    setCoachNotice(`Updated ${vak === 'vak1' ? 'Vak 1' : 'Vak 2'} instructions live.`);
    setTick((t) => t + 1);
  };

  const applyLiveSlider = (key: keyof TeamTactics['sliders'], val: number) => {
    if (!managedSide || !managedTactics) return;
    const next = structuredClone(managedTactics);
    next.sliders[key] = val;
    sim.updateTactics(managedSide, next);
    setTick((t) => t + 1);
  };

  const applyLiveMatchup = (defId: string, attId: string) => {
    if (!managedSide || !managedTactics) return;
    const next = structuredClone(managedTactics);
    if (!attId) delete next.matchups[defId];
    else next.matchups[defId] = attId;
    try {
      sim.updateTactics(managedSide, next);
      setCoachNotice(attId ? 'Matchup updated live.' : 'Matchup set back to auto.');
    } catch {
      setCoachNotice('Matchup rejected: a defender must mark a same-gender attacker.');
    }
    setTick((t) => t + 1);
  };

  const handleLiveSub = () => {
    if (!managedSide || !subOutId || !subInId) return;
    const ok = sim.substitute({
      team: managedSide,
      vak: subVak,
      outPlayerId: subOutId,
      inPlayerId: subInId,
    });
    if (ok) {
      setCoachNotice('Substitution completed (2M + 2F preserved).');
      setSubOutId('');
      setSubInId('');
      setTick((t) => t + 1);
    } else {
      setCoachNotice('Substitution blocked (same gender required, max 8 subs).');
    }
  };

  const handleTimeout = () => {
    if (!managedSide) return;
    const ok = sim.callTimeout(managedSide);
    if (ok) {
      // Real stoppage: pause the clock so the coach can make changes.
      setPlaying(false);
      setBanner({
        id: ++bannerCounterRef.current,
        label: 'TIMEOUT',
        sub: 'Clock stopped for 1 minute · make your changes',
        tone: 'info',
      });
      setCoachNotice('Timeout — the match clock is stopped for 1 minute. Make your changes, then end the timeout.');
    } else {
      setCoachNotice('No timeout available right now (max 2 per team).');
    }
    setTick((t) => t + 1);
  };

  const handleEndTimeout = () => {
    if (!managedSide) return;
    const ok = sim.endTimeoutEarly();
    if (ok) {
      setPlaying(true);
      setCoachNotice('Timeout ended — play resumes.');
    }
    setTick((t) => t + 1);
  };

  // Live momentum ratio based on recent goals & steals/rebounds.
  let homeMom = 50;
  const recentWindow = live.recentEvents.slice(-14);
  for (const ev of recentWindow) {
    const delta =
      ev.type === 'goal' || ev.type === 'penalty_scored'
        ? 8
        : ev.type === 'steal' || ev.type === 'offensive_rebound'
          ? 2.5
          : 0;
    if (ev.team === 'home') homeMom += delta;
    else if (ev.team === 'away') homeMom -= delta;
  }
  homeMom = Math.max(15, Math.min(85, homeMom));

  const keyTypes = new Set([
    'throw_off',
    'goal',
    'penalty_awarded',
    'penalty_scored',
    'penalty_missed',
    'free_pass_play',
    'defended_shot',
    'shot_clock_violation',
    'vak_swap',
    'substitution',
    'timeout',
    'timeout_end',
    'halftime',
    'overtime_start',
    'fulltime',
  ]);
  const visibleEvents = [...live.recentEvents]
    .reverse()
    .filter((ev) => (eventFilter === 'all' ? true : keyTypes.has(ev.type)));

  // Active sub candidates for coach panel.
  const myOnCourt = managedSide
    ? live.onCourtPlayers.filter((p) => p.team === managedSide && p.vak === subVak)
    : [];
  const onCourtAllIds = new Set(
    managedSide ? live.onCourtPlayers.filter((p) => p.team === managedSide).map((p) => p.playerId) : [],
  );
  const selectedOutPlayer: Player | undefined =
    managedClub && subOutId ? managedClub.roster.find((p) => p.id === subOutId) : undefined;
  const eligibleBench = managedClub
    ? managedClub.roster.filter(
        (p) =>
          !onCourtAllIds.has(p.id) &&
          p.injuryMatches === 0 &&
          (!selectedOutPlayer || p.gender === selectedOutPlayer.gender),
      )
    : [];

  return (
    <div className="space-y-3">
      {/* Broadcast Scoreboard Header */}
      <div
        className="rounded-xl border p-3"
        style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Home Team */}
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <ClubBadge identity={homeClub.identity} size={38} />
            <div className="min-w-0">
              <div className="truncate text-sm font-extrabold">{homeClub.name}</div>
              <div className="text-[10px]" style={{ color: 'var(--km-text-muted)' }}>
                Attacking: Vak {live.homeAttackVak.slice(-1)} · Subs {live.teamStats.home.substitutionsUsed}/{RULES.MAX_SUBSTITUTIONS} · Timeouts {live.teamStats.home.timeoutsUsed}/{RULES.MAX_TIMEOUTS}
              </div>
            </div>
          </div>

          {/* Center Score + Clock + Shot Clock */}
          <div className="flex items-center gap-3">
            <div className="text-center">
              <div
                className="mb-0.5 text-[10px] font-bold uppercase tracking-wider"
                style={{ color: 'var(--km-accent)' }}
              >
                {fixture.stage === 'regular'
                  ? `${fixtureComp?.name ?? 'League'} · Round ${fixture.round}`
                  : fixture.stage === 'continental_cup'
                    ? `${fixtureComp?.name ?? 'Continental Cup'} · ${fixture.label ?? 'Knockout'}`
                    : fixture.stage === 'cup'
                      ? `${cupName} · ${fixture.label ?? 'Cup'}`
                      : fixture.stage === 'supercup'
                      ? 'Super Cup'
                      : fixture.stage === 'promotion_playoff'
                        ? 'Promotion Play-off'
                        : `Playoffs · ${fixture.label ?? 'Knockout'}`}
                {isDerbyClubs(homeClub, awayClub) && (
                  <span
                    className="ml-1 rounded border px-1 py-0 text-[9px] font-black uppercase"
                    style={{ borderColor: 'var(--km-accent)', color: 'var(--km-accent)' }}
                    title="Derby match"
                  >
                    Derby
                  </span>
                )}
              </div>
              <div className="font-mono text-3xl font-black tracking-tight tabular-nums">
                {live.homeGoals} – {live.awayGoals}
              </div>
              <div className="flex items-center justify-center gap-2 text-[11px]">
                <span className="font-mono font-bold" style={{ color: 'var(--km-accent)' }} title="Time left in this half">
                  {live.half === 3 ? 'OT' : `H${live.half}`} · {timeLeft(live.half, live.second)}
                </span>
                <span
                  className="rounded px-1.5 py-0.5 font-mono text-[10px] font-black"
                  style={{
                    backgroundColor: live.shotClock <= 5 ? 'var(--km-bad)' : 'var(--km-surface)',
                    color: live.shotClock <= 5 ? '#fff' : 'var(--km-text)',
                    border: '1px solid var(--km-border)',
                  }}
                  title="25-second indoor shot clock"
                >
                  Shot clock {live.shotClock}
                </span>
                {live.phase === 'timeout' && (
                  <span
                    className="rounded px-1.5 py-0.5 font-mono text-[10px] font-black"
                    style={{ backgroundColor: 'var(--km-accent)', color: 'var(--km-accent-ink)' }}
                    title="Timeout stoppage: match clock is stopped"
                  >
                    Timeout {formatClock(live.timeoutRemaining)}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Away Team */}
          <div className="flex min-w-0 flex-1 items-center justify-end gap-2.5">
            <div className="min-w-0 text-right">
              <div className="truncate text-sm font-extrabold">{awayClub.name}</div>
              <div className="text-[10px]" style={{ color: 'var(--km-text-muted)' }}>
                Attacking: Vak {live.awayAttackVak.slice(-1)} · Subs {live.teamStats.away.substitutionsUsed}/{RULES.MAX_SUBSTITUTIONS} · Timeouts {live.teamStats.away.timeoutsUsed}/{RULES.MAX_TIMEOUTS}
              </div>
            </div>
            <ClubBadge identity={awayClub.identity} size={38} />
          </div>
        </div>

        {/* Live Momentum Bar */}
        <div className="mt-2.5 flex flex-wrap items-baseline justify-between gap-x-2 text-[10px]" style={{ color: 'var(--km-text-muted)' }}>
          <span>
            <strong className="uppercase tracking-wider">Momentum</strong> · from recent goals, steals and offensive rebounds
          </span>
          <span className="font-semibold">
            {homeMom > 55 ? `${homeClub.name} on top` : homeMom < 45 ? `${awayClub.name} on top` : 'Even'}
          </span>
        </div>
        <div
          role="img"
          aria-label={`Momentum: ${homeClub.identity.code} ${Math.round(homeMom)}%, ${awayClub.identity.code} ${Math.round(100 - homeMom)}%`}
          className="mt-1 flex items-center gap-2 text-[10px]" style={{ color: 'var(--km-text-muted)' }}>
          <span className="font-mono font-bold">{homeClub.identity.code}</span>
          <div className="relative h-2 flex-1 overflow-hidden rounded-full" style={{ backgroundColor: awayClub.identity.primaryColor }}>
            <div
              className="h-full transition-all duration-300"
              style={{ width: `${homeMom}%`, backgroundColor: homeClub.identity.primaryColor }}
            />
            <div className="absolute top-0 bottom-0 left-1/2 w-px bg-white/70" />
          </div>
          <span className="font-mono font-bold">{awayClub.identity.code}</span>
        </div>

        {/* Playback Controls */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t pt-2.5" style={{ borderColor: 'var(--km-border)' }}>
          <div className="flex flex-wrap items-center gap-1.5">
            {!completedResult ? (
              <>
                <button
                  type="button"
                  onClick={() => setPlaying((p) => !p)}
                  className="inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-bold"
                  style={{ backgroundColor: 'var(--km-accent)', color: 'var(--km-accent-ink)' }}
                >
                  {playing ? <IconPause size={12} /> : <IconPlay size={12} />}
                  {playing
                    ? 'Pause'
                    : live.second === 0 && live.phase !== 'timeout'
                      ? 'Start Match'
                      : live.phase === 'timeout'
                        ? 'Resume Stoppage'
                        : 'Resume'}
                </button>
                {([1, 2, 4, 10] as SpeedMultiplier[]).map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => setSpeed(sp)}
                    aria-pressed={speed === sp}
                    className="rounded border px-2 py-1 font-mono text-[11px] font-bold"
                    style={{
                      backgroundColor: speed === sp ? 'var(--km-secondary)' : 'var(--km-surface)',
                      color: speed === sp ? '#fff' : 'var(--km-text)',
                      borderColor: speed === sp ? 'var(--km-secondary)' : 'var(--km-border)',
                    }}
                  >
                    {sp}x
                  </button>
                ))}
                <button
                  type="button"
                  onClick={handleInstantSim}
                  className="rounded border px-2.5 py-1 text-xs font-semibold"
                  style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}
                >
                  Instant Result
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => void handleSaveAndContinue()}
                className="rounded-md px-4 py-1.5 text-xs font-bold"
                style={{ backgroundColor: 'var(--km-good)', color: '#052e16' }}
              >
                {savedFlag ? 'Saved — Back to Dashboard' : 'Save Result & Continue →'}
              </button>
            )}
          </div>

          <span className="font-mono text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
            Vak swaps: {live.vakSwaps} · {homeClub.identity.arena} · Crowd {homeCrowd(homeClub)}/{venueEffects(homeClub).capacity} · Space pause · 1-4 speed · T timeout
          </span>
        </div>
      </div>

      {/* Main Court + Commentary & Live Coaching */}
      <div className="grid gap-3 xl:grid-cols-3">
        <div className="relative min-w-0 xl:col-span-2">
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
            {toggle('2D', !show3d, () => void updateSettings({ matchView: '2d' }))}
            {toggle('3D', show3d, () => {
              if (webglAvailable()) {
                setNo3d(false);
                void updateSettings({ matchView: '3d' });
              } else setNo3d(true);
            })}
            {show3d && (
              <>
                <span aria-hidden="true" className="mx-1" />
                {toggle('TV camera', camera3d === 'broadcast', () => setCamera3d('broadcast'))}
                {toggle('Free camera', camera3d === 'orbit', () => setCamera3d('orbit'))}
              </>
            )}
            {no3d && (
              <span role="status" className="text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                3D is not available on this device, so the match stays in 2D.
              </span>
            )}
          </div>
          {show3d ? (
            <Match3D
              frame={frame}
              events={live.recentEvents}
              tickMs={TICK_MS[speed]}
              homeClub={homeClub}
              awayClub={awayClub}
              lowQuality={settings.venueQuality === 'low'}
              camera={camera3d}
              onFail={() => setNo3d(true)}
            />
          ) : (
            <PitchCanvas
              frame={frame}
              homeClub={homeClub}
              awayClub={awayClub}
              showGenderSymbols={settings.showGenderSymbols}
              flashKind={flashKind}
            />
          )}
          {banner && (
            <div
              key={banner.id}
              role="status"
              className="km-banner-animate pointer-events-none absolute top-4 left-1/2 rounded-lg border px-4 py-2 text-center shadow-xl"
              style={{
                backgroundColor:
                  banner.tone === 'goal'
                    ? 'var(--km-accent)'
                    : banner.tone === 'swap'
                      ? 'var(--km-secondary)'
                      : 'var(--km-bg-elevated)',
                color: banner.tone === 'goal' ? 'var(--km-accent-ink)' : '#fff',
                borderColor: 'rgba(255,255,255,0.4)',
              }}
            >
              <div className="text-sm font-black tracking-wider">{banner.label}</div>
              <div className="text-[11px] font-semibold">{banner.sub}</div>
            </div>
          )}

          {/* Legend strip */}
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[10px]" style={{ color: 'var(--km-text-muted)' }}>
            <span>
              Border ring: <strong style={{ color: 'var(--km-female)' }}>Female (♀)</strong> ·{' '}
              <strong style={{ color: 'var(--km-male)' }}>Male (♂)</strong> · Yellow halo = ball holder · Bar under a player = low energy
            </span>
            <span>40×20m IKF Indoor Taraflex · 2.5m Penalty Area & Free-Pass Circle</span>
          </div>
        </div>

        {/* Right Panel: Live Coaching + Commentary */}
        <div className="flex flex-col gap-3">
          {managedSide && managedClub && managedTactics && managedStats && !completedResult && (
            <section
              className="rounded-lg border p-3"
              style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
              aria-label="Live coaching controls"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => setCoachTab('tactics')}
                    className="rounded border px-2 py-1 text-[11px] font-bold"
                    style={{
                      backgroundColor: coachTab === 'tactics' ? 'var(--km-accent)' : 'var(--km-surface)',
                      color: coachTab === 'tactics' ? 'var(--km-accent-ink)' : 'var(--km-text)',
                      borderColor: 'var(--km-border)',
                    }}
                  >
                    Live Tactics
                  </button>
                  <button
                    type="button"
                    onClick={() => setCoachTab('subs')}
                    className="rounded border px-2 py-1 text-[11px] font-bold"
                    style={{
                      backgroundColor: coachTab === 'subs' ? 'var(--km-accent)' : 'var(--km-surface)',
                      color: coachTab === 'subs' ? 'var(--km-accent-ink)' : 'var(--km-text)',
                      borderColor: 'var(--km-border)',
                    }}
                  >
                    Subs ({managedStats.substitutionsUsed}/{RULES.MAX_SUBSTITUTIONS})
                  </button>
                  <button
                    type="button"
                    onClick={() => setCoachTab('matchups')}
                    className="rounded border px-2 py-1 text-[11px] font-bold"
                    style={{
                      backgroundColor: coachTab === 'matchups' ? 'var(--km-accent)' : 'var(--km-surface)',
                      color: coachTab === 'matchups' ? 'var(--km-accent-ink)' : 'var(--km-text)',
                      borderColor: 'var(--km-border)',
                    }}
                  >
                    Matchups
                  </button>
                </div>
                {live.phase === 'timeout' ? (
                  <button
                    type="button"
                    onClick={handleEndTimeout}
                    className="rounded border px-2 py-1 text-[11px] font-bold"
                    style={{ backgroundColor: 'var(--km-accent)', color: 'var(--km-accent-ink)', borderColor: 'var(--km-border)' }}
                  >
                    End Timeout ({formatClock(live.timeoutRemaining)})
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={managedStats.timeoutsUsed >= RULES.MAX_TIMEOUTS}
                    onClick={handleTimeout}
                    className="rounded border px-2 py-1 text-[11px] font-bold disabled:opacity-40"
                    style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}
                    title="Call a 1-minute timeout (stops the clock)"
                  >
                    Timeout ({RULES.MAX_TIMEOUTS - managedStats.timeoutsUsed})
                  </button>
                )}
              </div>

              {coachNotice && (
                <div className="mt-2 rounded px-2 py-1 text-[10px]" style={{ backgroundColor: 'var(--km-surface)', color: 'var(--km-accent)' }}>
                  {coachNotice}
                </div>
              )}

              {managedSide && (managedTactics?.playbook?.length ?? 0) > 0 && (
                <div className="mt-2 text-[11px]" role="group" aria-label="Call a play">
                  <div className="font-semibold">
                    Call a play
                    {live.runningPlay?.team === managedSide && ` · running: ${live.runningPlay.name}`}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {managedTactics!.playbook!.map((play) => {
                      const called = live.calledPlay[managedSide] === play.id;
                      const stats = live.playStats[managedSide].find((s) => s.id === play.id);
                      return (
                        <button
                          key={play.id}
                          type="button"
                          aria-pressed={called}
                          onClick={() => {
                            sim.callPlay(managedSide, called ? null : play.id);
                            setTick((t) => t + 1);
                          }}
                          className="rounded border px-2 py-1 text-left font-bold"
                          style={{
                            backgroundColor: called ? 'var(--km-accent)' : 'var(--km-surface)',
                            color: called ? 'var(--km-accent-ink)' : 'var(--km-text)',
                            borderColor: 'var(--km-border)',
                          }}
                        >
                          {play.name}
                          {stats && (
                            <span className="block text-[10px] font-normal">
                              {stats.called} called · {stats.freeShots} free · {stats.goals} goals
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {coachTab === 'tactics' ? (
                <div className="mt-2.5 space-y-2 text-[11px]">
                  {(['vak1', 'vak2'] as VakId[]).map((vak) => (
                    <div key={vak} className="rounded border p-2" style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}>
                      <div className="mb-1 font-bold uppercase" style={{ color: 'var(--km-accent)' }}>
                        {vak === 'vak1' ? 'Vak 1' : 'Vak 2'}
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        <select
                          aria-label={`${vak} attack style`}
                          value={managedTactics.vakTactics[vak].attackStyle}
                          onChange={(e) => applyLiveVakPatch(vak, { attackStyle: e.target.value as AttackStyle })}
                          className="rounded border px-1 py-1 text-[10px]"
                          style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)', color: 'var(--km-text)' }}
                        >
                          <option value="static">Static</option>
                          <option value="dynamic">Dynamic</option>
                          <option value="one_sided">1-Sided</option>
                        </select>
                        <select
                          aria-label={`${vak} defense style`}
                          value={managedTactics.vakTactics[vak].defenseStyle}
                          onChange={(e) => applyLiveVakPatch(vak, { defenseStyle: e.target.value as DefenseStyle })}
                          className="rounded border px-1 py-1 text-[10px]"
                          style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)', color: 'var(--km-text)' }}
                        >
                          <option value="standard">Standard</option>
                          <option value="front">Front</option>
                          <option value="zone_switch">Zone</option>
                        </select>
                        <select
                          aria-label={`${vak} free pass play`}
                          value={managedTactics.vakTactics[vak].preferredFreePass}
                          onChange={(e) => applyLiveVakPatch(vak, { preferredFreePass: e.target.value as FreePassPlay })}
                          className="rounded border px-1 py-1 text-[10px]"
                          style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)', color: 'var(--km-text)' }}
                        >
                          <option value="fake_and_shoot">Fake</option>
                          <option value="backdoor_split">Backdoor</option>
                          <option value="screen_pop">Screen</option>
                          <option value="corner_overload">Corner</option>
                        </select>
                      </div>
                    </div>
                  ))}
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-0.5 text-[10px]" title={SLIDER_HINTS.tempo}>
                      <div className="flex justify-between">
                        <span>Tempo</span>
                        <span className="font-mono font-bold">{managedTactics.sliders.tempo}</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={managedTactics.sliders.tempo}
                        onChange={(e) => applyLiveSlider('tempo', Number(e.target.value))}
                        className="w-full accent-amber-500"
                      />
                    </label>
                    <label className="space-y-0.5 text-[10px]" title={SLIDER_HINTS.pressIntensity}>
                      <div className="flex justify-between">
                        <span>Press</span>
                        <span className="font-mono font-bold">{managedTactics.sliders.pressIntensity}</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={managedTactics.sliders.pressIntensity}
                        onChange={(e) => applyLiveSlider('pressIntensity', Number(e.target.value))}
                        className="w-full accent-amber-500"
                      />
                    </label>
                    <label className="space-y-0.5 text-[10px]" title={SLIDER_HINTS.shootingAggression}>
                      <div className="flex justify-between">
                        <span>Shooting</span>
                        <span className="font-mono font-bold">{managedTactics.sliders.shootingAggression}</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={managedTactics.sliders.shootingAggression}
                        onChange={(e) => applyLiveSlider('shootingAggression', Number(e.target.value))}
                        className="w-full accent-amber-500"
                      />
                    </label>
                    <label className="space-y-0.5 text-[10px]" title={SLIDER_HINTS.riskTolerance}>
                      <div className="flex justify-between">
                        <span>Pass Risk</span>
                        <span className="font-mono font-bold">{managedTactics.sliders.riskTolerance}</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={managedTactics.sliders.riskTolerance}
                        onChange={(e) => applyLiveSlider('riskTolerance', Number(e.target.value))}
                        className="w-full accent-amber-500"
                      />
                    </label>
                  </div>
                </div>
              ) : coachTab === 'subs' ? (
                <div className="mt-2.5 space-y-2 text-[11px]">
                  <div className="flex gap-1">
                    {(['vak1', 'vak2'] as VakId[]).map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => {
                          setSubVak(v);
                          setSubOutId('');
                          setSubInId('');
                        }}
                        className="flex-1 rounded border py-1 text-[10px] font-bold"
                        style={{
                          backgroundColor: subVak === v ? 'var(--km-secondary)' : 'var(--km-surface)',
                          color: subVak === v ? '#fff' : 'var(--km-text)',
                          borderColor: 'var(--km-border)',
                        }}
                      >
                        {v === 'vak1' ? 'Vak 1' : 'Vak 2'}
                      </button>
                    ))}
                  </div>
                  <select
                    aria-label="Player to substitute off"
                    value={subOutId}
                    onChange={(e) => {
                      setSubOutId(e.target.value);
                      setSubInId('');
                    }}
                    className="w-full rounded border px-2 py-1.5 text-[11px]"
                    style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)', color: 'var(--km-text)' }}
                  >
                    <option value="">Select player OFF...</option>
                    {myOnCourt.map((oc) => {
                      const p = managedClub.roster.find((r) => r.id === oc.playerId);
                      if (!p) return null;
                      return (
                        <option key={p.id} value={p.id}>
                          {p.gender === 'F' ? '♀' : '♂'} {p.firstName} {p.lastName} ({Math.round(oc.stamina)}% energy)
                        </option>
                      );
                    })}
                  </select>
                  <select
                    aria-label="Bench player to bring on"
                    value={subInId}
                    onChange={(e) => setSubInId(e.target.value)}
                    className="w-full rounded border px-2 py-1.5 text-[11px]"
                    style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)', color: 'var(--km-text)' }}
                  >
                    <option value="">Select same-gender player ON...</option>
                    {eligibleBench.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.gender === 'F' ? '♀' : '♂'} {p.firstName} {p.lastName} ({p.fitness}% fitness)
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!subOutId || !subInId || managedStats.substitutionsUsed >= RULES.MAX_SUBSTITUTIONS}
                    onClick={handleLiveSub}
                    className="w-full rounded py-1.5 text-xs font-bold disabled:opacity-40"
                    style={{ backgroundColor: 'var(--km-accent)', color: 'var(--km-accent-ink)' }}
                  >
                    Make Substitution
                  </button>
                </div>
              ) : (
                <div className="mt-2.5 space-y-2 text-[11px]">
                  <p className="text-[10px]" style={{ color: 'var(--km-text-muted)' }}>
                    Set a defender to mark a same-gender opponent. Leave on Auto to let the engine pick.
                  </p>
                  {live.onCourtPlayers
                    .filter((oc) => oc.team === managedSide)
                    .map((oc) => {
                      const def = managedClub?.roster.find((p) => p.id === oc.playerId);
                      const oppClub = managedSide === 'home' ? awayClub : homeClub;
                      if (!def) return null;
                      const oppOptions = live.onCourtPlayers
                        .filter((opp) => opp.team !== managedSide && opp.gender === oc.gender)
                        .map((opp) => oppClub.roster.find((p) => p.id === opp.playerId))
                        .filter((p): p is Player => Boolean(p));
                      return (
                        <label key={def.id} className="flex items-center justify-between gap-2">
                          <span className="truncate font-semibold">
                            {def.gender === 'F' ? '♀' : '♂'} {def.firstName} {def.lastName} ({oc.vak === 'vak1' ? 'V1' : 'V2'})
                          </span>
                          <select
                            aria-label={`Matchup for ${def.firstName} ${def.lastName}`}
                            value={managedTactics.matchups[def.id] ?? ''}
                            onChange={(e) => applyLiveMatchup(def.id, e.target.value)}
                            className="max-w-[140px] rounded border px-1 py-0.5 text-[10px]"
                            style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)', color: 'var(--km-text)' }}
                          >
                            <option value="">Auto</option>
                            {oppOptions.map((opp) => (
                              <option key={opp.id} value={opp.id}>
                                {opp.firstName} {opp.lastName}
                              </option>
                            ))}
                          </select>
                        </label>
                      );
                    })}
                </div>
              )}
            </section>
          )}

          {/* Commentary Feed */}
          <section
            className="flex min-h-[220px] flex-1 flex-col rounded-lg border"
            style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
            aria-label="Live match commentary"
          >
            <div className="flex items-center justify-between border-b px-3 py-2" style={{ borderColor: 'var(--km-border)' }}>
              <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
                Play-by-Play
              </h2>
              <div className="flex gap-1">
                {(['key', 'all'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setEventFilter(f)}
                    className="rounded px-1.5 py-0.5 text-[10px] font-bold uppercase"
                    style={{
                      backgroundColor: eventFilter === f ? 'var(--km-accent)' : 'var(--km-surface)',
                      color: eventFilter === f ? 'var(--km-accent-ink)' : 'var(--km-text-muted)',
                    }}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
            <ul className="max-h-[300px] flex-1 space-y-1 overflow-y-auto p-2 text-[11px]">
              {visibleEvents.map((ev, idx) => (
                <li
                  key={`${ev.second}-${ev.type}-${idx}`}
                  className="rounded px-2 py-1"
                  style={{
                    backgroundColor:
                      ev.type === 'goal' || ev.type === 'penalty_scored'
                        ? 'rgba(245,158,11,0.16)'
                        : ev.type === 'vak_swap'
                          ? 'rgba(59,130,246,0.16)'
                          : 'var(--km-surface)',
                  }}
                >
                  <span className="mr-1.5 font-mono text-[10px] font-bold" style={{ color: 'var(--km-accent)' }}>
                    {formatClock(ev.second)}
                  </span>
                  <span>{ev.text}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      {/* Live / Post-Match Box Score */}
      <section
        className="rounded-lg border p-3"
        style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
        aria-label="Match statistics"
      >
        <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
          {completedResult
            ? completedResult.homeGoals === completedResult.awayGoals
              ? `Full-Time · Draw ${completedResult.homeGoals}–${completedResult.awayGoals}`
              : `Full-Time · ${completedResult.homeGoals > completedResult.awayGoals ? homeClub.name : awayClub.name} win ${Math.max(completedResult.homeGoals, completedResult.awayGoals)}–${Math.min(completedResult.homeGoals, completedResult.awayGoals)}`
            : 'Live Match Stats'}
        </h2>
        <div className="mt-2 grid grid-cols-3 gap-1.5 text-xs">
          <div className="col-span-3 flex justify-between px-2 text-[11px] font-bold">
            <span>{homeClub.name}</span>
            <span>{awayClub.name}</span>
          </div>
          {[
            ['Shots (FG%)', `${live.teamStats.home.shotsAttempted} (${live.teamStats.home.shotsAttempted ? ((live.teamStats.home.goals / live.teamStats.home.shotsAttempted) * 100).toFixed(0) : 0}%)`, `${live.teamStats.away.shotsAttempted} (${live.teamStats.away.shotsAttempted ? ((live.teamStats.away.goals / live.teamStats.away.shotsAttempted) * 100).toFixed(0) : 0}%)`],
            ['Free Shots Scored/Att', `${live.teamStats.home.freeShotsScored}/${live.teamStats.home.freeShotsAttempted}`, `${live.teamStats.away.freeShotsScored}/${live.teamStats.away.freeShotsAttempted}`],
            ['Penalties Scored/Att', `${live.teamStats.home.penaltiesScored}/${live.teamStats.home.penaltiesAwarded}`, `${live.teamStats.away.penaltiesScored}/${live.teamStats.away.penaltiesAwarded}`],
            ['Free Passes (Goals)', `${live.teamStats.home.freePassesAwarded} (${live.teamStats.home.freePassGoals})`, `${live.teamStats.away.freePassesAwarded} (${live.teamStats.away.freePassGoals})`],
            ['Off / Def Rebounds', `${live.teamStats.home.offensiveRebounds} / ${live.teamStats.home.defensiveRebounds}`, `${live.teamStats.away.offensiveRebounds} / ${live.teamStats.away.defensiveRebounds}`],
            ['Defended Shot Viol.', String(live.teamStats.home.defendedShotViolations), String(live.teamStats.away.defendedShotViolations)],
            ['Steals / Turnovers', `${live.teamStats.home.steals} / ${live.teamStats.home.turnovers}`, `${live.teamStats.away.steals} / ${live.teamStats.away.turnovers}`],
            ['Vak 1 / Vak 2 Goals', `${live.teamStats.home.vakAttackGoals.vak1} / ${live.teamStats.home.vakAttackGoals.vak2}`, `${live.teamStats.away.vakAttackGoals.vak1} / ${live.teamStats.away.vakAttackGoals.vak2}`],
          ].map(([label, hv, av]) => (
            <div key={label} className="col-span-3 grid grid-cols-3 rounded px-2 py-1" style={{ backgroundColor: 'var(--km-surface)' }}>
              <span className="font-mono font-bold tabular-nums">{hv}</span>
              <span className="text-center text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                {label}
              </span>
              <span className="text-right font-mono font-bold tabular-nums">{av}</span>
            </div>
          ))}
        </div>

        {/* Post-match player ratings */}
        {managedSide && live.playStats[managedSide].length > 0 && (
          <p className="mt-2 text-[11px]">
            <strong>Your plays:</strong>{' '}
            {live.playStats[managedSide]
              .map((p) => `${p.name}: ${p.called} called, ${p.freeShots} free shots, ${p.goals} goals`)
              .join(' · ')}
          </p>
        )}
        {completedResult && (
          <div className="mt-4 overflow-x-auto">
            <h3 className="mb-1.5 text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
              Player Ratings
            </h3>
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b text-[10px] uppercase" style={{ borderColor: 'var(--km-border)', color: 'var(--km-text-muted)' }}>
                <tr>
                  <th className="py-1 pr-2">Club</th>
                  <th className="py-1 pr-2">Player</th>
                  <th className="py-1 px-1" title="Gender">G</th>
                  <th className="py-1 px-1.5 text-right" title="Goals">Gls</th>
                  <th className="py-1 px-1.5 text-right" title="Shots">Sh</th>
                  <th className="py-1 px-1.5 text-right" title="Assists">Ast</th>
                  <th className="py-1 px-1.5 text-right" title="Rebounds">Reb</th>
                  <th className="py-1 px-1.5 text-right" title="Steals">Stl</th>
                  <th className="py-1 pl-2 text-right" title="Match rating out of 10">Rtg</th>
                </tr>
              </thead>
              <tbody>
                {Object.values(completedResult.playerStats)
                  .filter((ps) => ps.secondsPlayed > 0)
                  .sort((a, b) => b.matchRating - a.matchRating)
                  .slice(0, 18)
                  .map((ps) => {
                    const c = ps.team === 'home' ? homeClub : awayClub;
                    const p = c.roster.find((r) => r.id === ps.playerId);
                    if (!p) return null;
                    return (
                      <tr key={ps.playerId} className="border-b last:border-b-0" style={{ borderColor: 'var(--km-border)' }}>
                        <td className="km-row pr-2 font-mono text-[10px]">{c.identity.code}</td>
                        <td className="km-row pr-2 font-semibold">{p.firstName} {p.lastName}</td>
                        <td className="km-row px-1">
                          <GenderBadge gender={p.gender} showSymbol={settings.showGenderSymbols} />
                        </td>
                        <td className="km-row px-1.5 text-right font-mono font-bold">{ps.goals}</td>
                        <td className="km-row px-1.5 text-right font-mono">{ps.shotsAttempted}</td>
                        <td className="km-row px-1.5 text-right font-mono">{ps.assists}</td>
                        <td className="km-row px-1.5 text-right font-mono">{ps.offensiveRebounds + ps.defensiveRebounds}</td>
                        <td className="km-row px-1.5 text-right font-mono">{ps.steals}</td>
                        <td className="km-row pl-2 text-right">
                          <MatchRatingPill value={ps.matchRating} />
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
