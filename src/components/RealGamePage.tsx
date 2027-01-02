import { ChevronLeft, ExternalLink, Pencil, Play } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Franchise } from '../types';
import { savedResult } from '../gameday';
import { getLang, t } from '../i18n';
import { myTeam, nickname, teamByAbbr } from '../league';
import { useBigLogo } from '../logos';
import { gameLeaders, myGameOf, perGame, realGameInfo, realHeadline, surname, useLeaders, type Leaders, type Mark, type RealSide } from '../realGame';
import type { RealGame } from '../realLeague';
import { longDate, pointsPct, realResult, seasonName, won, wlo, type Schedule } from '../schedule';
import { DuelColors, DuelFacts, DuelMarks, DuelPoster, DuelResult, DuelTeams, type PosterSide } from './DuelArt';
import GameHeader, { gameColors, type GameHeaderSide } from './GameHeader';
import { Ic } from './Icon';
import { JerseyArt, useJerseyLabel } from './Jersey';
import { DuelPart } from './PreviewDuels';
import ScoreSheet from './ScoreSheet';

const englishDay = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
/** Only searches (udm=7 is Google's Videos tab): nothing is embedded, and no page of the league is linked. */
export const highlightsUrl = (away: string, home: string, day: string) => `https://www.google.com/search?udm=7&q=${encodeURIComponent(`${away} at ${home} NHL game highlights ${englishDay(day)}`)}`;
const boxScoreUrl = (away: string, home: string, day: string) => `https://www.google.com/search?q=${encodeURIComponent(`${away} at ${home} NHL box score ${englishDay(day)}`)}`;

export const streakText = (s: string) => (s ? `${s[0] === 'W' ? t('G') : t('P')}${s.slice(1)}` : '–');
const whoOf = (m: Mark) => (m.shared ? t('{n} jugadores', { n: m.shared }) : m.names.map(surname).join(getLang() === 'en' ? ' and ' : ' y '));

const lead = (m?: Mark) => m && { value: m.value, name: whoOf(m) };
const savesOf = (l: Leaders) => l.goalie && { value: l.goalie.saves, name: surname(l.goalie.name) };
/** «31 de 33» */
const shotsFaced = (l: Leaders) => (l.goalie ? `${l.goalie.saves} ${t('de {n}', { n: l.goalie.against })}` : '–');

/** Share of the shots he stopped */
const share = (l: Leaders) => (l.goalie ? l.goalie.saves / (l.goalie.against || 1) : 0);

interface Figure { names: string[]; line: string; /** Set when he leads his team in points */ points?: number }
/**
 * Who stands out in a team. The one with the most points and, when several are level, the one of them with more goals;
 * with too many level to have their names, its only top scorer; and if there is none, its goalie.
 */
function figureOf(l: Leaders): Figure | undefined {
  const goalsOf = (n: string) => l.scorers.find((s) => s.name === n)?.goals ?? 0;
  const goalText = (n: number) => (n === 1 ? t('1 gol') : t('{n} goles', { n }));
  const { points, shots, goalie, scorers } = l;
  if (points?.names.length) {
    const most = Math.max(...points.names.map(goalsOf));
    const names = points.names.filter((n) => goalsOf(n) === most);
    const shot = names.length === 1 && shots?.names.includes(names[0]) ? shots.value : 0;
    return { names, points: points.value, line: [points.value === 1 ? t('1 punto') : t('{n} puntos', { n: points.value }), most > 0 && goalText(most), shot > 1 && t('{n} tiros', { n: shot })].filter(Boolean).join(' · ') };
  }
  const most = Math.max(0, ...scorers.map((s) => s.goals));
  const top = scorers.filter((s) => s.goals === most);
  if (top.length === 1) return { names: [top[0].name], line: goalText(most) };
  return goalie ? { names: [goalie.name], line: `${t('{n} paradas', { n: goalie.saves })} ${t('de {n}', { n: goalie.against })}` } : undefined;
}

/** A real game, in place of the results: score, leaders, how both teams are left and your result of the same game. */
export default function RealGamePage({ franchise, schedule, game: g, onChange, onBack }: {
  franchise: Franchise; schedule: Schedule; game: RealGame; onChange: (f: Franchise) => void; onBack: () => void;
}) {
  const logos = { [g.away]: useBigLogo(g.away), [g.home]: useBigLogo(g.home) };
  const file = useLeaders();
  const [scoring, setScoring] = useState(false);
  const info = useMemo(() => realGameInfo(schedule, g), [schedule, g]);
  const leaders = useMemo(() => gameLeaders(file, g), [file, g]);
  const me = myTeam(franchise)?.abbr;
  const mine = myGameOf(schedule, me, g);
  const saved = mine && savedResult(franchise, mine);
  const same = saved && won(saved) === won(realResult(mine)!);

  const nameOf = (abbr: string) => { const x = teamByAbbr(franchise, abbr); return x ? nickname(x) : abbr; };
  const { away, home } = info;
  const side = ({ abbr, line }: RealSide, isHome: boolean): GameHeaderSide => {
    const x = teamByAbbr(franchise, abbr);
    return { name: nameOf(abbr), abbr, logo: logos[abbr], color: x?.color ?? '', color2: x?.color2, home: isHome, record: wlo(line) };
  };
  const number = (n: number, digits = 0) => n.toLocaleString(getLang() === 'en' ? 'en-US' : 'es-ES', { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: 'always' } as unknown as Intl.NumberFormatOptions);
  // Until the file with the leaders arrives, no headline that would change a moment later.
  const headline = file === undefined ? null : realHeadline(g, info, leaders, nameOf);
  const streak = (s: string) => (s[0] === 'W' ? 1 : -1) * Number(s.slice(1));
  const [pa, ph] = [perGame(away.line), perGame(home.line)];
  const better = (a: number, b: number) => (a === b ? undefined : a > b ? ('a' as const) : ('b' as const));
  const names = { a: nameOf(g.away), b: nameOf(g.home) };
  // The same colours as the header
  const colorsOf = (abbr: string) => { const x = teamByAbbr(franchise, abbr); return { color: x?.color, color2: x?.color2 }; };
  const [ca, cb] = gameColors(colorsOf(g.away), colorsOf(g.home));
  const jersey = useJerseyLabel();
  const figures = leaders?.map(figureOf);
  const poster = (f: Figure, abbr: string, atHome: boolean): PosterSide => ({
    name: f.names.map(surname).join(' / '),
    line: f.line,
    art: <span className="du-shirts">{f.names.map((n) => <JerseyArt key={n} team={teamByAbbr(franchise, abbr)} label={jersey(n, abbr)} home={atHome} size={f.names.length > 1 ? 74 : 100} />)}</span>,
  });
  const scorers = (l: Leaders) => (l.scorers.length ? l.scorers.map((s) => `${surname(s.name)}${s.goals > 1 ? ` ×${s.goals}` : ''}`).join(', ') : t('Sin goles'));

  return (
    <div className="hw rg">
      <button className="rg-back" onClick={onBack}><ChevronLeft size={18} aria-hidden />{t('Resultados')}</button>
      <section className="gdcard rg-game" aria-label={t('Partido real')}>
        <GameHeader
          icon={null}
          when={`${t('Liga real')} · ${longDate(g.date)}`}
          headline={headline ? t(headline.text, headline.vars) : '\u00a0'}
          me={side(away, false)}
          rival={side(home, true)}
          score={[g.awayGoals, g.homeGoals]}
          facts={<>
            {g.ot && <span><b>{g.ot === 'SO' ? t('Decidido en la tanda de penaltis') : t('Decidido en la prórroga')}</b></span>}
            {(info.arena || info.attendance) && <span>{[info.arena, info.attendance && t('{n} espectadores', { n: number(info.attendance) })].filter(Boolean).join(' · ')}</span>}
            <span>{t('Serie de la temporada')}: <b>{info.series.w}-{info.series.l + info.series.otl}</b></span>
          </>}
          labels={{ home: t('En casa'), away: t('Visitante'), average: '', averageTitle: '', result: '', editResult: '' }}
        />
        <div className="rg-links">
          <a className="main" href={boxScoreUrl(nameOf(g.away), nameOf(g.home), g.date)} target="_blank" rel="noopener noreferrer"><Ic as={ExternalLink} />{t('Buscar box score')}<span className="sr-only"> ({t('abre una búsqueda de Google')})</span></a>
          <a href={highlightsUrl(nameOf(g.away), nameOf(g.home), g.date)} target="_blank" rel="noopener noreferrer"><Ic as={Play} />{t('Resumen')}<span className="sr-only"> ({t('abre una búsqueda de vídeos de Google')})</span></a>
        </div>
      </section>

      <DuelColors a={ca} b={cb}><div className="rg-cols">
        <div>
          {leaders && (
            <DuelPart title={t('Líderes del partido')}>
              {figures?.[0] && figures[1]
                ? <DuelPoster a={poster(figures[0], g.away, false)} b={poster(figures[1], g.home, true)} mid={figures[0].points && figures[1].points ? `${figures[0].points}-${figures[1].points}` : 'VS'} />
                : <DuelTeams {...names} />}
              <div className="du-goals"><p>{scorers(leaders[0])}</p><b>{t('Goles')}</b><p>{scorers(leaders[1])}</p></div>
              <DuelMarks items={[
                // Unless both of them are in large with their points
                ...(figures?.[0]?.points && figures[1]?.points ? [] : [{ label: t('Puntos'), a: lead(leaders[0].points), b: lead(leaders[1].points) }]),
                { label: t('Tiros'), a: lead(leaders[0].shots), b: lead(leaders[1].shots) },
                { label: t('Paradas'), a: savesOf(leaders[0]), b: savesOf(leaders[1]) },
              ].filter((x) => x.a || x.b)} />
              {leaders.some((l) => l.goalie) && <DuelFacts items={[{ label: t('Tiros parados'), a: shotsFaced(leaders[0]), b: shotsFaced(leaders[1]), best: better(share(leaders[0]), share(leaders[1])) }]} />}
            </DuelPart>
          )}
          {file !== undefined && !leaders && <p className="muted rg-none">{file ? t('Los líderes de este partido aún no están disponibles.') : t('No he podido cargar los líderes del partido. Comprueba la conexión y vuelve a abrirlo.')}</p>}
          {mine && (
            <DuelPart title={t('Tu partida')}>
              <DuelResult
                title={saved ? `${won(saved) ? t('Ganaste') : t('Perdiste')} ${saved[0]}-${saved[1]}${saved[2] ? ` ${t('(prór.)')}` : ''}` : undefined}
                text={saved ? (same ? t('Igual que en la realidad') : t('Distinto a la realidad')) : t('Aún no has apuntado este partido.')}
                action={{ label: saved ? t('Editar') : t('Apuntar resultado'), icon: <Pencil size={17} aria-hidden />, onClick: () => setScoring(true) }}
              />
            </DuelPart>
          )}
        </div>
        <div>
          <DuelPart title={t('Cómo queda cada equipo')}>
            <DuelTeams {...names} />
            <DuelFacts items={[
              { label: t('Balance'), a: wlo(away.line), b: wlo(home.line), best: better(pointsPct(away.line), pointsPct(home.line)) },
              { label: t('Puntos'), a: String(away.line.pts), b: String(home.line.pts), best: better(away.line.pts, home.line.pts) },
              { label: t('Últimos 10'), a: wlo(away.line.last10), b: wlo(home.line.last10), best: better(pointsPct(away.line.last10), pointsPct(home.line.last10)) },
              { label: t('Racha'), a: streakText(away.line.streak), b: streakText(home.line.streak), best: better(streak(away.line.streak), streak(home.line.streak)) },
              { label: t('Goles a favor'), a: number(pa.gf, 1), b: number(ph.gf, 1), best: better(pa.gf, ph.gf) },
              { label: t('Goles en contra'), a: number(pa.ga, 1), b: number(ph.ga, 1), best: better(ph.ga, pa.ga) },
            ]} />
          </DuelPart>
          {leaders && (
            <DuelPart title={t('Quién lidera esta temporada')} foot={<p>{t('Temporada {s}, hasta este partido incluido y solo con este equipo.', { s: seasonName(franchise.season) })}</p>}>
              <DuelTeams {...names} />
              <DuelMarks items={([['goals', t('Goles')], ['assists', t('Asist.')], ['points', t('Puntos')]] as const).map(([k, label]) => ({ label, a: lead(leaders[0].season[k]), b: lead(leaders[1].season[k]) }))} />
            </DuelPart>
          )}
        </div>
      </div></DuelColors>
      <p className="st-note">{t('Fuente: Wikipedia')} (CC BY-SA 4.0){leaders && <> · {t('Líderes: SportsDataverse')} (CC BY 4.0)</>}</p>
      {scoring && mine && <ScoreSheet franchise={franchise} games={schedule[me!]} game={mine} onChange={onChange} onClose={() => setScoring(false)} />}
    </div>
  );
}
