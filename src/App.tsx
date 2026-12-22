import { useEffect, type ReactNode } from 'react';
import { useGameStore, type NavTab } from './state/gameStore';
import { AppShell } from './ui/layout/AppShell';
import { AcademyView } from './ui/views/AcademyView';
import { DashboardView } from './ui/views/DashboardView';
import { FinanceView } from './ui/views/FinanceView';
import { HelpView } from './ui/views/HelpView';
import { HistoryView } from './ui/views/HistoryView';
import { LeagueView } from './ui/views/LeagueView';
import { MatchDayView } from './ui/views/MatchDayView';
import { NewCareerView } from './ui/views/NewCareerView';
import { SettingsView } from './ui/views/SettingsView';
import { SquadView } from './ui/views/SquadView';
import { StaffView } from './ui/views/StaffView';
import { TacticsView } from './ui/views/TacticsView';
import { TransfersView } from './ui/views/TransfersView';
import { CalendarView } from './ui/views/CalendarView';
import { VenueView } from './ui/views/VenueView';

/** Add a new screen by adding one line here. The tab id type keeps it in sync with the sidebar. */
const VIEWS: Record<NavTab, () => ReactNode> = {
  dashboard: () => <DashboardView />,
  squad: () => <SquadView />,
  tactics: () => <TacticsView />,
  match: () => <MatchDayView />,
  transfers: () => <TransfersView />,
  finances: () => <FinanceView />,
  venue: () => <VenueView />,
  calendar: () => <CalendarView />,
  academy: () => <AcademyView />,
  staff: () => <StaffView />,
  league: () => <LeagueView />,
  history: () => <HistoryView />,
  help: () => <HelpView />,
  settings: () => <SettingsView />,
};

export default function App() {
  const hydrated = useGameStore((s) => s.hydrated);
  const hydrate = useGameStore((s) => s.hydrate);
  const activeSave = useGameStore((s) => s.activeSave);
  const activeTab = useGameStore((s) => s.activeTab);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  if (!hydrated) {
    return (
      <div
        className="flex h-screen w-screen items-center justify-center text-sm font-semibold"
        style={{ backgroundColor: 'var(--km-bg)', color: 'var(--km-text-muted)' }}
      >
        Loading Korfball Manager…
      </div>
    );
  }

  if (!activeSave) {
    return <NewCareerView />;
  }

  return (
    <AppShell>{VIEWS[activeTab]?.()}</AppShell>
  );
}
