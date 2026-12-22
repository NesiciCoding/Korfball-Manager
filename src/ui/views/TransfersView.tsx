import { useState } from 'react';
import {
  clubWageBill,
  contractEndOf,
  defaultBudgetForTier,
  getOverallRating,
  isContractExpired,
  playerValue,
  playerWage,
  renewalWageDemand,
} from '../../engine';
import { useGameStore } from '../../state/gameStore';
import { GenderBadge, RatingPill, RoleTag } from '../components/Badges';

export function TransfersView() {
  const activeSave = useGameStore((s) => s.activeSave);
  const settings = useGameStore((s) => s.settings);
  const getManagedClub = useGameStore((s) => s.getManagedClub);
  const signFreeAgent = useGameStore((s) => s.signFreeAgent);
  const sellPlayer = useGameStore((s) => s.sellPlayer);
  const renewPlayerContract = useGameStore((s) => s.renewPlayerContract);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const club = getManagedClub();
  if (!club || !activeSave) return null;

  const budget = club.budget ?? defaultBudgetForTier(club.tier);
  const market = activeSave.transferMarket ?? [];
  const males = club.roster.filter((p) => p.gender === 'M').length;
  const females = club.roster.filter((p) => p.gender === 'F').length;

  const handleSign = async (playerId: string) => {
    const res = await signFreeAgent(playerId);
    setNotice({ ok: res.ok, text: res.message });
  };

  const handleSell = async (playerId: string) => {
    const res = await sellPlayer(playerId);
    setNotice({ ok: res.ok, text: res.message });
  };

  const handleRenew = async (playerId: string) => {
    const res = await renewPlayerContract(playerId);
    setNotice({ ok: res.ok, text: res.message });
  };

  const seasonNumber = activeSave.world.seasonNumber;

  return (
    <div className="space-y-3">
      <div
        className="km-card flex flex-wrap items-center justify-between gap-3 rounded-lg border"
        style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
      >
        <div>
          <h1 className="text-sm font-extrabold">Transfer Market & Squad Sales</h1>
          <p className="text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
            Sign free agents or sell players for funds. AI clubs can buy your players. Squad: {females}F + {males}M. Max 10 per gender.
            {' '}Wages: <strong style={{ color: 'var(--km-text)' }}>€{clubWageBill(club)}k</strong> per round.
          </p>
        </div>
        <div
          className="rounded-md border px-3 py-1.5 text-right"
          style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}
        >
          <div className="text-[10px] uppercase" style={{ color: 'var(--km-text-muted)' }}>
            Club Budget
          </div>
          <div className="font-mono text-lg font-black" style={{ color: 'var(--km-accent)' }}>
            €{budget}k
          </div>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className="rounded-lg border p-2.5 text-xs font-semibold"
          style={{
            borderColor: notice.ok ? 'var(--km-good)' : 'var(--km-bad)',
            color: notice.ok ? 'var(--km-good)' : 'var(--km-bad)',
            backgroundColor: notice.ok ? 'rgba(34,197,94,0.1)' : 'rgba(239,68,68,0.1)',
          }}
        >
          {notice.text}
        </div>
      )}

      <div className="grid gap-3 lg:grid-cols-2">
        {/* Free agent market */}
        <section
          className="km-card rounded-lg border"
          style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
        >
          <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
            Free Agents ({market.length})
          </h2>
          {market.length === 0 ? (
            <p className="mt-2 text-xs" style={{ color: 'var(--km-text-muted)' }}>
              No players on the market right now. A new market opens next season.
            </p>
          ) : (
            <div className="mt-2 space-y-1.5">
              {market.map(({ player, price }) => {
                const affordable = budget >= price;
                const full = (player.gender === 'M' ? males : females) >= 10;
                return (
                  <div
                    key={player.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded border p-2 text-xs"
                    style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <GenderBadge gender={player.gender} showSymbol={settings.showGenderSymbols} />
                        <span className="truncate font-bold">
                          {player.firstName} {player.lastName}
                        </span>
                        <RoleTag role={player.preferredRole} />
                        <RatingPill value={getOverallRating(player)} />
                      </div>
                      <div className="mt-1 font-mono text-[10px]" style={{ color: 'var(--km-text-muted)' }}>
                        Age {player.age} · Pot {player.potential} · SHT {player.attributes.shooting} · MRK{' '}
                        {player.attributes.marking} · REB {player.attributes.rebounding} · STA{' '}
                        {player.attributes.stamina} · Wage €{playerWage(player, club.division)}k/rd · Free agent
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!affordable || full}
                      onClick={() => void handleSign(player.id)}
                      className="rounded px-2.5 py-1 text-[11px] font-bold disabled:opacity-40"
                      style={{ backgroundColor: 'var(--km-accent)', color: 'var(--km-accent-ink)' }}
                      title={full ? 'Squad limit reached' : affordable ? 'Sign player' : 'Not enough budget'}
                    >
                      Sign €{price}k
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Squad sales */}
        <section
          className="km-card rounded-lg border"
          style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
        >
          <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
            Your Squad ({club.roster.length}) — Sell Players
          </h2>
          <p className="mt-0.5 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
            Keep at least 5 players per gender and 4 healthy per gender.
          </p>
          <div className="mt-2 max-h-[420px] space-y-1.5 overflow-y-auto pr-1">
            {[...club.roster]
              .sort((a, b) => getOverallRating(b) - getOverallRating(a))
              .map((p) => {
                const fee = playerValue(p);
                const count = p.gender === 'M' ? males : females;
                const injured = p.injuryMatches > 0;
                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 rounded border p-2 text-xs"
                    style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <GenderBadge gender={p.gender} showSymbol={settings.showGenderSymbols} />
                        <span className="truncate font-bold">
                          {p.firstName} {p.lastName}
                        </span>
                        <RatingPill value={getOverallRating(p)} />
                      </div>
                      <div className="mt-0.5 font-mono text-[10px]" style={{ color: 'var(--km-text-muted)' }}>
                        Age {p.age} · FIT {p.fitness}% · Wage €{playerWage(p, club.division)}k/rd ·{' '}
                        <span
                          style={{
                            color: isContractExpired(p, seasonNumber)
                              ? 'var(--km-bad)'
                              : contractEndOf(p, seasonNumber) - seasonNumber <= 1
                                ? 'var(--km-accent)'
                                : undefined,
                          }}
                        >
                          Contract S{contractEndOf(p, seasonNumber)}
                        </span>
                        {injured ? ` · INJ ${p.injuryMatches}` : ''}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handleRenew(p.id)}
                        className="rounded border px-2.5 py-1 text-[11px] font-bold"
                        style={{ borderColor: 'var(--km-border)', backgroundColor: 'var(--km-bg-elevated)' }}
                        title={`Renew for €${renewalWageDemand(p, club.division, activeSave.seasonPlayerStats[p.id])}k/rd`}
                      >
                        Renew €{renewalWageDemand(p, club.division, activeSave.seasonPlayerStats[p.id])}k
                      </button>
                      <button
                        type="button"
                        disabled={count <= 5 || injured}
                        onClick={() => void handleSell(p.id)}
                        className="rounded border px-2.5 py-1 text-[11px] font-bold disabled:opacity-40"
                        style={{ borderColor: 'var(--km-border)', backgroundColor: 'var(--km-bg-elevated)' }}
                        title={injured ? 'Injured players cannot be sold' : count <= 5 ? 'Minimum 5 per gender' : 'Sell player'}
                      >
                        Sell €{fee}k
                      </button>
                    </div>
                  </div>
                );
              })}
          </div>
        </section>
      </div>
    </div>
  );
}
