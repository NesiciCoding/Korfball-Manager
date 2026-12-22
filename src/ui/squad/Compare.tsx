import { contractEndOf, getOverallRating, playerWage, type Player } from '../../engine';

/** Two or three players side by side, with the best value of each line marked. */
export function Compare({ players, division, season }: { players: Player[]; division: number; season: number }) {
  const lines: Array<{ label: string; values: number[]; lowerIsBetter?: boolean; neutral?: boolean }> = [
    { label: 'Overall', values: players.map(getOverallRating) },
    { label: 'Potential', values: players.map((p) => p.potential) },
    { label: 'Age', values: players.map((p) => p.age), neutral: true },
    { label: 'Height (cm)', values: players.map((p) => p.heightCm) },
    { label: 'Fitness', values: players.map((p) => p.fitness) },
    { label: 'Form', values: players.map((p) => p.form) },
    { label: 'Morale', values: players.map((p) => p.morale) },
    { label: 'Wage (k€/round)', values: players.map((p) => playerWage(p, division)), lowerIsBetter: true },
    { label: 'Contract until season', values: players.map((p) => contractEndOf(p, season)), neutral: true },
    ...Object.keys(players[0]!.attributes).map((key) => ({
      label: key[0]!.toUpperCase() + key.slice(1),
      values: players.map((p) => p.attributes[key as keyof Player['attributes']]),
    })),
  ];
  return (
    <table className="w-full text-xs">
      <thead>
        <tr>
          <th className="text-left">&nbsp;</th>
          {players.map((p) => (
            <th key={p.id} scope="col" className="px-2 text-right">
              {p.firstName} {p.lastName} ({p.gender})
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {lines.map((line) => {
          const best = line.lowerIsBetter ? Math.min(...line.values) : Math.max(...line.values);
          const tie = line.values.every((v) => v === line.values[0]);
          return (
            <tr key={line.label} className="border-t" style={{ borderColor: 'var(--km-border)' }}>
              <th scope="row" className="py-0.5 text-left font-normal" style={{ color: 'var(--km-text-muted)' }}>
                {line.label}
              </th>
              {line.values.map((v, i) => {
                const isBest = !line.neutral && !tie && v === best;
                return (
                  <td key={players[i]!.id} className="px-2 text-right font-mono tabular-nums" style={isBest ? { color: 'var(--km-good)', fontWeight: 800 } : undefined}>
                    {v}
                    {isBest && <span className="sr-only"> (best)</span>}
                  </td>
                );
              })}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
