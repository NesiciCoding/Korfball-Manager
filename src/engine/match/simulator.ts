import { atmosphere, courtShooting, outdoorEffects, venueEffects } from '../season/venue';
import { homeCrowd } from '../season/career';
import { TUNING } from '../tuning';
import { playSharpness, playSlots, spotPosition, vakPlays } from './playbook';
import { coachingShotEdge } from '../season/profile';
import { setPieceEdge } from '../preparation';
import { familiarityEdge } from '../familiarity';
import { BALANCE, COURT, KORF_POSITIONS, RULES } from '../constants';
import { clamp, SeededRng } from '../rng';
import type {
  BallFlight,
  BallState,
  Club,
  MatchEvent,
  MatchEventType,
  MatchFrame,
  MatchOptions,
  MatchPhase,
  MatchResult,
  Player,
  PlayerMatchStats,
  SpatialPlayerState,
  SubstitutionRequest,
  TeamMatchStats,
  DefenseStyle,
  Play,
  PlayMatchStats,
  TeamTactics,
  VakId,
  Vec2,
  ZoneSide,
} from '../types';
import { buildDefaultTactics } from '../season/aiManager';
import { commentary } from './commentary';
import { hotheadFoulMultiplier } from '../traits';
import { getSetPieceSpot, resolveFreePassPlay, resolvePenalty } from './setPieces';
import {
  clampToZone,
  getAttackAnchorPosition,
  getAttackStyleModifiers,
  getDefenseAnchorPosition,
  getDefenseStyleModifiers,
  getOverallRating,
  resolveSameGenderMatchups,
  scorePlayerForRole,
  validateTeamTactics,
} from './tactics';

type TeamSide = 'home' | 'away';

interface LastPassInfo {
  passerId: string;
  receiverId: string;
  team: TeamSide;
  second: number;
}

function emptyTeamStats(): TeamMatchStats {
  return {
    goals: 0,
    shotsAttempted: 0,
    freeShotsAttempted: 0,
    freeShotsScored: 0,
    contestedShotsAttempted: 0,
    contestedShotsScored: 0,
    penaltiesAwarded: 0,
    penaltiesScored: 0,
    freePassesAwarded: 0,
    freePassGoals: 0,
    defendedShotViolations: 0,
    shotClockViolations: 0,
    passesAttempted: 0,
    passesCompleted: 0,
    offensiveRebounds: 0,
    defensiveRebounds: 0,
    turnovers: 0,
    steals: 0,
    foulsCommitted: 0,
    substitutionsUsed: 0,
    timeoutsUsed: 0,
    possessionSeconds: 0,
    vakAttackGoals: { vak1: 0, vak2: 0 },
    vakDefenseConceded: { vak1: 0, vak2: 0 },
  };
}

function emptyPlayerStats(player: Player, team: TeamSide, startingVak: VakId): PlayerMatchStats {
  return {
    playerId: player.id,
    team,
    gender: player.gender,
    startingVak,
    secondsPlayed: 0,
    goals: 0,
    shotsAttempted: 0,
    shotsOnTarget: 0,
    freeShotsAttempted: 0,
    freeShotsScored: 0,
    penaltiesAttempted: 0,
    penaltiesScored: 0,
    freePassGoals: 0,
    assists: 0,
    passesCompleted: 0,
    passesAttempted: 0,
    offensiveRebounds: 0,
    defensiveRebounds: 0,
    turnovers: 0,
    steals: 0,
    forcedDefendedShots: 0,
    foulsCommitted: 0,
    foulsWon: 0,
    matchRating: 6.5,
  };
}

function cloneTactics(t: TeamTactics): TeamTactics {
  return {
    vak1: {
      playerIds: [...t.vak1.playerIds] as [string, string, string, string],
      roles: { ...t.vak1.roles },
    },
    vak2: {
      playerIds: [...t.vak2.playerIds] as [string, string, string, string],
      roles: { ...t.vak2.roles },
    },
    vakTactics: {
      vak1: { ...t.vakTactics.vak1 },
      vak2: { ...t.vakTactics.vak2 },
    },
    sliders: { ...t.sliders },
    playbook: t.playbook ? structuredClone(t.playbook) : undefined,
    matchups: { ...t.matchups },
  };
}

function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Computes effective attribute scaled by remaining in-match stamina and form.
 */
function effAttr(base: number, stamina: number, form: number): number {
  const staminaScale =
    BALANCE.MIN_STAMINA_EFFECT + (1 - BALANCE.MIN_STAMINA_EFFECT) * clamp(stamina / 100, 0, 1);
  const formDelta = 1 + (form - 50) * 0.0022;
  return base * staminaScale * formDelta;
}

/**
 * Full second-by-second spatial indoor IKF korfball match simulator.
 * Can run instantaneously or tick-by-tick for live 2D Canvas playback and interactive management.
 */
export class KorfballMatchSimulator {
  private readonly rng: SeededRng;
  private readonly options: Required<MatchOptions>;
  private readonly homeClub: Club;
  private readonly awayClub: Club;
  private readonly tactics: Record<TeamSide, TeamTactics>;
  private readonly playersById = new Map<string, { player: Player; team: TeamSide }>();
  private readonly spatial = new Map<string, SpatialPlayerState>();
  private readonly playerStats: Record<string, PlayerMatchStats> = {};
  private readonly teamStats: Record<TeamSide, TeamMatchStats> = {
    home: emptyTeamStats(),
    away: emptyTeamStats(),
  };
  private readonly events: MatchEvent[] = [];
  private readonly frames: MatchFrame[] = [];

  private second = 0;
  private half: 1 | 2 | 3 = 1;
  private phase: MatchPhase = 'open_play';
  private phaseTimer = 0;
  private homeGoals = 0;
  private awayGoals = 0;
  private vakSwaps = 0;
  private wentToOvertime = false;
  private lastPass: LastPassInfo | null = null;
  private ball: BallState;
  private activeAttackingTeam: TeamSide = 'home';
  private matchupCache: Record<string, string> = {};
  private lastActionSecond = 0;
  private holdSeconds = 0;
  private passCooldown = 0;
  private shotCooldown = 0;
  private foulPauseTeam: TeamSide = 'home';
  /** Player who was fouled on the awarded penalty (must take the penalty). */
  private penaltyFouledPlayerId: string | null = null;
  private activeVakPair: VakId = 'vak1';
  private lastHalfSwapDone = false;
  /** Remaining real-time seconds of a 1-minute timeout stoppage. */
  private timeoutRemaining = 0;
  private timeoutTeam: TeamSide | null = null;
  private resumePhaseAfterTimeout: MatchPhase = 'open_play';
  /** The designed play being run by the attacking team, if any. */
  private playRun: { team: TeamSide; vak: VakId; play: Play; step: number; seconds: number } | null = null;
  /** True once this possession has decided whether to run a play. */
  private playDecided = false;
  private readonly calledPlay: Record<TeamSide, string | null> = { home: null, away: null };
  private readonly playStats: Record<TeamSide, Record<string, PlayMatchStats>> = { home: {}, away: {} };
  private readonly testingPlays: boolean;
  /** Court or weather effects, the same for both teams. */
  private readonly conditions: { shooting: number; interception: number; stamina: number };
  /** Second when the AI team last called a timeout or changed tactics. */
  private lastAiAdaptSecond = -1000;

  constructor(
    homeClub: Club,
    awayClub: Club,
    options: MatchOptions,
    homeTactics?: TeamTactics,
    awayTactics?: TeamTactics,
  ) {
    this.homeClub = homeClub;
    this.awayClub = awayClub;
    this.testingPlays = options.testingPlays ?? false;
    const outdoor = options.weather ? outdoorEffects(homeClub, options.weather) : null;
    this.conditions = outdoor ?? { shooting: courtShooting(homeClub), interception: 1, stamina: 1 };
    const fill = homeCrowd(homeClub) / venueEffects(homeClub).capacity;
    const hallBoost = outdoor ? 0 : venueEffects(homeClub).homeAdvantage + atmosphere(fill);
    this.options = {
      testingPlays: this.testingPlays,
      weather: options.weather ?? 'dry',
      seed: options.seed,
      allowDraw: options.allowDraw ?? true,
      recordFrames: options.recordFrames ?? false,
      logPasses: options.logPasses ?? false,
      homeAdvantage: options.homeAdvantage ?? BALANCE.HOME_ADVANTAGE_DEFAULT + hallBoost,
      autoSubsHome: options.autoSubsHome ?? true,
      autoSubsAway: options.autoSubsAway ?? true,
    };
    this.rng = new SeededRng(this.options.seed);
    this.tactics = {
      home: cloneTactics(homeTactics ?? homeClub.defaultTactics),
      away: cloneTactics(awayTactics ?? awayClub.defaultTactics),
    };

    const homeValid = validateTeamTactics(homeClub.roster, this.tactics.home);
    if (!homeValid.valid) {
      throw new Error(`Invalid home tactics for ${homeClub.name}: ${homeValid.errors.join(' ')}`);
    }
    const awayValid = validateTeamTactics(awayClub.roster, this.tactics.away);
    if (!awayValid.valid) {
      throw new Error(`Invalid away tactics for ${awayClub.name}: ${awayValid.errors.join(' ')}`);
    }

    for (const p of homeClub.roster) {
      this.playersById.set(p.id, { player: p, team: 'home' });
    }
    for (const p of awayClub.roster) {
      this.playersById.set(p.id, { player: p, team: 'away' });
    }

    // Initialize spatial states for the starting 16 players.
    this.initTeamSpatial('home');
    this.initTeamSpatial('away');

    // Home starts with ball in their attacking vak (vak1).
    this.activeAttackingTeam = this.rng.chance(0.5) ? 'home' : 'away';
    this.activeVakPair = 'vak1';
    this.rebuildMatchups();
    this.positionAllPlayersImmediately();

    const startHolder = this.pickBestHolder(this.activeAttackingTeam, this.getAttackVak(this.activeAttackingTeam));
    this.ball = {
      x: startHolder.x,
      y: startHolder.y,
      holderId: startHolder.playerId,
      possessionTeam: this.activeAttackingTeam,
      shotClock: RULES.SHOT_CLOCK_SECONDS,
      flight: null,
    };

    this.emitEvent('throw_off', {
      text: commentary.throwOff(homeClub.name, awayClub.name),
      team: this.activeAttackingTeam,
    });

    if (this.options.recordFrames) {
      this.captureFrame();
    }
  }

  private initTeamSpatial(team: TeamSide): void {
    const t = this.tactics[team];
    for (const vak of ['vak1', 'vak2'] as VakId[]) {
      const lineup = t[vak];
      for (const pid of lineup.playerIds) {
        const entry = this.playersById.get(pid)!;
        const p = entry.player;
        const role = lineup.roles[pid] ?? p.preferredRole;
        this.spatial.set(pid, {
          playerId: pid,
          team,
          vak,
          gender: p.gender,
          role,
          x: COURT.CENTER_X,
          y: COURT.CENTER_Y,
          vx: 0,
          vy: 0,
          stamina: clamp(p.fitness, 40, 100),
          onCourt: true,
        });
        this.playerStats[pid] = emptyPlayerStats(p, team, vak);
      }
    }
  }

  /**
   * Returns the physical zone side ('left' | 'right') that the given team is attacking.
   * Teams swap physical court ends at halftime.
   */
  public getTeamAttackZone(team: TeamSide): ZoneSide {
    const firstHalfZone: ZoneSide = team === 'home' ? 'right' : 'left';
    if (this.half === 2) {
      return firstHalfZone === 'right' ? 'left' : 'right';
    }
    return firstHalfZone;
  }

  public getAttackVak(team: TeamSide): VakId {
    const parity = Math.floor((this.homeGoals + this.awayGoals) / RULES.GOALS_PER_VAK_SWAP) % 2;
    if (team === this.activeAttackingTeam) {
      return parity === 0 ? 'vak1' : 'vak2';
    }
    return parity === 0 ? 'vak2' : 'vak1';
  }

  public getDefendVak(team: TeamSide): VakId {
    return this.getAttackVak(team) === 'vak1' ? 'vak2' : 'vak1';
  }

  private getTeamVakForZone(team: TeamSide, zone: ZoneSide): VakId {
    return this.getTeamAttackZone(team) === zone ? this.getAttackVak(team) : this.getDefendVak(team);
  }

  private getActiveDefendingTeam(): TeamSide {
    return this.activeAttackingTeam === 'home' ? 'away' : 'home';
  }

  private getActiveZone(): ZoneSide {
    return this.getTeamAttackZone(this.activeAttackingTeam);
  }

  private getVakStates(team: TeamSide, vak: VakId): SpatialPlayerState[] {
    const out: SpatialPlayerState[] = [];
    for (const s of this.spatial.values()) {
      if (s.onCourt && s.team === team && s.vak === vak) {
        out.push(s);
      }
    }
    return out;
  }

  private getVakPlayers(team: TeamSide, vak: VakId): Player[] {
    return this.getVakStates(team, vak).map((s) => this.playersById.get(s.playerId)!.player);
  }

  private rebuildMatchups(): void {
    const homeDef = this.getVakPlayers('home', this.getDefendVak('home'));
    const awayAtt = this.getVakPlayers('away', this.getAttackVak('away'));
    const awayDef = this.getVakPlayers('away', this.getDefendVak('away'));
    const homeAtt = this.getVakPlayers('home', this.getAttackVak('home'));

    const homeMap = resolveSameGenderMatchups(homeDef, awayAtt, this.tactics.home.matchups);
    const awayMap = resolveSameGenderMatchups(awayDef, homeAtt, this.tactics.away.matchups);
    this.matchupCache = { ...homeMap, ...awayMap };
  }

  private getDefenderForAttacker(attackerId: string): SpatialPlayerState | undefined {
    for (const [defId, attId] of Object.entries(this.matchupCache)) {
      if (attId === attackerId) {
        return this.spatial.get(defId);
      }
    }
    // Fallback: closest same-gender defender in active zone.
    const att = this.spatial.get(attackerId);
    if (!att) return undefined;
    const defTeam: TeamSide = att.team === 'home' ? 'away' : 'home';
    let best: SpatialPlayerState | undefined;
    let bestDist = Infinity;
    for (const s of this.spatial.values()) {
      if (s.onCourt && s.team === defTeam && s.gender === att.gender) {
        const d = dist(s, att);
        if (d < bestDist) {
          bestDist = d;
          best = s;
        }
      }
    }
    return best;
  }

  private getHomeEdge(team: TeamSide): number {
    const base = team === 'home' ? this.options.homeAdvantage : 1.0;
    const coaching = coachingShotEdge(this.getClub(team), this.getClub(team === 'home' ? 'away' : 'home'));
    return base * familiarityEdge(this.getClub(team), this.tactics[team]) * coaching;
  }

  private getClub(team: TeamSide): Club {
    return team === 'home' ? this.homeClub : this.awayClub;
  }

  private emitEvent(
    type: MatchEventType,
    extra: Partial<Omit<MatchEvent, 'second' | 'half' | 'homeGoals' | 'awayGoals' | 'type'>> & { text: string },
  ): void {
    this.events.push({
      second: this.second,
      half: this.half,
      type,
      homeGoals: this.homeGoals,
      awayGoals: this.awayGoals,
      ...extra,
    });
  }

  private pickBestHolder(team: TeamSide, vak: VakId): SpatialPlayerState {
    const states = this.getVakStates(team, vak);
    let best = states[0]!;
    let bestScore = -Infinity;
    for (const s of states) {
      const p = this.playersById.get(s.playerId)!.player;
      const roleBonus = s.role === 'playmaker' ? 20 : s.role === 'shooter' ? 8 : 0;
      const sc = p.attributes.passing + roleBonus;
      if (sc > bestScore) {
        bestScore = sc;
        best = s;
      }
    }
    return best;
  }

  private positionAllPlayersImmediately(): void {
    for (const zone of ['left', 'right'] as ZoneSide[]) {
      const attTeam: TeamSide = this.getTeamAttackZone('home') === zone ? 'home' : 'away';
      const defTeam: TeamSide = attTeam === 'home' ? 'away' : 'home';
      const attVak = this.getAttackVak(attTeam);
      const defVak = this.getDefendVak(defTeam);
      const attStyle = this.tactics[attTeam].vakTactics[attVak].attackStyle;
      const defStyle = this.tactics[defTeam].vakTactics[defVak].defenseStyle;

      const atts = this.getVakStates(attTeam, attVak);
      atts.forEach((a, idx) => {
        const pos = getAttackAnchorPosition(zone, a.role, idx, attStyle, this.second + idx * 3, false);
        a.x = pos.x;
        a.y = pos.y;
        a.vx = 0;
        a.vy = 0;
      });

      const korf = KORF_POSITIONS[zone];
      const defs = this.getVakStates(defTeam, defVak);
      for (const d of defs) {
        const attId = this.matchupCache[d.playerId];
        const att = attId ? this.spatial.get(attId) : undefined;
        const pos = att
          ? getDefenseAnchorPosition(zone, att, korf, defStyle)
          : getAttackAnchorPosition(zone, d.role, 0, 'static', this.second, false);
        d.x = pos.x;
        d.y = pos.y;
        d.vx = 0;
        d.vy = 0;
      }
    }
  }

  /** Allows mid-match tactical changes (live management). */
  public updateTactics(team: TeamSide, next: TeamTactics): void {
    const check = validateTeamTactics(this.getClub(team).roster, next);
    if (!check.valid) {
      throw new Error(`Invalid live tactics update: ${check.errors.join(' ')}`);
    }
    this.tactics[team].vakTactics = {
      vak1: { ...next.vakTactics.vak1 },
      vak2: { ...next.vakTactics.vak2 },
    };
    this.tactics[team].sliders = { ...next.sliders };
    this.tactics[team].matchups = { ...next.matchups };
    this.tactics[team].playbook = next.playbook ? structuredClone(next.playbook) : undefined;
    this.rebuildMatchups();
  }

  /** Executes a legal IKF substitution (max 8 per team, strict 2M+2F preserved). */
  public substitute(req: SubstitutionRequest): boolean {
    const stats = this.teamStats[req.team];
    if (stats.substitutionsUsed >= RULES.MAX_SUBSTITUTIONS) return false;

    const outState = this.spatial.get(req.outPlayerId);
    if (!outState || !outState.onCourt || outState.team !== req.team || outState.vak !== req.vak) {
      return false;
    }

    const inEntry = this.playersById.get(req.inPlayerId);
    if (!inEntry || inEntry.team !== req.team || inEntry.player.injuryMatches > 0) return false;

    // Cannot sub in someone already on court.
    const existingIn = this.spatial.get(req.inPlayerId);
    if (existingIn && existingIn.onCourt) return false;

    // Same-gender substitution guarantees 2M + 2F invariant automatically.
    if (inEntry.player.gender !== outState.gender) return false;

    const outPlayer = this.playersById.get(req.outPlayerId)!.player;
    const inPlayer = inEntry.player;
    const newRole = req.role ?? outState.role;

    // Swap lineup array entry.
    const lineup = this.tactics[req.team][req.vak];
    const idx = lineup.playerIds.indexOf(req.outPlayerId);
    if (idx === -1) return false;
    lineup.playerIds[idx] = req.inPlayerId;
    delete lineup.roles[req.outPlayerId];
    lineup.roles[req.inPlayerId] = newRole;

    // Transfer ball if outgoing player held it.
    outState.onCourt = false;
    const newState: SpatialPlayerState = {
      playerId: inPlayer.id,
      team: req.team,
      vak: req.vak,
      gender: inPlayer.gender,
      role: newRole,
      x: outState.x,
      y: outState.y,
      vx: 0,
      vy: 0,
      stamina: clamp(inPlayer.fitness, 55, 100),
      onCourt: true,
    };
    this.spatial.set(inPlayer.id, newState);

    if (!this.playerStats[inPlayer.id]) {
      this.playerStats[inPlayer.id] = emptyPlayerStats(inPlayer, req.team, req.vak);
    }

    if (this.ball.holderId === req.outPlayerId) {
      this.ball.holderId = inPlayer.id;
    }

    stats.substitutionsUsed++;
    this.rebuildMatchups();

    this.emitEvent('substitution', {
      team: req.team,
      vak: req.vak,
      playerId: inPlayer.id,
      secondaryPlayerId: outPlayer.id,
      text: commentary.substitution(this.getClub(req.team).name, req.vak, outPlayer, inPlayer),
    });
    return true;
  }

  /**
   * Calls a timeout (max 2 per team). The match clock stops for a real 1-minute
   * stoppage (RULES.TIMEOUT_SECONDS) so the coach can make changes.
   */
  public callTimeout(team: TeamSide): boolean {
    const stats = this.teamStats[team];
    if (stats.timeoutsUsed >= RULES.MAX_TIMEOUTS) return false;
    if (this.phase === 'timeout' || this.phase === 'finished') return false;
    stats.timeoutsUsed++;
    this.resumePhaseAfterTimeout = this.phase;
    this.timeoutRemaining = RULES.TIMEOUT_SECONDS;
    this.timeoutTeam = team;
    this.phase = 'timeout';
    this.emitEvent('timeout', {
      team,
      text: commentary.timeout(this.getClub(team).name),
    });
    return true;
  }

  /** Ends an active timeout stoppage early and returns to play. */
  public endTimeoutEarly(): boolean {
    if (this.phase !== 'timeout') return false;
    this.finishTimeout();
    return true;
  }

  private finishTimeout(): void {
    const team = this.timeoutTeam;
    this.timeoutRemaining = 0;
    this.timeoutTeam = null;
    this.phase =
      this.resumePhaseAfterTimeout === 'timeout' || this.resumePhaseAfterTimeout === 'finished'
        ? 'open_play'
        : this.resumePhaseAfterTimeout;
    if (team) {
      for (const s of this.spatial.values()) {
        if (s.onCourt) {
          s.stamina = clamp(s.stamina + (s.team === team ? 6 : 4), 0, 100);
        }
      }
      this.emitEvent('timeout_end', {
        team,
        text: commentary.timeoutEnd(this.getClub(team).name),
      });
    }
  }

  public isFinished(): boolean {
    return this.phase === 'finished';
  }

  /** Returns the current live spatial frame without running the full match. */
  public getLiveFrame(): MatchFrame {
    const players: MatchFrame['players'] = [];
    for (const s of this.spatial.values()) {
      if (!s.onCourt) continue;
      players.push({
        id: s.playerId,
        team: s.team,
        vak: s.vak,
        x: Math.round(s.x * 100) / 100,
        y: Math.round(s.y * 100) / 100,
        stamina: Math.round(s.stamina),
      });
    }
    return {
      second: this.second,
      half: this.half,
      phase: this.phase,
      homeGoals: this.homeGoals,
      awayGoals: this.awayGoals,
      homeAttackVak: this.getAttackVak('home'),
      awayAttackVak: this.getAttackVak('away'),
      attackingTeam: this.activeAttackingTeam,
      activeZone: this.getActiveZone(),
      shotClock: this.ball.shotClock,
      timeoutRemaining: this.timeoutRemaining,
      ball: {
        x: Math.round(this.ball.x * 100) / 100,
        y: Math.round(this.ball.y * 100) / 100,
        holderId: this.ball.holderId,
        flight: this.ball.flight ? { ...this.ball.flight } : null,
      },
      players,
    };
  }

  /** Returns a read-only view of current events, stats, and active lineups for live coaching. */
  /** Calls a play for the team's next attack (or this one, if no play is running). */
  public callPlay(team: TeamSide, playId: string | null): void {
    this.calledPlay[team] = playId;
    if (playId && this.activeAttackingTeam === team && !this.playRun) this.playDecided = false;
  }

  private getPlayStats(): { home: PlayMatchStats[]; away: PlayMatchStats[] } {
    const copy = (side: TeamSide) => Object.values(this.playStats[side]).map((s) => ({ ...s }));
    return { home: copy('home'), away: copy('away') };
  }

  public getLiveState(): {
    playStats: { home: PlayMatchStats[]; away: PlayMatchStats[] };
    runningPlay: { team: TeamSide; name: string } | null;
    calledPlay: Record<TeamSide, string | null>;
    second: number;
    half: 1 | 2 | 3;
    phase: MatchPhase;
    homeGoals: number;
    awayGoals: number;
    homeAttackVak: VakId;
    awayAttackVak: VakId;
    attackingTeam: TeamSide;
    shotClock: number;
    vakSwaps: number;
    /** Remaining real-time seconds of the active timeout stoppage (0 if none). */
    timeoutRemaining: number;
    timeoutTeam: TeamSide | null;
    teamStats: { home: TeamMatchStats; away: TeamMatchStats };
    recentEvents: MatchEvent[];
    homeTactics: TeamTactics;
    awayTactics: TeamTactics;
    onCourtPlayers: Array<{ playerId: string; team: TeamSide; vak: VakId; gender: 'F' | 'M'; role: string; stamina: number }>;
  } {
    const onCourtPlayers = [];
    for (const s of this.spatial.values()) {
      if (s.onCourt) {
        onCourtPlayers.push({
          playerId: s.playerId,
          team: s.team,
          vak: s.vak,
          gender: s.gender,
          role: s.role,
          stamina: Math.round(s.stamina),
        });
      }
    }
    return {
      playStats: this.getPlayStats(),
      runningPlay: this.playRun ? { team: this.playRun.team, name: this.playRun.play.name } : null,
      calledPlay: { ...this.calledPlay },
      second: this.second,
      half: this.half,
      phase: this.phase,
      homeGoals: this.homeGoals,
      awayGoals: this.awayGoals,
      homeAttackVak: this.getAttackVak('home'),
      awayAttackVak: this.getAttackVak('away'),
      attackingTeam: this.activeAttackingTeam,
      shotClock: this.ball.shotClock,
      vakSwaps: this.vakSwaps,
      timeoutRemaining: this.timeoutRemaining,
      timeoutTeam: this.timeoutTeam,
      teamStats: { home: this.teamStats.home, away: this.teamStats.away },
      recentEvents: this.events.slice(-60),
      homeTactics: cloneTactics(this.tactics.home),
      awayTactics: cloneTactics(this.tactics.away),
      onCourtPlayers,
    };
  }

  /** Runs a single second of the match. Returns true while match is still ongoing. */
  public step(): boolean {
    if (this.phase === 'finished') return false;
    // Any stoppage or change of possession ends the running play.
    if (this.phase !== 'open_play' && this.phase !== 'timeout') {
      this.playRun = null;
      this.playDecided = false;
    }

    // Timeout stoppage: the match clock is frozen while the 1-minute timer runs down.
    if (this.phase === 'timeout') {
      this.timeoutRemaining = Math.max(0, this.timeoutRemaining - 1);
      if (this.timeoutRemaining === 0) {
        this.finishTimeout();
      }
      if (this.options.recordFrames) {
        this.captureFrame();
      }
      return true;
    }

    // Advance halftime transition once.
    if (this.second === RULES.HALF_DURATION_SECONDS && !this.lastHalfSwapDone) {
      this.lastHalfSwapDone = true;
      this.half = 2;
      this.emitEvent('halftime', {
        text: commentary.halftime(this.homeGoals, this.awayGoals),
      });
      // Slight halftime recovery.
      for (const s of this.spatial.values()) {
        if (s.onCourt) s.stamina = clamp(s.stamina + 16, 0, 100);
      }
      this.activeAttackingTeam = this.activeAttackingTeam === 'home' ? 'away' : 'home';
      this.rebuildMatchups();
      this.positionAllPlayersImmediately();
      const holder = this.pickBestHolder(this.activeAttackingTeam, this.getAttackVak(this.activeAttackingTeam));
      this.ball = {
        x: holder.x,
        y: holder.y,
        holderId: holder.playerId,
        possessionTeam: this.activeAttackingTeam,
        shotClock: RULES.SHOT_CLOCK_SECONDS,
        flight: null,
      };
      this.phase = 'open_play';
      this.holdSeconds = 0;
      this.maybeMakeAutoSubs('home');
      this.maybeMakeAutoSubs('away');
    }

    // End of regulation check (50:00).
    if (this.half === 2 && this.second >= RULES.TOTAL_REGULATION_SECONDS) {
      if (!this.options.allowDraw && this.homeGoals === this.awayGoals) {
        this.half = 3;
        this.wentToOvertime = true;
        this.phase = 'open_play';
        this.ball.shotClock = RULES.SHOT_CLOCK_SECONDS;
        this.emitEvent('overtime_start', {
          text: commentary.overtimeStart(this.homeGoals, this.awayGoals),
        });
      } else {
        this.finishMatch();
        return false;
      }
    }

    // Periodic AI fatigue substitutions (checked every 3 minutes after minute 18).
    if (this.second > 1080 && this.second % 180 === 0) {
      if (this.options.autoSubsHome) this.maybeMakeAutoSubs('home');
      if (this.options.autoSubsAway) this.maybeMakeAutoSubs('away');
    }

    // Adaptive AI: a trailing AI team calls a timeout and raises its intensity.
    if (this.second > RULES.HALF_DURATION_SECONDS && this.second - this.lastAiAdaptSecond >= 360) {
      this.maybeAiAdapt();
    }

    // Advance seconds played and stamina drain for all 16 on-court players.
    this.updateCourtParticipationAndStamina();

    // Update spatial positions for players in both zones.
    this.updatePlayerMovement();

    // Advance active ball flight animation if any.
    if (this.ball.flight) {
      const f = this.ball.flight;
      f.progress = clamp(f.progress + 1 / Math.max(0.5, f.duration), 0, 1);
      this.ball.x = f.fromX + (f.toX - f.fromX) * f.progress;
      this.ball.y = f.fromY + (f.toY - f.fromY) * f.progress;
      if (f.progress >= 1) {
        this.ball.flight = null;
      }
    }

    // Track possession clock.
    this.teamStats[this.activeAttackingTeam].possessionSeconds++;

    if (this.phase === 'transition') {
      this.phaseTimer--;
      if (this.phaseTimer <= 0) {
        this.phase = 'open_play';
        this.holdSeconds = 0;
        const holder = this.pickBestHolder(
          this.activeAttackingTeam,
          this.getAttackVak(this.activeAttackingTeam),
        );
        this.ball.holderId = holder.playerId;
        this.ball.x = holder.x;
        this.ball.y = holder.y;
        this.ball.shotClock = RULES.SHOT_CLOCK_SECONDS;
        this.lastPass = null;
      }
    } else if (this.phase === 'penalty') {
      this.executePenaltyPhase();
    } else if (this.phase === 'free_pass') {
      this.executeFreePassPhase();
    } else if (this.phase === 'open_play') {
      this.stepOpenPlay();
    }

    // Keep ball locked to holder if no flight.
    if (!this.ball.flight && this.ball.holderId) {
      const h = this.spatial.get(this.ball.holderId);
      if (h) {
        this.ball.x = h.x;
        this.ball.y = h.y;
      }
    }

    this.second++;

    if (this.options.recordFrames) {
      this.captureFrame();
    }

    // Golden-goal check immediately after a goal in overtime.
    if (this.half === 3 && this.homeGoals !== this.awayGoals) {
      this.finishMatch();
      return false;
    }

    return true;
  }

  /** AI coach reacts to the score: calls a timeout and raises tempo, press and shooting. */
  private maybeAiAdapt(): void {
    const lead = this.homeGoals - this.awayGoals;
    if (lead === 0) return;
    const trailing: TeamSide = lead > 0 ? 'away' : 'home';
    const isAi = trailing === 'home' ? this.options.autoSubsHome : this.options.autoSubsAway;
    if (!isAi) return;
    if (this.phase === 'penalty' || this.phase === 'free_pass' || this.phase === 'transition') return;

    const stats = this.teamStats[trailing];
    let calledTimeout = false;
    if (stats.timeoutsUsed < RULES.MAX_TIMEOUTS && Math.abs(lead) >= 2) {
      stats.timeoutsUsed++;
      calledTimeout = true;
      for (const s of this.spatial.values()) {
        if (s.onCourt) {
          s.stamina = clamp(s.stamina + (s.team === trailing ? 6 : 4), 0, 100);
        }
      }
      this.emitEvent('timeout', {
        team: trailing,
        text: `Timeout called by ${this.getClub(trailing).name}. They raise their pressure.`,
      });
      this.emitEvent('timeout_end', {
        team: trailing,
        text: `Timeout over for ${this.getClub(trailing).name}. Play resumes.`,
      });
    }

    // Push harder when chasing the game.
    const sl = this.tactics[trailing].sliders;
    sl.pressIntensity = clamp(sl.pressIntensity + (calledTimeout ? 12 : 8), 0, 100);
    sl.tempo = clamp(sl.tempo + (calledTimeout ? 10 : 6), 0, 100);
    sl.shootingAggression = clamp(sl.shootingAggression + (calledTimeout ? 10 : 6), 0, 100);
    this.lastAiAdaptSecond = this.second;
  }

  private updateCourtParticipationAndStamina(): void {
    const activeZone = this.getActiveZone();
    for (const s of this.spatial.values()) {
      if (!s.onCourt) continue;
      const ps = this.playerStats[s.playerId];
      if (ps) ps.secondsPlayed++;

      const entry = this.playersById.get(s.playerId)!.player;
      const inActiveZone = this.getTeamVakForZone(s.team, activeZone) === s.vak;
      const vakTactics = this.tactics[s.team].vakTactics[s.vak];
      const isAtt = s.team === this.activeAttackingTeam && inActiveZone;
      const styleMod = isAtt
        ? getAttackStyleModifiers(vakTactics.attackStyle).staminaDrain
        : inActiveZone
          ? getDefenseStyleModifiers(vakTactics.defenseStyle).staminaDrain
          : 0.35;

      const sliderPress = this.tactics[s.team].sliders.pressIntensity / 100;
      const enduranceFactor = 1.25 - (entry.attributes.stamina / 100) * 0.55;
      const baseDrain = inActiveZone ? 0.0185 : 0.004;
      s.stamina = clamp(s.stamina - baseDrain * styleMod * (0.9 + sliderPress * 0.22) * enduranceFactor * this.conditions.stamina, 12, 100);
    }
  }

  private updatePlayerMovement(): void {
    const phaseTime = this.second;
    for (const zone of ['left', 'right'] as ZoneSide[]) {
      const attTeam: TeamSide = this.getTeamAttackZone('home') === zone ? 'home' : 'away';
      const defTeam: TeamSide = attTeam === 'home' ? 'away' : 'home';
      const attVak = this.getAttackVak(attTeam);
      const defVak = this.getDefendVak(defTeam);
      const attStyle = this.tactics[attTeam].vakTactics[attVak].attackStyle;
      const defStyle = this.tactics[defTeam].vakTactics[defVak].defenseStyle;

      const atts = this.getVakStates(attTeam, attVak);
      atts.forEach((a, idx) => {
        const entry = this.playersById.get(a.playerId)!.player;
        const speed =
          BALANCE.PLAYER_BASE_SPEED *
          (0.8 + (effAttr(entry.attributes.pace, a.stamina, entry.form) / 100) * 0.45);
        const target =
          this.playTarget(attTeam, attVak, zone, a.playerId) ??
          getAttackAnchorPosition(zone, a.role, idx, attStyle, phaseTime + idx * 2.1, this.ball.holderId === a.playerId);
        // Add subtle organic cutting jitter so players never lock rigidly.
        const jitterX = this.rng.range(-0.35, 0.35);
        const jitterY = this.rng.range(-0.35, 0.35);
        const dx = target.x + jitterX - a.x;
        const dy = target.y + jitterY - a.y;
        const d = Math.hypot(dx, dy);
        if (d > 0.05) {
          const stepLen = Math.min(d, speed);
          a.vx = (dx / d) * stepLen;
          a.vy = (dy / d) * stepLen;
          const nextPos = clampToZone({ x: a.x + a.vx, y: a.y + a.vy }, zone);
          a.x = nextPos.x;
          a.y = nextPos.y;
        } else {
          a.vx = 0;
          a.vy = 0;
        }
      });

      const ballPos: Vec2 = { x: this.ball.x, y: this.ball.y };
      const defs = this.getVakStates(defTeam, defVak);
      for (const d of defs) {
        const entry = this.playersById.get(d.playerId)!.player;
        const speed =
          BALANCE.PLAYER_BASE_SPEED *
          (0.78 + (effAttr(entry.attributes.pace, d.stamina, entry.form) / 100) * 0.44);
        const attId = this.matchupCache[d.playerId];
        const att = attId ? this.spatial.get(attId) : undefined;
        const target = att
          ? getDefenseAnchorPosition(zone, att, ballPos, defStyle)
          : getAttackAnchorPosition(zone, d.role, 1, 'static', phaseTime, false);
        const dx = target.x + this.rng.range(-0.28, 0.28) - d.x;
        const dy = target.y + this.rng.range(-0.28, 0.28) - d.y;
        const distToTarget = Math.hypot(dx, dy);
        if (distToTarget > 0.05) {
          const stepLen = Math.min(distToTarget, speed * 0.96);
          d.vx = (dx / distToTarget) * stepLen;
          d.vy = (dy / distToTarget) * stepLen;
          const nextPos = clampToZone({ x: d.x + d.vx, y: d.y + d.vy }, zone);
          d.x = nextPos.x;
          d.y = nextPos.y;
        } else {
          d.vx = 0;
          d.vy = 0;
        }
      }
    }
  }

  private playSlotStates(team: TeamSide, vak: VakId): SpatialPlayerState[] {
    return playSlots(this.getVakStates(team, vak));
  }

  /** Where a player should go in the running play; new plays are run loosely. */
  private playTarget(team: TeamSide, vak: VakId, zone: ZoneSide, playerId: string): Vec2 | null {
    const run = this.playRun;
    if (!run || run.team !== team || run.vak !== vak || team !== this.activeAttackingTeam) return null;
    const slot = this.playSlotStates(team, vak).findIndex((s) => s.playerId === playerId);
    const spot = run.play.steps[run.step]!.spots[slot];
    if (!spot) return null;
    const spread = TUNING.playbook.newPlaySpread * (1 - playSharpness(this.getClub(team), run.play.id));
    // Fixed offset per player and step, so a loose play is off target without shaking.
    const angle = slot * 2.4 + run.step * 1.7;
    return spotPosition(zone, {
      towards: spot.towards + Math.cos(angle) * spread,
      side: spot.side + Math.sin(angle) * spread,
    });
  }

  private choosePlay(team: TeamSide, vak: VakId): void {
    if (this.playDecided) return;
    this.playDecided = true;
    const tactics = this.tactics[team];
    const options = vakPlays(tactics, tactics.vakTactics[vak]);
    let play = tactics.playbook?.find((p) => p.id === this.calledPlay[team] && p.steps.length > 0);
    this.calledPlay[team] = null;
    if (!play) {
      if (options.length === 0) return;
      const weights = options.map((o) => o.weight);
      const chance = Math.min(
        TUNING.playbook.maxCallChance,
        weights.reduce((a, b) => a + b, 0) * TUNING.playbook.callChance,
      );
      if (!this.rng.chance(chance)) return;
      play = this.rng.weightedPick(options, weights).play;
    }
    this.playRun = { team, vak, play, step: 0, seconds: 0 };
    const stats = (this.playStats[team][play.id] ??= {
      id: play.id,
      name: play.name,
      called: 0,
      freeShots: 0,
      goals: 0,
    });
    stats.called++;
  }

  /** How much a defence has learnt to read a play that keeps coming back. */
  private playRead(team: TeamSide, playId: string): number {
    if (this.testingPlays) return 0;
    const c = TUNING.playbook;
    const calls = this.playStats[team][playId]?.called ?? 0;
    return Math.min(c.readMax, Math.max(0, calls - c.readAfter) * c.readPerCall);
  }

  /** Runs one second of the play. Returns false when the players go back to free play. */
  private stepPlay(holder: SpatialPlayerState, korf: Vec2, zone: ZoneSide): boolean {
    const run = this.playRun!;
    const { team, vak } = run;
    const attackers = this.playSlotStates(team, vak);
    const step = run.play.steps[run.step]!;
    const carrier = attackers[step.ball];
    if (!carrier || this.ball.shotClock <= 3) {
      this.playRun = null;
      return false;
    }
    const defTeam = this.getActiveDefendingTeam();
    const defVak = this.getDefendVak(defTeam);
    if (holder.playerId !== carrier.playerId) {
      if (this.passCooldown === 0) this.attemptPass(holder, team, vak, defTeam, defVak, carrier);
      return true;
    }
    run.seconds++;
    const arrived = attackers.every((a) => {
      const target = this.playTarget(team, vak, zone, a.playerId);
      return !target || dist(a, target) < 1.5;
    });
    if (!arrived && run.seconds < TUNING.playbook.maxStepSeconds) return true;
    if (run.step < run.play.steps.length - 1) {
      run.step++;
      run.seconds = 0;
      return true;
    }

    // The scripted shot: only taken when the shooter is free.
    const defState = this.getDefenderForAttacker(holder.playerId);
    const defPlayer = defState ? this.playersById.get(defState.playerId)!.player : undefined;
    const read = this.playRead(team, run.play.id);
    const reach = getDefenseStyleModifiers(this.tactics[defTeam].vakTactics[defVak].defenseStyle).reachBonus + read;
    const defended = defState && defPlayer ? this.checkShotDefended(holder, defState, defPlayer, korf, reach) : false;
    this.playRun = null;
    if (defended && !this.rng.chance(clamp(0.28 - read, 0, 1))) return false;
    const stats = this.playStats[team][run.play.id]!;
    stats.freeShots++;
    const before = team === 'home' ? this.homeGoals : this.awayGoals;
    this.attemptShot(holder, defState, true, korf, zone);
    if ((team === 'home' ? this.homeGoals : this.awayGoals) > before) stats.goals++;
    return true;
  }

  private stepOpenPlay(): void {
    const attTeam = this.activeAttackingTeam;
    const defTeam = this.getActiveDefendingTeam();
    const attVak = this.getAttackVak(attTeam);
    const defVak = this.getDefendVak(defTeam);
    const zone = this.getActiveZone();
    const korf = KORF_POSITIONS[zone];

    // Decrement shot clock cleanly (never below 0).
    this.ball.shotClock = Math.max(0, this.ball.shotClock - 1);
    if (this.ball.shotClock === 0) {
      this.teamStats[attTeam].shotClockViolations++;
      this.teamStats[attTeam].turnovers++;
      if (this.ball.holderId) {
        const ps = this.playerStats[this.ball.holderId];
        if (ps) ps.turnovers++;
      }
      this.emitEvent('shot_clock_violation', {
        team: attTeam,
        vak: attVak,
        text: commentary.shotClockViolation(this.getClub(attTeam).name),
      });
      this.flipPossession();
      return;
    }

    const holder =
      (this.ball.holderId ? this.spatial.get(this.ball.holderId) : undefined) ??
      this.pickBestHolder(attTeam, attVak);
    this.ball.holderId = holder.playerId;

    const attTactics = this.tactics[attTeam].vakTactics[attVak];
    const defTactics = this.tactics[defTeam].vakTactics[defVak];
    const attMod = getAttackStyleModifiers(attTactics.attackStyle);
    const defMod = getDefenseStyleModifiers(defTactics.defenseStyle);
    const attSliders = this.tactics[attTeam].sliders;
    const defSliders = this.tactics[defTeam].sliders;

    this.holdSeconds++;
    this.passCooldown = Math.max(0, this.passCooldown - 1);
    this.shotCooldown = Math.max(0, this.shotCooldown - 1);

    const holderPlayer = this.playersById.get(holder.playerId)!.player;
    const defState = this.getDefenderForAttacker(holder.playerId);
    const defPlayer = defState ? this.playersById.get(defState.playerId)!.player : undefined;
    const distToKorf = dist(holder, korf);

    // 1. Check if a foul occurs during physical ball pressure / cutting.
    const pressScale = 0.72 + (defSliders.pressIntensity / 100) * 0.58;
    const foulProb = 0.0068 * defMod.foulRiskMult * pressScale * hotheadFoulMultiplier(defPlayer);
    if (defState && defPlayer && this.rng.chance(foulProb)) {
      this.teamStats[defTeam].foulsCommitted++;
      this.playerStats[defState.playerId]!.foulsCommitted++;
      this.playerStats[holder.playerId]!.foulsWon++;

      // Close-range / clear-chance foul denying a scoring chance → 2.5m Penalty!
      const isPenalty =
        distToKorf < 6.2 &&
        this.rng.chance(0.32 + (defTactics.defenseStyle === 'front' ? 0.1 : 0));

      if (isPenalty) {
        this.teamStats[attTeam].penaltiesAwarded++;
        this.emitEvent('penalty_awarded', {
          team: attTeam,
          vak: attVak,
          playerId: defState.playerId,
          secondaryPlayerId: holder.playerId,
          location: { x: holder.x, y: holder.y },
          text: commentary.penaltyAwarded(defPlayer, holderPlayer),
        });
        this.phase = 'penalty';
        this.foulPauseTeam = attTeam;
        this.penaltyFouledPlayerId = holder.playerId;
        this.ball.shotClock = RULES.SHOT_CLOCK_SECONDS;
        return;
      }

      this.teamStats[attTeam].freePassesAwarded++;
      this.emitEvent('free_pass', {
        team: attTeam,
        vak: attVak,
        playerId: defState.playerId,
        secondaryPlayerId: holder.playerId,
        location: { x: holder.x, y: holder.y },
        text: commentary.freePassAwarded(defPlayer, holderPlayer),
      });
      this.phase = 'free_pass';
      this.foulPauseTeam = attTeam;
      this.ball.shotClock = RULES.SHOT_CLOCK_SECONDS;
      return;
    }

    this.choosePlay(attTeam, attVak);
    if (this.playRun && (this.playRun.team !== attTeam || this.playRun.vak !== attVak)) this.playRun = null;
    if (this.playRun && this.stepPlay(holder, korf, zone)) return;

    // 2. Determine whether holder has a legal open shot vs. actively defended shot.
    const isDefendedGeom = defState && defPlayer ? this.checkShotDefended(holder, defState, defPlayer, korf, defMod.reachBonus) : false;
    const freeLookBonus =
      attMod.freeShotCreation +
      defMod.backdoorVulnerability +
      (attTactics.attackStyle === 'dynamic' && defTactics.defenseStyle === 'front' ? attMod.antiFrontDefense : 0) +
      (effAttr(holderPlayer.attributes.cutting, holder.stamina, holderPlayer.form) -
        effAttr(defPlayer?.attributes.marking ?? 50, defState?.stamina ?? 80, defPlayer?.form ?? 50)) *
        0.0042;
    const hasFreeShot = !isDefendedGeom || this.rng.chance(clamp(0.28 + freeLookBonus, 0.08, 0.72));

    // Rebounders usually feed instead of taking low-value outside shots unless right under the korf.
    const roleShotBias =
      holder.role === 'shooter'
        ? 1.45
        : holder.role === 'allrounder'
          ? 1.05
          : holder.role === 'playmaker'
            ? 0.72
            : distToKorf < 3.6
              ? 0.9
              : 0.25;

    const tempoScale = 0.7 + (attSliders.tempo / 100) * 0.7;
    const aggrScale = 0.72 + (attSliders.shootingAggression / 100) * 0.65;
    const clockUrgency = this.ball.shotClock <= 4 ? 2.6 : this.ball.shotClock <= 7 ? 1.45 : 1.0;
    const distFactor = distToKorf < 3.8 ? 1.25 : distToKorf < 6.8 ? 1.05 : distToKorf < 9.5 ? 0.65 : 0.2;

    const shootProb =
      (hasFreeShot ? 0.085 : 0.016) *
      roleShotBias *
      tempoScale *
      aggrScale *
      clockUrgency *
      distFactor *
      attMod.cutFrequency;

    if (this.shotCooldown === 0 && this.second - this.lastActionSecond >= 1 && this.rng.chance(shootProb)) {
      this.attemptShot(holder, defState, hasFreeShot, korf, zone);
      return;
    }

    // 3. Otherwise look to pass & move the ball (authentic no-dribble passing loop).
    const passProb = (0.28 + attMod.cutFrequency * 0.1 + (this.holdSeconds >= 2 ? 0.18 : 0)) * (0.85 + tempoScale * 0.2);
    if (this.passCooldown === 0 && this.rng.chance(passProb)) {
      this.attemptPass(holder, attTeam, attVak, defTeam, defVak);
    }
  }

  /**
   * Real geometric check for korfball's defended-shot rule:
   * - Same-gender defender is closer to the korf than the shooter
   * - Within arm's reach (~1.55m modulated by height, marking, and defense style)
   * - Aligned inside the cone between shooter and korf
   */
  private checkShotDefended(
    shooter: SpatialPlayerState,
    defender: SpatialPlayerState,
    defPlayer: Player,
    korf: Vec2,
    reachBonus: number,
  ): boolean {
    const skX = korf.x - shooter.x;
    const skY = korf.y - shooter.y;
    const skDist = Math.hypot(skX, skY);
    const dkDist = dist(defender, korf);
    if (dkDist >= skDist) return false;

    const sdX = defender.x - shooter.x;
    const sdY = defender.y - shooter.y;
    const sdDist = Math.hypot(sdX, sdY);
    const heightReach = (defPlayer.heightCm - 178) * 0.009;
    const markingReach = (effAttr(defPlayer.attributes.marking, defender.stamina, defPlayer.form) - 50) * 0.006;
    const maxReach = BALANCE.DEFENDED_BASE_REACH + reachBonus + heightReach + markingReach;

    if (sdDist > maxReach) return false;
    if (skDist < 0.01 || sdDist < 0.01) return true;

    const dot = (sdX * skX + sdY * skY) / (sdDist * skDist);
    return dot >= BALANCE.DEFENDED_ALIGNMENT_DOT;
  }

  private attemptPass(
    passer: SpatialPlayerState,
    attTeam: TeamSide,
    attVak: VakId,
    defTeam: TeamSide,
    defVak: VakId,
    to?: SpatialPlayerState,
  ): void {
    const mates = this.getVakStates(attTeam, attVak).filter((m) => m.playerId !== passer.playerId);
    if (mates.length === 0) return;

    const attTactics = this.tactics[attTeam].vakTactics[attVak];
    const defTactics = this.tactics[defTeam].vakTactics[defVak];
    const attMod = getAttackStyleModifiers(attTactics.attackStyle);
    const defMod = getDefenseStyleModifiers(defTactics.defenseStyle);
    const attSliders = this.tactics[attTeam].sliders;
    const defSliders = this.tactics[defTeam].sliders;

    // Prefer feeding shooters/playmakers with better open space.
    const weights = mates.map((m) => {
      const def = this.getDefenderForAttacker(m.playerId);
      const openness = def ? clamp(dist(m, def), 0.4, 3.5) : 2.5;
      const rolePref = m.role === 'shooter' ? 1.35 : m.role === 'playmaker' ? 1.15 : m.role === 'allrounder' ? 1.0 : 0.72;
      return openness * rolePref;
    });
    const receiver = to ?? this.rng.weightedPick(mates, weights);

    const passerPlayer = this.playersById.get(passer.playerId)!.player;
    const recvDef = this.getDefenderForAttacker(receiver.playerId);
    const recvDefPlayer = recvDef ? this.playersById.get(recvDef.playerId)!.player : undefined;

    this.teamStats[attTeam].passesAttempted++;
    this.playerStats[passer.playerId]!.passesAttempted++;

    const passDist = dist(passer, receiver);
    const riskFactor = 0.8 + (attSliders.riskTolerance / 100) * 0.45;
    const pressFactor = 0.78 + (defSliders.pressIntensity / 100) * 0.48;
    const passSkill = effAttr(passerPlayer.attributes.passing, passer.stamina, passerPlayer.form);
    const stealSkill = recvDefPlayer
      ? effAttr(recvDefPlayer.attributes.stealing, recvDef!.stamina, recvDefPlayer.form)
      : 45;

    const interceptChance = clamp(
      (0.0135 + Math.max(0, stealSkill - passSkill) * 0.0006 + passDist * 0.0008 + Math.max(0, defMod.interceptBonus) * 0.11 - attMod.passSecurityMod * 0.06) *
        pressFactor *
        riskFactor *
        this.conditions.interception,
      0.007,
      0.085,
    );

    if (this.rng.chance(interceptChance)) {
      this.teamStats[attTeam].turnovers++;
      this.playerStats[passer.playerId]!.turnovers++;
      if (recvDef && recvDefPlayer) {
        this.teamStats[defTeam].steals++;
        this.playerStats[recvDef.playerId]!.steals++;
        this.emitEvent('steal', {
          team: defTeam,
          vak: defVak,
          playerId: recvDef.playerId,
          secondaryPlayerId: passer.playerId,
          location: { x: receiver.x, y: receiver.y },
          text: commentary.steal(recvDefPlayer, passerPlayer),
        });
      } else {
        this.emitEvent('turnover', {
          team: attTeam,
          vak: attVak,
          playerId: passer.playerId,
          text: commentary.turnover(passerPlayer),
        });
      }
      this.flipPossession();
      return;
    }

    // Complete pass with flight arc metadata.
    this.teamStats[attTeam].passesCompleted++;
    this.playerStats[passer.playerId]!.passesCompleted++;
    this.lastPass = {
      passerId: passer.playerId,
      receiverId: receiver.playerId,
      team: attTeam,
      second: this.second,
    };

    const flight: BallFlight = {
      type: 'pass',
      fromX: passer.x,
      fromY: passer.y,
      toX: receiver.x,
      toY: receiver.y,
      progress: 0,
      duration: clamp(passDist / BALANCE.PASS_SPEED, 0.5, 1.3),
    };
    this.ball.flight = flight;
    this.ball.holderId = receiver.playerId;
    this.holdSeconds = 0;
    this.passCooldown = 1;
    this.lastActionSecond = this.second;

    if (this.options.logPasses) {
      const recvPlayer = this.playersById.get(receiver.playerId)!.player;
      this.emitEvent('pass', {
        team: attTeam,
        vak: attVak,
        playerId: passer.playerId,
        secondaryPlayerId: receiver.playerId,
        location: { x: receiver.x, y: receiver.y },
        text: `${passerPlayer.lastName} passes to ${recvPlayer.lastName}.`,
      });
    }
  }

  private attemptShot(
    shooter: SpatialPlayerState,
    defender: SpatialPlayerState | undefined,
    wasFreeShot: boolean,
    korf: Vec2,
    zone: ZoneSide,
  ): void {
    const attTeam = this.activeAttackingTeam;
    const defTeam = this.getActiveDefendingTeam();
    const attVak = this.getAttackVak(attTeam);
    const defVak = this.getDefendVak(defTeam);
    const shooterPlayer = this.playersById.get(shooter.playerId)!.player;
    const defPlayer = defender ? this.playersById.get(defender.playerId)!.player : undefined;
    const distToKorf = dist(shooter, korf);

    // Forced defended shot → illegal defended-shot violation turnover!
    if (!wasFreeShot && defender && defPlayer && this.rng.chance(0.46)) {
      this.teamStats[attTeam].defendedShotViolations++;
      this.teamStats[attTeam].turnovers++;
      this.playerStats[shooter.playerId]!.turnovers++;
      this.playerStats[defender.playerId]!.forcedDefendedShots++;
      this.emitEvent('defended_shot', {
        team: defTeam,
        vak: defVak,
        playerId: shooter.playerId,
        secondaryPlayerId: defender.playerId,
        location: { x: shooter.x, y: shooter.y },
        text: commentary.defendedShot(shooterPlayer, defPlayer),
      });
      this.flipPossession();
      return;
    }

    // Track shot attempt stats.
    this.teamStats[attTeam].shotsAttempted++;
    this.playerStats[shooter.playerId]!.shotsAttempted++;
    if (wasFreeShot) {
      this.teamStats[attTeam].freeShotsAttempted++;
      this.playerStats[shooter.playerId]!.freeShotsAttempted++;
    } else {
      this.teamStats[attTeam].contestedShotsAttempted++;
    }

    // Compute authentic indoor korfball scoring probability.
    const shootSkill = effAttr(shooterPlayer.attributes.shooting, shooter.stamina, shooterPlayer.form);
    const composureSkill = effAttr(shooterPlayer.attributes.composure, shooter.stamina, shooterPlayer.form);
    const markingSkill = defPlayer ? effAttr(defPlayer.attributes.marking, defender!.stamina, defPlayer.form) : 45;

    let baseProb: number;
    if (distToKorf <= BALANCE.CLOSE_SHOT_MAX_DIST) {
      baseProb = 0.31;
    } else if (distToKorf <= BALANCE.MID_SHOT_MAX_DIST) {
      baseProb = 0.215;
    } else {
      baseProb = 0.145 - Math.max(0, distToKorf - BALANCE.MID_SHOT_MAX_DIST) * 0.012;
    }

    const skillEdge = (shootSkill * 0.72 + composureSkill * 0.28 - 58) * 0.0032;
    const pressurePenalty = wasFreeShot ? 0 : -0.09 - Math.max(0, markingSkill - 50) * 0.0016;
    const clockPenalty = this.ball.shotClock <= 3 ? -0.05 : 0;
    const prob = clamp((baseProb + skillEdge + pressurePenalty + clockPenalty) * this.getHomeEdge(attTeam) * this.conditions.shooting, 0.05, 0.65);

    // Visual shot arc toward korf.
    this.ball.flight = {
      type: 'shot',
      fromX: shooter.x,
      fromY: shooter.y,
      toX: korf.x,
      toY: korf.y,
      progress: 0,
      duration: BALANCE.SHOT_FLIGHT_SECONDS,
    };
    this.lastActionSecond = this.second;
    this.shotCooldown = 2;

    if (this.rng.chance(prob)) {
      this.playerStats[shooter.playerId]!.shotsOnTarget++;
      const assist =
        this.lastPass &&
        this.lastPass.team === attTeam &&
        this.lastPass.receiverId === shooter.playerId &&
        this.second - this.lastPass.second <= 4
          ? this.playersById.get(this.lastPass.passerId)?.player
          : undefined;
      if (wasFreeShot) {
        this.teamStats[attTeam].freeShotsScored++;
        this.playerStats[shooter.playerId]!.freeShotsScored++;
      } else {
        this.teamStats[attTeam].contestedShotsScored++;
      }
      this.recordGoal(attTeam, shooterPlayer, distToKorf, wasFreeShot, assist, false, false);
    } else {
      this.emitEvent('shot_missed', {
        team: attTeam,
        vak: attVak,
        playerId: shooter.playerId,
        location: { x: shooter.x, y: shooter.y },
        shotDistance: distToKorf,
        wasFreeShot,
        text: commentary.missedShot(shooterPlayer, distToKorf, wasFreeShot),
      });
      this.resolveRebound(zone, korf);
    }
  }

  private resolveRebound(zone: ZoneSide, korf: Vec2): void {
    const attTeam = this.activeAttackingTeam;
    const defTeam = this.getActiveDefendingTeam();
    const attVak = this.getAttackVak(attTeam);
    const defVak = this.getDefendVak(defTeam);
    const attMod = getAttackStyleModifiers(this.tactics[attTeam].vakTactics[attVak].attackStyle);
    const defMod = getDefenseStyleModifiers(this.tactics[defTeam].vakTactics[defVak].defenseStyle);

    // Bounce coordinate near the korf.
    const angle = this.rng.range(0, Math.PI * 2);
    const radius = this.rng.range(0.5, BALANCE.REBOUND_SCATTER_MAX);
    const landing = clampToZone(
      {
        x: korf.x + Math.cos(angle) * radius,
        y: korf.y + Math.sin(angle) * radius,
      },
      zone,
    );

    const candidates: Array<{ state: SpatialPlayerState; weight: number }> = [];
    for (const s of [...this.getVakStates(attTeam, attVak), ...this.getVakStates(defTeam, defVak)]) {
      const p = this.playersById.get(s.playerId)!.player;
      const isDef = s.team === defTeam;
      const d = dist(s, landing);
      const rebAttr = effAttr(p.attributes.rebounding, s.stamina, p.form);
      const heightBonus = (p.heightCm - 175) * 0.45;
      const roleBonus = s.role === 'rebounder' ? 28 : s.role === 'allrounder' ? 8 : 0;
      // Defense naturally has inside positioning between attacker & korf.
      const sideBias = isDef ? 1.92 + defMod.reboundBonus : 0.86 + attMod.reboundBonus;
      const proximity = 1 / (0.85 + d * 0.42);
      const weight = Math.max(0.1, (rebAttr + heightBonus + roleBonus) * sideBias * proximity * this.getHomeEdge(s.team));
      candidates.push({ state: s, weight });
    }

    const winner = this.rng.weightedPick(
      candidates.map((c) => c.state),
      candidates.map((c) => c.weight),
    );
    const winnerPlayer = this.playersById.get(winner.playerId)!.player;

    this.ball.x = landing.x;
    this.ball.y = landing.y;
    this.ball.holderId = winner.playerId;

    if (winner.team === attTeam) {
      this.teamStats[attTeam].offensiveRebounds++;
      this.playerStats[winner.playerId]!.offensiveRebounds++;
      this.ball.shotClock = RULES.SHOT_CLOCK_SECONDS;
      this.holdSeconds = 0;
      this.emitEvent('offensive_rebound', {
        team: attTeam,
        vak: attVak,
        playerId: winner.playerId,
        location: landing,
        text: commentary.offensiveRebound(winnerPlayer),
      });
    } else {
      this.teamStats[defTeam].defensiveRebounds++;
      this.playerStats[winner.playerId]!.defensiveRebounds++;
      this.emitEvent('defensive_rebound', {
        team: defTeam,
        vak: defVak,
        playerId: winner.playerId,
        location: landing,
        text: commentary.defensiveRebound(winnerPlayer),
      });
      this.flipPossession();
    }
  }

  private executePenaltyPhase(): void {
    const attTeam = this.foulPauseTeam;
    const attVak = this.getAttackVak(attTeam);
    const zone = this.getTeamAttackZone(attTeam);
    const spot = getSetPieceSpot(zone);
    const attStates = this.getVakStates(attTeam, attVak);
    // IKF rule: the penalty is taken by the player who was fouled.
    // Fallback (if that player is no longer on court): most composed attacker in the vak.
    const takerState =
      (this.penaltyFouledPlayerId
        ? attStates.find((s) => s.playerId === this.penaltyFouledPlayerId)
        : undefined) ??
      [...attStates].sort(
        (a, b) =>
          this.playersById.get(b.playerId)!.player.attributes.composure -
          this.playersById.get(a.playerId)!.player.attributes.composure,
      )[0]!;
    const taker = this.playersById.get(takerState.playerId)!.player;
    this.penaltyFouledPlayerId = null;
    const isClutch = Math.abs(this.homeGoals - this.awayGoals) <= 2 && this.second >= 2400;

    const outcome = resolvePenalty(
      this.rng,
      taker,
      takerState.stamina,
      this.getHomeEdge(attTeam) * setPieceEdge(this.getClub(attTeam)),
      isClutch,
    );
    this.teamStats[attTeam].shotsAttempted++;
    this.playerStats[taker.id]!.shotsAttempted++;
    this.playerStats[taker.id]!.penaltiesAttempted++;

    this.ball.x = spot.x;
    this.ball.y = spot.y;
    this.phase = 'open_play';

    if (outcome.scored) {
      this.teamStats[attTeam].penaltiesScored++;
      this.playerStats[taker.id]!.penaltiesScored++;
      this.playerStats[taker.id]!.shotsOnTarget++;
      this.recordGoal(attTeam, taker, COURT.PENALTY_DISTANCE, true, undefined, true, false);
    } else {
      this.emitEvent('penalty_missed', {
        team: attTeam,
        vak: attVak,
        playerId: taker.id,
        location: spot,
        shotDistance: COURT.PENALTY_DISTANCE,
        wasFreeShot: true,
        text: commentary.penaltyMissed(taker),
      });
      this.resolveRebound(zone, KORF_POSITIONS[zone]);
    }
  }

  private executeFreePassPhase(): void {
    const attTeam = this.foulPauseTeam;
    const defTeam: TeamSide = attTeam === 'home' ? 'away' : 'home';
    const attVak = this.getAttackVak(attTeam);
    const defVak = this.getDefendVak(defTeam);
    const zone = this.getTeamAttackZone(attTeam);
    const play = this.tactics[attTeam].vakTactics[attVak].preferredFreePass;
    const defStyle = this.tactics[defTeam].vakTactics[defVak].defenseStyle;

    const attackers = this.getVakStates(attTeam, attVak).map((s) => ({
      player: this.playersById.get(s.playerId)!.player,
      role: s.role,
      stamina: s.stamina,
    }));

    const defendersByAttackerId: Record<string, { player: Player; stamina: number }> = {};
    for (const a of attackers) {
      const def = this.getDefenderForAttacker(a.player.id);
      if (def) {
        defendersByAttackerId[a.player.id] = {
          player: this.playersById.get(def.playerId)!.player,
          stamina: def.stamina,
        };
      }
    }

    const outcome = resolveFreePassPlay(
      this.rng,
      play,
      zone,
      attackers,
      defendersByAttackerId,
      defStyle,
      this.getHomeEdge(attTeam) * setPieceEdge(this.getClub(attTeam)),
    );

    const taker = this.playersById.get(outcome.takerId)!.player;
    const shooter = this.playersById.get(outcome.shooterId)!.player;
    this.phase = 'open_play';

    this.emitEvent('free_pass_play', {
      team: attTeam,
      vak: attVak,
      playerId: shooter.id,
      secondaryPlayerId: taker.id,
      location: outcome.location,
      freePassPlay: play,
      wasFreeShot: outcome.wasFreeShot,
      text: commentary.freePassPlay(play, taker, shooter, outcome.result),
    });

    if (outcome.result === 'goal') {
      this.teamStats[attTeam].shotsAttempted++;
      this.teamStats[attTeam].freePassGoals++;
      this.playerStats[shooter.id]!.shotsAttempted++;
      this.playerStats[shooter.id]!.shotsOnTarget++;
      this.playerStats[shooter.id]!.freePassGoals++;
      if (outcome.wasFreeShot) {
        this.teamStats[attTeam].freeShotsAttempted++;
        this.teamStats[attTeam].freeShotsScored++;
        this.playerStats[shooter.id]!.freeShotsAttempted++;
        this.playerStats[shooter.id]!.freeShotsScored++;
      } else {
        this.teamStats[attTeam].contestedShotsAttempted++;
        this.teamStats[attTeam].contestedShotsScored++;
      }
      const assister = outcome.assistId ? this.playersById.get(outcome.assistId)?.player : undefined;
      this.recordGoal(
        attTeam,
        shooter,
        dist(outcome.location, KORF_POSITIONS[zone]),
        outcome.wasFreeShot,
        assister,
        false,
        true,
      );
    } else if (outcome.result === 'missed_shot') {
      this.teamStats[attTeam].shotsAttempted++;
      this.playerStats[shooter.id]!.shotsAttempted++;
      if (outcome.wasFreeShot) {
        this.teamStats[attTeam].freeShotsAttempted++;
        this.playerStats[shooter.id]!.freeShotsAttempted++;
      } else {
        this.teamStats[attTeam].contestedShotsAttempted++;
      }
      this.resolveRebound(zone, KORF_POSITIONS[zone]);
    } else if (outcome.result === 'foul_drawn') {
      this.teamStats[defTeam].foulsCommitted++;
      if (outcome.defenderId) this.playerStats[outcome.defenderId]!.foulsCommitted++;
      this.playerStats[shooter.id]!.foulsWon++;
      if (this.rng.chance(0.45)) {
        this.teamStats[attTeam].penaltiesAwarded++;
        this.phase = 'penalty';
        this.foulPauseTeam = attTeam;
        this.penaltyFouledPlayerId = shooter.id;
        this.emitEvent('penalty_awarded', {
          team: attTeam,
          vak: attVak,
          playerId: outcome.defenderId,
          secondaryPlayerId: shooter.id,
          text: commentary.penaltyAwarded(
            outcome.defenderId ? this.playersById.get(outcome.defenderId)!.player : shooter,
            shooter,
          ),
        });
      } else {
        this.ball.shotClock = RULES.SHOT_CLOCK_SECONDS;
        this.phase = 'free_pass';
        this.foulPauseTeam = attTeam;
      }
    } else {
      // Turnover on set piece.
      this.teamStats[attTeam].turnovers++;
      this.playerStats[taker.id]!.turnovers++;
      if (outcome.defenderId) {
        this.teamStats[defTeam].steals++;
        this.playerStats[outcome.defenderId]!.steals++;
      }
      this.flipPossession();
    }
  }

  private recordGoal(
    scoringTeam: TeamSide,
    scorer: Player,
    shotDistance: number,
    wasFreeShot: boolean,
    assister: Player | undefined,
    isPenalty: boolean,
    isFreePassGoal: boolean,
  ): void {
    const concedingTeam: TeamSide = scoringTeam === 'home' ? 'away' : 'home';
    const attVak = this.getAttackVak(scoringTeam);
    const defVak = this.getDefendVak(concedingTeam);

    if (scoringTeam === 'home') this.homeGoals++;
    else this.awayGoals++;

    this.teamStats[scoringTeam].goals++;
    this.teamStats[scoringTeam].vakAttackGoals[attVak]++;
    this.teamStats[concedingTeam].vakDefenseConceded[defVak]++;
    this.playerStats[scorer.id]!.goals++;
    if (assister && assister.id !== scorer.id) {
      this.playerStats[assister.id]!.assists++;
    }

    const totalGoals = this.homeGoals + this.awayGoals;
    const text = isPenalty
      ? commentary.penaltyScored(scorer)
      : isFreePassGoal
        ? commentary.goal(scorer, shotDistance, wasFreeShot, assister)
        : commentary.goal(scorer, shotDistance, wasFreeShot, assister);

    this.emitEvent(isPenalty ? 'penalty_scored' : 'goal', {
      team: scoringTeam,
      vak: attVak,
      playerId: scorer.id,
      secondaryPlayerId: assister?.id,
      shotDistance,
      wasFreeShot,
      text,
    });

    // Official IKF 2-goal vak swap rule!
    if (totalGoals > 0 && totalGoals % RULES.GOALS_PER_VAK_SWAP === 0) {
      this.vakSwaps++;
      this.activeVakPair = this.activeVakPair === 'vak1' ? 'vak2' : 'vak1';
      this.emitEvent('vak_swap', {
        text: commentary.vakSwap(totalGoals),
      });
    }

    // Conceding team restarts possession in their attack zone.
    this.activeAttackingTeam = concedingTeam;
    this.ball.possessionTeam = concedingTeam;
    this.rebuildMatchups();
    this.phase = 'transition';
    this.phaseTimer = this.rng.int(BALANCE.TRANSITION_MIN_SECONDS, BALANCE.TRANSITION_MAX_SECONDS);
    this.ball.shotClock = RULES.SHOT_CLOCK_SECONDS;
    this.ball.holderId = null;
    this.lastPass = null;
  }

  private flipPossession(): void {
    const nextTeam = this.getActiveDefendingTeam();
    this.activeAttackingTeam = nextTeam;
    this.ball.possessionTeam = nextTeam;
    this.ball.holderId = null;
    this.ball.shotClock = RULES.SHOT_CLOCK_SECONDS;
    this.phase = 'transition';
    this.phaseTimer = this.rng.int(BALANCE.TRANSITION_MIN_SECONDS, BALANCE.TRANSITION_MAX_SECONDS);
    this.holdSeconds = 0;
    this.lastPass = null;
  }

  private maybeMakeAutoSubs(team: TeamSide): void {
    const stats = this.teamStats[team];
    if (stats.substitutionsUsed >= RULES.MAX_SUBSTITUTIONS) return;

    const club = this.getClub(team);
    const onCourtIds = new Set<string>();
    const tiredList: SpatialPlayerState[] = [];
    for (const s of this.spatial.values()) {
      if (s.onCourt && s.team === team) {
        onCourtIds.add(s.playerId);
        if (s.stamina < 62) tiredList.push(s);
      }
    }
    if (tiredList.length === 0) return;

    tiredList.sort((a, b) => a.stamina - b.stamina);
    const out = tiredList[0]!;
    const outPlayer = this.playersById.get(out.playerId)!.player;

    // Pick best healthy bench player of the same gender.
    const bench = club.roster
      .filter(
        (p) =>
          p.gender === out.gender &&
          p.injuryMatches === 0 &&
          !onCourtIds.has(p.id),
      )
      .sort(
        (a, b) =>
          scorePlayerForRole(b, out.role) +
          getOverallRating(b) * 0.25 -
          (scorePlayerForRole(a, out.role) + getOverallRating(a) * 0.25),
      );

    const candidate = bench[0];
    if (!candidate) return;
    // Only bring on a bench player if they haven't already been subbed off exhausted.
    const prevState = this.spatial.get(candidate.id);
    if (prevState && prevState.stamina < 68) return;
    if (outPlayer.id === candidate.id) return;

    this.substitute({
      team,
      vak: out.vak,
      outPlayerId: out.playerId,
      inPlayerId: candidate.id,
      role: out.role,
    });
  }

  private captureFrame(): void {
    const players: MatchFrame['players'] = [];
    for (const s of this.spatial.values()) {
      if (!s.onCourt) continue;
      players.push({
        id: s.playerId,
        team: s.team,
        vak: s.vak,
        x: Math.round(s.x * 100) / 100,
        y: Math.round(s.y * 100) / 100,
        stamina: Math.round(s.stamina),
      });
    }
    this.frames.push({
      second: this.second,
      half: this.half,
      phase: this.phase,
      homeGoals: this.homeGoals,
      awayGoals: this.awayGoals,
      homeAttackVak: this.getAttackVak('home'),
      awayAttackVak: this.getAttackVak('away'),
      attackingTeam: this.activeAttackingTeam,
      activeZone: this.getActiveZone(),
      shotClock: this.ball.shotClock,
      timeoutRemaining: this.timeoutRemaining,
      ball: {
        x: Math.round(this.ball.x * 100) / 100,
        y: Math.round(this.ball.y * 100) / 100,
        holderId: this.ball.holderId,
        flight: this.ball.flight ? { ...this.ball.flight } : null,
      },
      players,
    });
  }

  private computeRatings(): void {
    for (const ps of Object.values(this.playerStats)) {
      if (ps.secondsPlayed === 0) {
        ps.matchRating = 6.0;
        continue;
      }
      const misses = Math.max(0, ps.shotsAttempted - ps.goals);
      const raw =
        6.2 +
        ps.goals * 0.42 +
        ps.assists * 0.25 +
        ps.offensiveRebounds * 0.2 +
        ps.defensiveRebounds * 0.14 +
        ps.steals * 0.28 +
        ps.forcedDefendedShots * 0.22 -
        ps.turnovers * 0.18 -
        misses * 0.05 -
        ps.foulsCommitted * 0.08;
      ps.matchRating = Math.round(clamp(raw, 3.0, 10.0) * 10) / 10;
    }
  }

  private finishMatch(): void {
    this.phase = 'finished';
    this.computeRatings();
    this.emitEvent('fulltime', {
      text: commentary.fulltime(this.homeClub.name, this.awayClub.name, this.homeGoals, this.awayGoals),
    });
  }

  public getResult(): MatchResult {
    return {
      seed: this.options.seed,
      homeClubId: this.homeClub.id,
      awayClubId: this.awayClub.id,
      homeGoals: this.homeGoals,
      awayGoals: this.awayGoals,
      wentToOvertime: this.wentToOvertime,
      durationSeconds: this.second,
      vakSwaps: this.vakSwaps,
      teamStats: {
        home: this.teamStats.home,
        away: this.teamStats.away,
      },
      playerStats: this.playerStats,
      playStats: this.getPlayStats(),
      events: this.events,
      frames: this.frames,
    };
  }

  public runToCompletion(): MatchResult {
    // Hard safety cap against any infinite loop in overtime (e.g., 10 extra minutes max fallback).
    const maxSeconds = RULES.TOTAL_REGULATION_SECONDS + 1800;
    while (this.phase !== 'finished' && this.second < maxSeconds) {
      this.step();
    }
    if (this.phase !== 'finished') {
      // Tiebreak in ultra-rare marathon golden-goal overtime.
      const winner: TeamSide = this.rng.chance(0.5) ? 'home' : 'away';
      if (winner === 'home') this.homeGoals++;
      else this.awayGoals++;
      this.finishMatch();
    }
    return this.getResult();
  }
}

/**
 * Returns club tactics that are valid for the current roster. If a saved tactic
 * uses an injured or departed player, fresh legal tactics are built for this match.
 */
function ensureValidTactics(club: Club, tactics: TeamTactics | undefined): TeamTactics {
  const candidate = tactics ?? club.defaultTactics;
  if (validateTeamTactics(club.roster, candidate).valid) return candidate;
  const healthy = club.roster.filter((p) => p.injuryMatches === 0);
  const males = healthy.filter((p) => p.gender === 'M').length;
  const females = healthy.filter((p) => p.gender === 'F').length;
  if (males >= 4 && females >= 4) return buildDefaultTactics(club.roster, candidate);
  return candidate;
}

/** Convenience helper to run a full indoor korfball match from start to finish. */
export function simulateMatch(
  homeClub: Club,
  awayClub: Club,
  options: MatchOptions,
  homeTactics?: TeamTactics,
  awayTactics?: TeamTactics,
): MatchResult {
  const sim = new KorfballMatchSimulator(
    homeClub,
    awayClub,
    options,
    ensureValidTactics(homeClub, homeTactics),
    ensureValidTactics(awayClub, awayTactics),
  );
  return sim.runToCompletion();
}

export interface PlayTestRow {
  defense: DefenseStyle;
  called: number;
  freeShots: number;
  goals: number;
}

/** Tries a play in quick matches against each defence style. */
export function testPlay(play: Play, club: Club, opponent: Club, matches = 4): PlayTestRow[] {
  const attack = cloneTactics(ensureValidTactics(club, undefined));
  attack.playbook = [play];
  for (const vak of ['vak1', 'vak2'] as VakId[]) attack.vakTactics[vak].plays = [{ id: play.id, weight: 3 }];
  return (['standard', 'front', 'zone_switch'] as DefenseStyle[]).map((defense) => {
    const defence = cloneTactics(ensureValidTactics(opponent, undefined));
    for (const vak of ['vak1', 'vak2'] as VakId[]) defence.vakTactics[vak].defenseStyle = defense;
    const row: PlayTestRow = { defense, called: 0, freeShots: 0, goals: 0 };
    for (let seed = 1; seed <= matches; seed++) {
      const stats = simulateMatch(club, opponent, { seed, testingPlays: true }, attack, defence).playStats?.home[0];
      row.called += stats?.called ?? 0;
      row.freeShots += stats?.freeShots ?? 0;
      row.goals += stats?.goals ?? 0;
    }
    return row;
  });
}
