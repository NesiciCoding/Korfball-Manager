import { useState } from 'react';
import { affiliateClassName, callUpBlock, callUpSources, familyTeams, getOverallRating } from '../../engine';
import { useGameStore } from '../../state/gameStore';

/** The other teams of the club, with call-ups from the teams below the managed one. */
export function ClubTeams() {
  const activeSave = useGameStore((s) => s.activeSave);
  const callUpPlayer = useGameStore((s) => s.callUpPlayer);
  const [open, setOpen] = useState<string | null>(null);
  if (!activeSave) return null;
  const { world, managedClubId } = activeSave;
  // First team at the top, then down the pathway.
  const order = familyTeams(world.pyramid, managedClubId).map((t) => t.id).reverse();
  const teams = [...(world.affiliates ?? [])].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  if (teams.length === 0) return null;
  const sources = new Set(callUpSources(world, managedClubId).map((c) => c.id));
  const muted = { color: 'var(--km-text-muted)' };

  return (
    <section
      className="km-card rounded-lg border"
      style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
      aria-label="Club teams"
    >
      <h2 className="text-xs font-bold uppercase tracking-wider" style={muted}>
        Club Teams
      </h2>
      <p className="mt-1 text-[11px]" style={muted}>
        Players who are too old for a youth team move up to the next team of the club. You can call up players from the
        teams below yours.
      </p>
      <div className="mt-2 space-y-1.5">
        {teams.map((team) => {
          const average = team.roster.reduce((sum, p) => sum + getOverallRating(p), 0) / Math.max(1, team.roster.length);
          const expanded = open === team.id;
          return (
            <div key={team.id} className="rounded border p-2" style={{ borderColor: 'var(--km-border)', backgroundColor: 'var(--km-surface)' }}>
              <button
                type="button"
                aria-expanded={expanded}
                onClick={() => setOpen(expanded ? null : team.id)}
                className="flex w-full flex-wrap items-center justify-between gap-2 text-left text-xs"
              >
                <span className="font-bold">{team.name}</span>
                <span className="text-[11px]" style={muted}>
                  {affiliateClassName(world, team)} · {team.roster.length} players · average {Math.round(average)}
                </span>
              </button>
              {expanded && (
                <ul className="mt-2 space-y-1">
                  {[...team.roster]
                    .sort((a, b) => getOverallRating(b) - getOverallRating(a))
                    .map((p) => {
                      const block = sources.has(team.id) ? callUpBlock(world, managedClubId, p.id) : null;
                      return (
                        <li key={p.id} className="flex items-center justify-between gap-2 text-[11px]">
                          <span>
                            {p.firstName} {p.lastName}{' '}
                            <span style={muted}>
                              {p.gender} · {p.age} · {getOverallRating(p)}
                            </span>
                          </span>
                          {sources.has(team.id) && (
                            <button
                              type="button"
                              disabled={Boolean(block)}
                              title={block ?? undefined}
                              onClick={() => void callUpPlayer(p.id)}
                              className="rounded border px-2 py-0.5 font-bold disabled:opacity-40"
                              style={{ borderColor: 'var(--km-border)' }}
                            >
                              Call up
                            </button>
                          )}
                        </li>
                      );
                    })}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
