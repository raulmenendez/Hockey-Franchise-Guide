import { ArrowRight, ChevronDown, RefreshCw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { myTeam } from '../league';
import type { Move } from '../moves';
import { markRumorsSeen, readRumors, refreshRumors, tradeForRumor, unseenRumorIds, type Rumor, type RumorKind, type RumorList } from '../rumors';
import type { Franchise } from '../types';
import { getLang, t, tx } from '../i18n';
import { RegionOptions, inTeamFilter, isRegion, teamFilterName } from './FilterBar';
import { RosterBox, RosterHead, RosterHero, RosterNews } from './RosterArt';
import { useTableTeam } from '../tableTeam';

const SCOPE_KEY = 'hfg-rumors-scope';
const kindLabel = (k: RumorKind) => (k === 'trade' ? tx('Traspaso', 'Trade talk') : k === 'signing' ? t('Contrato') : tx('Rumor', 'Rumor'));

function ago(iso: string) {
  const rtf = new Intl.RelativeTimeFormat(getLang() === 'es' ? 'es-ES' : 'en-US', { numeric: 'auto' });
  const mins = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (mins < 60) return rtf.format(-Math.max(mins, 1), 'minute');
  const hours = Math.round(mins / 60);
  return hours < 24 ? rtf.format(-hours, 'hour') : rtf.format(-Math.round(hours / 24), 'day');
}

/** Days are shown whole until there are this many headlines; the rest, on demand. */
const FIRST_HEADLINES = 25;
function dayName(date: Date) {
  const now = new Date();
  if (date.toDateString() === now.toDateString()) return t('Hoy');
  now.setDate(now.getDate() - 1);
  if (date.toDateString() === now.toDateString()) return t('Ayer');
  return date.toLocaleDateString(getLang() === 'es' ? 'es-ES' : 'en-US', { weekday: 'long', day: 'numeric' });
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

  const team = useTableTeam(franchise);
  const teamOf = (r: Rumor) => (r.teams.length ? team(r.teams[0]) : { id: '', abbr: 'NHL', name: '', color: '#3f4654', color2: '#8a93a5' });
  // In large, the latest about your team; without any, the latest.
  const about = me ? items.find((r) => r.teams.includes(me.abbr)) : undefined;
  const lead = about ?? items[0];
  const [allDays, setAllDays] = useState(false);
  const days: { day: string; date: Date; rumors: Rumor[] }[] = [];
  for (const r of items) {
    if (r === lead) continue;
    const date = new Date(r.date), day = date.toDateString(), last = days[days.length - 1];
    if (last?.day === day) last.rumors.push(r); else days.push({ day, date, rumors: [r] });
  }
  let count = 0;
  const shownDays = allDays ? days : days.filter((d) => count < FIRST_HEADLINES && (count += d.rumors.length));
  const hidden = days.slice(shownDays.length).reduce((n, d) => n + d.rumors.length, 0);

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

      {lead && (
        <RosterHero team={about ? team(me!.abbr) : teamOf(lead)} kicker={about ? t('Lo último de tu equipo') : t('Lo último')}
          name={<a href={lead.link} target="_blank" rel="noopener noreferrer" lang="en">{lead.title}</a>}
          line={`${kindLabel(lead.kind)} · ${ago(lead.date)} · ${lead.source}`}>
          <RealTrade rumor={lead} moves={moves} onOpenTrade={onOpenTrade} />
        </RosterHero>
      )}
      {shownDays.map(({ day, date, rumors }) => (
        <section key={day} className="rt-part">
          <RosterHead title={dayName(date)} note={rumors.length === 1 ? t('1 titular') : t('{n} titulares', { n: rumors.length })} />
          <RosterBox>
            <ul>
              {rumors.map((r) => (
                <RosterNews key={r.id} team={teamOf(r)} title={r.title} href={r.link} lang="en" sub={[r.teams.map((x) => team(x).name).join(', '), r.source].filter(Boolean).join(' · ')}
                  meta={<>
                    <b className={r.kind === 'trade' ? 'rt-warn' : r.kind === 'signing' ? 'rt-info' : ''}>{kindLabel(r.kind)}</b>
                    {fresh.has(r.id) && <span className="rt-new">{t('Nuevo')}</span>}
                    <span>{ago(r.date)}</span>
                    <RealTrade rumor={r} moves={moves} onOpenTrade={onOpenTrade} />
                  </>} />
              ))}
            </ul>
          </RosterBox>
        </section>
      ))}
      {hidden > 0 && <button className="rt-more" onClick={() => setAllDays(true)}>{t('Ver días anteriores ({n})', { n: hidden })}</button>}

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

/** A rumor that came true: the way to its trade. */
function RealTrade({ rumor, moves, onOpenTrade }: { rumor: Rumor; moves: Move[]; onOpenTrade: (player: string) => void }) {
  const real = useMemo(() => tradeForRumor(rumor, moves), [rumor, moves]);
  if (!real) return null;
  return <button type="button" className="rt-real" onClick={() => onOpenTrade(real)}>{t('Ya es real')} · {t('Ver en Traspasos')}<ArrowRight size={14} aria-hidden /></button>;
}
