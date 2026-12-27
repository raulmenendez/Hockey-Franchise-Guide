import { useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { nickname, type LeagueTeam } from '../league';
import { useBigLogo } from '../logos';
import { points, wlo } from '../schedule';
import { hasOwnBackground } from '../logoShape';
import type { TeamLine } from '../teamLine';
import { t } from '../i18n';

/* Whether the big header is on screen: while it is, the bar over it does not repeat the team. */
let inView = false;
const listeners = new Set<() => void>();
const show = (x: boolean) => { if (x !== inView) { inView = x; listeners.forEach((l) => l()); } };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useHeroInView = () => useSyncExternalStore(subscribe, () => inView, () => false);

/** For the title of a header that continues the bar: while it is in view the bar keeps its slanted block in line and does not repeat the team. */
export function useHeroWatch() {
  const name = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    show(true);
    const bar = document.querySelector('.topbar')?.getBoundingClientRect().height ?? 60;
    const seen = new IntersectionObserver(([e]) => show(e.isIntersecting), { rootMargin: `-${Math.round(bar)}px 0px 0px 0px` });
    seen.observe(name.current!);
    return () => { seen.disconnect(); show(false); };
  }, []);
  return name;
}

/** The logo the player imported, outlined so it reads on its own colours, or the abbreviation. */
export function TeamCrest({ team }: { team: LeagueTeam }) {
  const logo = useBigLogo(team.abbr);
  // A logo with its own background goes on a rounded tile: an outline would only frame the box.
  const [tile, setTile] = useState<string | null>(null);
  if (!logo) return <span className="crest crest-abbr" aria-hidden>{team.abbr}</span>;
  return <img className={`crest ${tile === logo ? 'crest-tile' : ''}`} src={logo} alt="" draggable={false} onLoad={(e) => setTile(hasOwnBackground(e.currentTarget) ? logo : null)} />;
}

export const placeText = (line: TeamLine) => line.place && t(line.east ? '{n}.º del Este' : '{n}.º del Oeste', { n: line.place });

/** Width of a word in letters of the headline: M and W take more than one and I takes less. */
const lettersWide = (w: string) => [...w.toUpperCase()].reduce((n, c) => n + (c === 'M' || c === 'W' ? 1.35 : c === 'I' ? 0.55 : 1), 0);

/**
 * The top of the home screen: your team with its logo and colours. On phones the day of the save
 * goes inside (`children`); on a wide screen it is a band with the season and your record.
 */
export default function TeamHero({ team, line, season, onSeason, children }: {
  team: LeagueTeam; line: TeamLine;
  /** Wide screen: the season, which opens your saves */
  season?: string; onSeason?: () => void;
  children?: ReactNode;
}) {
  const name = useHeroWatch();
  const words = nickname(team).split(' ');
  const wide = !!season;
  const place = placeText(line);
  const rec = line.record && wlo(line.record);
  return (
    <section className={`teamhero ${wide ? 'th-wide' : ''}`} aria-label={t('Tu equipo')} style={{ '--len': Math.max(...words.map(lettersWide)) } as CSSProperties}>
      <div className="th-id">
        <span className="slab" aria-hidden />
        <TeamCrest team={team} />
        <div className="th-text">
          <small>{team.city}</small>
          <h1 ref={name}>{words.join(wide ? ' ' : '\n')}</h1>
          {!wide && <p>{[rec, place].filter(Boolean).join(' · ') || t('División {d}', { d: t(team.division) })}</p>}
        </div>
        {wide && (
          <>
            <button className="tb-season" onClick={onSeason} aria-haspopup="dialog" aria-label={t('Cambiar de partida ({team} · {season})', { team: nickname(team), season: season! })}>{season}<ChevronDown size={16} aria-hidden /></button>
            <dl>
              {rec && <div><dd>{rec}</dd><dt>{t('Balance')}</dt></div>}
              {line.place && <div><dd>{t('{n}.º', { n: line.place })}</dd><dt>{t(team.league)}</dt></div>}
              {line.record && <div><dd>{points(line.record)}</dd><dt>{t('Puntos')}</dt></div>}
            </dl>
          </>
        )}
      </div>
      {children && <div className="savecard th-day">{children}</div>}
    </section>
  );
}
