import { Activity, Check, TriangleAlert } from 'lucide-react';
import { useMemo } from 'react';
import { myTeam } from '../league';
import { wlo, type Game, type Record3 } from '../schedule';
import { playAdvice, playedGames, recordOf, type PlayAdvice } from '../teamPlay';
import type { Franchise, Rec } from '../types';
import { t, tx } from '../i18n';
import PageHead from './PageHead';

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

/** Agenda → Tu juego: what repeats itself in the games of your save, and what to try. `row`: your team in your standings. */
export default function TeamPlay({ franchise, games, row, onAdd }: { franchise: Franchise; games: Game[]; row?: Rec; onAdd: () => void }) {
  const list = useMemo(() => playedGames(franchise, games), [franchise.results, franchise.gameStats, games]);
  const advice = useMemo(() => playAdvice(list), [list]);
  const total = recordOf(list);
  const withStats = list.filter((g) => g.stats).length;
  const home = list.filter((g) => g.away === false), away = list.filter((g) => g.away);
  const tiles: [string, string][] = [
    [row?.some((n) => n > 0) ? row.join('-') : wlo(total), t('Balance')],
    ...(home.length + away.length ? [[wlo(recordOf(home)), t('En casa')], [wlo(recordOf(away)), t('Fuera')]] as [string, string][] : []),
    [wlo(recordOf(list.slice(-10))), t('Últimos 10')],
  ];
  const n = list.length;
  return (
    <div className="ag-full tp">
      <PageHead icon={Activity} eyebrow={myTeam(franchise)?.name ?? franchise.team} title={t('Cómo juega tu equipo')} text={t('Lo que se repite en tus partidos y qué cambiar.')} />
      {n > 0 && <div className="tp-tiles">{tiles.map(([value, label]) => <div key={label}><b>{value}</b><small>{label}</small></div>)}</div>}
      {advice.length > 0 && (
        <>
          <div className="tp-legend" aria-hidden><span><i className="w" />{t('Victorias')}</span><span><i className="o" />{t('Derrotas en la prórroga')}</span><span><i className="l" />{t('Derrotas')}</span></div>
          <div className="tp-list">
            {advice.map((a) => {
              const x = adviceText(a);
              return (
                <section key={a.id} className="card tp-card">
                  <h2><em className={x.good ? 'good' : ''}>{x.good ? <Check size={15} strokeWidth={3} aria-hidden /> : <TriangleAlert size={14} strokeWidth={2.5} aria-hidden />}</em>{x.title}</h2>
                  {x.groups.map((label, i) => <Split key={label} label={label} rec={a.groups[i]} />)}
                  <p><b>{t('Prueba esto:')}</b> {x.todo}</p>
                </section>
              );
            })}
          </div>
        </>
      )}
      {(!advice.length || !withStats) && (
        <section className="card tp-more">
          <p>{!n ? t('Apunta los resultados de tus partidos y aquí verás qué se repite cuando ganas y cuando pierdes.')
            : !advice.length ? t('Todavía no hay nada que se repita con claridad en tus partidos. Los consejos salen a medida que apuntas más.')
            : t('Estos consejos salen solo de los resultados.')}
          {' '}{t('Con fotos de la pantalla del final del partido, la app también mira los tiros, los saques, las penalizaciones y las superioridades.')}</p>
          <button className="se-cta" onClick={onAdd}>{t('Añadir partidos o fotos')}</button>
        </section>
      )}
      {n > 0 && <p className="tp-note">{n === 1 ? t('Con 1 partido apuntado') : t('Con {n} partidos apuntados', { n })}{withStats > 0 && `, ${t('{n} con estadísticas', { n: withStats })}`}. {tx('Que dos cosas pasen a la vez no siempre significa que una cause la otra.', 'Two things happening together does not always mean that one causes the other.')}</p>}
    </div>
  );
}
