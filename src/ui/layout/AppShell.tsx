import { useState, type ReactNode } from 'react';
import { findClubById, getLeagueForClub } from '../../engine';
import { useGameStore, type NavTab } from '../../state/gameStore';
import { ClubBadge } from '../components/Badges';
import {
  IconClose,
  IconCoin,
  IconDashboard,
  IconHelp,
  IconHistory,
  IconKorf,
  IconPlay,
  IconSave,
  IconSettings,
  IconTactics,
  IconTrophy,
  IconUsers,
} from '../components/Icons';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: (p: { size?: number }) => ReactNode }> = [
  { id: 'dashboard', label: 'Dashboard', icon: (p) => <IconDashboard {...p} /> },
  { id: 'squad', label: 'Squad', icon: (p) => <IconUsers {...p} /> },
  { id: 'tactics', label: 'Tactics', icon: (p) => <IconTactics {...p} /> },
  { id: 'match', label: 'Match Day', icon: (p) => <IconPlay {...p} /> },
  { id: 'transfers', label: 'Transfers', icon: (p) => <IconCoin {...p} /> },
  { id: 'finances', label: 'Finances', icon: (p) => <IconCoin {...p} /> },
  { id: 'venue', label: 'Venue & Fans', icon: (p) => <IconKorf {...p} /> },
  { id: 'calendar', label: 'Calendar', icon: (p) => <IconHistory {...p} /> },
  { id: 'academy', label: 'Academy', icon: (p) => <IconUsers {...p} /> },
  { id: 'staff', label: 'Staff', icon: (p) => <IconTactics {...p} /> },
  { id: 'league', label: 'League', icon: (p) => <IconTrophy {...p} /> },
  { id: 'history', label: 'History', icon: (p) => <IconHistory {...p} /> },
  { id: 'help', label: 'Rules & Help', icon: (p) => <IconHelp {...p} /> },
  { id: 'settings', label: 'Settings & Saves', icon: (p) => <IconSettings {...p} /> },
];

export function AppShell({ children }: { children: ReactNode }) {
  const activeTab = useGameStore((s) => s.activeTab);
  const setActiveTab = useGameStore((s) => s.setActiveTab);
  const activeSave = useGameStore((s) => s.activeSave);
  const getManagedClub = useGameStore((s) => s.getManagedClub);
  const getNextFixture = useGameStore((s) => s.getNextFixtureForManagedClub);
  const launchMatchDay = useGameStore((s) => s.launchMatchDay);
  const saveNow = useGameStore((s) => s.saveNow);
  const statusMessage = useGameStore((s) => s.statusMessage);
  const clearStatus = useGameStore((s) => s.clearStatus);
  const exitToMenu = useGameStore((s) => s.exitToMenu);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const club = getManagedClub();
  const nextFixture = getNextFixture();
  const oppClub =
    nextFixture && activeSave
      ? findClubById(
          activeSave.world,
          nextFixture.homeClubId === club?.id ? nextFixture.awayClubId : nextFixture.homeClubId,
        )
      : undefined;

  if (!activeSave || !club) return null;
  const leagueComp = getLeagueForClub(activeSave.world, club.id);
  const leagueName = leagueComp.name;
  const totalRegularRounds = leagueComp.schedule.totalRegularRounds;

  return (
    <div className="flex h-screen w-screen overflow-hidden" style={{ backgroundColor: 'var(--km-bg)', color: 'var(--km-text)' }}>
      {mobileNavOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 z-40 bg-black/50 md:hidden"
        />
      )}
      {/* Sidebar Navigation */}
      <aside
        aria-label="Primary navigation"
        className={`flex shrink-0 flex-col border-r transition-all duration-150 max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-50 max-md:w-56 max-md:bg-[var(--km-bg-elevated)] ${
          mobileNavOpen ? '' : 'max-md:hidden'
        } ${sidebarOpen ? 'w-56' : 'w-14'}`}
        style={{
          backgroundColor: 'var(--km-bg-elevated)',
          borderColor: 'var(--km-border)',
        }}
      >
        <div
          className="flex h-12 items-center justify-between border-b px-3"
          style={{ borderColor: 'var(--km-border)' }}
        >
          <div className="flex items-center gap-2 overflow-hidden">
            <span
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md"
              style={{ backgroundColor: 'var(--km-accent)', color: 'var(--km-accent-ink)' }}
            >
              <IconKorf size={16} />
            </span>
            {sidebarOpen && (
              <span className="truncate text-sm font-bold tracking-tight">Korfball Manager</span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen((o) => !o)}
            className="rounded p-1 text-xs hover:opacity-80"
            style={{ color: 'var(--km-text-muted)' }}
            aria-label={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
            title={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
          >
            {sidebarOpen ? '‹' : '›'}
          </button>
        </div>

        {/* Managed club header */}
        <div className="border-b p-2.5" style={{ borderColor: 'var(--km-border)' }}>
          <div className="flex items-center gap-2 overflow-hidden">
            <ClubBadge identity={club.identity} size={30} />
            {sidebarOpen && (
              <div className="min-w-0">
                <div className="truncate text-xs font-bold">{club.name}</div>
                <div className="truncate text-[10px]" style={{ color: 'var(--km-text-muted)' }}>
                  {activeSave.managerName} · {club.identity.city}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Nav Links */}
        <nav className="flex-1 space-y-0.5 overflow-y-auto p-2">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileNavOpen(false);
                }}
                aria-current={active ? 'page' : undefined}
                title={item.label}
                className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-xs font-semibold transition-colors"
                style={{
                  backgroundColor: active ? 'var(--km-accent)' : 'transparent',
                  color: active ? 'var(--km-accent-ink)' : 'var(--km-text)',
                }}
              >
                <span className="shrink-0">{item.icon({ size: 15 })}</span>
                {sidebarOpen && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {/* Bottom quick actions */}
        <div className="space-y-1 border-t p-2" style={{ borderColor: 'var(--km-border)' }}>
          <button
            type="button"
            onClick={() => void saveNow()}
            className="flex w-full items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors hover:opacity-90"
            style={{
              backgroundColor: 'var(--km-surface)',
              borderColor: 'var(--km-border)',
              color: 'var(--km-text)',
            }}
            title="Save now to IndexedDB"
          >
            <IconSave size={14} />
            {sidebarOpen && <span>Quick Save</span>}
          </button>
          {sidebarOpen && (
            <button
              type="button"
              onClick={exitToMenu}
              className="w-full rounded-md px-2.5 py-1 text-left text-[11px] transition-colors hover:underline"
              style={{ color: 'var(--km-text-muted)' }}
            >
              Switch / New Career
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Cockpit Bar */}
        <header
          className="flex h-12 shrink-0 items-center justify-between gap-3 border-b px-4"
          style={{
            backgroundColor: 'var(--km-bg-elevated)',
            borderColor: 'var(--km-border)',
          }}
        >
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen((o) => !o)}
              aria-label="Open navigation menu"
              className="shrink-0 rounded border px-2 py-1 text-sm md:hidden"
              style={{ borderColor: 'var(--km-border)', backgroundColor: 'var(--km-surface)' }}
            >
              ☰
            </button>
            <span
              className="hidden min-w-0 truncate text-xs font-semibold uppercase tracking-wider sm:inline"
              style={{ color: 'var(--km-text-muted)' }}
            >
              {leagueName} · Season {activeSave.world.seasonNumber}
            </span>
            <span
              className="shrink-0 rounded px-2 py-0.5 font-mono text-[11px] font-bold whitespace-nowrap"
              style={{ backgroundColor: 'var(--km-surface)', border: '1px solid var(--km-border)' }}
            >
              {nextFixture
                ? nextFixture.stage === 'regular'
                  ? `ROUND ${nextFixture.round}/${totalRegularRounds}`
                  : nextFixture.stage === 'continental_cup'
                    ? `CONTINENTAL · ${nextFixture.label ?? 'Knockout'}`
                    : nextFixture.stage === 'cup'
                      ? `CUP · ${nextFixture.label ?? 'Cup'}`
                      : nextFixture.stage === 'supercup'
                      ? 'SUPER CUP'
                      : nextFixture.stage === 'promotion_playoff'
                        ? 'PROMOTION PLAY-OFF'
                        : nextFixture.label ?? 'PLAYOFFS'
                : 'SEASON COMPLETE'}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {statusMessage && (
              <div
                role="status"
                className="hidden items-center gap-1.5 rounded border px-2 py-1 text-[11px] sm:flex"
                style={{
                  backgroundColor: 'var(--km-surface)',
                  borderColor: 'var(--km-border)',
                  color: 'var(--km-text)',
                }}
                title={statusMessage}
              >
                <span className="max-w-[180px] truncate lg:max-w-[260px]">{statusMessage}</span>
                <button
                  type="button"
                  onClick={clearStatus}
                  aria-label="Dismiss status message"
                  style={{ color: 'var(--km-text-muted)' }}
                >
                  <IconClose size={12} />
                </button>
              </div>
            )}

            {nextFixture && (
              <button
                type="button"
                onClick={() => launchMatchDay(nextFixture.id)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold whitespace-nowrap shadow-sm transition-transform active:scale-[0.98]"
                style={{
                  backgroundColor: 'var(--km-accent)',
                  color: 'var(--km-accent-ink)',
                }}
              >
                <IconPlay size={12} />
                <span>
                  {activeTab === 'match'
                    ? 'Match Live'
                    : oppClub
                      ? `Play vs ${oppClub.identity.code}`
                      : 'Play Match'}
                </span>
              </button>
            )}
          </div>
        </header>

        <main className="min-h-0 flex-1 overflow-y-auto p-3 md:p-4">{children}</main>
      </div>
    </div>
  );
}
