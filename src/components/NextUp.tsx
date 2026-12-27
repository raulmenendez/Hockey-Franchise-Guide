import { Check, ChevronUp } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Franchise } from '../types';
import { myTeam, nickname, teamByAbbr } from '../league';
import { doMove, moveTitle, undoMove, type Move, type MoveIndex } from '../moves';
import { notify } from '../notices';
import { OPENING_DAY, shortDate, weekday } from '../schedule';
import { useSchedule } from '../mySchedule';
import { t } from '../i18n';
import { useSwipeAway } from '../useSwipeAway';

interface Props {
  franchise: Franchise;
  onChange: (f: Franchise) => void;
  /** Real moves still to do by the day of your save, oldest first */
  due: Move[];
  index: MoveIndex;
  onOpen: () => void;
}

/** Swiped away: it stays hidden in every section until the app is loaded again, so it is not stored. */
let swipedAway = false;

/**
 * Phones and portrait tablets: what the agenda says is next, docked above the bottom bar outside the
 * agenda. First the real moves already due (✓ marks them done, as in the basketball app), then the next game.
 * A swipe to either side puts it away until the next time the app is loaded.
 */
export default function NextUp({ franchise, onChange, due, index, onOpen }: Props) {
  const schedule = useSchedule(franchise);
  const me = myTeam(franchise);
  const day = franchise.currentDate ?? OPENING_DAY;
  const move = due[0];
  const next = me && schedule?.[me.abbr]?.find((g) => g.date >= day);

  const [away, setAway] = useState(swipedAway);
  const swipe = useSwipeAway(() => { swipedAway = true; setAway(true); });

  // Other floating messages move up by the height of this strip.
  const dock = away ? '0px' : move ? '74px' : next ? '52px' : '0px';
  useEffect(() => {
    document.documentElement.style.setProperty('--dock', dock);
    return () => { document.documentElement.style.removeProperty('--dock'); };
  }, [dock]);

  const rival = next && teamByAbbr(franchise, next.rival);
  const when = next && (next.date === day ? t('HOY') : `${weekday(next.date)} ${shortDate(next.date)}`);
  if (away) return null;
  if (move) {
    const late = move.d < day;
    const title = moveTitle(franchise, move, index);
    const label = late ? t('Atrasado') : t('Hoy');
    const kind = t(move.k === 't' ? 'Traspaso' : move.k === 'w' ? 'Waivers' : move.k === 'r' ? 'Rescisión' : move.k === 'x' ? 'Retirada' : 'Fichaje');
    return (
      <div className={`nextup nu-move ${late ? 'late' : ''}`} {...swipe}>
        <button className="nu-open" onClick={onOpen} aria-label={`${t('Agenda')}: ${label}, ${title}`}>
          <span className="nu-day" aria-hidden><b>{Number(move.d.slice(8))}</b><small>{shortDate(move.d).replace(/[\d ]/g, '')}</small></span>
          <span className="nu-body">
            <small><em>{label}</em> · {kind}{due.length > 1 && ` · ${t('1 de {n}', { n: due.length })}`}</small>
            <b>{title}</b>
            <small><ChevronUp size={13} aria-hidden />{next ? `${t('Próximo partido')}: ${when} ${next.away ? '@' : 'vs'} ${rival ? nickname(rival) : next.rival}` : t('Ver la agenda')}</small>
          </span>
        </button>
        <button className="nu-check" aria-label={`${t('Hecho en mi partida')}: ${title}`} onClick={() => {
          onChange(doMove(franchise, move, index));
          notify({ text: t('Hecho'), detail: title, undo: (f) => undoMove(f, move.id, move) });
        }}><Check size={20} strokeWidth={2.75} aria-hidden /></button>
      </div>
    );
  }
  if (!next) return null;
  return (
    <button className="nextup" onClick={onOpen} {...swipe}>
      <span className="nu-when">{when}</span>
      <span className="nu-chip" style={{ background: rival?.color, boxShadow: `inset 0 -3px 0 ${rival?.color2}` }}>{next.rival}</span>
      <span className="nu-text">{next.away ? '@' : 'vs'} <b>{rival ? nickname(rival) : next.rival}</b> · {next.away ? t('Fuera') : t('En casa')}</span>
      <span className="nu-go">{t('Agenda')} ›</span>
    </button>
  );
}
