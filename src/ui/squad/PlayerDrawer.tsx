import { useState } from 'react';
import {
  contractEndOf,
  getOverallRating,
  isContractExpired,
  PLAYER_TRAIT_INFO,
  playerWage,
  renewalWageDemand,
  TRAINING_OPTIONS,
  TUNING,
  type Club,
  type Player,
  type PlayerAttributes,
  type TrainingFocus,
} from '../../engine';
import { useGameStore } from '../../state/gameStore';
import { GenderBadge, RoleTag } from '../components/Badges';
import { IconClose } from '../components/Icons';

interface Props {
  player: Player;
  club: Club;
  onLoan: boolean;
  onClose: () => void;
  onSell: () => void;
}

/** Everything about one player. A bottom sheet on phones, a side panel on wider screens. */
export function PlayerDrawer({ player: selectedPlayer, club, onLoan, onClose, onSell }: Props) {
  const activeSave = useGameStore((s) => s.activeSave)!;
  const settings = useGameStore((s) => s.settings);
  const renewPlayerContract = useGameStore((s) => s.renewPlayerContract);
  const setPlayerTrainingFocus = useGameStore((s) => s.setPlayerTrainingFocus);
  const [contractNotice, setContractNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [trainingNotice, setTrainingNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const seasonNumber = activeSave.world.seasonNumber;
  const selectedSeason = activeSave.seasonPlayerStats[selectedPlayer.id];
  const selectedStartAttrs = activeSave.seasonStartAttributes?.[selectedPlayer.id];
  const selectedContractEnd = contractEndOf(selectedPlayer, seasonNumber);
  const selectedWageDemand = renewalWageDemand(selectedPlayer, club.division, selectedSeason);
  const squadFocusLabel = TRAINING_OPTIONS.find((o) => o.id === (club.trainingFocus ?? 'balanced'))?.label ?? 'Balanced';
  const handleRenew = async (playerId: string) => {
    const res = await renewPlayerContract(playerId);
    setContractNotice({ ok: res.ok, text: res.message });
  };
  const handlePersonalFocus = async (playerId: string, focus: TrainingFocus | null) => {
    const res = await setPlayerTrainingFocus(playerId, focus);
    setTrainingNotice({ ok: res.ok, text: res.message });
  };

  return (
    <aside
      aria-label="Player detail panel"
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
      className="fixed inset-x-0 bottom-0 z-30 flex max-h-[75vh] flex-col overflow-y-auto rounded-t-xl border p-3.5 shadow-2xl md:static md:z-auto md:max-h-none md:w-72 md:shrink-0 md:rounded-lg md:shadow-none"
      style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
    >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5">
                <GenderBadge gender={selectedPlayer.gender} showSymbol={settings.showGenderSymbols} />
                <RoleTag role={selectedPlayer.preferredRole} />
              </div>
              <h3 className="mt-1.5 text-base font-extrabold">
                {selectedPlayer.firstName} {selectedPlayer.lastName}
              </h3>
              <p className="text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                Age {selectedPlayer.age} · {selectedPlayer.heightCm} cm · Pot {selectedPlayer.potential}
                {selectedPlayer.injuryMatches > 0 ? ` · INJURED (${selectedPlayer.injuryMatches} matches)` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close player detail"
              className="rounded p-1 hover:opacity-80"
              style={{ color: 'var(--km-text-muted)' }}
            >
              <IconClose size={15} />
            </button>
          </div>

          <div className="mt-3 flex items-center justify-between rounded border p-2.5" style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}>
            <div>
              <div className="text-[10px] uppercase" style={{ color: 'var(--km-text-muted)' }}>Overall</div>
              <div className="font-mono text-2xl font-black">{getOverallRating(selectedPlayer)}</div>
            </div>
            <div className="text-right text-xs">
              <div>Fitness: <strong>{selectedPlayer.fitness}%</strong></div>
              <div>Form: <strong>{selectedPlayer.form}</strong></div>
              <div>
                Morale: <strong>{selectedPlayer.morale}</strong>
                {selectedPlayer.morale < TUNING.morale.lowThreshold && (
                  <span style={{ color: 'var(--km-bad)' }}> low</span>
                )}
              </div>
            </div>
          </div>

          {selectedPlayer.traits && selectedPlayer.traits.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {selectedPlayer.traits.map((trait) => (
                <span
                  key={trait}
                  title={PLAYER_TRAIT_INFO[trait].description}
                  className="rounded border px-1.5 py-0.5 text-[10px] font-bold"
                  style={{
                    backgroundColor: 'var(--km-surface)',
                    borderColor: 'var(--km-accent)',
                    color: 'var(--km-accent)',
                  }}
                >
                  {PLAYER_TRAIT_INFO[trait].label}
                </span>
              ))}
            </div>
          )}

          <div className="mt-2 rounded border p-2.5 text-[11px]" style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
                This season
              </span>
              <span className="font-mono text-[10px]" style={{ color: 'var(--km-text-muted)' }}>
                Wage €{playerWage(selectedPlayer, club.division)}k/round
              </span>
            </div>
            {selectedSeason && selectedSeason.matches > 0 ? (
              <div className="mt-1.5 grid grid-cols-3 gap-1 text-center">
                {([
                  ['Matches', selectedSeason.matches],
                  ['Goals', selectedSeason.goals],
                  ['Assists', selectedSeason.assists],
                  ['Rebounds', selectedSeason.rebounds],
                  ['Steals', selectedSeason.steals],
                  ['Avg rating', (selectedSeason.ratingSum / selectedSeason.matches).toFixed(2)],
                ] as Array<[string, number | string]>).map(([label, value]) => (
                  <div key={label} className="rounded px-1 py-0.5" style={{ backgroundColor: 'var(--km-bg-elevated)' }}>
                    <div className="font-mono text-xs font-bold">{value}</div>
                    <div className="text-[9px]" style={{ color: 'var(--km-text-muted)' }}>{label}</div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-1 text-[10px]" style={{ color: 'var(--km-text-muted)' }}>
                No matches played yet this season.
              </div>
            )}
            <div className="mt-1.5 text-[10px]" style={{ color: 'var(--km-text-muted)' }}>
              {getOverallRating(selectedPlayer)} OVR · potential {selectedPlayer.potential}
              {selectedPlayer.potential > getOverallRating(selectedPlayer)
                ? ` (${selectedPlayer.potential - getOverallRating(selectedPlayer)} room to grow)`
                : ' (at potential)'}
              {selectedStartAttrs ? ' · +/− shows change since season start' : ''}
            </div>
          </div>

          <div className="mt-2 rounded border p-2.5 text-[11px]" style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
                Training plan
              </span>
              <span className="font-mono text-[10px]" style={{ color: 'var(--km-text-muted)' }}>
                {selectedPlayer.trainingFocus ? 'Personal' : `Squad: ${squadFocusLabel}`}
              </span>
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1">
              <button
                type="button"
                aria-pressed={!selectedPlayer.trainingFocus}
                onClick={() => void handlePersonalFocus(selectedPlayer.id, null)}
                className="rounded border px-2 py-0.5 text-[10px] font-bold"
                style={{
                  backgroundColor: !selectedPlayer.trainingFocus ? 'var(--km-accent)' : 'var(--km-bg-elevated)',
                  color: !selectedPlayer.trainingFocus ? 'var(--km-accent-ink)' : 'var(--km-text)',
                  borderColor: !selectedPlayer.trainingFocus ? 'var(--km-accent)' : 'var(--km-border)',
                }}
              >
                Squad
              </button>
              {TRAINING_OPTIONS.map((o) => {
                const active = selectedPlayer.trainingFocus === o.id;
                return (
                  <button
                    key={o.id}
                    type="button"
                    title={o.description}
                    aria-pressed={active}
                    onClick={() => void handlePersonalFocus(selectedPlayer.id, o.id)}
                    className="rounded border px-2 py-0.5 text-[10px] font-bold"
                    style={{
                      backgroundColor: active ? 'var(--km-accent)' : 'var(--km-bg-elevated)',
                      color: active ? 'var(--km-accent-ink)' : 'var(--km-text)',
                      borderColor: active ? 'var(--km-accent)' : 'var(--km-border)',
                    }}
                  >
                    {o.label}
                  </button>
                );
              })}
            </div>
            <div className="mt-1 text-[10px]" style={{ color: 'var(--km-text-muted)' }}>
              {selectedPlayer.trainingFocus
                ? TRAINING_OPTIONS.find((o) => o.id === selectedPlayer.trainingFocus)?.description
                : 'Follows the club focus. Pick a focus for a personal plan.'}
            </div>
            {trainingNotice && (
              <div
                role="status"
                className="mt-1.5 text-[10px] font-semibold"
                style={{ color: trainingNotice.ok ? 'var(--km-good)' : 'var(--km-bad)' }}
              >
                {trainingNotice.text}
              </div>
            )}
          </div>

          <div className="mt-2 rounded border p-2.5 text-[11px]" style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
                Contract
              </span>
              <span className="font-mono text-[11px] font-bold">
                Until S{selectedContractEnd}
                {isContractExpired(selectedPlayer, seasonNumber)
                  ? ' (expires after this season)'
                  : selectedContractEnd - seasonNumber <= 1
                    ? ' (expires next off-season)'
                    : ''}
              </span>
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <span style={{ color: 'var(--km-text-muted)' }}>
                Renewal ask: <strong>€{selectedWageDemand}k</strong> per round
              </span>
              <button
                type="button"
                disabled={onLoan}
                onClick={() => void handleRenew(selectedPlayer.id)}
                className="rounded px-2.5 py-1 text-[11px] font-bold disabled:opacity-40"
                style={{ backgroundColor: 'var(--km-accent)', color: 'var(--km-accent-ink)' }}
              >
                Offer renewal
              </button>
            </div>
            {selectedPlayer.morale < TUNING.morale.lowThreshold && (
              <div className="mt-1.5 text-[10px]" style={{ color: 'var(--km-bad)' }}>
                Low morale: form and training drop, and the player asks for a bigger wage to renew.
              </div>
            )}
            {contractNotice && (
              <div
                role="status"
                className="mt-1.5 text-[10px] font-semibold"
                style={{ color: contractNotice.ok ? 'var(--km-good)' : 'var(--km-bad)' }}
              >
                {contractNotice.text}
              </div>
            )}
          </div>

          <h4 className="mt-4 text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
            Attributes
          </h4>
          <div className="mt-1.5 space-y-1.5">
            {Object.entries(selectedPlayer.attributes).map(([key, val]) => {
              const startVal = selectedStartAttrs?.[key as keyof PlayerAttributes];
              const delta = startVal !== undefined ? val - startVal : 0;
              return (
              <div key={key} className="space-y-0.5 text-[11px]">
                <div className="flex justify-between capitalize">
                  <span style={{ color: 'var(--km-text-muted)' }}>{key}</span>
                  <span className="font-mono font-bold">
                    {val}
                    {delta !== 0 && (
                      <span
                        className="ml-1 text-[10px]"
                        style={{ color: delta > 0 ? 'var(--km-good)' : 'var(--km-bad)' }}
                      >
                        {delta > 0 ? `+${delta}` : delta}
                      </span>
                    )}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ backgroundColor: 'var(--km-surface)' }}>
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${val}%`,
                      backgroundColor:
                        val >= 75 ? 'var(--km-good)' : val >= 60 ? 'var(--km-accent)' : 'var(--km-bad)',
                    }}
                  />
                </div>
              </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onSell}
            disabled={onLoan}
            className="mt-4 shrink-0 rounded border px-3 py-1.5 text-[11px] font-bold disabled:opacity-40"
            style={{ borderColor: 'var(--km-bad)', color: 'var(--km-bad)' }}
          >
            {onLoan ? 'On loan: cannot be sold or renewed' : 'Sell player…'}
          </button>
    </aside>
  );
}
