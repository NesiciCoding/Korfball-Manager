import { useState } from 'react';
import {
  clubWageBill,
  contractEndOf,
  defaultBudgetForTier,
  getOverallRating,
  getTransferWindow,
  isContractExpired,
  playerValue,
  playerWage,
  renewalWageDemand,
  TUNING,
  transferAskPrice,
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
  const makeTransferOffer = useGameStore((s) => s.makeTransferOffer);
  const acceptTransferCounter = useGameStore((s) => s.acceptTransferCounter);
  const loanInPlayer = useGameStore((s) => s.loanInPlayer);
  const loanOutPlayer = useGameStore((s) => s.loanOutPlayer);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [offerInputs, setOfferInputs] = useState<Record<string, string>>({});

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
  const window = getTransferWindow(activeSave.world, activeSave.currentRound);
  const negotiations = activeSave.transferNegotiations ?? [];
  const loanDeals = activeSave.loanDeals ?? [];
  const latestNegotiation = (playerId: string) =>
    [...negotiations].reverse().find((n) => n.playerId === playerId);
  const clubById = new Map(activeSave.world.clubs.map((c) => [c.id, c]));
  const targets = activeSave.world.clubs
    .filter((c) => c.id !== club.id)
    .flatMap((c) =>
      c.roster
        .filter((p) => c.roster.filter((x) => x.gender === p.gender).length > 5)
        .map((p) => ({ player: p, seller: c, ask: transferAskPrice(p) })),
    )
    .sort((a, b) => b.ask - a.ask || a.player.lastName.localeCompare(b.player.lastName))
    .slice(0, 9);

  const run = async (fn: () => Promise<{ ok: boolean; message: string }>) => {
    const res = await fn();
    setNotice({ ok: res.ok, text: res.message });
  };

  return (
    <div className="space-y-3">
      <div
        className="km-card flex flex-wrap items-center justify-between gap-3 rounded-lg border"
        style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
      >
        <div>
          <h1 className="text-sm font-extrabold">Transfer Market & Squad Sales</h1>
          <p className="text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
            Sign free agents, buy or loan players in the transfer window, and sell players for funds. AI clubs can buy your players. Squad: {females}F + {males}M. Max 10 per gender.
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

      <div
        className="rounded-lg border p-2.5 text-xs"
        style={{
          backgroundColor: window.open ? 'rgba(34,197,94,0.08)' : 'var(--km-bg-elevated)',
          borderColor: window.open ? 'var(--km-good)' : 'var(--km-border)',
        }}
      >
        <strong style={{ color: window.open ? 'var(--km-good)' : 'var(--km-text-muted)' }}>
          {window.label}
        </strong>{' '}
        <span style={{ color: 'var(--km-text-muted)' }}>· {window.description}</span>
      </div>

      {/* Negotiated transfers */}
      <section
        className="km-card rounded-lg border"
        style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
      >
        <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
          Transfer Targets · Negotiate & Loan
        </h2>
        <p className="mt-1 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
          Make an offer for a player at another club. The club can accept, counter or decline. Loans run until the end
          of the season with a wage share and a minimum playing time promise.
        </p>
        {!window.open ? (
          <p className="mt-2 text-xs" style={{ color: 'var(--km-text-muted)' }}>
            Negotiated transfers and loans are closed outside the transfer window. Free agents stay available.
          </p>
        ) : (
          <div className="mt-2 grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {targets.map(({ player, seller, ask }) => {
              const neg = latestNegotiation(player.id);
              const input = offerInputs[player.id] ?? String(ask);
              return (
                <div
                  key={player.id}
                  className="rounded border p-2 text-[11px]"
                  style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <GenderBadge gender={player.gender} showSymbol={settings.showGenderSymbols} />
                        <strong className="truncate">
                          {player.firstName} {player.lastName}
                        </strong>
                        <RatingPill value={getOverallRating(player)} />
                      </div>
                      <div className="truncate" style={{ color: 'var(--km-text-muted)' }}>
                        {seller.name} · Age {player.age} · Ask €{ask}k
                      </div>
                    </div>
                  </div>
                  <div className="mt-1.5 flex items-center gap-1">
                    <input
                      type="number"
                      min={1}
                      value={input}
                      onChange={(e) =>
                        setOfferInputs((prev) => ({ ...prev, [player.id]: e.target.value }))
                      }
                      aria-label={`Offer fee for ${player.firstName} ${player.lastName}`}
                      className="w-16 rounded border px-1.5 py-0.5 text-[11px]"
                      style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)', color: 'var(--km-text)' }}
                    />
                    <button
                      type="button"
                      onClick={() => void run(() => makeTransferOffer(player.id, Number(input)))}
                      className="rounded border px-2 py-0.5 text-[10px] font-bold"
                      style={{ borderColor: 'var(--km-border)', backgroundColor: 'var(--km-bg-elevated)' }}
                    >
                      Offer €{input || 0}k
                    </button>
                  </div>
                  {neg && neg.status === 'countered' && neg.counterFee !== undefined && (
                    <button
                      type="button"
                      onClick={() => void run(() => acceptTransferCounter(player.id))}
                      className="mt-1 rounded border px-2 py-0.5 text-[10px] font-bold"
                      style={{ borderColor: 'var(--km-good)', color: 'var(--km-good)', backgroundColor: 'var(--km-bg-elevated)' }}
                    >
                      Accept counter €{neg.counterFee}k
                    </button>
                  )}
                  {neg && neg.status !== 'accepted' && (
                    <div className="mt-1 text-[10px]" style={{ color: neg.status === 'declined' ? 'var(--km-bad)' : 'var(--km-text-muted)' }}>
                      {neg.status === 'countered' ? `Countered at €${neg.counterFee}k` : 'Declined'}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      void run(() =>
                        loanInPlayer(
                          player.id,
                          TUNING.transfers.loanMinWageShare,
                          TUNING.transfers.loanMinMinutes,
                        ),
                      )
                    }
                    className="mt-1 rounded border px-2 py-0.5 text-[10px] font-bold"
                    style={{ borderColor: 'var(--km-border)', backgroundColor: 'var(--km-bg-elevated)' }}
                  >
                    Loan in ({TUNING.transfers.loanMinWageShare}% wage · {TUNING.transfers.loanMinMinutes} min)
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {loanDeals.length > 0 && (
        <section
          className="km-card rounded-lg border"
          style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
        >
          <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
            Loan Deals ({loanDeals.length})
          </h2>
          <div className="mt-2 space-y-1">
            {loanDeals.map((loan) => {
              const owner = clubById.get(loan.ownerClubId)?.name ?? loan.ownerClubId;
              const borrower = clubById.get(loan.borrowerClubId)?.name ?? loan.borrowerClubId;
              return (
                <div
                  key={loan.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border p-2 text-[11px]"
                  style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}
                >
                  <span>
                    <strong>{loan.playerName}</strong> · {owner} → {borrower} · {loan.wageSharePct}% wage ·{' '}
                    {Math.round(loan.minutesPlayed)}/{loan.minMinutes} min
                  </span>
                  <span
                    style={{
                      color:
                        loan.borrowerClubId === club.id && loan.minutesPlayed < loan.minMinutes
                          ? 'var(--km-bad)'
                          : 'var(--km-text-muted)',
                    }}
                  >
                    {loan.borrowerClubId === club.id && loan.minutesPlayed < loan.minMinutes
                      ? `Promise behind (penalty €${TUNING.transfers.loanBreachPenalty}k if missed)`
                      : 'On track'}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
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
                      <button
                        type="button"
                        disabled={count <= 5 || injured || !window.open}
                        onClick={() =>
                          void run(() =>
                            loanOutPlayer(
                              p.id,
                              TUNING.transfers.loanMinWageShare,
                              TUNING.transfers.loanMinMinutes,
                            ),
                          )
                        }
                        className="rounded border px-2 py-1 text-[10px] font-bold disabled:opacity-40"
                        style={{ borderColor: 'var(--km-border)', backgroundColor: 'var(--km-bg-elevated)' }}
                        title={
                          !window.open
                            ? 'Transfer window is closed'
                            : injured
                              ? 'Injured players cannot be loaned out'
                              : count <= 5
                                ? 'Keep at least 5 players of each gender'
                                : 'Loan out for the rest of the season'
                        }
                      >
                        Loan out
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
