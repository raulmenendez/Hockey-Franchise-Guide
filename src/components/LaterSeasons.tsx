import { GraduationCap } from 'lucide-react';
import { useMemo, useState } from 'react';
import { thinPositions } from '../advisor';
import { inSeason } from '../history';
import { myTeam, nickname, teamByAbbr } from '../league';
import { shortDate, seasonName } from '../schedule';
import { FREE_AGENT, RETIRED, ovrText, type Franchise, type LogEntry, type Player } from '../types';
import { t, tx } from '../i18n';
import { AdvisorTab } from './Market';
import PageHead from './PageHead';
import { TradesTabs } from './RealMoves';
import { RosterBox, RosterHero, RosterPlayer } from './RosterArt';
import { useTableTeam } from '../tableTeam';
import TeamBadge from './TeamBadge';

/**
 * Traspasos, Fichajes, Retiradas and Draft from the second season on. The real league has nothing
 * more to copy, so each section is about your own: the advisor and what you have done this season.
 */
interface Props { franchise: Franchise; onChange: (f: Franchise) => void }

export function SeasonTrades({ franchise, onChange, onSelect, onAdd, open }: Props & { onSelect: (p: Player) => void; onAdd: (team: string) => void; open?: 'trade' }) {
  const [view, setView] = useState<'done' | 'rumors' | 'advisor'>('advisor');
  const mine = (x: LogEntry) => x.kind === 'trade';
  return (
    <>
      <PageHead title={tx('Traspasos', 'Trades')} brief text={view === 'advisor' ? t('Qué reforzar en tu equipo, a quién fichar y qué ofrecer a cambio.') : t('Los traspasos que has hecho esta temporada en tu partida.')} />
      <TradesTabs view={view} setView={setView} done={logOf(franchise, mine).length} />
      {view === 'advisor' ? <AdvisorTab franchise={franchise} onChange={onChange} onSelect={onSelect} onAdd={onAdd} open={open} />
        : <Moves franchise={franchise} only={mine} title={t('Tus traspasos de esta temporada')} empty={t('Todavía no has hecho ningún traspaso esta temporada.')} />}
    </>
  );
}

export function SeasonSignings({ franchise, onOpenFree }: { franchise: Franchise; onOpenFree: () => void }) {
  return (
    <>
      <PageHead title={t('Fichajes de agentes libres')} text={t('Los jugadores que has fichado o dejado libres esta temporada en tu partida.')} />
      <button className="primary" onClick={onOpenFree}>{t('Ver los agentes libres que te convienen')}</button>
      <Moves franchise={franchise} title={t('Tus fichajes de esta temporada')} empty={t('Todavía no has fichado a nadie esta temporada.')}
        only={(x) => x.kind !== 'trade' && x.players.some((p) => p.from === FREE_AGENT || p.to === FREE_AGENT)} />
    </>
  );
}

export function SeasonRetirements({ franchise }: { franchise: Franchise }) {
  return (
    <>
      <PageHead title={t('Retiradas')} text={t('Los jugadores que se retiran en tu partida. Para retirar a uno, ábrelo en Plantillas y elige «Retirado» en su equipo.')} />
      <Moves franchise={franchise} only={(x) => x.players.some((p) => p.to === RETIRED)} title={t('Retirados esta temporada')} empty={t('Todavía no has apuntado ninguna retirada esta temporada.')} />
    </>
  );
}

export function SeasonDraft({ franchise, onSelect }: { franchise: Franchise; onSelect: (p: Player) => void }) {
  const thin = useMemo(() => thinPositions(franchise).slice(0, 5), [franchise]);
  const art = useTableTeam(franchise);
  const mine = myTeam(franchise), me = mine && art(mine.abbr);
  const young = (p?: Player) => (p ? t('Tu mejor joven: {name} ({ovr}, {age} años)', { name: p.name, ovr: ovrText(p), age: p.age }) : t('No tienes a nadie de 25 años o menos'));
  return (
    <>
      <PageHead icon={GraduationCap} eyebrow={`${t('Temporada')} ${seasonName(franchise.season)} · ${t('Tu liga')}`} title={t('Draft de {n}', { n: franchise.season + 1 })} text={t('Desde la segunda temporada los jugadores del draft los crea el juego. Esto es lo que más le falta a tu cantera: a igualdad de nivel, elige estas posiciones.')} />
      {thin[0] && me && (
        <RosterHero team={me} big={thin[0].position} kicker={t('Tu primera elección')} name={t('Elige {pos}', { pos: thin[0].position })} line={young(thin[0].best)} />
      )}
      {thin.length > 1 && me && (
        <RosterBox><ul>{thin.slice(1).map(({ position, best }) => <RosterPlayer key={position} team={me} say num={position} name={young(best)} value={best && ovrText(best)} onClick={best && (() => onSelect(best))} />)}</ul></RosterBox>
      )}
    </>
  );
}

const logOf = (f: Franchise, only: (x: LogEntry) => boolean) => (f.log ?? []).filter((x) => inSeason(f.season)(x) && only(x));

function Moves({ franchise: f, only, title, empty }: { franchise: Franchise; only: (x: LogEntry) => boolean; title: string; empty?: string }) {
  const list = logOf(f, only).reverse();
  const name = (abbr: string) => { const tm = teamByAbbr(f, abbr); return abbr === FREE_AGENT ? t('Agente libre') : abbr === RETIRED ? t('Retirado') : tm ? nickname(tm) : abbr; };
  if (!list.length) return empty ? <p className="muted">{empty}</p> : null;
  return (
    <section className="card adv-moves">
      <h3 className="sectiontitle">{title}</h3>
      <ul>
        {list.flatMap((x) => x.players.map((p) => (
          <li key={x.id + p.id}><small className="muted">{shortDate(x.d)}</small><span><b>{p.name}</b> <small className="muted">{p.pos}</small></span><span className="adv-to">{p.to !== FREE_AGENT && p.to !== RETIRED && <TeamBadge team={teamByAbbr(f, p.to)} size="sm" />}{name(p.to)}</span></li>
        )))}
      </ul>
    </section>
  );
}
