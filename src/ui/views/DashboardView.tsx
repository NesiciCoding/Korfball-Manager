import { useState } from 'react';
import {
  fansOf,
  BOARD_PROMISE_KINDS,
  BOARD_REQUEST_INFO,
  BOARD_REQUEST_KINDS,
  activeBoardPromiseCount,
  PREPARATION_OPTIONS,
  WEATHER_LABELS,
  venueName,
  openMediaQuestion,
  preparationOf,
  scoutedWeakSpots,
  type MatchPreparation,
  fanGrowthTarget,
  boardPromiseProgress,
  boardRequestsUsedInSeason,
  boardTargetLabel,
  buildNewsDigest,
  canRequestBoardSupport,
  cupReachedRound,
  createManagerCareer,
  cupTargetLabel,
  findClubById,
  getBoardCupTarget,
  getContinentalCupCompetition,
  getCupCompetition,
  getLeagueCompetitions,
  getLeagueForClub,
  getLeagueSchedule,
  getOverallRating,
  isBoardWarning,
  listAllFixtures,
  managerWinRate,
  TUNING,
} from '../../engine';
import { useGameStore } from '../../state/gameStore';
import { ClubBadge, GenderBadge, RatingPill } from '../components/Badges';
import { IconPlay } from '../components/Icons';

export function DashboardView() {
  const activeSave = useGameStore((s) => s.activeSave);
  const settings = useGameStore((s) => s.settings);
  const getManagedClub = useGameStore((s) => s.getManagedClub);
  const getStandings = useGameStore((s) => s.getStandings);
  const getNextFixture = useGameStore((s) => s.getNextFixtureForManagedClub);
  const launchMatchDay = useGameStore((s) => s.launchMatchDay);
  const advanceNextRoundAiOnly = useGameStore((s) => s.advanceNextRoundAiOnly);
  const setActiveTab = useGameStore((s) => s.setActiveTab);
  const getScoutReport = useGameStore((s) => s.getScoutReport);
  const startNextSeason = useGameStore((s) => s.startNextSeason);
  const takeJobAtClub = useGameStore((s) => s.takeJobAtClub);
  const acceptJobOffer = useGameStore((s) => s.acceptJobOffer);
  const dismissJobOffers = useGameStore((s) => s.dismissJobOffers);
  const getBoardTargetPosition = useGameStore((s) => s.getBoardTargetPosition);
  const requestBoardSupport = useGameStore((s) => s.requestBoardSupport);
  const makeBoardPromise = useGameStore((s) => s.makeBoardPromise);
  const [guideHidden, setGuideHidden] = useState(false);
  const [roundHidden, setRoundHidden] = useState(false);

  const club = getManagedClub();
  if (!activeSave || !club) return null;

  const schedule = getLeagueSchedule(activeSave.world);
  const standings = getStandings();
  const clubMap = new Map(
    [...activeSave.world.clubs, ...(activeSave.world.internationalClubs ?? [])].map((c) => [c.id, c]),
  );
  const myRow = standings.find((r) => r.clubId === club.id);
  const myRank = standings.findIndex((r) => r.clubId === club.id) + 1;
  const nextFixture = getNextFixture();
  const cupComp = getCupCompetition(activeSave.world);
  const cupName = cupComp?.name ?? 'National Cup';
  const continentalComp = getContinentalCupCompetition(activeSave.world);
  const continentalName = continentalComp?.name ?? 'Continental Cup';
  const managedLeague = getLeagueForClub(activeSave.world, activeSave.managedClubId);
  const widgets = settings.dashboardWidgets;
  const scout = getScoutReport();
  const setPreparation = useGameStore((s) => s.setPreparation);
  const answerMedia = useGameStore((s) => s.answerMedia);
  const press = openMediaQuestion(activeSave.world.seasonNumber, activeSave.currentRound, activeSave.answeredMedia ?? []);
  const scoutedOpponent = scout
    ? activeSave.world.clubs.find((c) => c.name === scout.opponentName)
    : undefined;
  const weakSpots = scoutedOpponent ? scoutedWeakSpots(club, scoutedOpponent) : [];
  const championId = schedule.playoffs?.championClubId;
  // Lower divisions end with the final table; the top division ends with the Grand Final.
  const divisionDecided =
    managedLeague.division === 1
      ? Boolean(championId)
      : managedLeague.schedule.fixtures.every((f) => f.played);
  const divisionWinnerId = managedLeague.division === 1 ? championId : standings[0]?.clubId;
  const seasonComplete = divisionDecided && !nextFixture;
  const targetPosition = getBoardTargetPosition();
  const targetLabel = boardTargetLabel(targetPosition);
  const cupTargetRound = activeSave.boardCupTargetRound ?? getBoardCupTarget(club);
  const cupTargetText = cupComp
    ? cupTargetLabel(cupTargetRound, cupComp.cup.totalRounds, cupComp.cup.playInRound ?? false)
    : undefined;
  const onboarding = activeSave.onboarding;
  const onboardingDone =
    !onboarding || (onboarding.squadViewed && onboarding.tacticsSaved && onboarding.firstMatchPlayed);
  const roundReview =
    activeSave.roundReview && activeSave.roundReview.seasonNumber === activeSave.world.seasonNumber
      ? activeSave.roundReview
      : null;
  const reviewEntry = (activeSave.seasonHistory ?? []).find(
    (h) => h.seasonNumber === activeSave.world.seasonNumber,
  );
  const news = buildNewsDigest(activeSave.world, club.id);
  const confidence = activeSave.boardConfidence ?? TUNING.economy.confidenceStart;
  const lowConfidence = isBoardWarning(confidence);
  const sacked = Boolean(activeSave.sacked);
  const seasonNumber = activeSave.world.seasonNumber;
  const boardRequests = activeSave.boardRequests ?? [];
  const boardPromises = activeSave.boardPromises ?? [];
  const requestsUsed = boardRequestsUsedInSeason(boardRequests, seasonNumber);
  const cupReached = cupReachedRound(cupComp, club.id);
  const promiseProgress = boardPromises
    .filter((p) => p.seasonNumber === seasonNumber)
    .map((promise) =>
      boardPromiseProgress(promise, {
        seasonNumber,
        club,
        seasonPlayerStats: activeSave.seasonPlayerStats,
        cupReachedRound: cupReached,
      }),
    );
  const cupPromiseTarget = Math.min(cupComp?.cup.totalRounds ?? 5, cupTargetRound + 1);
  const managerRecord = activeSave.managerCareer ?? createManagerCareer(club.tier);
  const jobOffers = sacked ? [] : activeSave.jobOffers ?? [];
  const leagueComps = getLeagueCompetitions(activeSave.world);
  const divisionName = (division: number) =>
    leagueComps.find((c) => c.division === division)?.name ?? `Division ${division}`;
  // After a sacking the manager can take over a club in a lower division or with a lower tier.
  const jobOptions = sacked
    ? activeSave.world.clubs
        .filter(
          (c) =>
            c.id !== club.id &&
            (c.division > club.division || (c.division === club.division && c.tier < club.tier)),
        )
        .sort((a, b) => a.division - b.division || a.tier - b.tier || a.name.localeCompare(b.name))
    : [];

  const nextOpp = nextFixture
    ? findClubById(activeSave.world, nextFixture.homeClubId === club.id ? nextFixture.awayClubId : nextFixture.homeClubId)
    : undefined;
  const isHome = nextFixture ? nextFixture.homeClubId === club.id : true;

  // Build M/F top scorers from recorded season totals.
  const allPlayers = activeSave.world.clubs.flatMap((c) => c.roster.map((p) => ({ player: p, club: c })));
  const playerMap = new Map(allPlayers.map((e) => [e.player.id, e]));
  const scorers = Object.values(activeSave.seasonPlayerStats)
    .filter((st) => st.goals > 0)
    .sort((a, b) => b.goals - a.goals || b.assists - a.assists)
    .slice(0, 6);

  // Recent played fixtures involving managed club (league, playoffs and cup).
  const recentMatches = listAllFixtures(activeSave.world)
    .filter((f) => f.played && f.result && (f.homeClubId === club.id || f.awayClubId === club.id))
    .sort((a, b) => b.round - a.round)
    .slice(0, 5);

  const avgSquadOvr = Math.round(
    club.roster.reduce((sum, p) => sum + getOverallRating(p), 0) / club.roster.length,
  );
  const malesCount = club.roster.filter((p) => p.gender === 'M').length;
  const femalesCount = club.roster.filter((p) => p.gender === 'F').length;

  return (
    <div className="space-y-3">
      {/* First-week guide for new careers */}
      {!onboardingDone && onboarding && !guideHidden && (
        <section
          className="km-card rounded-lg border"
          style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-accent)' }}
          aria-label="First week guide"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-accent)' }}>
                Your first week
              </h2>
              <p className="mt-0.5 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                Do these three steps to start your career. You can hide this guide at any time.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setGuideHidden(true)}
              className="text-[11px] hover:underline"
              style={{ color: 'var(--km-text-muted)' }}
            >
              Hide
            </button>
          </div>
          <ol className="mt-2 grid gap-2 sm:grid-cols-3">
            {[
              {
                done: onboarding.squadViewed,
                title: '1. Check your squad',
                text: 'Look at players, fitness and training focus.',
                label: 'Open Squad',
                action: () => setActiveTab('squad'),
              },
              {
                done: onboarding.tacticsSaved,
                title: '2. Set your tactics',
                text: 'Pick your vak lineups and styles, then save.',
                label: 'Open Tactics',
                action: () => setActiveTab('tactics'),
              },
              {
                done: onboarding.firstMatchPlayed,
                title: '3. Play your first match',
                text: 'Start a live match and save the result.',
                label: 'Play Match',
                action: () => (nextFixture ? launchMatchDay(nextFixture.id) : setActiveTab('match')),
              },
            ].map((step) => (
              <li
                key={step.title}
                className="rounded border p-2.5 text-xs"
                style={{
                  backgroundColor: 'var(--km-surface)',
                  borderColor: step.done ? 'var(--km-good)' : 'var(--km-border)',
                }}
              >
                <div className="flex items-center justify-between gap-2 font-bold">
                  <span>{step.title}</span>
                  {step.done && <span style={{ color: 'var(--km-good)' }}>✓</span>}
                </div>
                <div className="mt-0.5 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                  {step.text}
                </div>
                {!step.done && (
                  <button
                    type="button"
                    onClick={step.action}
                    className="mt-2 rounded px-2.5 py-1 text-[11px] font-bold"
                    style={{ backgroundColor: 'var(--km-accent)', color: 'var(--km-accent-ink)' }}
                  >
                    {step.label}
                  </button>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* Last round summary */}
      {roundReview && !roundHidden && (
        <section
          className="km-card rounded-lg border"
          style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
          aria-label="Last round review"
        >
          <div className="flex items-start justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
              {roundReview.isSuperCup
                ? 'Super Cup'
                : roundReview.cupRound
                  ? `${cupName} ${roundReview.cupRound}`
                  : roundReview.isPlayoff
                    ? 'Playoff'
                    : `Round ${roundReview.round}`}{' '}
                {roundReview.isDerby && (
                  <span
                    className="rounded border px-1 py-0 text-[9px] font-black uppercase"
                    style={{ borderColor: 'var(--km-accent)', color: 'var(--km-accent)' }}
                  >
                    Derby
                  </span>
                )}{' '}
              review
            </h2>
            <button
              type="button"
              onClick={() => setRoundHidden(true)}
              className="text-[11px] hover:underline"
              style={{ color: 'var(--km-text-muted)' }}
            >
              Hide
            </button>
          </div>
          <div className="mt-2 grid gap-3 lg:grid-cols-3">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
                Results
              </div>
              <ul className="mt-1 space-y-1">
                {roundReview.results.map((r, idx) => {
                  const h = clubMap.get(r.homeClubId);
                  const a = clubMap.get(r.awayClubId);
                  const mine = r.homeClubId === club.id || r.awayClubId === club.id;
                  return (
                    <li
                      key={idx}
                      className="flex items-center justify-between gap-2 rounded px-2 py-1 text-xs"
                      style={{ backgroundColor: mine ? 'rgba(245,158,11,0.12)' : 'var(--km-surface)' }}
                    >
                      <span className="min-w-0 flex-1 truncate font-semibold">{h?.name ?? '?'}</span>
                      <span className="shrink-0 font-mono font-bold">
                        {r.homeGoals}–{r.awayGoals}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-right font-semibold">{a?.name ?? '?'}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
                Your injuries & training
              </div>
              {roundReview.injuries.length === 0 ? (
                <p className="mt-1 text-xs" style={{ color: 'var(--km-text-muted)' }}>No new injuries.</p>
              ) : (
                <ul className="mt-1 space-y-1 text-xs">
                  {roundReview.injuries.map((inj, idx) => {
                    const info = playerMap.get(inj.playerId);
                    return (
                      <li
                        key={idx}
                        className="rounded px-2 py-1"
                        style={{ backgroundColor: 'rgba(239,68,68,0.12)', color: 'var(--km-bad)' }}
                      >
                        <strong>{info ? `${info.player.firstName} ${info.player.lastName}` : 'Player'}</strong> out for{' '}
                        {inj.matches} {inj.matches === 1 ? 'match' : 'matches'}
                      </li>
                    );
                  })}
                </ul>
              )}
              {roundReview.trainingGains.length === 0 ? (
                <p className="mt-1.5 text-xs" style={{ color: 'var(--km-text-muted)' }}>
                  No attribute changes this round.
                </p>
              ) : (
                <ul className="mt-1.5 flex flex-wrap gap-1 text-[11px]">
                  {roundReview.trainingGains.map((gain, idx) => {
                    const info = playerMap.get(gain.playerId);
                    return (
                      <li
                        key={idx}
                        className="rounded border px-1.5 py-0.5"
                        style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}
                      >
                        <strong>{info ? `${info.player.firstName} ${info.player.lastName}` : 'Player'}</strong>{' '}
                        <span className="capitalize">{gain.attribute}</span>{' '}
                        <span
                          className="font-mono font-bold"
                          style={{ color: gain.amount > 0 ? 'var(--km-good)' : 'var(--km-bad)' }}
                        >
                          {gain.amount > 0 ? `+${gain.amount}` : gain.amount}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
                Finances & board
              </div>
              <div className="mt-1 space-y-1 text-xs">
                {roundReview.matchIncome !== undefined && (
                  <div>
                    Match income (excl. tickets): <strong>€{roundReview.matchIncome}k</strong>
                  </div>
                )}
                <div>
                  Wages paid: <strong>€{roundReview.wagesPaid}k</strong>
                </div>
                {roundReview.staffWages !== undefined && roundReview.staffWages > 0 && (
                  <div>
                    Staff wages: <strong>€{roundReview.staffWages}k</strong>
                  </div>
                )}
                {roundReview.conditions && (
                  <div>
                    {WEATHER_LABELS[roundReview.conditions.weather]} on the field · Training{' '}
                    <strong>{roundReview.conditions.training}%</strong> · Injury risk{' '}
                    <strong>{roundReview.conditions.injuryRisk}%</strong>
                    {roundReview.conditions.recovery > 0 && (
                      <>
                        {' '}
                        · Venue recovery <strong>+{roundReview.conditions.recovery}</strong>
                      </>
                    )}
                  </div>
                )}
                {roundReview.upkeep !== undefined && roundReview.upkeep > 0 && (
                  <div>
                    Facility upkeep: <strong>€{roundReview.upkeep}k</strong>
                  </div>
                )}
                {roundReview.attendance !== undefined && roundReview.attendance > 0 && (
                  <div>
                    Home crowd: <strong>{roundReview.attendance}</strong> fans · Gate:{' '}
                    <strong>€{roundReview.gateIncome ?? 0}k</strong>
                  </div>
                )}
                {roundReview.sponsorIncome !== undefined && (
                  <div>
                    Sponsor income: <strong>€{roundReview.sponsorIncome}k</strong>
                  </div>
                )}
                <div>
                  Budget now: <strong style={{ color: 'var(--km-accent)' }}>€{roundReview.budgetAfter}k</strong>
                </div>
                {roundReview.sponsorDealResults && roundReview.sponsorDealResults.length > 0 && (
                  <div className="text-[11px]">
                    Sponsor targets:{' '}
                    {roundReview.sponsorDealResults.map((r) => (
                      <span key={r.slot} style={{ color: r.met ? 'var(--km-good)' : 'var(--km-bad)' }}>
                        {r.sponsorName} {r.met ? 'met' : 'missed'} ({r.amount >= 0 ? `+€${r.amount}k` : `-€${Math.abs(r.amount)}k`}){' '}
                      </span>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setActiveTab('finances')}
                  className="text-[11px] font-semibold hover:underline"
                  style={{ color: 'var(--km-accent)' }}
                >
                  Open finances →
                </button>
                {roundReview.cupPrizeWon !== undefined && (
                  <div>
                    Cup prize won: <strong style={{ color: 'var(--km-good)' }}>+€{roundReview.cupPrizeWon}k</strong>
                  </div>
                )}
                                <div className="text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                  Board target: {boardTargetLabel(roundReview.boardTargetPosition).toLowerCase()}. Current position: #{myRank || '—'}.
                </div>
                {roundReview.promiseResults && roundReview.promiseResults.length > 0 && (
                  <ul className="mt-1 space-y-0.5 text-[11px]">
                    {roundReview.promiseResults.map((line, idx) => (
                      <li key={idx} style={{ color: line.startsWith('Promise kept') ? 'var(--km-good)' : 'var(--km-bad)' }}>
                        {line}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Sacked by the board: pick a lower club for a fresh start */}
      {sacked && (
        <section
          className="km-card rounded-lg border"
          style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-bad)' }}
          aria-label="Sacked by the board"
        >
          <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-bad)' }}>
            You were sacked
          </h2>
          <p className="mt-1 text-xs">
            The board lost patience after {club.name} missed its targets. Pick a lower club for a fresh start.
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {jobOptions.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => void takeJobAtClub(c.id)}
                className="rounded border px-2.5 py-1 text-[11px] font-bold"
                style={{ borderColor: 'var(--km-border)', backgroundColor: 'var(--km-surface)' }}
              >
                Take over {c.name} ({divisionName(c.division)}, Tier {c.tier})
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Manager career record and reputation */}
      <section
        className="km-card rounded-lg border"
        style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
        aria-label="Manager career"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
              Manager Career
            </h2>
            <p className="mt-0.5 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
              Reputation grows with wins, targets met and trophies. Bigger clubs offer jobs when it is high enough.
            </p>
          </div>
          <div
            className="rounded-md border px-3 py-1.5 text-right"
            style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}
          >
            <div className="text-[10px] uppercase" style={{ color: 'var(--km-text-muted)' }}>
              Reputation
            </div>
            <div className="font-mono text-lg font-black" style={{ color: 'var(--km-accent)' }}>
              {managerRecord.reputation}
            </div>
          </div>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {([
            ['Seasons', managerRecord.seasons],
            ['Matches', managerRecord.matches],
            ['Win rate', `${Math.round(managerWinRate(managerRecord) * 100)}%`],
            ['League titles', managerRecord.leagueTitles],
            ['Cup wins', managerRecord.cupWins],
            ['Continental Cups', managerRecord.continentalWins ?? 0],
            ['Super Cups', managerRecord.superCupWins],
          ] as Array<[string, string | number]>).map(([label, value]) => (
            <div
              key={label}
              className="rounded border px-2 py-1.5 text-center"
              style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}
            >
              <div className="font-mono text-sm font-extrabold tabular-nums">{value}</div>
              <div className="text-[10px]" style={{ color: 'var(--km-text-muted)' }}>
                {label}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* End-of-season job offers from bigger clubs */}
      {jobOffers.length > 0 && (
        <section
          className="km-card rounded-lg border"
          style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-accent)' }}
          aria-label="Job offers"
        >
          <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-accent)' }}>
            Job Offers
          </h2>
          <p className="mt-0.5 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
            A bigger club wants you for next season. Accept to move, or stay with {club.name}.
          </p>
          <div className="mt-2 space-y-1.5">
            {jobOffers.map((offer) => (
              <div
                key={offer.clubId}
                className="flex flex-wrap items-center justify-between gap-2 rounded border p-2 text-xs"
                style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}
              >
                <div>
                  <span className="font-bold">{offer.clubName}</span>
                  <span className="ml-1.5 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                    {divisionName(offer.division)} · Tier {offer.tier}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => void acceptJobOffer(offer.clubId)}
                    className="rounded px-2.5 py-1 text-[11px] font-bold"
                    style={{ backgroundColor: 'var(--km-accent)', color: 'var(--km-accent-ink)' }}
                  >
                    Accept job
                  </button>
                  <button
                    type="button"
                    onClick={() => void dismissJobOffers()}
                    className="rounded border px-2.5 py-1 text-[11px] font-bold"
                    style={{ borderColor: 'var(--km-border)', backgroundColor: 'var(--km-bg-elevated)' }}
                  >
                    Stay at {club.name}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Compact club KPI strip */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
        {[
          { label: 'League Position', value: myRank > 0 ? `#${myRank}` : '-', sub: `${myRow?.points ?? 0} pts (${myRow?.won ?? 0}-${myRow?.drawn ?? 0}-${myRow?.lost ?? 0})`, tone: undefined as string | undefined },
          { label: 'Goal Difference', value: `${(myRow?.goalDifference ?? 0) >= 0 ? '+' : ''}${myRow?.goalDifference ?? 0}`, sub: `${myRow?.goalsFor ?? 0} GF / ${myRow?.goalsAgainst ?? 0} GA`, tone: undefined as string | undefined },
          { label: 'Squad Avg OVR', value: String(avgSquadOvr), sub: `${femalesCount}F / ${malesCount}M (${club.roster.length} total)`, tone: undefined as string | undefined },
          { label: 'Club Tier / Arena', value: `Tier ${club.tier}`, sub: club.identity.arena, tone: undefined as string | undefined },
          { label: 'Board Confidence', value: String(confidence), sub: lowConfidence ? 'Low: board warning' : 'Board trust (0-100)', tone: lowConfidence ? 'var(--km-bad)' : undefined },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="km-card rounded-lg border"
            style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
          >
            <div className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
              {kpi.label}
            </div>
            <div className="mt-1 font-mono text-xl font-extrabold tabular-nums" style={{ color: kpi.tone }}>
              {kpi.value}
            </div>
            <div className="truncate text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
              {kpi.sub}
            </div>
          </div>
        ))}
      </div>

      {press && (
        <section
          className="km-card rounded-lg border"
          style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-accent)' }}
          aria-label="Press question"
        >
          <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
            The press asks
          </h2>
          <p className="mt-1 text-sm">{press.question}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {press.answers.map((a, i) => (
              <button
                key={a.label}
                type="button"
                onClick={() => void answerMedia(i)}
                className="rounded border px-2 py-1 text-[11px] font-semibold"
                style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}
              >
                {a.label}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Board requests and promises */}
      <section
        className="km-card rounded-lg border"
        style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
        aria-label="Board requests and promises"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
              Board Requests & Promises
            </h2>
            <p className="mt-0.5 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
              Ask the board for support or make a promise. Keeping a promise raises confidence; failing lowers it.
              Requests used this season: {requestsUsed}/{TUNING.board.maxRequestsPerSeason}.
            </p>
          </div>
          <div
            className="rounded-md border px-2.5 py-1 text-right text-[11px]"
            style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}
          >
            Confidence: <strong>{confidence}</strong>
          </div>
        </div>
        <div className="mt-2 grid gap-2 lg:grid-cols-2">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
              Ask for support
            </div>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {BOARD_REQUEST_KINDS.map((kind) => {
                const info = BOARD_REQUEST_INFO[kind];
                const check = canRequestBoardSupport(boardRequests, seasonNumber, kind);
                return (
                  <button
                    key={kind}
                    type="button"
                    disabled={!check.ok || sacked}
                    title={check.ok ? `${info.description} Grant: €${TUNING.board.requestGrant[kind]}k.` : check.message}
                    onClick={() => void requestBoardSupport(kind)}
                    className="rounded border px-2 py-1 text-[11px] font-semibold disabled:opacity-40"
                    style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}
                  >
                    {info.label} (+€{TUNING.board.requestGrant[kind]}k)
                  </button>
                );
              })}
            </div>
            {boardRequests.filter((r) => r.seasonNumber === seasonNumber).length > 0 && (
              <ul className="mt-2 space-y-1 text-[11px]">
                {boardRequests
                  .filter((r) => r.seasonNumber === seasonNumber)
                  .map((r) => (
                    <li key={r.id} className="rounded px-2 py-1" style={{ backgroundColor: 'var(--km-surface)' }}>
                      <strong>{r.label}:</strong>{' '}
                      <span style={{ color: r.outcome === 'declined' ? 'var(--km-bad)' : 'var(--km-good)' }}>
                        {r.outcome === 'declined' ? 'declined' : r.outcome === 'accepted_with_condition' ? 'accepted with condition' : 'accepted'}
                      </span>{' '}
                      <span style={{ color: 'var(--km-text-muted)' }}>{r.message}</span>
                    </li>
                  ))}
              </ul>
            )}
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
              Make a promise ({activeBoardPromiseCount(boardPromises, seasonNumber)}/{TUNING.board.maxActivePromises} active)
            </div>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {BOARD_PROMISE_KINDS.map((kind) => {
                const active = promiseProgress.some((p) => p.promise.kind === kind && p.promise.status === 'active');
                const full = activeBoardPromiseCount(boardPromises, seasonNumber) >= TUNING.board.maxActivePromises;
                const disabled = active || full || sacked;
                const label =
                  kind === 'young_player_minutes'
                    ? `Give a U${TUNING.board.promiseYoungMaxAge + 1} player ${TUNING.board.promiseYoungMatches} matches`
                    : kind === 'fan_growth'
                      ? `Grow membership to ${fanGrowthTarget(club)}`
                      : cupComp
                      ? cupTargetLabel(cupPromiseTarget, cupComp.cup.totalRounds, cupComp.cup.playInRound ?? false)
                      : `Reach cup round ${cupPromiseTarget}`;
                return (
                  <button
                    key={kind}
                    type="button"
                    disabled={disabled}
                    onClick={() =>
                      void makeBoardPromise(
                        kind,
                        kind === 'cup_round' ? { targetRound: cupPromiseTarget } : {},
                      )
                    }
                    className="rounded border px-2 py-1 text-[11px] font-semibold disabled:opacity-40"
                    style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            {promiseProgress.length > 0 && (
              <ul className="mt-2 space-y-1 text-[11px]">
                {promiseProgress.map((p) => (
                  <li key={p.promise.id} className="rounded px-2 py-1" style={{ backgroundColor: 'var(--km-surface)' }}>
                    <strong>{p.label}</strong> ·{' '}
                    <span
                      style={{
                        color:
                          p.promise.status === 'kept'
                            ? 'var(--km-good)'
                            : p.promise.status === 'failed'
                              ? 'var(--km-bad)'
                              : p.done
                                ? 'var(--km-good)'
                                : 'var(--km-text-muted)',
                      }}
                    >
                      {p.promise.status === 'active' ? p.progress : p.promise.status}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* League news digest */}
      {news.length > 0 && (
        <section
          className="km-card rounded-lg border"
          style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
          aria-label="League news"
        >
          <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
            League News
          </h2>
          <ul className="mt-2 space-y-1">
            {news.map((item) => (
              <li key={item.id} className="rounded px-2 py-1 text-xs" style={{ backgroundColor: 'var(--km-surface)' }}>
                {item.text}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Venue and supporters at a glance */}
      <button
        type="button"
        onClick={() => setActiveTab('venue')}
        className="flex w-full flex-wrap gap-x-4 rounded-lg border px-3 py-2 text-left text-xs"
        style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
      >
        <strong>{venueName(club)}</strong>
        <span>Hall level {club.facilityLevel ?? 1}</span>
        <span>{fansOf(club).members} members</span>
        <span>Fan mood {Math.round(fansOf(club).mood)}/100</span>
        <span style={{ color: 'var(--km-accent)' }}>Open Venue &amp; Fans →</span>
      </button>

      {/* Main configurable widget grid */}
      <div className="grid gap-3 lg:grid-cols-3">
        {/* Next Fixture */}
        {widgets.nextFixture && (
          <section
            className="km-card rounded-lg border lg:col-span-2"
            style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
            aria-label="Next fixture"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
                {nextFixture
                  ? nextFixture.stage === 'regular'
                    ? `Next Match · Round ${nextFixture.round}`
                    : nextFixture.stage === 'continental_cup'
                      ? `${continentalName} · ${nextFixture.label ?? 'Knockout'}`
                      : nextFixture.stage === 'cup'
                        ? `${cupName} · ${nextFixture.label ?? 'Cup'}`
                        : nextFixture.stage === 'supercup'
                        ? 'Super Cup'
                        : nextFixture.stage === 'promotion_playoff'
                          ? 'Promotion Play-off'
                          : `Playoffs · ${nextFixture.label ?? 'Knockout'}`
                  : 'Season Finished'}
              </h2>
              <span className="flex shrink-0 items-center gap-1.5">
                <span
                  className="rounded px-1.5 py-0.5 text-[10px] font-bold"
                  style={{ backgroundColor: 'var(--km-surface)', color: 'var(--km-text-muted)' }}
                  title={`Board target: ${targetLabel}`}
                >
                  Target: {targetPosition === 1 ? 'win the league' : `top ${targetPosition}`}
                </span>
                {nextFixture && (
                  <span className="rounded px-1.5 py-0.5 text-[10px] font-bold" style={{ backgroundColor: 'var(--km-surface)', color: 'var(--km-accent)' }}>
                    {isHome ? 'HOME' : 'AWAY'}
                  </span>
                )}
              </span>
            </div>

            {nextFixture && nextOpp ? (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <ClubBadge identity={isHome ? club.identity : nextOpp.identity} size={42} />
                  <div>
                    <div className="text-sm font-extrabold">{isHome ? club.name : nextOpp.name}</div>
                    <div className="text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                      {isHome ? club.identity.arena : nextOpp.identity.arena}
                    </div>
                  </div>
                </div>
                <span className="font-mono text-sm font-bold" style={{ color: 'var(--km-text-muted)' }}>
                  VS
                </span>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <div className="text-sm font-extrabold">{isHome ? nextOpp.name : club.name}</div>
                    <div className="text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                      Opp Tier {nextOpp.tier}
                    </div>
                  </div>
                  <ClubBadge identity={isHome ? nextOpp.identity : club.identity} size={42} />
                </div>
              </div>
            ) : (
              <div className="mt-3 space-y-2">
                <div className="text-sm font-semibold">
                  {divisionWinnerId
                    ? `${managedLeague.division === 1 ? 'Champion' : 'Division winner'}: ${clubMap.get(divisionWinnerId)?.name ?? 'Unknown'}`
                    : 'All fixtures completed.'}
                </div>
                {seasonComplete && reviewEntry && reviewEntry.boardTargetPosition !== undefined && (
                  <div
                    className="rounded border p-2.5 text-xs"
                    style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}
                  >
                    <div className="font-bold">Season {reviewEntry.seasonNumber} review</div>
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
                      <span>
                        Board target: <strong>{boardTargetLabel(reviewEntry.boardTargetPosition)}</strong>
                      </span>
                      <span>
                        You finished: <strong>#{reviewEntry.managedPosition ?? '—'}</strong>
                      </span>
                      <span
                        className="font-bold"
                        style={{ color: reviewEntry.boardTargetMet ? 'var(--km-good)' : 'var(--km-bad)' }}
                      >
                        {reviewEntry.boardTargetMet ? 'Target met' : 'Target missed'}
                      </span>
                      {reviewEntry.managedPrize !== undefined && (
                        <span>
                          Prize money: <strong style={{ color: 'var(--km-accent)' }}>+€{reviewEntry.managedPrize}k</strong>
                        </span>
                      )}
                      {reviewEntry.managedBoardBonus !== undefined && (
                        <span>
                          Board bonus:{' '}
                          <strong style={{ color: reviewEntry.managedBoardBonus >= 0 ? 'var(--km-good)' : 'var(--km-bad)' }}>
                            {reviewEntry.managedBoardBonus >= 0 ? '+' : '-'}€{Math.abs(reviewEntry.managedBoardBonus)}k
                          </strong>
                        </span>
                      )}
                      {reviewEntry.boardCupTargetRound !== undefined && cupTargetText && (
                        <span>
                          Cup target:{' '}
                          <strong style={{ color: reviewEntry.boardCupTargetMet ? 'var(--km-good)' : 'var(--km-bad)' }}>
                            {reviewEntry.boardCupTargetMet ? 'met' : 'missed'}
                          </strong>
                        </span>
                      )}
                      {reviewEntry.cupWinnerClubId && (
                        <span>
                          {cupName} winner:{' '}
                          <strong>{clubMap.get(reviewEntry.cupWinnerClubId)?.name ?? 'Unknown'}</strong>
                        </span>
                      )}
                      {reviewEntry.managedSponsorBonus !== undefined && (
                        <span>
                          Sponsor bonus:{' '}
                          <strong style={{ color: 'var(--km-good)' }}>+€{reviewEntry.managedSponsorBonus}k</strong>
                        </span>
                      )}
                      {reviewEntry.boardConfidence !== undefined && (
                        <span>
                          Board confidence:{' '}
                          <strong
                            style={{
                              color:
                                reviewEntry.boardConfidence <= TUNING.economy.confidenceWarning
                                  ? 'var(--km-bad)'
                                  : 'var(--km-good)',
                            }}
                          >
                            {reviewEntry.boardConfidence}/100
                          </strong>
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('league')}
                      className="mt-1.5 text-[11px] font-semibold hover:underline"
                      style={{ color: 'var(--km-accent)' }}
                    >
                      See the full season review and awards →
                    </button>
                  </div>
                )}
                {seasonComplete && !sacked && (
                  <button
                    type="button"
                    onClick={() => void startNextSeason()}
                    className="rounded-md px-3.5 py-2 text-xs font-bold"
                    style={{ backgroundColor: 'var(--km-secondary)', color: '#fff' }}
                  >
                    Start Season {activeSave.world.seasonNumber + 1} →
                  </button>
                )}
              </div>
            )}

            {/* Pre-match scouting report */}
            {nextFixture && scout && (
              <div
                className="mt-3 rounded border p-2.5 text-[11px]"
                style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold uppercase tracking-wider" style={{ color: 'var(--km-accent)' }}>
                    Scout Report · {scout.opponentName}
                  </span>
                  <span className="font-mono text-[10px]" style={{ color: 'var(--km-text-muted)' }}>
                    {scout.attackLabel} · {scout.defenseLabel}
                  </span>
                </div>
                <p className="mt-1" style={{ color: 'var(--km-text-muted)' }}>
                  {scout.summary}
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {scout.dangerPlayers.map((d) => (
                    <span
                      key={d.id}
                      className="rounded border px-1.5 py-0.5 text-[10px]"
                      style={{ borderColor: 'var(--km-border)', backgroundColor: 'var(--km-bg-elevated)' }}
                    >
                      <strong>{d.name}</strong> ({d.reason} {d.value})
                    </span>
                  ))}
                </div>
                <ul className="mt-1.5 list-disc space-y-0.5 pl-4" style={{ color: 'var(--km-text-muted)' }}>
                  {scout.tips.slice(0, 3).map((tip, idx) => (
                    <li key={idx}>{tip}</li>
                  ))}
                </ul>
                {weakSpots.map((line) => (
                  <p key={line} className="mt-1 text-[11px] font-semibold" style={{ color: 'var(--km-accent)' }}>
                    {line}
                  </p>
                ))}
              </div>
            )}

            {nextFixture && (
              <>
              <label className="mt-3 block text-xs">
                <span className="font-semibold">Match preparation</span>
                <select
                  value={preparationOf(club)}
                  onChange={(e) => void setPreparation(e.target.value as MatchPreparation)}
                  className="ml-2 rounded border px-2 py-1 text-xs"
                  style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)', color: 'var(--km-text)' }}
                >
                  {PREPARATION_OPTIONS.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <span className="mt-1 block text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                  {PREPARATION_OPTIONS.find((o) => o.id === preparationOf(club))?.effect} Stays until you change it.
                </span>
              </label>
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-3" style={{ borderColor: 'var(--km-border)' }}>
                <button
                  type="button"
                  onClick={() => launchMatchDay(nextFixture.id)}
                  className="inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-bold"
                  style={{ backgroundColor: 'var(--km-accent)', color: 'var(--km-accent-ink)' }}
                >
                  <IconPlay size={12} />
                  Play Live (Broadcast)
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('tactics')}
                  className="rounded-md border px-3 py-2 text-xs font-semibold"
                  style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}
                >
                  Edit Vak Tactics
                </button>
                <button
                  type="button"
                  onClick={() => void advanceNextRoundAiOnly()}
                  className="rounded-md border px-3 py-2 text-xs font-semibold"
                  style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)', color: 'var(--km-text-muted)' }}
                >
                  Quick-Sim Round
                </button>
              </div>
              </>
            )}
          </section>
        )}

        {/* Tactics Snapshot */}
        {widgets.tacticsSnapshot && (
          <section
            className="km-card rounded-lg border"
            style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
            aria-label="Active tactics snapshot"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
                Active Vak Setup
              </h2>
              <button
                type="button"
                onClick={() => setActiveTab('tactics')}
                className="text-[11px] font-semibold hover:underline"
                style={{ color: 'var(--km-accent)' }}
              >
                Open Board →
              </button>
            </div>
            <div className="mt-2.5 space-y-2 text-xs">
              {(['vak1', 'vak2'] as const).map((vak) => {
                const vt = club.defaultTactics.vakTactics[vak];
                return (
                  <div
                    key={vak}
                    className="rounded border p-2"
                    style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}
                  >
                    <div className="flex items-center justify-between font-bold">
                      <span>{vak === 'vak1' ? 'Vak 1' : 'Vak 2'} (2F + 2M)</span>
                      <span className="font-mono text-[10px]" style={{ color: 'var(--km-accent)' }}>
                        {vt.attackStyle.replace('_', ' ')} / {vt.defenseStyle.replace('_', ' ')}
                      </span>
                    </div>
                    <div className="mt-1 text-[10px]" style={{ color: 'var(--km-text-muted)' }}>
                      Free pass: {vt.preferredFreePass.replace(/_/g, ' ')}
                    </div>
                  </div>
                );
              })}
              <div className="grid grid-cols-2 gap-1.5 text-[10px]" style={{ color: 'var(--km-text-muted)' }}>
                <div>Tempo: <strong style={{ color: 'var(--km-text)' }}>{club.defaultTactics.sliders.tempo}</strong></div>
                <div>Shot Aggr: <strong style={{ color: 'var(--km-text)' }}>{club.defaultTactics.sliders.shootingAggression}</strong></div>
                <div>Press: <strong style={{ color: 'var(--km-text)' }}>{club.defaultTactics.sliders.pressIntensity}</strong></div>
                <div>Risk: <strong style={{ color: 'var(--km-text)' }}>{club.defaultTactics.sliders.riskTolerance}</strong></div>
              </div>
            </div>
          </section>
        )}

        {/* Mini Standings */}
        {widgets.standingsMini && (
          <section
            className="km-card rounded-lg border lg:col-span-2"
            style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
            aria-label="League table preview"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
                {managedLeague.division === 1
                  ? 'League Table (Top 4 → Playoffs)'
                  : `League Table (Top ${TUNING.competition.promotionSpots} → Promotion)`}
              </h2>
              <button
                type="button"
                onClick={() => setActiveTab('league')}
                className="text-[11px] font-semibold hover:underline"
                style={{ color: 'var(--km-accent)' }}
              >
                Full Table →
              </button>
            </div>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b text-[10px] uppercase tracking-wider" style={{ borderColor: 'var(--km-border)', color: 'var(--km-text-muted)' }}>
                    <th className="py-1 pr-2">#</th>
                    <th className="py-1 pr-2">Club</th>
                    <th className="py-1 px-1.5 text-right">P</th>
                    <th className="py-1 px-1.5 text-right">W-D-L</th>
                    <th className="py-1 px-1.5 text-right">GD</th>
                    <th className="py-1 pl-2 text-right">Pts</th>
                  </tr>
                </thead>
                <tbody>
                  {standings.map((row, i) => {
                    const c = clubMap.get(row.clubId)!;
                    const isMine = c.id === club.id;
                    return (
                      <tr
                        key={row.clubId}
                        className="border-b last:border-b-0"
                        style={{
                          borderColor: 'var(--km-border)',
                          backgroundColor: isMine ? 'rgba(245,158,11,0.1)' : 'transparent',
                        }}
                      >
                        <td className="km-row pr-2 font-mono font-bold tabular-nums" style={{ color: i < 4 ? 'var(--km-good)' : 'var(--km-text-muted)' }}>
                          {i + 1}
                        </td>
                        <td className="km-row pr-2 font-semibold">
                          <span className="inline-flex items-center gap-1.5">
                            <ClubBadge identity={c.identity} size={18} />
                            <span className="truncate">{c.name}</span>
                          </span>
                        </td>
                        <td className="km-row px-1.5 text-right font-mono tabular-nums">{row.played}</td>
                        <td className="km-row px-1.5 text-right font-mono tabular-nums" style={{ color: 'var(--km-text-muted)' }}>
                          {row.won}-{row.drawn}-{row.lost}
                        </td>
                        <td className="km-row px-1.5 text-right font-mono tabular-nums">
                          {row.goalDifference >= 0 ? `+${row.goalDifference}` : row.goalDifference}
                        </td>
                        <td className="km-row pl-2 text-right font-mono font-extrabold tabular-nums">
                          {row.points}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Right Stack: Form + Top Scorers + Recent Results */}
        <div className="space-y-3">
          {widgets.clubForm && (
            <section
              className="km-card rounded-lg border"
              style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
            >
              <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
                Recent Form
              </h2>
              <div className="mt-2 flex items-center gap-1.5">
                {(myRow?.form.length ?? 0) === 0 ? (
                  <span className="text-xs" style={{ color: 'var(--km-text-muted)' }}>
                    No matches played yet.
                  </span>
                ) : (
                  myRow!.form.map((res, idx) => (
                    <span
                      key={idx}
                      className="inline-flex h-7 w-7 items-center justify-center rounded font-mono text-xs font-bold"
                      style={{
                        backgroundColor:
                          res === 'W'
                            ? 'rgba(34,197,94,0.22)'
                            : res === 'D'
                              ? 'rgba(245,158,11,0.22)'
                              : 'rgba(239,68,68,0.22)',
                        color:
                          res === 'W'
                            ? 'var(--km-good)'
                            : res === 'D'
                              ? 'var(--km-warn)'
                              : 'var(--km-bad)',
                      }}
                    >
                      {res}
                    </span>
                  ))
                )}
              </div>
            </section>
          )}

          {widgets.topScorers && (
            <section
              className="km-card rounded-lg border"
              style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
            >
              <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
                League Top Scorers
              </h2>
              {scorers.length === 0 ? (
                <p className="mt-2 text-xs" style={{ color: 'var(--km-text-muted)' }}>
                  Play Round 1 to populate scoring leaders.
                </p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {scorers.map((st) => {
                    const entry = playerMap.get(st.playerId);
                    if (!entry) return null;
                    return (
                      <li key={st.playerId} className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <GenderBadge gender={entry.player.gender} showSymbol={settings.showGenderSymbols} />
                          <span className="truncate font-semibold">
                            {entry.player.firstName} {entry.player.lastName}
                          </span>
                          <span className="text-[10px]" style={{ color: 'var(--km-text-muted)' }}>
                            {entry.club.identity.code}
                          </span>
                        </div>
                        <RatingPill value={st.goals} />
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}

          {widgets.recentResults && (
            <section
              className="km-card rounded-lg border"
              style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
            >
              <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
                Your Recent Results
              </h2>
              {recentMatches.length === 0 ? (
                <p className="mt-2 text-xs" style={{ color: 'var(--km-text-muted)' }}>
                  No results recorded yet.
                </p>
              ) : (
                <ul className="mt-2 space-y-1">
                  {recentMatches.map((f) => {
                    const h = clubMap.get(f.homeClubId)!;
                    const a = clubMap.get(f.awayClubId)!;
                    return (
                      <li
                        key={f.id}
                        className="flex items-center justify-between rounded px-2 py-1 text-xs"
                        style={{ backgroundColor: 'var(--km-surface)' }}
                      >
                        <span className="font-mono text-[10px]" style={{ color: 'var(--km-text-muted)' }}>
                          {f.stage === 'continental_cup' ? 'CC' : f.stage === 'cup' ? 'Cup' : f.stage === 'supercup' ? 'SC' : f.stage === 'regular' ? `R${f.round}` : 'PO'}
                        </span>
                        <span className="font-semibold">
                          {h.identity.code} {f.result!.homeGoals}–{f.result!.awayGoals} {a.identity.code}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
