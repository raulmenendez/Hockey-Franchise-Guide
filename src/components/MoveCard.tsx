import type { ReactNode } from 'react';
import { myTeam, nickname, teamByAbbr } from '../league';
import { headliner, movedPlayers, moveTitle, type Extra, type Move, type MoveIndex, type MoveStatus } from '../moves';
import { useTableTeam } from '../tableTeam';
import { isRetired, ovrText, FREE_AGENT, type Franchise } from '../types';
import { getLang, t } from '../i18n';
import MoveArt, { type MoveSide } from './MoveArt';
import type { TableTeam } from './TableArt';

export const KIND: Record<Move['k'], string> = { t: 'Traspaso', s: 'Agente libre', w: 'Waivers', r: 'Rescisión', x: 'Retirada' };
export const LEVEL = ['Menor', 'Importante', 'Bombazo'];
/** «ronda 2 de 2027», money or something else */
const extraText = (x: Extra) => { const m = x.match(/^(\d{4})-(\d)$/); return m ? t('ronda {n} de {y}', { n: m[2], y: m[1] }) : x === 'cash' ? t('dinero') : t('otras compensaciones'); };
export const dayText = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(getLang() === 'es' ? 'es-ES' : 'en-US', { day: 'numeric', month: 'short' }).replace('.', '');

/** Position and overall: «C · 87» */
export const playerFacts = (index: MoveIndex, name: string, pos: string) => { const p = index.player(name); return `${pos}${p?.overall ? ` · ${ovrText(p)}` : ''}`; };

/** The teams of a move, each with what it gets, and its best player. */
export function moveSides(m: Move, franchise: Franchise, index: MoveIndex, team: (abbr: string) => TableTeam): { sides: MoveSide[]; first: [string, string, string] } {
  const star = headliner(m, index);
  const first = star[0] ? star : movedPlayers(m)[0] ?? star;
  const side = (over: string, abbr?: string): MoveSide => {
    const club = abbr ? team(abbr) : undefined;
    return { team: club, over, name: club?.name ?? t('Agente libre') };
  };
  const list = (): MoveSide[] => {
    if (m.k === 'x') return [side(t('Se retira con'), m.from)];
    if (m.k !== 't') return [side(m.k === 'r' ? t('Sale de') : t('Viene de'), m.from), side(m.k === 'r' ? t('Queda como') : t('Firma con'), franchise.moves?.[m.id]?.to ?? m.to)];
    // The team with the best player goes first, and each one's best player in large.
    return [...m.legs].sort((a, b) => Number(b[0] === first[2]) - Number(a[0] === first[2])).map(([abbr, players, extras]) => {
      const ovr = (n: string) => index.player(n)?.overall ?? 0;
      const [best, ...others] = [...players].sort((a, b) => ovr(b[0]) - ovr(a[0])).map(([n]) => n);
      const club = team(abbr), picks = extras.map(extraText), onlyPicks = extras.every((x) => /^\d/.test(x));
      if (best) { const rest = [...others, ...picks].join(', '); return { team: club, over: club.name, name: best, rest: rest && `+ ${rest}` }; }
      const name = !extras.length ? t('sin detallar') : !onlyPicks ? t('Compensación') : extras.length > 1 ? t('Elecciones de draft') : t('Elección de draft');
      return { team: club, over: club.name, name, rest: picks.join(', ') || undefined };
    });
  };
  return { sides: list(), first };
}

/** The card of a real move in the Agenda, Traspasos, Fichajes and Retiradas: MoveArt with the data and texts of this app. */
export default function MoveCard({ move: m, franchise, index, status, late, later, year = true, onDone, onSkip, onUndo, onOpen, more }: {
  move: Move; franchise: Franchise; index: MoveIndex; status: MoveStatus;
  late?: boolean;
  /** Its day is still to come in your save */
  later?: boolean;
  /** Without it the year goes without saying */
  year?: boolean;
  onDone: () => void; onSkip: () => void; onUndo?: () => void; onOpen?: () => void; more?: ReactNode;
}) {
  const team = useTableTeam(franchise);
  const open = status === 'pending' || status === 'absent';
  const level = index.level(m);
  const { sides, first } = moveSides(m, franchise, index, team);
  const gone = m.k === 'x' ? index.player(m.n) : undefined;
  const now = gone && !isRetired(gone) ? gone.team ?? myTeam(franchise)?.name : undefined;
  const elsewhere = m.k === 'x' && now && now !== FREE_AGENT && now !== (m.from && teamByAbbr(franchise, m.from)?.name) ? now : undefined;
  const to = teamByAbbr(franchise, first[2]);
  const what = [year && m.d.slice(0, 4), t(KIND[m.k]), later && open && t('Aún no toca')].filter(Boolean).join(' · ');
  return (
    <MoveArt
      sides={sides}
      arrow={m.k !== 't' && m.k !== 'x'}
      date={dayText(m.d)}
      late={late}
      what={what}
      tag={index.rated ? { text: t(LEVEL[level]), level } : undefined}
      title={m.k !== 't' ? m.n : first[0] ? t('{name} a los {team}', { name: first[0], team: to ? nickname(to) : first[2] }) : moveTitle(franchise, m, index)}
      titleHidden={m.k === 't'}
      subtitle={m.k === 't' ? undefined : playerFacts(index, m.n, m.p)}
      info={status === 'included' ? t('Ya reflejado en tu plantilla') : elsewhere ? t('En tu partida está en {team}', { team: elsewhere }) : undefined}
      onOpen={onOpen}
      more={more}
      status={open ? 'pending' : status === 'skipped' ? 'skipped' : 'executed'}
      onDone={open ? onDone : undefined}
      onSkip={open ? onSkip : undefined}
      onRestore={status === 'included' ? undefined : onUndo}
      labels={{ done: t('Hecho en mi partida'), doneShort: t('Hecho'), skip: t('Omitir'), skipped: t('Omitido'), restore: t('Volver a pendiente'), showMore: t('Ver detalles'), hideMore: t('Ocultar detalles') }}
    />
  );
}

