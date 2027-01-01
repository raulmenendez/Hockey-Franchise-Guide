import { Check, TriangleAlert } from 'lucide-react';
import { useMemo } from 'react';
import { wlo, type Game, type Record3 } from '../schedule';
import { playAdvice, playedGames, recordOf, type PlayAdvice } from '../teamPlay';
import type { Franchise, Rec } from '../types';
import { t, tx } from '../i18n';
import { myTeam } from '../league';
import { useTableTeam } from '../tableTeam';
import { RosterBox, RosterHead, RosterHero, RosterNums, actStyle } from './RosterArt';

interface Text { good?: true; title: string; groups: [string, string]; todo: string }

/** What each piece of advice says. */
function adviceText({ id, reversed, minutes: n = 0 }: PlayAdvice): Text {
  switch (id) {
    case 'shots': return { title: t('Pierdes cuando te superan en tiros'), groups: [t('Tiras más que el rival'), t('Tira más el rival')], todo: t('sube a la 1.ª línea a quien más dispara y tira en cuanto tengas hueco.') };
    case 'attack': return { title: t('Te va mejor con el disco en su zona'), groups: [t('Atacas más tiempo que el rival'), t('Ataca más tiempo el rival')], todo: t('entra en su zona con el disco controlado y presiona arriba para recuperarlo.') };
    case 'faceoffs': return { title: t('Los saques te cuestan partidos'), groups: [t('Ganas más saques'), t('Gana más saques el rival')], todo: t('pon en los saques importantes al centro que mejor los gane.') };
    case 'passing': return { title: t('Pierdes cuando fallas más pases'), groups: [t('Aciertas más pases que el rival'), t('Acierta más el rival')], todo: t('busca al compañero más cercano y no arriesgues el pase al salir de tu zona.') };
    case 'penalties': return {
      title: t('Las penalizaciones te cuestan partidos'), groups: n === 1 ? [t('Sin llegar a 1 minuto'), t('1 minuto o más')] : [t('Menos de {n} minutos', { n }), t('{n} minutos o más', { n })],
      todo: t('no uses el stick para defender si vas por detrás del rival y mide las cargas.'),
    };
    case 'powerPlay': return { title: t('Tu superioridad decide partidos'), groups: [t('Marcas en superioridad'), t('Tienes superioridades y no marcas')], todo: t('revisa quién juega en superioridad: pon a tus mejores tiradores.') };
    case 'venue': return reversed
      ? { title: t('Fuera te va mejor que en casa'), groups: [t('En casa'), t('Fuera')], todo: t('en casa eliges el último cambio: enfrenta tu mejor pareja a su mejor línea.') }
      : { good: true, title: t('En casa ganas mucho más'), groups: [t('En casa'), t('Fuera')], todo: t('fuera, empieza con una estrategia más defensiva.') };
    case 'close': return { title: t('Se te escapan los partidos ajustados'), groups: [t('Con más de un gol de diferencia'), t('Por un gol')], todo: t('guarda el tiempo muerto para el final y pon a tus mejores defensas si vas ganando.') };
    case 'rest': return { title: t('Te cuesta jugar dos días seguidos'), groups: [t('Con descanso'), t('El segundo día seguido')], todo: t('da ese partido al portero suplente y reparte minutos entre las cuatro líneas.') };
  }
}

const PARTS = [['w', 'w'], ['o', 'otl'], ['l', 'l']] as const;
const Split = ({ label, rec }: { label: string; rec: Record3 }) => (
  <div className="tp-split">
    <span>{label}</span><b>{wlo(rec)}</b>
    <div aria-hidden>{PARTS.map(([c, k]) => rec[k] > 0 && <i key={c} className={c} style={{ flexGrow: rec[k] }} />)}</div>
  </div>
);

const useGames = (f: Franchise, games: Game[]) => useMemo(() => playedGames(f, games), [f.results, f.gameStats, games]);

/** Your record: whole, at home, away and lately; nothing without games. `row`: your team in your standings. */
export function useTeamNums(franchise: Franchise, games: Game[], row?: Rec): [value: string, label: string][] {
  const list = useGames(franchise, games);
  if (!list.length) return [];
  const home = list.filter((g) => g.away === false), away = list.filter((g) => g.away);
  return [
    [row?.some((n) => n > 0) ? row.join('-') : wlo(recordOf(list)), t('Balance')],
    ...(home.length + away.length ? [[wlo(recordOf(home)), t('En casa')], [wlo(recordOf(away)), t('Fuera')]] as [string, string][] : []),
    [wlo(recordOf(list.slice(-10))), t('Últimos 10')],
  ];
}

/** Agenda → Tu equipo → Tu juego: what repeats itself in the games of your save, and what to try. */
export default function TeamPlay({ franchise, games, nums, onAdd }: { franchise: Franchise; games: Game[]; nums: [string, string][]; onAdd: () => void }) {
  const list = useGames(franchise, games);
  const team = useTableTeam(franchise)(myTeam(franchise)?.abbr ?? '');
  const [first, ...rest] = useMemo(() => playAdvice(list).map((a) => ({ a, x: adviceText(a) })), [list]);
  const withStats = list.filter((g) => g.stats).length;
  const n = list.length;
  const kind = (x: Text) => (x.good ? t('Lo que te funciona') : t('Para mejorar'));
  const body = ({ a, x }: { a: PlayAdvice; x: Text }) => (
    <>
      {x.groups.map((label, i) => <Split key={label} label={label} rec={a.groups[i]} />)}
      <p className="tp-todo"><b>{t('Prueba esto:')}</b> {x.todo}</p>
    </>
  );
  return (
    <div className="tp rt-stack tight">
      {first ? (
        <RosterHero team={team} kicker={kind(first.x)} name={first.x.title}>
          <RosterNums items={nums} />
          <div className="tp-legend" aria-hidden><span><i className="w" />{t('Victorias')}</span><span><i className="o" />{t('Derrotas en la prórroga')}</span><span><i className="l" />{t('Derrotas')}</span></div>
          {body(first)}
        </RosterHero>
      ) : n > 0 && <RosterBox><RosterNums items={nums} /></RosterBox>}
      {rest.length > 0 && <RosterHead title={t('También se repite')} />}
      {rest.map((r) => (
        <RosterBox key={r.a.id}>
          <div className="rt-top wraps">{r.x.good ? <Check size={18} className="tp-good" aria-label={kind(r.x)} /> : <TriangleAlert size={18} className="rt-warn" aria-label={kind(r.x)} />}<h3>{r.x.title}</h3></div>
          <div className="rt-body">{body(r)}</div>
        </RosterBox>
      ))}
      {(!first || !withStats) && (
        <RosterBox>
          <div className="rt-body">
            <p className="rt-text">{!n ? t('Apunta los resultados de tus partidos y aquí verás qué se repite cuando ganas y cuando pierdes.')
              : !first ? t('Todavía no hay nada que se repita con claridad en tus partidos. Los consejos salen a medida que apuntas más.')
              : t('Estos consejos salen solo de los resultados.')}
            {' '}{t('Con fotos de la pantalla del final del partido, la app también mira los tiros, los saques, las penalizaciones y las superioridades.')}</p>
            <div className="rt-sign gap" style={actStyle(team.color)}><button onClick={onAdd}>{t('Añadir partidos o fotos')}</button></div>
          </div>
        </RosterBox>
      )}
      {n > 0 && <p className="tp-note">{n === 1 ? t('Con 1 partido apuntado') : t('Con {n} partidos apuntados', { n })}{withStats > 0 && `, ${t('{n} con estadísticas', { n: withStats })}`}. {tx('Que dos cosas pasen a la vez no siempre significa que una cause la otra.', 'Two things happening together does not always mean that one causes the other.')}</p>}
    </div>
  );
}
