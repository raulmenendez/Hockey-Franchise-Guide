import type { CSSProperties, ReactNode, Ref } from 'react';
import { LEAGUE } from '../leagueLogo';
import { inkOn, isHex } from './SeasonMonth';
import '../leagueHero.css';

export interface LeagueFact { id: string; label: string; value: string; /** The team's logo, or its abbreviation on its colour */ logo?: string; abbr: string; color: string;
  /** Stripe beside its colour */ color2?: string; /** Beside the record, with room for it */ name?: string }

const paint = ({ color, color2 }: LeagueFact) => {
  const c = isHex(color) ? color : '#334155';
  return { '--c1': c, '--c2': isHex(color2) ? color2 : '#64748b', '--on': inkOn(c) } as CSSProperties;
};

/**
 * Cover of the real league, with its logo and colours, and of yours, with the ones of your team. The same file in the three apps, like its styles.
 */
export default function LeagueHero({ art, titleRef, real, eyebrow, title, text, facts }: {
  /** What goes on the slanted band: the logo of the league, or the one of your team */
  art: ReactNode; titleRef?: Ref<HTMLHeadingElement>; real: boolean; eyebrow: string; title: string; text: string;
  /** Who leads each conference, and your team */
  facts: LeagueFact[];
}) {
  const vars = { '--lgh-len': title.length, ...(real && { '--lgh-bg': LEAGUE.color, '--lgh-slab': LEAGUE.slab }) } as CSSProperties;
  return (
    <header className={`lgh ${real ? 'lgh-real' : ''}`} style={vars}>
      <div className="lgh-top">
        <span className="lgh-slab" aria-hidden="true" />
        {art}
        <div className="lgh-words">
          <small>{eyebrow}</small>
          <h1 ref={titleRef}>{title}</h1>
          <p>{text}</p>
        </div>
      </div>
      {facts.length > 0 && (
        <ul className="lgh-facts">
          {facts.map((f) => (
            <li key={f.id} style={paint(f)}>
              <span className="lgh-team">{f.logo ? <img src={f.logo} alt={f.abbr} draggable={false} /> : f.abbr}</span>
              <span className="lgh-fact"><small>{f.label}</small><b>{f.name && <span className="lgh-name">{f.name}</span>}{f.value}</b></span>
            </li>
          ))}
        </ul>
      )}
    </header>
  );
}
