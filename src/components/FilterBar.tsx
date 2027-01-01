import { ArrowDownWideNarrow, ArrowUpNarrowWide, ChevronDown, Eye, Filter, Search, Shield, Star, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { byDivision, myTeam, teamsOf } from '../league';
import type { Franchise } from '../types';
import { t } from '../i18n';

/** A league or a division, not a team. */
export const isRegion = (value: string) => /^(lg|div):/.test(value);

/** Filter by team: '' for all, an abbreviation, «lg:league» or «div:league|division». */
export function inTeamFilter(f: Franchise, value: string, abbrs: string[]) {
  if (!value) return true;
  if (!isRegion(value)) return abbrs.includes(value);
  const [league, division] = value.slice(value.indexOf(':') + 1).split('|');
  return teamsOf(f).some((x) => x.league === league && (!division || x.division === division) && abbrs.includes(x.abbr));
}

/** Name of the filter to show in a heading: the team in full, or the league and division. */
export function teamFilterName(f: Franchise, value: string) {
  if (!value) return undefined;
  if (isRegion(value)) return value.slice(value.indexOf(':') + 1).split('|').map((x) => t(x)).join(' ');
  return teamsOf(f).find((x) => x.abbr === value)?.name ?? value;
}

/** The leagues and their divisions, as options of a select. */
export function RegionOptions({ franchise }: { franchise: Franchise }) {
  return (
    <>
      {byDivision(teamsOf(franchise)).map((l) => (
        <optgroup key={l.league} label={t(l.league)}>
          <option value={`lg:${l.league}`}>{t(l.league)}</option>
          {l.divisions.map((d) => <option key={d.division} value={`div:${l.league}|${d.division}`}>{t(l.league)} {t(d.division)}</option>)}
        </optgroup>
      ))}
    </>
  );
}

/** Pill with the team, league or division; a native select on top gives phones their own picker. */
export function TeamFilter({ franchise, value, onChange }: { franchise: Franchise; value: string; onChange: (v: string) => void }) {
  const me = myTeam(franchise);
  const teams = [...teamsOf(franchise)].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div className={`fb-team ${value ? 'on' : ''}`}>
      <Shield size={16} aria-hidden />
      <span>{value ? <b>{isRegion(value) ? teamFilterName(franchise, value) : value}</b> : <><i>{t('Equipo')}: </i>{t('Todos')}</>}</span>
      <ChevronDown size={14} aria-hidden />
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={t('Filtrar por equipo, liga o división')}>
        <option value="">{t('Todos los equipos')}</option>
        {me && <option value={me.abbr}>{me.name} ({t('Mi equipo')})</option>}
        <RegionOptions franchise={franchise} />
        <optgroup label={t('Equipos')}>{teams.filter((x) => x.id !== me?.id).map((x) => <option key={x.id} value={x.abbr}>{x.name}</option>)}</optgroup>
      </select>
      {value && <button onClick={() => onChange('')} aria-label={t('Quitar el filtro de equipo')}><X size={14} aria-hidden /></button>}
    </div>
  );
}

export type Sort = 'oldest' | 'newest';

/**
 * Search, team and filters of the lists, as in the basketball app. On phones the filters are behind
 * an icon, and the ones in use show as chips to remove.
 */
export default function FilterBar({ query, onQuery, placeholder, team, chips, count, sort, onSort, children }: {
  query: string; onQuery: (v: string) => void; placeholder: string; team: ReactNode;
  /** Filters in use, other than the team */
  chips: { label: string; onRemove: () => void }[];
  count: string; sort?: Sort; onSort?: (s: Sort) => void; children: ReactNode;
}) {
  const phone = useMediaQuery('(max-width: 639px)');
  const [open, setOpen] = useState(false);
  return (
    <div className="fb">
      <div className="fb-row">
        <div className="fb-search">
          <Search size={16} aria-hidden />
          <input type="text" inputMode="search" value={query} onChange={(e) => onQuery(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
          {query && <button onClick={() => onQuery('')} aria-label={t('Borrar la búsqueda')}><X size={16} aria-hidden /></button>}
        </div>
        {team}
        {phone && (
          <button className={`fb-toggle ${open || chips.length ? 'on' : ''}`} aria-expanded={open} aria-label={t('Filtros')} onClick={() => setOpen(!open)}>
            <Filter size={16} aria-hidden />{chips.length > 0 && <i>{chips.length}</i>}
          </button>
        )}
      </div>
      {phone && !open && chips.length > 0 && (
        <div className="fb-chips">{chips.map((c) => <button key={c.label} onClick={c.onRemove} aria-label={`${t('Quitar el filtro')}: ${c.label}`}>{c.label}<X size={12} aria-hidden /></button>)}</div>
      )}
      {(!phone || open) && <div className="fb-filters">{children}</div>}
      <div className="fb-count">
        <span>{count}</span>
        {sort && onSort && (
          <button className={sort === 'newest' ? 'on' : ''} onClick={() => onSort(sort === 'newest' ? 'oldest' : 'newest')}>
            {sort === 'newest' ? <><ArrowDownWideNarrow size={16} aria-hidden />{t('Más reciente primero')}</> : <><ArrowUpNarrowWide size={16} aria-hidden />{t('Más antiguo primero')}</>}
          </button>
        )}
      </div>
    </div>
  );
}

/** Buttons side by side, one of them on: cut on a diagonal, as in the basketball app (ui.css). `big`: the ones that change the page. */
export function Pills<T extends string>({ value, options, onChange, label, big, className = '' }: { value: T; options: [T, ReactNode][]; onChange: (v: T) => void; label: string; big?: boolean; className?: string }) {
  return (
    <div className={`pills ui-tabs ${big ? '' : 'sm'} ${className}`} role="group" aria-label={label}>
      {options.map(([id, text]) => <button key={id} aria-pressed={value === id} onClick={() => onChange(id)}>{text}</button>)}
    </div>
  );
}

/** Under the filters: only starters and stars are listed until you ask for the rest. */
export function KeyMoves({ all, hidden, onToggle }: { all: boolean; hidden: number; onToggle: () => void }) {
  if (!all && !hidden) return null;
  return (
    <div className="keymoves">
      {all ? <Eye size={16} aria-hidden /> : <Star size={16} aria-hidden />}
      <span>{all ? t('Todos, también los de banquillo') : (
        <><b>{t('Solo movimientos clave')}</b><span className="km-long"> · {t('titulares y estrellas')}</span> · {hidden === 1 ? t('1 de banquillo oculto') : t('{n} de banquillo ocultos', { n: hidden })}</>
      )}</span>
      <button onClick={onToggle}>{all ? t('Solo movimientos clave') : t('Ver todos')}</button>
    </div>
  );
}
