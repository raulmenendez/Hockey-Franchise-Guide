import { Download, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { nickname, teamByAbbr } from '../league';
import { undoLog } from '../log';
import { notify } from '../notices';
import { loadDraft, loadMoves, teamsIn, undoMove, type DraftFile, type Move, type MovesFile } from '../moves';
import { shortDate } from '../schedule';
import { FREE_AGENT, RETIRED, type Franchise, type LogEntry } from '../types';
import { t } from '../i18n';
import { Ic } from './Icon';
import TeamBadge from './TeamBadge';

/** First day of the 2026 draft. */
const DRAFT_DAY = '2026-06-26';

interface Entry { id: string; d: string; type: string; title: string; detail: string; teams: string[]; skipped: boolean; manual: boolean; undo: () => void }

/** Transaction log: the real moves and draft picks you marked and the changes you made by hand, all undoable. */
export default function MoveLog({ franchise: f, onChange, onOpenMoves }: { franchise: Franchise; onChange: (f: Franchise) => void; onOpenMoves: () => void }) {
  const [files, setFiles] = useState<{ moves: MovesFile | null; draft: DraftFile | null } | null>(null);
  useEffect(() => {
    let on = true;
    Promise.all([loadMoves(), loadDraft()]).then(([moves, draft]) => on && setFiles({ moves, draft }));
    return () => { on = false; };
  }, []);

  const entries = useMemo(() => {
    const team = (abbr: string) => { const tm = teamByAbbr(f, abbr); return abbr === FREE_AGENT ? t('Agente libre') : abbr === RETIRED ? t('Retirado') : tm ? nickname(tm) : abbr; };
    const marks = f.moves ?? {};
    const real = (files?.moves?.moves ?? []).filter((m) => marks[m.id]).map((m): Entry => ({
      id: m.id, d: m.d, ...describe(m, team), teams: teamsIn(m), skipped: marks[m.id].s === 'skipped', manual: false, undo: () => onChange(undoMove(f, m.id, m)),
    }));
    const picks = (files?.draft?.picks ?? []).filter((p) => marks[`d${p[0]}`]).map(([n, , abbr, name, pos]): Entry => ({
      id: `d${n}`, d: DRAFT_DAY, type: t('Draft'), title: `${name} → ${team(abbr)}`, detail: `${t('Elección {n}', { n })} · ${pos}`, teams: [abbr], skipped: false, manual: false, undo: () => onChange(undoMove(f, `d${n}`)),
    }));
    const manual = (f.log ?? []).map((x): Entry => ({
      id: x.id, d: x.d, type: manualType(x), title: x.players.map((p) => p.name).join(', '),
      detail: x.players.map((p) => `${x.players.length > 1 ? `${p.name}: ` : ''}${team(p.from)} → ${team(p.to)}`).join(' · '),
      teams: [...new Set(x.players.flatMap((p) => [p.from, p.to]))].filter((a) => a !== FREE_AGENT && a !== RETIRED), skipped: false, manual: true, undo: () => onChange(undoLog(f, x.id)),
    }));
    return [...real, ...picks, ...manual].sort((a, b) => b.d.localeCompare(a.d));
  }, [f, files, onChange]);

  const missing = files && (!files.moves || !files.draft) && Object.keys(f.moves ?? {}).length > 0;
  const status = (e: Entry) => (e.skipped ? t('Omitido') : t('Hecho'));
  const csv = () => {
    const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
    const rows = [[t('Fecha'), t('Tipo'), t('Estado'), t('Equipos'), t('Movimiento'), t('Detalle')], ...entries.map((e) => [e.d, e.type, status(e), e.teams.join(' / '), e.title, e.detail])];
    const url = URL.createObjectURL(new Blob(['\ufeff' + rows.map((r) => r.map(q).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${f.team}-${f.season}-${t('movimientos')}.csv`.replace(/\s+/g, '_');
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="hw">
      <div className="lg-head">
        <div>
          <h1 className="ui-title">{t('Registro de movimientos')}</h1>
          <p className="muted">{t('Los movimientos reales que has marcado y los fichajes, traspasos y cambios de equipo que haces tú en la app.')}</p>
        </div>
        {entries.length > 0 && <button onClick={csv}><Ic as={Download} />{t('Descargar CSV')}</button>}
      </div>
      {missing && <p className="muted">{t('No he podido cargar los movimientos reales. Comprueba la conexión y vuelve a abrir esta sección.')}</p>}
      {files && !entries.length && !missing && (
        <section className="card lg-empty">
          <h3>{t('Todavía no hay movimientos')}</h3>
          <p className="muted">{t('Marca un movimiento real como hecho u omitido, ficha a un agente libre o haz un traspaso, y aparecerá aquí.')}</p>
          <button className="primary" onClick={onOpenMoves}>{t('Ver movimientos reales')}</button>
        </section>
      )}
      <ul className="lg-list">
        {entries.map((e) => (
          <li key={e.id} className="card">
            <div className="lg-top">
              <span>{shortDate(e.d)} · {e.type}{e.manual && ` · ${t('Manual')}`}</span>
              <span className={`mvstate ${e.skipped ? '' : 'ok'}`}>{status(e)}</span>
            </div>
            <div className="lg-main">
              <span className="lg-teams">{e.teams.slice(0, 3).map((a) => <TeamBadge key={a} team={teamByAbbr(f, a)} size="sm" />)}</span>
              <span><b>{e.title}</b><small className="muted">{e.detail}</small></span>
              <button className="linkish" onClick={() => { e.undo(); notify({ text: t('Movimiento deshecho'), detail: e.title }); }}><Ic as={RotateCcw} />{t('Deshacer')}</button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function describe(m: Move, team: (abbr: string) => string) {
  if (m.k === 't') {
    return {
      type: t('Traspaso'), title: m.legs.map(([a]) => team(a)).join(' / '),
      detail: m.legs.map(([a, players]) => `${team(a)}: ${players.map(([n]) => n).join(', ') || t('otras compensaciones')}`).join(' · '),
    };
  }
  if (m.k === 'x') return { type: t('Retirada'), title: m.n, detail: `${m.from ? `${team(m.from)} → ` : ''}${t('Retirado')}` };
  return {
    type: t(m.k === 'w' ? 'Waivers' : m.k === 'r' ? 'Rescisión' : 'Fichaje'), title: m.n,
    detail: `${team(m.from ?? FREE_AGENT)} → ${team(m.to ?? FREE_AGENT)}`,
  };
}

function manualType(x: LogEntry) {
  if (x.kind === 'trade') return t('Traspaso');
  if (x.players.every((p) => p.to === RETIRED)) return t('Retirada');
  if (x.players.every((p) => p.to === FREE_AGENT)) return t('Despido');
  return x.kind === 'sign' || x.players.every((p) => p.from === FREE_AGENT) ? t('Fichaje') : t('Cambio de equipo');
}
