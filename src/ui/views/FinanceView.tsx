import { useState } from 'react';
import {
  SPONSOR_SLOTS,
  SPONSOR_SLOT_LABELS,
  TICKET_PRICE_OPTIONS,
  TUNING,
  defaultBudgetForTier,
  homeCrowd,
  generateSponsorOffers,
  roundMoney,
  ticketPriceOption,
} from '../../engine';
import { useGameStore } from '../../state/gameStore';

export function FinanceView() {
  const activeSave = useGameStore((s) => s.activeSave);
  const getManagedClub = useGameStore((s) => s.getManagedClub);
  const chooseSponsorDeal = useGameStore((s) => s.chooseSponsorDeal);
  const setTicketPrice = useGameStore((s) => s.setTicketPrice);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const club = getManagedClub();
  if (!club || !activeSave) return null;

  const season = activeSave.world.seasonNumber;
  const budget = club.budget ?? defaultBudgetForTier(club.tier);
  const offers = generateSponsorOffers(club, activeSave.world.seed, season);
  const deals = (club.sponsorDeals ?? []).filter((d) => d.seasonNumber === season);
  const dealBySlot = new Map(deals.map((d) => [d.slot, d]));
  const currentTicket = ticketPriceOption(club.ticketPriceId);
  const estimatedAttendance = homeCrowd(club);
  const estimatedGate = roundMoney(
    estimatedAttendance * TUNING.economy.ticketPrice * currentTicket.priceMultiplier,
  );
  const review =
    activeSave.roundReview && activeSave.roundReview.seasonNumber === season
      ? activeSave.roundReview
      : undefined;

  const handleChooseDeal = async (offerId: string) => {
    const res = await chooseSponsorDeal(offerId);
    setNotice({ ok: res.ok, text: res.message });
  };

  const handleTicketPrice = async (id: (typeof TICKET_PRICE_OPTIONS)[number]['id']) => {
    const res = await setTicketPrice(id);
    setNotice({ ok: res.ok, text: res.message });
  };

  return (
    <div className="space-y-3">
      <div
        className="km-card flex flex-wrap items-center justify-between gap-3 rounded-lg border"
        style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
      >
        <div>
          <h1 className="text-sm font-extrabold">Club Finances</h1>
          <p className="text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
            Set your ticket price, sign sponsor deals with targets, and follow the weekly budget report.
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
        {/* Ticket pricing */}
        <section
          className="km-card rounded-lg border"
          style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
        >
          <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
            Ticket Price
          </h2>
          <p className="mt-1 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
            Higher prices earn more per fan but lower attendance. Current estimate: {estimatedAttendance} fans and
            €{estimatedGate}k gate income per home match.
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {TICKET_PRICE_OPTIONS.map((option) => {
              const active = (club.ticketPriceId ?? 'standard') === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => void handleTicketPrice(option.id)}
                  title={option.description}
                  className="rounded border px-2.5 py-1 text-[11px] font-bold"
                  style={{
                    backgroundColor: active ? 'var(--km-accent)' : 'var(--km-surface)',
                    color: active ? 'var(--km-accent-ink)' : 'var(--km-text)',
                    borderColor: 'var(--km-border)',
                  }}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
            {currentTicket.description}
          </p>
        </section>

        {/* Weekly budget report */}
        <section
          className="km-card rounded-lg border"
          style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
        >
          <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
            Weekly Budget Report
          </h2>
          {review ? (
            <div className="mt-2 space-y-1 text-xs">
              <div className="flex justify-between">
                <span>Match income (excl. tickets)</span>
                <strong>€{review.matchIncome ?? 0}k</strong>
              </div>
              <div className="flex justify-between">
                <span>Gate income{review.attendance ? ` (${review.attendance} fans)` : ''}</span>
                <strong>€{review.gateIncome ?? 0}k</strong>
              </div>
              <div className="flex justify-between">
                <span>Sponsor income</span>
                <strong>€{review.sponsorIncome ?? 0}k</strong>
              </div>
              <div className="flex justify-between">
                <span>Hospitality and hall hire</span>
                <strong>{(review.venueIncome ?? 0) < 0 ? '-' : ''}€{Math.abs(review.venueIncome ?? 0)}k</strong>
              </div>
              <div className="flex justify-between">
                <span>Merchandise</span>
                <strong>€{review.merchIncome ?? 0}k</strong>
              </div>
              <div className="flex justify-between border-t pt-1" style={{ borderColor: 'var(--km-border)' }}>
                <span>Total income</span>
                <strong style={{ color: 'var(--km-good)' }}>
                  €{roundMoney((review.matchIncome ?? 0) + (review.gateIncome ?? 0) + (review.sponsorIncome ?? 0) + (review.venueIncome ?? 0) + (review.merchIncome ?? 0))}k
                </strong>
              </div>
              <div className="flex justify-between">
                <span>Player wages</span>
                <strong style={{ color: 'var(--km-bad)' }}>-€{review.wagesPaid}k</strong>
              </div>
              <div className="flex justify-between">
                <span>Venue upkeep and loan</span>
                <strong style={{ color: 'var(--km-bad)' }}>-€{review.upkeep ?? 0}k</strong>
              </div>
              <div className="flex justify-between">
                <span>Staff wages</span>
                <strong style={{ color: 'var(--km-bad)' }}>-€{review.staffWages ?? 0}k</strong>
              </div>
              <div className="flex justify-between border-t pt-1" style={{ borderColor: 'var(--km-border)' }}>
                <span>Net this round</span>
                <strong>
                  €{roundMoney(
                    (review.matchIncome ?? 0) +
                      (review.gateIncome ?? 0) +
                      (review.sponsorIncome ?? 0) +
                      (review.venueIncome ?? 0) +
                      (review.merchIncome ?? 0) -
                      review.wagesPaid -
                      (review.upkeep ?? 0) -
                      (review.staffWages ?? 0),
                  )}k
                </strong>
              </div>
              <div className="flex justify-between">
                <span>Budget after round {review.round}</span>
                <strong style={{ color: 'var(--km-accent)' }}>€{review.budgetAfter}k</strong>
              </div>
              {review.sponsorDealResults && review.sponsorDealResults.length > 0 && (
                <div className="mt-2 border-t pt-1 text-[11px]" style={{ borderColor: 'var(--km-border)' }}>
                  <div className="font-bold">Sponsor deal targets</div>
                  {review.sponsorDealResults.map((r, idx) => (
                    <div key={idx} className="flex justify-between">
                      <span>
                        {r.sponsorName} ({r.label})
                      </span>
                      <strong style={{ color: r.met ? 'var(--km-good)' : 'var(--km-bad)' }}>
                        {r.amount >= 0 ? `+€${r.amount}k` : `-€${Math.abs(r.amount)}k`}
                      </strong>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <p className="mt-2 text-xs" style={{ color: 'var(--km-text-muted)' }}>
              Play a round to see the weekly income and cost breakdown.
            </p>
          )}
        </section>
      </div>

      {/* Sponsor offers */}
      <section
        className="km-card rounded-lg border"
        style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
      >
        <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
          Sponsor Deals · Season {season}
        </h2>
        <p className="mt-1 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
          Pick one offer per sponsor slot. Base money is paid each round. Meet the target to earn the bonus, or miss it
          to pay the cut.
        </p>
        <div className="mt-2 grid gap-2 lg:grid-cols-3">
          {SPONSOR_SLOTS.map((slot) => {
            const signed = dealBySlot.get(slot);
            const slotOffers = offers.filter((o) => o.slot === slot);
            return (
              <div
                key={slot}
                className="rounded border p-2"
                style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold">{SPONSOR_SLOT_LABELS[slot]}</h3>
                  {signed ? (
                    <span className="text-[10px] font-bold" style={{ color: 'var(--km-good)' }}>
                      Signed: {signed.sponsorName}
                    </span>
                  ) : (
                    <span className="text-[10px]" style={{ color: 'var(--km-text-muted)' }}>
                      No deal
                    </span>
                  )}
                </div>
                {signed && (
                  <p className="mt-1 text-[10px]" style={{ color: 'var(--km-text-muted)' }}>
                    Target: {signed.target.label} · +€{signed.bonus}k bonus / -€{signed.penalty}k cut
                  </p>
                )}
                <div className="mt-2 space-y-1.5">
                  {slotOffers.map((offer) => {
                    const current = signed && signed.sponsorName === offer.sponsorName;
                    return (
                      <div
                        key={offer.id}
                        className="rounded border p-2 text-[11px]"
                        style={{
                          borderColor: current ? 'var(--km-good)' : 'var(--km-border)',
                          backgroundColor: 'var(--km-bg-elevated)',
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <strong>{offer.sponsorName}</strong>
                          <span className="font-mono">€{offer.basePerRound}k/rd</span>
                        </div>
                        <div style={{ color: 'var(--km-text-muted)' }}>
                          Target: {offer.target.label}
                        </div>
                        <div style={{ color: 'var(--km-text-muted)' }}>
                          Bonus +€{offer.bonus}k · Missed -€{offer.penalty}k
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleChooseDeal(offer.id)}
                          className="mt-1 rounded border px-2 py-0.5 text-[10px] font-bold"
                          style={{
                            backgroundColor: current ? 'var(--km-good)' : 'var(--km-surface)',
                            color: current ? '#fff' : 'var(--km-text)',
                            borderColor: 'var(--km-border)',
                          }}
                        >
                          {current ? 'Signed' : signed ? 'Switch to this offer' : 'Sign offer'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
