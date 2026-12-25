import { Award, Crown, Flag, Medal, Shield, Star, Trophy, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { titleStreak, totalsOf, type Totals, type Won } from '../history';
import { myTeam, nickname } from '../league';
import type { Move, MoveIndex } from '../moves';
import { pointsPct, seasonName } from '../schedule';
import type { Franchise } from '../types';
import { t } from '../i18n';
import PageHead from './PageHead';
import { useSeasonRows } from './Seasons';

const Card = ({ title, children }: { title: string; children: ReactNode }) => <section className="se-card"><div className="se-top"><h2>{title}</h2></div>{children}</section>;

/** Agenda → Franquicia: what your team has added up in the seasons you closed. */
export default function FranchiseTotals({ franchise: f, moves, index, onOpenSeasons }: { franchise: Franchise; moves: Move[]; index: MoveIndex; onOpenSeasons: () => void }) {
  const rows = useSeasonRows(f, moves, index);
  const me = myTeam(f);
  if (!me || !rows) return <p className="muted ag-full">{t('Cargando calendario…')}</p>;
  const all = rows.flatMap((r) => (r.closed ? [{ season: r.season, closed: r.closed }] : []));
  const closed = all.filter((r) => r.closed.team === me.abbr);
  const others = all.length - closed.length;
  const head = (text: string) => <PageHead icon={Trophy} eyebrow={me.name} title={t('Tu franquicia: {team}', { team: nickname(me) })} text={text} />;
  const otherNote = others > 0 && <p className="st-note">{others === 1 ? t('Aquí no se suma 1 temporada cerrada con otro equipo.') : t('Aquí no se suman {n} temporadas cerradas con otros equipos.', { n: others })}</p>;
  if (!closed.length) {
    return (
      <div className="ag-full">
        {head(t('Aquí se suman tu balance, tus trofeos y tus premios a medida que cierras temporadas.'))}
        <section className="card fr-empty"><p>{t('Aún no has cerrado ninguna temporada. Cuando termines una, pulsa «Cerrar temporada» en Temporadas.')}</p><button className="se-cta" onClick={onOpenSeasons}>{t('Ir a Temporadas')}</button></section>
        {otherNote}
      </div>
    );
  }
  const mine = totalsOf(closed.map((r) => ({ season: r.season, team: me.abbr, o: r.closed })));
  const pct = (x: Totals) => (x.w + x.l + x.otl ? `${Math.round(pointsPct(x) * 100)} %` : '—');
  const count = (n: number) => String(n);
  const sums: [string, string][] = [
    [t('Balance'), `${mine.w}-${mine.l}-${mine.otl}`],
    [t('Puntos posibles sumados'), pct(mine)],
    [t('En playoffs'), t('{a} de {b}', { a: mine.playoffs, b: mine.seasons })],
    ...(mine.po[0] + mine.po[1] > 0 ? [[t('Balance en playoffs'), mine.po.join('-')] as [string, string]] : []),
    [t('Traspasos propios'), count(closed.reduce((n, r) => n + r.closed.moves.trades.length, 0))],
    [t('Fichajes propios'), count(closed.reduce((n, r) => n + r.closed.moves.signings, 0))],
  ];
  const list = (s: number[]) => `${s.slice(-3).map(seasonName).join(', ')}${s.length > 3 ? '…' : ''}`;
  const winners = (won: Won[]) => {
    const by = new Map<string, number[]>();
    for (const x of won) by.set(x.name, [...(by.get(x.name) ?? []), x.season]);
    return [...by].map(([name, s]) => (s.length > 1 ? `${name} (${s.length})` : `${name}, ${seasonName(s[0])}`)).join('; ');
  };
  const trophies: { icon: LucideIcon; title: string; detail: string; n: number }[] = [
    { icon: Crown, title: t('Stanley Cups'), detail: list(mine.titles), n: mine.titles.length },
    { icon: Flag, title: t('Títulos de conferencia'), detail: list(mine.conferences), n: mine.conferences.length },
    { icon: Star, title: t('Hart (jugador más valioso)'), detail: winners(mine.hart), n: mine.hart.length },
    { icon: Shield, title: t('Norris (mejor defensa)'), detail: winners(mine.norris), n: mine.norris.length },
    { icon: Award, title: t('Vezina (mejor portero)'), detail: winners(mine.vezina), n: mine.vezina.length },
    { icon: Medal, title: t('Conn Smythe (mejor de los playoffs)'), detail: winners(mine.smythe), n: mine.smythe.length },
  ];
  const share = (o: { w?: number; l?: number; otl?: number }) => pointsPct({ w: o.w ?? 0, l: o.l ?? 0, otl: o.otl ?? 0 });
  const best = closed.filter((r) => r.closed.w !== undefined).sort((a, b) => share(b.closed) - share(a.closed))[0];
  const streak = titleStreak(mine.titles);
  const span = closed.length === 1 ? seasonName(closed[0].season) : t('de {a} a {b}', { a: seasonName(closed[0].season), b: seasonName(closed[closed.length - 1].season) });
  return (
    <div className="ag-full fr">
      {head(closed.length === 1 ? t('La temporada que has cerrado: {span}.', { span }) : t('Las {n} temporadas que has cerrado: {span}.', { n: closed.length, span }))}
      <Card title={t('Acumulado')}>
        <table className="se-table">
          <thead><tr><th /><th>{t('Tu partida')}</th></tr></thead>
          <tbody>{sums.map(([label, a]) => <tr key={label}><th>{label}</th><td className="b">{a}</td></tr>)}</tbody>
        </table>
      </Card>
      <Card title={t('Trofeos y premios')}>
        <ul className="fr-list">
          {trophies.map(({ icon: Icon, ...x }) => (
            <li key={x.title}><i className={x.n ? 'on' : ''}><Icon size={20} aria-hidden /></i><span><b>{x.title}</b>{x.detail && <small>{x.detail}</small>}</span><strong>{x.n}</strong></li>
          ))}
        </ul>
      </Card>
      {best && (
        <Card title={t('Mejores marcas')}>
          <ul className="fr-list">
            <li><span>{t('Mejor balance')}</span><strong className="wide">{best.closed.w}-{best.closed.l}-{best.closed.otl ?? 0}, {seasonName(best.season)}</strong></li>
            {streak > 1 && <li><span>{t('Títulos seguidos')}</span><strong className="wide">{streak}</strong></li>}
          </ul>
        </Card>
      )}
      {otherNote}
    </div>
  );
}
