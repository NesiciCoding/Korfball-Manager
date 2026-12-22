import { useState } from 'react';
import {
  findClubById,
  getContinentalCupCompetition,
  getCupCompetition,
  getLeagueForClub,
  getOverallRating,
  isPreseason,
  TUNING,
  winterBreakAfterRound,
  currentWeather,
  friendlyIncome,
  WEATHER_LABELS,
} from '../../engine';
import { isCampOpen, seasonCalendar, useGameStore } from '../../state/gameStore';
import { ActionButton, Card } from '../venue/ui';

const muted = { color: 'var(--km-text-muted)' };

export function CalendarView() {
  const activeSave = useGameStore((s) => s.activeSave);
  const getManagedClub = useGameStore((s) => s.getManagedClub);
  const playFriendly = useGameStore((s) => s.playFriendly);
  const holdTrainingCamp = useGameStore((s) => s.holdTrainingCamp);
  const [opponentId, setOpponentId] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const club = getManagedClub();
  if (!activeSave || !club) return null;
  const { world } = activeSave;
  const schedule = getLeagueForClub(world, club.id).schedule;
  const calendar = seasonCalendar(activeSave);
  const preseason = isPreseason(world, club.id);
  const half = winterBreakAfterRound(schedule.totalRegularRounds);
  const opponents = world.clubs.filter((c) => c.id !== club.id);
  const chosen = opponentId || opponents[0]?.id || '';
  const name = (id: string) => findClubById(world, id)?.name ?? id;
  const cup = getCupCompetition(world);
  const continental = getContinentalCupCompetition(world);
  const cupWeeks = new Map(cup?.cup.rounds.map((r) => [r.leagueRound, r.name]));
  const continentalWeeks = new Map(continental?.cup.rounds.map((r) => [r.leagueRound, r.name]));
  const friendliesLeft = TUNING.calendar.maxFriendlies - calendar.friendlies.length;
  const report = activeSave.reserveReport?.season === world.seasonNumber ? activeSave.reserveReport : undefined;
  const playerName = (id: string) => {
    const p = club.roster.find((x) => x.id === id);
    return p ? `${p.firstName} ${p.lastName}` : null;
  };

  return (
    <div className="space-y-3">
      <Card>
        <h1 className="text-sm font-extrabold">Season {world.seasonNumber} calendar</h1>
        <p className="text-[11px]" style={muted}>
          Preseason friendlies, {schedule.totalRegularRounds} league rounds with a winter break after round {half}. Field weather now: {WEATHER_LABELS[currentWeather(world)]}.
        </p>
      </Card>
      {notice && <p role="status" className="rounded-lg border p-2.5 text-xs font-semibold" style={{ borderColor: 'var(--km-border)' }}>{notice}</p>}

      <div className="grid gap-3 lg:grid-cols-2">
        <Card label="Preseason friendlies">
          <h2 className="text-sm font-extrabold">Preseason friendlies</h2>
          <p className="text-[11px]" style={muted}>
            Match form, tactical familiarity and a gate of €{friendlyIncome(club, currentWeather(world))}k today, at the cost of some fitness and a small injury risk. Friendlies are on the field: rain and cold keep people away.
          </p>
          {preseason && friendliesLeft > 0 ? (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <label className="text-xs">
                Opponent{' '}
                <select value={chosen} onChange={(e) => setOpponentId(e.target.value)} className="rounded border px-2 py-1 text-xs" style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}>
                  {opponents.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
              <ActionButton onClick={() => void playFriendly(chosen).then((r) => setNotice(r.message))}>Play friendly ({friendliesLeft} left)</ActionButton>
            </div>
          ) : (
            <p className="mt-2 text-xs">{preseason ? 'All friendlies are played.' : 'The preseason is over.'}</p>
          )}
          <ul className="mt-2 text-xs">
            {calendar.friendlies.map((f, i) => (
              <li key={i}>{club.name} {f.goalsFor}–{f.goalsAgainst} {name(f.opponentId)}{f.injured.length > 0 && ` · injured: ${f.injured.join(', ')}`}</li>
            ))}
          </ul>
        </Card>

        <Card label="Winter break">
          <h2 className="text-sm font-extrabold">❄️ Winter break</h2>
          <p className="text-[11px]" style={muted}>
            After round {half} the squad rests: +{TUNING.calendar.winterRecovery} fitness and injuries heal one match faster.
          </p>
          <p className="mt-2 text-xs">{calendar.winterBreakDone ? '✅ The squad had its winter rest.' : `Comes after round ${half}.`}</p>
          <div className="mt-2">
            <ActionButton
              disabled={!isCampOpen(activeSave) || (club.budget ?? 0) < TUNING.calendar.campCost}
              onClick={() => void holdTrainingCamp().then((r) => setNotice(r.message))}
            >
              Training camp · €{TUNING.calendar.campCost}k
            </ActionButton>
            {calendar.campDone && <span className="ml-2 text-xs">Camp held.</span>}
            {!calendar.campDone && !isCampOpen(activeSave) && (
              <span className="ml-2 text-xs opacity-70">Can be booked during the winter break.</span>
            )}
          </div>
        </Card>
      </div>

      <Card label="Fixtures">
        <h2 className="text-sm font-extrabold">Fixtures</h2>
        <p className="text-[11px] opacity-70">🏠 home · ✈️ away · 🏆 National Cup · 🌍 Continental Cup</p>
        <ol className="mt-2 text-xs">
          {Array.from({ length: schedule.totalRegularRounds }, (_, i) => i + 1).map((round) => {
            const f = schedule.fixtures.find((x) => x.round === round && (x.homeClubId === club.id || x.awayClubId === club.id));
            const home = f?.homeClubId === club.id;
            return (
              <li key={round}>
                <div className="km-row flex flex-wrap gap-x-3 border-b" style={{ borderColor: 'var(--km-border)' }}>
                  <span className="w-20 font-mono" style={muted}>Round {round}</span>
                  <span className="min-w-0 flex-1">{f ? `${home ? '🏠' : '✈️'} ${name(home ? f.awayClubId : f.homeClubId)}` : '–'}</span>
                  {cupWeeks.has(round) && <span>🏆 {cupWeeks.get(round)}</span>}
                  {continentalWeeks.has(round) && <span>🌍 {continentalWeeks.get(round)}</span>}
                  <span className="font-mono">{f?.result ? `${f.result.homeGoals}–${f.result.awayGoals}` : ''}</span>
                </div>
                {round === half && <div className="km-row text-center font-bold" style={muted}>❄️ Winter break</div>}
              </li>
            );
          })}
        </ol>
      </Card>

      <Card label="Reserve team">
        <h2 className="text-sm font-extrabold">Reserve team</h2>
        <p className="text-[11px]" style={muted}>
          Healthy players who do not play for the first team play for the reserves. Players under {TUNING.reserves.prospectAge} and women under {TUNING.reserves.femaleProspectAge} can improve.
        </p>
        {report ? (
          <>
            <p className="mt-2 text-xs font-bold">Round {report.round}: reserves {report.goalsFor}–{report.goalsAgainst}</p>
            <ul className="mt-1 grid gap-x-4 text-xs sm:grid-cols-2">
              {report.playerIds.map((id) => {
                const p = club.roster.find((x) => x.id === id);
                const gains = report.gains.filter((g) => g.playerId === id);
                return p ? (
                  <li key={id}>
                    {playerName(id)} ({p.gender}, {p.age}, {getOverallRating(p)})
                    {gains.map((g) => <strong key={g.attribute} style={{ color: 'var(--km-good)' }}> +1 {g.attribute}</strong>)}
                  </li>
                ) : null;
              })}
            </ul>
          </>
        ) : (
          <p className="mt-2 text-xs">No reserve match yet this season.</p>
        )}
      </Card>
    </div>
  );
}
