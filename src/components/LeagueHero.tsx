import type { CSSProperties } from 'react';
import { LEAGUE } from '../leagueLogo';
import '../leagueHero.css';

export interface LeagueFact { id: string; label: string; value: string; /** The team's logo, or its abbreviation on its colour */ logo?: string; abbr: string; color: string }

/**
 * Cover of the real league and of yours once the player imports the logo of the league: the real one in its colours,
 * yours in the ones of your team. The same file in the three apps, like its styles.
 */
export default function LeagueHero({ logo, real, eyebrow, title, text, facts }: {
  logo: string; real: boolean; eyebrow: string; title: string; text: string;
  /** Who leads each conference, and your team */
  facts: LeagueFact[];
}) {
  const vars = { '--lgh-len': title.length, ...(real && { '--lgh-bg': LEAGUE.color, '--lgh-slab': LEAGUE.slab }) } as CSSProperties;
  return (
    <header className="lgh" style={vars}>
      <div className="lgh-top">
        <span className="lgh-slab" aria-hidden="true" />
        <img className="lgh-logo" src={logo} alt={LEAGUE.name} draggable={false} />
        <div className="lgh-words">
          <small>{eyebrow}</small>
          <h1>{title}</h1>
          <p>{text}</p>
        </div>
      </div>
      {facts.length > 0 && (
        <ul className="lgh-facts">
          {facts.map((f) => (
            <li key={f.id}>
              <span className="lgh-team" style={f.logo ? undefined : { background: f.color }}>{f.logo ? <img src={f.logo} alt={f.abbr} draggable={false} /> : f.abbr}</span>
              <span className="lgh-fact"><small>{f.label}</small><b>{f.value}</b></span>
            </li>
          ))}
        </ul>
      )}
    </header>
  );
}
