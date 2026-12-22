import { lazy, Suspense, useMemo, useState } from 'react';
import {
  applyVenueAction,
  checkVenueAction,
  COMMUNITY_EVENTS,
  currentWeather,
  canRunEvent,
  fansOf,
  HALL_LEVEL_CAP,
  hallRequirements,
  homeCrowd,
  isOffSeason,
  merchandiseIncome,
  ownHallDeal,
  partDef,
  partTier,
  seasonTicketIncome,
  shopUpgradeCost,
  TENURE_LABELS,
  VENUE_PARTS,
  venueName,
  venueEffects,
  venueOf,
  venueSnapshot,
  WEATHER_LABELS,
  type Club,
  type MaintenanceLevel,
  type VenueActionId,
  type VenueArea,
  type VenuePartId,
  type VenueSnapshot,
} from '../../engine';
import { useGameStore } from '../../state/gameStore';
import { IsoVenue } from '../venue/IsoVenue';
import { ActionButton, Card, Segmented } from '../venue/ui';

const Venue3D = lazy(() => import('../venue/Venue3D'));

const muted = { color: 'var(--km-text-muted)' };

const PREVIEW_ROWS: Array<{ key: keyof VenueSnapshot; label: string; unit: string; money?: boolean; lowerIsBetter?: boolean }> = [
  { key: 'capacity', label: 'Seats', unit: '' },
  { key: 'attendance', label: 'Expected crowd', unit: '' },
  { key: 'matchDayIncome', label: 'Income per home match', unit: 'k€', money: true },
  { key: 'recovery', label: 'Extra weekly recovery', unit: '' },
  { key: 'injuryRisk', label: 'Injury risk', unit: '%', lowerIsBetter: true },
  { key: 'training', label: 'Training quality', unit: '%' },
  { key: 'upkeep', label: 'Upkeep per round', unit: 'k€', money: true, lowerIsBetter: true },
];

function webglAvailable(): boolean {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
}

const format = (row: { unit: string; money?: boolean }, value: number) => (row.money ? `€${value}k` : `${value}${row.unit}`);

/** Current value and value after the action, side by side. */
function Preview({ club, action }: { club: Club; action: VenueActionId }) {
  const before = venueSnapshot(club);
  const rich = { ...club, budget: 1e6 };
  let after = applyVenueAction(rich, action, true);
  if (action.kind === 'ownHall') {
    // Show the hall as it will be once it opens.
    after = { ...club, venue: { ...venueOf(club), hallTenure: 'owned', loan: { payment: ownHallDeal().payment, roundsLeft: 1 } } };
  }
  const next = venueSnapshot(after);
  return (
    <table className="mt-2 w-full text-[11px]">
      <caption className="sr-only">Effect before and after buying</caption>
      <thead style={muted}>
        <tr><th className="text-left font-semibold">Effect</th><th className="text-right font-semibold">Now</th><th className="text-right font-semibold">After</th></tr>
      </thead>
      <tbody>
        {PREVIEW_ROWS.map((row) => {
          const change = next[row.key] - before[row.key];
          const good = row.lowerIsBetter ? change < 0 : change > 0;
          return (
            <tr key={row.key}>
              <td>{row.label}</td>
              <td className="text-right font-mono">{format(row, before[row.key])}</td>
              <td className="text-right font-mono font-bold" style={{ color: change === 0 ? undefined : good ? 'var(--km-good)' : 'var(--km-bad)' }}>
                {format(row, next[row.key])}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function VenueView() {
  const activeSave = useGameStore((s) => s.activeSave);
  const getManagedClub = useGameStore((s) => s.getManagedClub);
  const venueAction = useGameStore((s) => s.venueAction);
  const setVenueMaintenance = useGameStore((s) => s.setVenueMaintenance);
  const upgradeShop = useGameStore((s) => s.upgradeShop);
  const holdCommunityEvent = useGameStore((s) => s.holdCommunityEvent);
  const [area, setArea] = useState<VenueArea>('hall');
  const [mode, setMode] = useState<'2d' | '3d'>('2d');
  const [light, setLight] = useState<'day' | 'night'>('day');
  const [selected, setSelected] = useState<VenuePartId | 'level'>('level');
  const [cutaway, setCutaway] = useState(false);
  const quality = useGameStore((s) => s.settings.venueQuality ?? 'high');
  const updateSettings = useGameStore((s) => s.updateSettings);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [fallback, setFallback] = useState<string | null>(null);

  const club = getManagedClub();
  const weather = activeSave ? currentWeather(activeSave.world) : 'dry';
  const model = useMemo(() => {
    if (!club) return null;
    return {
      area,
      level: club.facilityLevel ?? 1,
      capacity: venueEffects(club).capacity,
      attendance: homeCrowd(club),
      tiers: venueOf(club).parts,
      fieldOwned: venueOf(club).fieldTenure !== 'rental',
      primaryColor: club.identity.primaryColor,
      weather,
      night: light === 'night',
      cutaway,
    };
  }, [club, area, weather, light, cutaway]);
  if (!club || !activeSave || !model) return null;

  const venue = venueOf(club);
  const effects = venueEffects(club);
  const level = model.level;
  const offSeason = isOffSeason(activeSave.world, club.id);
  const fans = fansOf(club);
  const condition = area === 'field' ? venue.fieldCondition : venue.hallCondition;
  const tenureLabel =
    area === 'field'
      ? { rental: 'Municipal field', shared: 'Shared ground', owned: 'Club-owned field' }[venue.fieldTenure]
      : TENURE_LABELS[venue.hallTenure];
  const stars = Object.values(venue.parts).reduce((sum, t) => sum + (t ?? 0), 0) + level - 1;
  const maxStars = VENUE_PARTS.reduce((sum, p) => sum + p.maxTier, 0) + 4;

  const run = async (action: VenueActionId) => {
    const res = await venueAction(action);
    setNotice({ ok: res.ok, text: res.message });
  };
  const changeArea = (next: VenueArea) => {
    setArea(next);
    setSelected(next === 'field' ? 'surface' : next === 'campus' ? 'trainingHall' : 'level');
  };
  const select = (id: VenuePartId | 'level') => setSelected(id);
  const show3d = () => {
    if (!webglAvailable()) {
      setFallback('This device has no WebGL, so the 3D view is not available. The 2D view shows the same venue.');
      return;
    }
    setFallback(null);
    setMode('3d');
  };

  const parts = VENUE_PARTS.filter((p) => p.area === area);
  const action: VenueActionId = selected === 'level' ? { kind: 'level' } : { kind: 'part', part: selected };
  const check = checkVenueAction(club, action, offSeason);
  const def = selected === 'level' ? null : partDef(selected);
  const tier = selected === 'level' ? level : partTier(club, selected);
  const maxed = selected === 'level' ? level >= 5 : tier >= def!.maxTier;
  const summary = `${venueName(club)}: ${tenureLabel}, hall level ${level}, ${effects.capacity} seats, condition ${Math.round(condition)}%.`;
  const deal = ownHallDeal();

  const path: Array<{ label: string; done: boolean; action?: VenueActionId; note: string }> = [
    { label: 'Municipal rental', done: true, note: `Hall level up to ${HALL_LEVEL_CAP.rental}.` },
    { label: 'Shared ground', done: venue.fieldTenure !== 'rental', action: { kind: 'shareField' }, note: 'Cheaper than your own field: first tier of surface, drainage, floodlights and stand, and room for the academy.' },
    { label: 'Own field', done: venue.fieldTenure === 'owned', action: { kind: 'field' }, note: 'Unlocks surface, drainage, floodlights and a stand.' },
    { label: 'Club-managed lease', done: venue.hallTenure !== 'rental', action: { kind: 'lease' }, note: `Stands, roof, hospitality and hall level ${HALL_LEVEL_CAP.lease}.` },
    {
      label: 'Own hall',
      done: venue.hallTenure === 'owned',
      action: { kind: 'ownHall' },
      note: `€${deal.total}k: city grant €${deal.grant}k, €${deal.downPayment}k now, loan €${deal.payment}k × ${deal.rounds} rounds. Opens next season.`,
    },
    {
      label: 'Campus',
      done: VENUE_PARTS.some((p) => p.area === 'campus' && partTier(club, p.id) > 0),
      note: 'Training hall, extra fields, physio centre and more, once you own the hall.',
    },
  ];

  return (
    <div className="space-y-3">
      <Card>
        <div className="flex flex-wrap items-end justify-between gap-3 border-t-4 pt-2" style={{ borderColor: 'var(--km-text)' }}>
          <div>
            <h1 className="text-xl font-black">{venueName(club)}</h1>
            <p className="text-[11px]" style={muted}>
              {tenureLabel} · {offSeason ? 'Off-season: building work is possible' : 'In season: only equipment can be bought'} · Field weather {WEATHER_LABELS[weather]}
            </p>
          </div>
          <dl className="flex flex-wrap gap-x-6 gap-y-1">
            {[
              ['Seats', effects.capacity],
              ['Hall level', `${level}/5`],
              ['Condition', `${Math.round(condition)}%`],
              ['Upkeep / round', `€${venueSnapshot(club).upkeep}k`],
              ['Venue stars', `★ ${stars}/${maxStars}`],
              ['Budget', `€${club.budget ?? 0}k`],
            ].map(([label, value]) => (
              <div key={String(label)}>
                <dd className="text-lg font-black">{value}</dd>
                <dt className="text-[10px]" style={muted}>{label}</dt>
              </div>
            ))}
          </dl>
        </div>
      </Card>

      {notice && (
        <p role="status" className="rounded-lg border p-2.5 text-xs font-semibold" style={{ borderColor: notice.ok ? 'var(--km-good)' : 'var(--km-bad)' }}>
          {notice.text}
        </p>
      )}
      {fallback && <p role="alert" className="rounded-lg border p-2.5 text-xs" style={{ borderColor: 'var(--km-warn)' }}>{fallback}</p>}

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <Segmented label="Show" value={area} onChange={changeArea} options={[{ id: 'hall', label: 'Hall' }, { id: 'field', label: 'Field' }, { id: 'campus', label: 'Campus' }]} />
        <Segmented label="View" value={mode} onChange={(m) => (m === '3d' ? show3d() : setMode('2d'))} options={[{ id: '2d', label: '2D' }, { id: '3d', label: '3D' }]} />
        {area === 'hall' && <Segmented label="Hall" value={cutaway ? 'open' : 'closed'} onChange={(v) => setCutaway(v === 'open')} options={[{ id: 'closed', label: 'Outside' }, { id: 'open', label: 'Cutaway' }]} />}
        {mode === '3d' && <Segmented label="Quality" value={quality} onChange={(v) => void updateSettings({ venueQuality: v })} options={[{ id: 'high', label: 'High' }, { id: 'low', label: 'Low' }]} />}
        {mode === '3d' && <Segmented label="Light" value={light} onChange={setLight} options={[{ id: 'day', label: 'Day' }, { id: 'night', label: 'Night' }]} />}
      </div>

      <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div
          className={`overflow-hidden rounded-lg border md:h-[min(62vh,36rem)] ${mode === '2d' ? 'aspect-[4/3] md:aspect-auto' : 'h-[62vh] min-h-72'}`} style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}>
          {mode === '3d' ? (
            <Suspense fallback={<p className="p-4 text-xs">Loading the 3D model…</p>}>
              <Venue3D lowQuality={quality === 'low'} model={model} onSelect={select} summary={summary} onFail={(reason) => { setFallback(reason); setMode('2d'); }} />
            </Suspense>
          ) : (
            <IsoVenue club={club} area={area} selected={selected} onSelect={select} weather={weather} cutaway={cutaway} />
          )}
        </div>

        <Card label="Selected upgrade">
          <h2 className="text-sm font-extrabold">{def ? `${def.icon} ${def.label}` : '⭐ Hall level'}</h2>
          <p className="text-[11px]" style={muted}>
            {def ? `Tier ${tier}/${def.maxTier}: ${def.effect}.` : `Level ${tier}/5: more seats, more fans, more home income and better youth intake.`}
            {def?.works ? ' Building work (off-season only).' : def ? ' Equipment (any time).' : ''}
          </p>
          {maxed ? (
            <p className="mt-2 text-xs font-bold">★ Fully upgraded</p>
          ) : (
            <>
              <Preview club={club} action={action} />
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <ActionButton disabled={!!check.blocked} onClick={() => void run(action)}>Upgrade · €{check.cost}k</ActionButton>
                {check.blocked && <span className="text-[11px] font-semibold" style={{ color: 'var(--km-warn)' }}>{check.blocked}</span>}
              </div>
            </>
          )}
        </Card>
      </div>

      <Card label="All upgrades">
        <h2 className="text-sm font-extrabold">Upgrade cards</h2>
        <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {[...(area === 'hall' ? (['level'] as const) : []), ...parts.map((p) => p.id)].map((id) => {
            const d = id === 'level' ? null : partDef(id);
            const t = id === 'level' ? level : partTier(club, id);
            const max = d?.maxTier ?? 5;
            const c = checkVenueAction(club, id === 'level' ? { kind: 'level' } : { kind: 'part', part: id }, offSeason);
            return (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => setSelected(id)}
                  aria-pressed={selected === id}
                  className="w-full rounded-md border p-2 text-left"
                  style={{ borderColor: selected === id ? 'var(--km-accent)' : 'var(--km-border)', backgroundColor: 'var(--km-surface)' }}
                >
                  <span className="block text-xs font-bold">{d ? `${d.icon} ${d.label}` : '⭐ Hall level'}</span>
                  <span className="block text-[11px]" aria-label={`Tier ${t} of ${max}`} style={{ color: 'var(--km-accent)' }}>{'★'.repeat(t)}{'☆'.repeat(max - t)}</span>
                  <span className="block text-[10px]" style={muted}>
                    {t >= max ? 'Fully upgraded' : c.blocked ? c.blocked : `Ready: €${c.cost}k`}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </Card>

      <Card label="Ownership path">
        <h2 className="text-sm font-extrabold">Road to your own campus</h2>
        <ol className="mt-2 grid gap-2 md:grid-cols-5">
          {path.map((step, i) => {
            const c = step.action && !step.done ? checkVenueAction(club, step.action, offSeason) : null;
            return (
              <li key={step.label} className="rounded-md border p-2" style={{ borderColor: step.done ? 'var(--km-good)' : 'var(--km-border)' }}>
                <div className="text-xs font-bold">{step.done ? '✅' : `${i + 1}.`} {step.label}</div>
                <p className="text-[10px]" style={muted}>{step.note}</p>
                {c && (
                  <div className="mt-1">
                    <ActionButton disabled={!!c.blocked} onClick={() => void run(step.action!)}>€{c.cost}k</ActionButton>
                    {c.blocked && <p className="mt-1 text-[10px]" style={{ color: 'var(--km-warn)' }}>{c.blocked}</p>}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
        {venue.loan && <p className="mt-2 text-[11px]">Hall loan: €{venue.loan.payment}k per round, {venue.loan.roundsLeft} rounds left.</p>}
      </Card>

      <div className="grid gap-3 lg:grid-cols-2">
        <Card label="Care and requirements">
          <h2 className="text-sm font-extrabold">Care and requirements</h2>
          <div className="mt-2">
            <Segmented<MaintenanceLevel>
              label="Maintenance"
              value={venue.maintenance}
              onChange={(m) => void setVenueMaintenance(m)}
              options={[{ id: 'low', label: 'Low' }, { id: 'normal', label: 'Normal' }, { id: 'high', label: 'High (€0.4k)' }]}
            />
          </div>
          <p className="mt-2 text-[11px]" style={muted}>
            Hall {Math.round(venue.hallCondition)}% · Field {Math.round(venue.fieldCondition)}%. Below 55% upgrades work at half strength.
          </p>
          <ul className="mt-2 text-[11px]">
            {hallRequirements().map((r) => (
              <li key={r.competition}>
                {level >= r.minLevel ? '✅' : '⚠️'} {r.competition}: hall level {r.minLevel}
                {level < r.minLevel && ` (you hire a bigger hall for €${r.hireFee}k per home match until you upgrade)`}
              </li>
            ))}
          </ul>
        </Card>

        <Card label="Supporters">
          <h2 className="text-sm font-extrabold">Supporters</h2>
          <p className="text-xs">
            <strong>{fans.members}</strong> members · mood <meter min={0} max={100} low={40} high={65} optimum={90} value={fans.mood}>{fans.mood}</meter> {Math.round(fans.mood)}/100
          </p>
          <p className="text-[11px]" style={muted}>
            Season tickets €{seasonTicketIncome(club)}k at the next season start · merchandise €{merchandiseIncome(club)}k per round · shop level {fans.shopLevel}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {COMMUNITY_EVENTS.map((e) => (
              <ActionButton
                key={e.id}
                title={e.description}
                disabled={!canRunEvent(club, activeSave.world.seasonNumber, activeSave.currentRound) || (club.budget ?? 0) < e.cost}
                onClick={() => void holdCommunityEvent(e.id).then((r) => setNotice({ ok: r.ok, text: r.message }))}
              >
                {e.label} · €{e.cost}k
              </ActionButton>
            ))}
            {shopUpgradeCost(club) !== null && (
              <ActionButton
                disabled={(club.budget ?? 0) < shopUpgradeCost(club)!}
                onClick={() => void upgradeShop().then((r) => setNotice({ ok: r.ok, text: r.message }))}
              >
                Upgrade shop · €{shopUpgradeCost(club)}k
              </ActionButton>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
