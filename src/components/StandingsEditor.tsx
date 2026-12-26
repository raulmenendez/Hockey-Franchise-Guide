import { ChevronDown, ChevronUp, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Franchise, Rec } from '../types';
import { GAMES } from '../schedule';
import { nickname, teamByAbbr, teamsOf } from '../league';
import { tiedWith, withRows } from '../saveStandings';
import TeamBadge from './TeamBadge';
import { t } from '../i18n';

type Draft = [string, string, string];
const EMPTY: Draft = ['', '', ''];
const digits = (s: string) => s.replace(/\D/g, '').slice(0, 2);

/** Types or corrects the records of your league: every team, or just the one you tapped. Empty rows are left out. */
export default function StandingsEditor({ franchise, rows, only, onChange, onClose }: {
  franchise: Franchise; rows: Record<string, Rec>; only?: string; onChange: (f: Franchise) => void; onClose: () => void;
}) {
  const teams = teamsOf(franchise).filter((x) => !only || x.abbr === only);
  const [draft, setDraft] = useState<Record<string, Draft>>(() =>
    Object.fromEntries(teams.map((x) => [x.abbr, (rows[x.abbr]?.map(String) as Draft | undefined) ?? EMPTY])));
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const set = (abbr: string, i: 0 | 1 | 2, v: string) => setDraft((prev) => {
    const next: Draft = [...prev[abbr]];
    next[i] = digits(v);
    return { ...prev, [abbr]: next };
  });
  /** Half filled, or more games than a season has. */
  const wrong = (abbr: string) => { const [w, l, otl] = draft[abbr]; return !w !== !l || (!w && !!otl) || Number(w) + Number(l) + Number(otl) > GAMES; };
  const bad = teams.some((x) => wrong(x.abbr));
  const had = teams.some((x) => rows[x.abbr]);

  // Correcting one team: the ones level with it (with the record typed here), to put them in the game's order.
  const [order, setOrder] = useState<string[] | null>(null);
  const typed = only ? draft[only] : undefined;
  const tied = only && typed?.[0] && typed[1] && !wrong(only) ? tiedWith({ ...rows, [only]: [Number(typed[0]), Number(typed[1]), Number(typed[2])] }, teamsOf(franchise), only) : null;
  const level = tied && order && order.length === tied.abbrs.length && order.every((x) => tied.abbrs.includes(x)) ? order : tied?.abbrs ?? [];
  const move = (i: number, by: number) => {
    const next = [...level];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    setOrder(next);
  };

  const store = (values: Record<string, Draft>) => {
    const next = { ...rows };
    for (const [abbr, [w, l, otl]] of Object.entries(values)) {
      if (w && l) next[abbr] = [Number(w), Number(l), Number(otl)];
      else delete next[abbr];
    }
    onChange(withRows(franchise, next, order && level === order ? [order] : [], rows));
    onClose();
  };
  const clear = () => store(Object.fromEntries(teams.map((x) => [x.abbr, EMPTY])));

  const groups = [...new Set(teams.map((x) => `${x.league}|${x.division}`))].map((k) => k.split('|'));
  return createPortal(
    <div className="modal top hw" onClick={onClose}>
      <div className="sheet syncsheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={t('Clasificación de tu partida')}>
        <div className="sy-top">
          <div className="calhead">
            <h2>{t('Clasificación de tu partida')}</h2>
            <button className="ghost-dark close" onClick={onClose} aria-label={t('Cerrar')}><X size={20} aria-hidden /></button>
          </div>
          <p className="calsub">{t('Ganados, perdidos y perdidos en la prórroga (OTL) de cada equipo hoy en tu partida. Los resultados que apuntes después se suman solos.')}</p>
        </div>
        <div className="sy-body">
          {groups.map(([lg, d]) => (
            <section key={lg + d}>
              <h3 className="st-div">{t(lg)} · {t(d)}</h3>
              <ul className="sy-rows">
                {teams.filter((x) => x.league === lg && x.division === d).map((x) => (
                  <li key={x.abbr} className={wrong(x.abbr) ? 'check' : ''}>
                    <TeamBadge team={x} size="sm" />
                    <span className="sy-team">{nickname(x)}</span>
                    <input inputMode="numeric" value={draft[x.abbr][0]} onChange={(e) => set(x.abbr, 0, e.target.value)} aria-label={`${nickname(x)}: ${t('Ganados')}`} />
                    <span className="sy-dash">-</span>
                    <input inputMode="numeric" value={draft[x.abbr][1]} onChange={(e) => set(x.abbr, 1, e.target.value)} aria-label={`${nickname(x)}: ${t('Perdidos')}`} />
                    <span className="sy-dash">-</span>
                    <input inputMode="numeric" value={draft[x.abbr][2]} placeholder="0" onChange={(e) => set(x.abbr, 2, e.target.value)} aria-label={`${nickname(x)}: ${t('Perdidos en la prórroga')}`} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {tied && level.length > 1 && (
            <section className="sy-tied">
              <h3 className="st-div">{t('Empatados')}</h3>
              <p className="calsub">{t('Ponlos en el orden que sale en tu partida.')}</p>
              <ol className="sy-rows">
                {level.map((abbr, i) => {
                  const team = teamByAbbr(franchise, abbr);
                  const name = team ? nickname(team) : abbr;
                  return (
                    <li key={abbr} className={abbr === only ? 'me' : ''}>
                      <span className="sy-n">{tied.first + i}</span>
                      <TeamBadge team={team} size="sm" />
                      <span className="sy-team">{name}</span>
                      <button type="button" disabled={i === 0} onClick={() => move(i, -1)} aria-label={t('Subir a {team}', { team: name })}><ChevronUp size={20} aria-hidden /></button>
                      <button type="button" disabled={i === level.length - 1} onClick={() => move(i, 1)} aria-label={t('Bajar a {team}', { team: name })}><ChevronDown size={20} aria-hidden /></button>
                    </li>
                  );
                })}
              </ol>
            </section>
          )}
          {bad && <p className="sy-hint">{t('Revisa los equipos marcados: faltan ganados o perdidos, o suman más de 84 partidos.')}</p>}
        </div>
        <div className="sy-foot">
          {had && <button className="sy-discard" onClick={clear}>{t('Borrar')}</button>}
          <button className="sy-discard" onClick={onClose}>{t('Descartar')}</button>
          <button className="iamon" disabled={bad} onClick={() => store(draft)}>{t('Guardar')}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
