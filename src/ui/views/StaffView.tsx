import { useState } from 'react';
import {
  STAFF_ROLES,
  assistantTrainingMultiplier,
  generateStaffCandidates,
  physioInjuryMultiplier,
  physioRecoveryBonus,
  scoutAccuracyBonus,
  staffMembers,
  staffWageBill,
  youthTrainerQualityBoost,
} from '../../engine';
import { useGameStore } from '../../state/gameStore';

export function StaffView() {
  const activeSave = useGameStore((s) => s.activeSave);
  const getManagedClub = useGameStore((s) => s.getManagedClub);
  const hireStaff = useGameStore((s) => s.hireStaff);
  const fireStaff = useGameStore((s) => s.fireStaff);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const club = getManagedClub();
  if (!club || !activeSave) return null;

  const season = activeSave.world.seasonNumber;
  const staff = staffMembers(club);
  const candidates = generateStaffCandidates(activeSave.world.seed, season);
  const staffWage = staffWageBill(club);

  const run = async (fn: () => Promise<{ ok: boolean; message: string }>) => {
    const res = await fn();
    setNotice({ ok: res.ok, text: res.message });
  };

  const effectRows = [
    ['Assistant training bonus', `+${Math.round((assistantTrainingMultiplier(club) - 1) * 100)}%`],
    ['Physio recovery bonus', `+${physioRecoveryBonus(club)} fitness per round`],
    ['Physio injury reduction', `${Math.round((1 - physioInjuryMultiplier(club)) * 100)}%`],
    ['Scout accuracy bonus', `-${scoutAccuracyBonus(club)} potential error`],
    ['Youth trainer quality boost', `+${youthTrainerQualityBoost(club)} intake tier${youthTrainerQualityBoost(club) === 1 ? '' : 's'}`],
  ];

  return (
    <div className="space-y-3">
      <div
        className="km-card flex flex-wrap items-center justify-between gap-3 rounded-lg border"
        style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
      >
        <div>
          <h1 className="text-sm font-extrabold">Club Staff</h1>
          <p className="text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
            Hire one specialist per role. Staff effects are modest and their wages are paid every round.
          </p>
        </div>
        <div
          className="rounded-md border px-3 py-1.5 text-right"
          style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}
        >
          <div className="text-[10px] uppercase" style={{ color: 'var(--km-text-muted)' }}>
            Staff Wages
          </div>
          <div className="font-mono text-lg font-black" style={{ color: 'var(--km-accent)' }}>
            €{staffWage}k/rd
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

      <section
        className="km-card rounded-lg border"
        style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
      >
        <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
          Current Effects
        </h2>
        <div className="mt-2 grid gap-1 text-xs sm:grid-cols-2 lg:grid-cols-3">
          {effectRows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-2">
              <span style={{ color: 'var(--km-text-muted)' }}>{label}</span>
              <strong>{value}</strong>
            </div>
          ))}
        </div>
        {staff.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1 text-[10px]">
            {staff.map((member) => (
              <span
                key={member.id}
                className="rounded border px-1.5 py-0.5"
                style={{ borderColor: 'var(--km-border)', color: 'var(--km-text-muted)' }}
              >
                {member.name} · {STAFF_ROLES.find((r) => r.id === member.role)?.label ?? member.role} ({member.rating}/5, €
                {member.weeklyWage}k/rd)
              </span>
            ))}
          </div>
        )}
      </section>

      <div className="grid gap-3 md:grid-cols-2">
        {STAFF_ROLES.map((role) => {
          const current = staff.find((s) => s.role === role.id);
          const roleCandidates = candidates.filter((c) => c.role === role.id);
          return (
            <section
              key={role.id}
              className="km-card rounded-lg border"
              style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-text-muted)' }}>
                    {role.label}
                  </h2>
                  <p className="mt-1 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
                    {role.description}
                  </p>
                </div>
                {current && (
                  <button
                    type="button"
                    onClick={() => void run(() => fireStaff(current.id))}
                    className="rounded border px-2 py-0.5 text-[10px] font-bold"
                    style={{ borderColor: 'var(--km-bad)', color: 'var(--km-bad)', backgroundColor: 'var(--km-surface)' }}
                  >
                    Fire
                  </button>
                )}
              </div>

              {current ? (
                <div
                  className="mt-2 rounded border p-2 text-xs"
                  style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-good)' }}
                >
                  <strong>{current.name}</strong> · Rating {current.rating}/5 · €{current.weeklyWage}k per round
                </div>
              ) : (
                <div className="mt-2 space-y-1.5">
                  {roleCandidates.map((candidate) => (
                    <div
                      key={candidate.id}
                      className="flex items-center justify-between gap-2 rounded border p-2 text-xs"
                      style={{ backgroundColor: 'var(--km-surface)', borderColor: 'var(--km-border)' }}
                    >
                      <div>
                        <strong>{candidate.name}</strong>
                        <div className="text-[10px]" style={{ color: 'var(--km-text-muted)' }}>
                          Rating {candidate.rating}/5 · €{candidate.weeklyWage}k per round
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void run(() => hireStaff(candidate.id))}
                        className="rounded border px-2 py-0.5 text-[10px] font-bold"
                        style={{ borderColor: 'var(--km-border)', backgroundColor: 'var(--km-bg-elevated)' }}
                      >
                        Hire €{candidate.weeklyWage}k
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>

      <p className="text-[10px]" style={{ color: 'var(--km-text-muted)' }}>
        Staff wages are shown in the weekly budget report on the Finances page. Staff ratings run from 1 to 5 and
        higher ratings cost more per week. Maximum staff budget is checked against your club budget.
        {' '}
        (Current budget effect is included in each round wage bill.)
      </p>
    </div>
  );
}
