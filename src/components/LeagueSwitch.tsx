import type { CSSProperties, ReactNode } from 'react';
import { LEAGUE } from '../leagueLogo';
import '../leagueSwitch.css';

/**
 * Heading of the real league and of yours once the player imports the logo of the league: the two side by side, the one
 * on screen lit, and a tap goes to the other. The same file in the three apps, like its styles.
 */
export default function LeagueSwitch({ logo, real, mine, crest, onReal, onMine }: {
  logo: string;
  /** The real league; none from the second season on, when yours goes alone with the logo */
  real?: { title: string; text: string; on: boolean };
  mine: { title: string; text: string; on: boolean };
  /** Your team's logo */
  crest?: ReactNode;
  onReal: () => void; onMine: () => void;
}) {
  const img = <img className="lgs-logo" src={logo} alt={LEAGUE.name} draggable={false} />;
  const words = (x: { title: string; text: string }) => <span className="lgs-words"><b>{x.title}</b><small>{x.text}</small></span>;
  const title = real?.on ? real.title : mine.title;
  return (
    <header className={`lgs ${real ? '' : 'lgs-one'}`} style={{ '--lgs-real': LEAGUE.color } as CSSProperties}>
      <h1 className="sr-only">{title}</h1>
      {real ? (
        <>
          <button type="button" className={`lgs-real ${real.on ? 'on' : ''}`} aria-current={real.on ? 'page' : undefined} onClick={onReal}>{img}{words(real)}</button>
          <button type="button" className={`lgs-mine ${mine.on ? 'on' : ''}`} aria-current={mine.on ? 'page' : undefined} onClick={onMine}>{words(mine)}{crest}</button>
        </>
      ) : (
        <div className="lgs-mine on">{img}{words(mine)}{crest}</div>
      )}
    </header>
  );
}
