import { ArrowRight, ChevronDown, ExternalLink, RefreshCw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { myTeam, nickname, teamByAbbr } from '../league';
import type { Move } from '../moves';
import { markRumorsSeen, readRumors, refreshRumors, tradeForRumor, unseenRumorIds, type Rumor, type RumorKind, type RumorList } from '../rumors';
import type { Franchise } from '../types';
import { getLang, t, tx } from '../i18n';
import { RegionOptions, inTeamFilter, isRegion, teamFilterName } from './FilterBar';

const SCOPE_KEY = 'hfg-rumors-scope';
const kindLabel = (k: RumorKind) => (k === 'trade' ? tx('Traspaso', 'Trade talk') : k === 'signing' ? t('Contrato') : tx('Rumor', 'Rumor'));

function ago(iso: string) {
  const rtf = new Intl.RelativeTimeFormat(getLang() === 'es' ? 'es-ES' : 'en-US', { numeric: 'auto' });
  const mins = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (mins < 60) return rtf.format(-Math.max(mins, 1), 'minute');
  const hours = Math.round(mins / 60);
  return hours < 24 ? rtf.format(-hours, 'hour') : rtf.format(-Math.round(hours / 24), 'day');
}

/** The whole league ('all'), your team ('mine') or a league or division, as in the team filter of the lists. */
function readScope(): string {
  try {
    const s = localStorage.getItem(SCOPE_KEY) ?? '';
    return s === 'mine' || isRegion(s) ? s : 'all';
  } catch { return 'all'; }
}

interface Props {
  franchise: Franchise;
  moves: Move[];
  /** Opens the real trade a rumor turned into, searching for that player */
  onOpenTrade: (player: string) => void;
}

/** Traspasos → Rumores: what the real league is talking about, with links to the source (as in the basketball app). */
export default function RumorsView({ franchise, moves, onOpenTrade }: Props) {
  const me = myTeam(franchise);
  const [list, setList] = useState<RumorList | null>(readRumors);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [scopePick, setScopePick] = useState(readScope);
  const scope = scopePick === 'mine' && !me ? 'all' : scopePick;
  const region = isRegion(scope) ? scope : '';
  const [tradesOnly, setTradesOnly] = useState(false);
  // Headlines that were new when this tab opened keep their mark while you are here, and are
  // remembered as seen right away (so the counters go back to zero).
  const [fresh, setFresh] = useState<Set<string>>(() => unseenRumorIds(list));

  const setScope = (s: string) => {
    setScopePick(s);
    try { localStorage.setItem(SCOPE_KEY, s); } catch { /* ignore */ }
  };
  const load = (force = false) => {
    setLoading(true);
    refreshRumors(force).then((r) => {
      setLoading(false);
      setFailed(!r);
      if (!r) return;
      const unseen = unseenRumorIds(r);
      setFresh((prev) => new Set([...prev, ...unseen]));
      setList(r);
      markRumorsSeen(r);
    });
  };
  useEffect(() => {
    if (list) markRumorsSeen(list);
    load();
  }, []);

  const items = (list?.items ?? []).filter((r) => (scope === 'mine' ? r.teams.includes(me!.abbr) : inTeamFilter(franchise, region, r.teams)) && (!tradesOnly || r.kind === 'trade'));

  return (
    <div className="rumors">
      <div className="subtabs">
        <button className={scope === 'all' ? 'active' : ''} aria-pressed={scope === 'all'} onClick={() => setScope('all')}>{t('Toda la liga')}</button>
        {me && (
          <button className={scope === 'mine' ? 'active' : ''} aria-pressed={scope === 'mine'} onClick={() => setScope('mine')}>
            <i className="rmdot" style={{ background: me.color }} aria-hidden /> {t('Mi equipo · {team}', { team: me.abbr })}
          </button>
        )}
        {/* A native select on top gives phones their own picker */}
        <span className={`rm-region ${region ? 'active' : ''}`}>
          {region ? teamFilterName(franchise, region) : t('Liga / División')}<ChevronDown size={14} aria-hidden />
          <select value={region || 'all'} onChange={(e) => setScope(e.target.value)} aria-label={t('Filtrar por liga o división')}>
            <option value="all">{t('Toda la liga')}</option>
            <RegionOptions franchise={franchise} />
          </select>
        </span>
        <button className={tradesOnly ? 'active' : ''} aria-pressed={tradesOnly} onClick={() => setTradesOnly(!tradesOnly)}>{t('Solo traspasos')}</button>
      </div>

      {!list && loading && <p className="muted center">{t('Cargando rumores…')}</p>}
      {!list && !loading && failed && (
        <div className="card center">
          <p>{t('No se han podido cargar los rumores. Revisa la conexión y vuelve a intentarlo.')}</p>
          <button className="primary" onClick={() => load(true)}><RefreshCw size={14} aria-hidden /> {t('Reintentar')}</button>
        </div>
      )}
      {list && items.length === 0 && (
        <p className="card center muted">{scope === 'mine' && !tradesOnly ? t('No hay rumores sobre tu equipo en las dos últimas semanas.') : t('Ningún rumor con estos filtros.')}</p>
      )}

      <ul className="moves">
        {items.map((r) => <RumorCard key={r.id} rumor={r} isNew={fresh.has(r.id)} franchise={franchise} moves={moves} onOpenTrade={onOpenTrade} />)}
      </ul>

      {list && (
        <p className="muted small center">
          {t('Titulares de {sources} (en inglés) · actualizado {when}', { sources: list.sources.join(' & ') || 'Pro Hockey Rumors', when: ago(list.updatedAt) })}{' · '}
          <button className="linkish" onClick={() => load(true)} disabled={loading}>{loading ? t('Actualizando…') : t('Actualizar')}</button>
          {failed && !loading && <><br />{t('No se ha podido actualizar: ves los últimos rumores guardados.')}</>}
        </p>
      )}
    </div>
  );
}

function RumorCard({ rumor, isNew, franchise, moves, onOpenTrade }: { rumor: Rumor; isNew: boolean; franchise: Franchise; moves: Move[]; onOpenTrade: (player: string) => void }) {
  const real = useMemo(() => tradeForRumor(rumor, moves), [rumor, moves]);
  const color = (abbr: string) => teamByAbbr(franchise, abbr)?.color;
  return (
    <li className="rumor" style={{ borderLeftColor: color(rumor.teams[0] ?? '') }}>
      <div className="mvtags">
        <span className={`mvtag ${real ? 'rm-real' : `rm-${rumor.kind}`}`}>{real ? t('Ya es real') : kindLabel(rumor.kind)}</span>
        {isNew && <span className="mvtag rm-new">{t('Nuevo')}</span>}
        <span className="muted">{rumor.source} · {ago(rumor.date)}</span>
      </div>
      <a className="rmtitle" href={rumor.link} target="_blank" rel="noopener noreferrer" lang="en">{rumor.title}</a>
      <div className="rmfoot">
        <span className="rmteams">
          {rumor.teams.map((x) => {
            const tm = teamByAbbr(franchise, x);
            return <span key={x} title={tm && nickname(tm)}><i className="rmdot" style={{ background: tm?.color }} aria-hidden /> {x}</span>;
          })}
        </span>
        {real
          ? <button className="linkish" onClick={() => onOpenTrade(real)}>{t('Ver en Traspasos')} <ArrowRight size={14} aria-hidden /></button>
          : <a href={rumor.link} target="_blank" rel="noopener noreferrer" aria-label={`${t('Leer')}: ${rumor.title}`}>{t('Leer')} <ExternalLink size={14} aria-hidden /></a>}
      </div>
    </li>
  );
}
