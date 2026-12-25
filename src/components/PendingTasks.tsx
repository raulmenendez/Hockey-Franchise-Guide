import { ArrowLeftRight, Check, ChevronDown, ChevronRight, PenLine, UserMinus, X, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import type { PendingMoves } from '../badges';
import { nickname, teamByAbbr } from '../league';
import { doMove, headliner, moveTitle, movedPlayers, sectionOf, skipMove, undoMove, type Move, type MoveIndex, type MovesSection } from '../moves';
import { notify } from '../notices';
import { shortDate } from '../schedule';
import { FREE_AGENT, type Franchise } from '../types';
import { t, tx } from '../i18n';
import TeamBadge from './TeamBadge';

interface Props {
  franchise: Franchise;
  onChange: (f: Franchise) => void;
  day: string;
  pending: PendingMoves;
  index: MoveIndex;
  /** False once the regular season is over */
  hasGame: boolean;
  onOpen: (section: MovesSection, pendingOnly: boolean) => void;
}

const TILES: { id: MovesSection; icon: LucideIcon; label: () => string }[] = [
  { id: 'trades', icon: ArrowLeftRight, label: () => tx('Traspasos', 'Trades') },
  { id: 'signings', icon: PenLine, label: () => t('Fichajes') },
  { id: 'retirements', icon: UserMinus, label: () => t('Retiradas') },
];
/** Rows of each group at first, and how many more each «Ver más» brings */
const SHOWN = 3;
const MORE = 10;
/** Folded or not, remembered on this device */
const FOLD_KEY = 'hfg-tasks-folded';
const readFolded = () => { try { return localStorage.getItem(FOLD_KEY) === '1'; } catch { return false; } };

/** Agenda, right under the day of your save: the real moves to copy before you play, today's and the overdue ones. */
export default function PendingTasks({ franchise, onChange, day, pending, index, hasGame, onOpen }: Props) {
  const [shown, setShown] = useState(SHOWN);
  const [folded, setFolded] = useState(readFolded);
  const fold = () => {
    try { localStorage.setItem(FOLD_KEY, folded ? '0' : '1'); } catch { /* ignore */ }
    setFolded(!folded);
  };
  const total = pending.all.length;
  const groups = [
    { id: 'today', label: t('Hoy'), list: pending.all.filter((m) => m.d === day) },
    { id: 'late', label: t('Atrasado'), list: pending.all.filter((m) => m.d < day) },
  ].filter((g) => g.list.length);
  const hidden = groups.reduce((n, g) => n + Math.max(0, g.list.length - shown), 0);
  const decide = (m: Move, next: Franchise, text: string) => {
    onChange(next);
    notify({ text, detail: moveTitle(franchise, m, index), undo: (f) => undoMove(f, m.id, m) });
  };

  return (
    <section className={`card tasks ${total ? '' : 'clear'} ${folded ? 'folded' : ''}`} aria-labelledby="tasks-title">
      <h3 className="tk-head"><button onClick={fold} aria-expanded={!folded} aria-controls="tasks-detail">
        <span id="tasks-title">{hasGame ? t('Antes del próximo partido') : t('Pendiente en tu partida')}</span>
        <small>{total === 0 ? t('Todo al día hasta el {d}', { d: shortDate(day) }) : total === 1 ? t('1 movimiento real por copiar hasta el {d}', { d: shortDate(day) }) : t('{n} movimientos reales por copiar hasta el {d}', { n: total, d: shortDate(day) })}</small>
        <ChevronDown size={20} aria-hidden />
      </button></h3>
      <div id="tasks-detail" hidden={folded}>
        <div className="tk-tiles">
          {TILES.map(({ id, icon: Icon, label }) => {
            const n = pending[id];
            return (
              <button key={id} className={`tk-tile ${id} ${n ? 'todo' : 'ok'}`} onClick={() => onOpen(id, n > 0)} aria-label={`${label()}: ${n === 0 ? t('al día') : n === 1 ? t('1 pendiente') : t('{n} pendientes', { n })}`}>
                <span className="tk-icon"><Icon size={17} aria-hidden /></span>
                <b>{n || <Check size={20} strokeWidth={3} aria-hidden />}</b>
                <small>{label()}</small>
              </button>
            );
          })}
        </div>
        {groups.map((g) => (
          <div key={g.id} className={`tk-group ${g.id}`}>
            <h4>{g.label} <span>{g.list.length}</span></h4>
            <ul>
              {g.list.slice(0, shown).map((m) => (
                <Task key={m.id} move={m} franchise={franchise} index={index} late={g.id === 'late'}
                  onOpen={() => onOpen(sectionOf(m), true)}
                  onDone={() => decide(m, doMove(franchise, m, index), t('Hecho'))}
                  onSkip={() => decide(m, skipMove(franchise, m.id), t('Omitido'))} />
              ))}
            </ul>
          </div>
        ))}
        {hidden > 0 && <button className="st-more" onClick={() => setShown(shown + MORE)}>{t('Ver más ({n})', { n: hidden })}</button>}
      </div>
    </section>
  );
}

function Task({ move: m, franchise, index, late, onOpen, onDone, onSkip }: { move: Move; franchise: Franchise; index: MoveIndex; late: boolean; onOpen: () => void; onDone: () => void; onSkip: () => void }) {
  const [name, , to] = headliner(m, index);
  const { icon: Icon } = TILES.find((x) => x.id === sectionOf(m))!;
  const title = moveTitle(franchise, m, index);
  // Who gets him; when nobody does, who loses him.
  const team = teamByAbbr(franchise, m.k !== 't' && (m.k === 'x' || to === FREE_AGENT) ? m.from ?? '' : to);
  const others = movedPlayers(m).length - 1;
  const where = m.k === 'x' ? t('Se retira') : `${t(m.k === 't' ? 'Traspaso' : m.k === 'w' ? 'Waivers' : m.k === 'r' ? 'Rescisión' : 'Fichaje')} → ${to === FREE_AGENT ? t('Agente libre') : team ? nickname(team) : to}`;
  return (
    <li>
      <button className="tk-open" onClick={onOpen}>
        {team ? <TeamBadge team={team} size="sm" /> : <span className="tk-noteam" aria-hidden><Icon size={15} /></span>}
        <span>
          <b>{name}</b>
          <small>{late && <i>{shortDate(m.d)} · </i>}{where}{others > 0 && ` · ${others === 1 ? t('y 1 jugador más') : t('y {n} jugadores más', { n: others })}`}</small>
        </span>
        <ChevronRight size={15} aria-hidden />
      </button>
      <button className="tk-skip" onClick={onSkip} aria-label={`${t('Omitir')}: ${title}`} title={t('Omitir')}><X size={17} aria-hidden /></button>
      <button className="tk-done" onClick={onDone} aria-label={`${t('Hecho en mi partida')}: ${title}`} title={t('Hecho en mi partida')}><Check size={19} strokeWidth={2.75} aria-hidden /></button>
    </li>
  );
}
