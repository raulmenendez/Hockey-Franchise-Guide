import { Cross } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { Slot } from '../analysis';
import type { Duel } from '../gameday';
import { t } from '../i18n';
import { nickname, type LeagueTeam } from '../league';
import { ovrText, type Player } from '../types';
import { DuelLines, DuelMarks, DuelMore, DuelPoster, DuelRow, DuelRows, type DuelLine, type DuelSide, type PosterSide } from './DuelArt';
import { Ic } from './Icon';
import { JerseyArt, useJerseyLabel } from './Jersey';
import { RosterBox, RosterHead } from './RosterArt';
import { FranchiseBadge } from './Stars';

/** The full preview of a game: the two stars in large and the lines, pairs and goalies in rows, in the colours of both teams. */

/** A part of the page: its heading, its box and its notes under it. */
export function DuelPart({ title, note, foot, children }: { title: string; note?: string; foot?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <RosterHead title={title} note={note} />
      <RosterBox>{children}</RosterBox>
      {foot && <div className="du-foot">{foot}</div>}
    </section>
  );
}

const last = (name: string) => { const p = name.split(' '); return p.length > 1 ? p.slice(1).join(' ') : name; };
const first = (name: string) => { const p = name.split(' '); return p.length > 1 ? p[0] : ''; };
const sideOf = (p?: Player): DuelSide => ({ name: p ? last(p.name) : '—', value: p?.overall || undefined, text: p ? ovrText(p) : '—' });
/** «+3 McDavid», «Igualados» or nothing to say */
const gapText = (a: { name: string; value?: number }, b: { name: string; value?: number }) => {
  if (a.value === undefined || b.value === undefined) return t('Falta alguna media');
  const d = a.value - b.value;
  return d ? `+${Math.abs(d)} ${d > 0 ? a.name : b.name}` : t('Igualados');
};

/** The attributes both players have, and their age. They come from the photos of the rosters. */
function skillLines(a: Player, b: Player): DuelLine[] {
  const rows: [string, number | undefined, number | undefined][] = [
    [t('Aceleración'), a.ratings.acceleration, b.ratings.acceleration],
    [t('Velocidad'), a.ratings.speed, b.ratings.speed],
    [t('Regate'), a.ratings.deking, b.ratings.deking],
    [t('Pase'), a.ratings.passing, b.ratings.passing],
    [t('Slap shot'), a.ratings.slapShot, b.ratings.slapShot],
    [t('Wrist shot'), a.ratings.wristShot, b.ratings.wristShot],
  ];
  return rows.flatMap(([label, x, y]) => (x === undefined || y === undefined ? [] : [{ label, a: x, b: y }]));
}
const ageLine = (a: Player, b: Player): DuelLine[] => (a.age && b.age ? [{ label: t('Edad'), a: a.age, b: b.age, flat: true }] : []);

interface Sides { me?: LeagueTeam; rival?: LeagueTeam; away: boolean }

/** The best player of each side in large, franchise players first, and the next two of each one in rows. */
export function StarDuel({ mine, theirs, ids, me, rival, away, foot }: Sides & { /** Best first */ mine: Player[]; theirs: Player[]; ids: Set<string>; foot?: ReactNode }) {
  const [all, setAll] = useState(false);
  const jersey = useJerseyLabel();
  const [a, b] = [mine[0], theirs[0]];
  if (!a && !b) return null;
  const poster = (p: Player | undefined, team: LeagueTeam | undefined, home: boolean): PosterSide => (p ? {
    name: last(p.name),
    over: first(p.name),
    line: [ids.has(p.id) && t('Franquicia'), p.primaryPosition, p.age && t('{n} años', { n: p.age })].filter(Boolean).join(' · '),
    art: <JerseyArt team={team} label={jersey(p.name, team?.abbr)} home={home} size={96} />,
  } : { name: '—', line: t('Sin jugadores con media en tu partida.') });
  const skills = a && b ? skillLines(a, b) : [];
  /** The ones that set the two stars apart the most. */
  const apart = [...skills].sort((x, y) => Math.abs(y.a - y.b) - Math.abs(x.a - x.b)).slice(0, 4);
  const next = [1, 2].filter((i) => mine[i] || theirs[i]);
  return (
    <DuelPart title={t('Duelo de estrellas')} foot={foot}>
      <DuelPoster a={poster(a, me, !away)} b={poster(b, rival, away)} mid={a && b ? `${a.overall}-${b.overall}` : 'VS'} />
      {skills.length > 0 && <DuelLines items={all ? skills : apart} />}
      {skills.length > apart.length && <DuelMore open={all} label={all ? t('Ver menos') : t('Ver los {n} atributos', { n: skills.length })} onToggle={() => setAll(!all)} />}
      {next.length > 0 && <DuelMarks items={next.map((i) => ({ label: String(i + 1), a: mine[i] && sideOf(mine[i]), b: theirs[i] && sideOf(theirs[i]) }))} />}
    </DuelPart>
  );
}

/** Each line and pair of the duels. */
const UNITS: { title: string; mark: string; slots: Slot[] }[] = [
  { title: '1.ª línea', mark: 'L1', slots: ['LW1', 'C1', 'RW1'] },
  { title: '2.ª línea', mark: 'L2', slots: ['LW2', 'C2', 'RW2'] },
  { title: '1.ª pareja', mark: 'D1', slots: ['LD1', 'RD1'] },
  { title: '2.ª pareja', mark: 'D2', slots: ['LD2', 'RD2'] },
];

/** A player against another one, inside the row of their line. */
function PlayerRow({ d, ids, covers }: { d: Duel; ids: Set<string>; covers: Map<string, string> }) {
  const [open, setOpen] = useState(false);
  const { mine: a, theirs: b } = d;
  const notes = (p?: Player) => {
    if (!p) return undefined;
    const out = covers.get(p.id);
    return (ids.has(p.id) || out) && <>{ids.has(p.id) && <FranchiseBadge />}{out && <p className="du-hurt"><Ic as={Cross} />{t('por {name}', { name: last(out) })}</p>}</>;
  };
  const [x, y] = [{ ...sideOf(a), notes: notes(a) }, { ...sideOf(b), notes: notes(b) }];
  const skills = a && b ? skillLines(a, b) : [];
  return (
    <DuelRow a={x} b={y} mid={d.position} tip={gapText(x, y)} open={open} title={t('Comparar sus atributos')} onToggle={() => setOpen(!open)}>
      {open && a && b && <DuelLines soft items={[...skills, ...ageLine(a, b)]} />}
      {open && !skills.length && <p className="du-say">{t('Sus atributos salen al leer una foto de su plantilla.')}</p>}
    </DuelRow>
  );
}

/** A row per line and pair, by the average of the spots where both players have one. It opens player by player. */
export function UnitDuels({ duels, ids, covers, names, foot }: { duels: Duel[]; ids: Set<string>; /** Who each player stands in for: id → name of the injured one */ covers: Map<string, string>; names: [string, string]; foot?: ReactNode }) {
  const [open, setOpen] = useState<string | null>(null);
  const units = UNITS.map((u) => {
    const list = duels.filter((d) => u.slots.includes(d.slot));
    const both = list.filter((d) => d.mine?.overall && d.theirs?.overall);
    const side = (k: 'mine' | 'theirs', whole: boolean): DuelSide => {
      // Its best player gives the name to the line; the others go under it.
      const players = list.flatMap((d) => d[k] ?? []).sort((x, y) => y.overall - x.overall);
      const [best, ...rest] = players;
      return {
        name: best ? t(u.slots.length > 2 ? 'Línea {name}' : 'Pareja {name}', { name: last(best.name) }) : '—',
        value: both.length ? Math.round(both.reduce((n, d) => n + d[k]!.overall, 0) / both.length) : undefined,
        notes: whole && rest.length ? rest.map((p) => last(p.name)).join(', ') : undefined,
      };
    };
    return { ...u, title: t(u.title), list, a: side('mine', open !== u.mark), b: side('theirs', open !== u.mark) };
  });
  const known = units.filter((u) => u.a.value !== undefined && u.b.value !== undefined);
  const wins = known.filter((u) => u.a.value! > u.b.value!).length;
  return (
    <DuelPart title={t('Duelos línea a línea')} note={known.length ? t('Ganas {a} de {n}', { a: wins, n: known.length }) : undefined} foot={foot}>
      <DuelRows>
        {units.map((u) => (
          <DuelRow key={u.mark} a={u.a} b={u.b} mid={u.mark} open={open === u.mark} title={t('Ver jugador por jugador')} onToggle={() => setOpen(open === u.mark ? null : u.mark)}
            tip={`${u.title} · ${gapText({ name: names[0], value: u.a.value }, { name: names[1], value: u.b.value })}`}>
            {open === u.mark && <DuelRows>{u.list.map((d) => <PlayerRow key={d.slot} d={d} ids={ids} covers={covers} />)}</DuelRows>}
          </DuelRow>
        ))}
      </DuelRows>
    </DuelPart>
  );
}

/** The two goalies in one row. */
export const GoalieDuel = ({ mine, theirs }: { mine?: Player; theirs?: Player }) => <DuelMarks items={[{ label: 'G', a: sideOf(mine), b: sideOf(theirs) }]} />;

/** Names for both sides of a duel. */
export const teamName = (team: LeagueTeam | undefined, abbr = '') => (team ? nickname(team) : abbr);
