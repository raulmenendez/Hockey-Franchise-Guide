import { ArrowLeftRight, Check, ChevronDown, PenLine, UserMinus, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import type { PendingMoves } from '../badges';
import { doMove, moveTitle, sectionOf, skipMove, undoMove, type Move, type MoveIndex, type MovesSection } from '../moves';
import { notify } from '../notices';
import { shortDate } from '../schedule';
import type { Franchise } from '../types';
import { t, tx } from '../i18n';
import { useTableTeam } from '../tableTeam';
import MoveCard, { KIND, LEVEL, dayText, moveSides } from './MoveCard';
import { MoveRows, type MoveRow } from './MoveRows';
import SwipeRow from './SwipeRow';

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
/** Cards of today at first, and how many more each «Ver más» brings */
const SHOWN = 3;
const MORE = 10;
/** Overdue moves in short rows, under the first one */
const LATE_ROWS = 6;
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
  const today = pending.all.filter((m) => m.d === day);
  const late = pending.all.filter((m) => m.d < day);
  const hidden = Math.max(0, today.length - shown);
  const team = useTableTeam(franchise);
  const decide = (m: Move, next: Franchise, text: string) => {
    onChange(next);
    notify({ text, detail: moveTitle(franchise, m, index), undo: (f) => undoMove(f, m.id, m) });
  };

  const done = (m: Move) => () => decide(m, doMove(franchise, m, index), t('Hecho'));
  const skip = (m: Move) => () => decide(m, skipMove(franchise, m.id), t('Omitido'));

  const card = (m: Move, isLate?: boolean) => (
    <MoveCard move={m} franchise={franchise} index={index} late={isLate} onOpen={() => onOpen(sectionOf(m), true)}
      status="pending" year={false} onDone={done(m)} onSkip={skip(m)} />
  );
  const swipe = (m: Move, isLate?: boolean) => (
    <SwipeRow key={m.id} onDone={done(m)} onSkip={skip(m)} doneLabel={t('Hecho')} skipLabel={t('Omitir')}>{card(m, isLate)}</SwipeRow>
  );
  /** An overdue move as a short row: the player goes from the first team to the last one. */
  const row = (m: Move): MoveRow => {
    const { sides, first } = moveSides(m, franchise, index, team);
    const level = index.level(m);
    return {
      id: m.id,
      // In a trade the one that gets the player comes first
      teams: m.k === 't' ? [...sides.slice(1, 3), sides[0]] : sides,
      name: m.k === 't' ? first[0] || sides[0].name : m.n,
      date: dayText(m.d),
      what: t(KIND[m.k]),
      tag: index.rated && level > 0 ? t(LEVEL[level]) : undefined,
      card: card(m, true),
      onDone: done(m),
      onSkip: skip(m),
    };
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
        {today.length > 0 && (
          <div className="tk-group today">
            <h4>{t('Hoy')} <span>{today.length}</span></h4>
            <ul>{today.slice(0, shown).map((m) => swipe(m))}</ul>
            {hidden > 0 && <button className="st-more" onClick={() => setShown(shown + MORE)}>{t('Ver más ({n})', { n: hidden })}</button>}
          </div>
        )}
        {late.length > 0 && (
          <div className="tk-group late">
            <h4>{t('Atrasado')} <span>{late.length}</span></h4>
            <ul>{swipe(late[0], true)}</ul>
            {late.length > 1 && (
              <MoveRows rows={late.slice(1).map(row)} max={LATE_ROWS}
                labels={{ done: t('Hecho'), skip: t('Omitir'), markDone: (name) => t('Marcar como hecho: {name}', { name }), showRest: (n) => t('Ver los {n} restantes', { n }), showFewer: t('Ver menos') }} />
            )}
          </div>
        )}
      </div>
    </section>
  );
}
