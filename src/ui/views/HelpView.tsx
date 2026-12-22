const RULE_SECTIONS: Array<{ title: string; points: string[] }> = [
  {
    title: 'The Match',
    points: [
      'A korfball match has two halves of 25 minutes. The team with the most goals wins.',
      'After half time, the teams swap ends.',
      'If a knockout match is tied, golden-goal overtime starts. The next goal wins.',
    ],
  },
  {
    title: 'Vaks (Zones) and Gender Balance',
    points: [
      'Each team fields 8 players: two vaks (zones), each with 2 men and 2 women.',
      'One vak attacks and the other vak defends. They switch roles every 2 goals by both teams combined.',
      'You can set lineups, roles, attack styles and defense styles for Vak 1 and Vak 2 on the Tactics screen.',
    ],
  },
  {
    title: 'Attacking and Defending',
    points: [
      'Korfball has no dribbling and no running with the ball. Players pass and cut to create free shots.',
      'A shot is defended when a same-gender defender is between the shooter and the korf, inside arm reach.',
      'A player may not shoot while defended. A defended shot is a turnover.',
      'The shot clock is 25 seconds. If it runs out, possession turns over.',
    ],
  },
  {
    title: 'Free Passes and 2.5m Penalties',
    points: [
      'A foul gives the other team a free pass. The attacker chooses one of four free-pass plays.',
      'A foul that denies a clear scoring chance gives a 2.5m penalty.',
      'The player who was fouled must take the penalty. If that player is off court, the calmest attacker takes it.',
      'On the court, the penalty area is a 2.5m pill shape around the korf and the penalty spot.',
      'The free-pass area is a 2.5m circle centred on the penalty spot. It shows as a semi-circle inside the pill.',
    ],
  },
  {
    title: 'Substitutions and Timeouts',
    points: [
      'Each team may make up to 8 substitutions. A player can only replace a player of the same gender.',
      'Each team has 2 timeouts. A timeout is a real 1-minute stoppage: the match clock stops while the coach makes changes.',
      'AI coaches also call timeouts and raise pressure when they are behind in the second half.',
    ],
  },
  {
    title: 'Career, Training and Transfers',
    points: [
      'Players gain or lose fitness and form after every match. Low fitness raises injury risk.',
      'Choose a training focus on the Squad screen. Players grow toward their potential, and young players grow faster.',
      'Sign free agents or sell players on the Transfers screen. AI clubs sign free agents and can buy your players.',
      'You earn prize money by league position. The board pays a bonus when you meet the league target and cuts your budget when you miss it. A cup target met pays a sponsor bonus.',
      'Every round you get sponsor income. Home match income grows with the crowd: a higher tier and a better facility bring more fans.',
      'Upgrade your hall and field on the Venue & Fans screen. Each hall level adds 5% to home match income and 8% to home attendance. A rental hall stops at level 3, a lease at 4, your own hall at 5. Building work is only possible off-season, and the crowd can never exceed the seats.',
      'The Calendar screen holds preseason friendlies, the winter break with an optional training camp, and the reserve team report.',
      'A better hall gives more fans and a better youth intake at the start of each season. AI clubs also upgrade their facility.',
      'The board watches your results. Meet targets to raise board confidence. Miss them and it falls. At zero confidence the board sacks you; you can then take a job at a lower club.',
      'After the season, start the next one. Players age, veterans retire and new youth players come in.',
    ],
  },
  {
    title: 'Divisions, Promotion and the Cup',
    points: [
      'The world has two divisions of 10 clubs. The top 2 clubs of Division 2 go up, and the bottom 2 clubs of Division 1 go down.',
      'Division 1 has Top-4 playoffs and a Grand Final. Division 2 has no playoffs: the table winner is champion.',
      'Every cup round is played in a league round. Each round win pays a prize, and the winner and runner-up get a bigger prize.',
      'The board also sets a cup target, based on your club strength.',
      'From season 2, the league champion and the cup winner open the season with the Super Cup.',
      'After the regular season, the 8th club of Division 1 plays the 3rd club of Division 2 in a promotion play-off. The Division 2 club goes up with a win.',
      'The League screen has an Honours & Records tab: all-time titles, cup wins, promotions and top scorers.',
      'A relegated club gets a one-season payment to soften the drop.',
    ],
  },
  {
    title: 'Match Day Controls',
    points: [
      'Space: pause or resume. Keys 1, 2, 3, 4: set match speed (1x, 2x, 4x, 10x). Key T: call a timeout.',
      'Use Live Tactics, Subs and Matchups to change the plan during the match.',
      'Every played match gets a report with key events, stats and ratings on the League screen.',
    ],
  },
];

export function HelpView() {
  return (
    <div className="space-y-3">
      <div
        className="km-card rounded-lg border"
        style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
      >
        <h1 className="text-sm font-extrabold">Korfball Rules & Help</h1>
        <p className="mt-0.5 text-[11px]" style={{ color: 'var(--km-text-muted)' }}>
          A short guide to indoor IKF korfball and the manager controls in this game.
        </p>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {RULE_SECTIONS.map((section) => (
          <section
            key={section.title}
            className="km-card rounded-lg border"
            style={{ backgroundColor: 'var(--km-bg-elevated)', borderColor: 'var(--km-border)' }}
          >
            <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--km-accent)' }}>
              {section.title}
            </h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs" style={{ color: 'var(--km-text)' }}>
              {section.points.map((point, idx) => (
                <li key={idx}>{point}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
