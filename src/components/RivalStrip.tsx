import { teamByAbbr } from '../league';
import { useLogos } from '../logos';
import { gameKey, shortDate, type Game } from '../schedule';
import type { Franchise } from '../types';
import NextGame from './NextGame';

/** Your next rivals in a row, with their logos if you imported any («@»: away). */
export default function RivalStrip({ franchise, games }: { franchise: Franchise; games: Game[] }) {
  const logos = useLogos();
  const withLogos = games.some((g) => logos[g.rival]);
  return (
    <ul className={withLogos ? 'nx-list' : undefined}>
      {games.map((g) => {
        const r = teamByAbbr(franchise, g.rival);
        return (
          <li key={gameKey(g)}>
            {withLogos
              ? <NextGame abbr={g.rival} name={r?.name} color={r?.color} color2={r?.color2} logo={logos[g.rival]} away={g.away} date={shortDate(g.date)} />
              : <>
                <span className="mini" style={{ background: r?.color, boxShadow: `inset 0 -2px 0 ${r?.color2}` }}>{g.away && <i>@</i>}{g.rival}</span>
                <small>{shortDate(g.date)}</small>
              </>}
          </li>
        );
      })}
    </ul>
  );
}
