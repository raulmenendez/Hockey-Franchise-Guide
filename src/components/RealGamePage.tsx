import { ChevronLeft, ExternalLink, Pencil, Play } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import type { Franchise } from '../types';
import { savedResult } from '../gameday';
import { getLang, t } from '../i18n';
import { myTeam, nickname, teamByAbbr } from '../league';
import { useBigLogo } from '../logos';
import { gameLeaders, myGameOf, perGame, realGameInfo, realHeadline, surname, useLeaders, type Leaders, type Mark, type RealSide } from '../realGame';
import type { RealGame } from '../realLeague';
import { longDate, pointsPct, realResult, seasonName, won, wlo, type Schedule } from '../schedule';
import GameHeader, { type GameHeaderSide } from './GameHeader';
import { Ic } from './Icon';
import ScoreSheet from './ScoreSheet';
import TeamBadge from './TeamBadge';

const englishDay = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
/** Only searches (udm=7 is Google's Videos tab): nothing is embedded, and no page of the league is linked. */
export const highlightsUrl = (away: string, home: string, day: string) => `https://www.google.com/search?udm=7&q=${encodeURIComponent(`${away} at ${home} NHL game highlights ${englishDay(day)}`)}`;
const boxScoreUrl = (away: string, home: string, day: string) => `https://www.google.com/search?q=${encodeURIComponent(`${away} at ${home} NHL box score ${englishDay(day)}`)}`;

export const streakText = (s: string) => (s ? `${s[0] === 'W' ? t('G') : t('P')}${s.slice(1)}` : '–');
const whoOf = (m: Mark) => (m.shared ? t('{n} jugadores', { n: m.shared }) : m.names.map(surname).join(getLang() === 'en' ? ' and ' : ' y '));

function Card({ title, children }: { title: string; children: ReactNode }) {
  return <section className="card rg-card" aria-label={title}><h2 className="sectiontitle">{title}</h2>{children}</section>;
}

/** Two values around what they measure, the better one in bold. */
function Compare({ label, away, home, best = 0 }: { label: string; away: ReactNode; home: ReactNode; /** > 0 the visitor, < 0 the home team */ best?: number }) {
  return (
    <div className="rg-row">
      <span className={best > 0 ? 'top' : ''}>{away}</span><small>{label}</small><span className={best < 0 ? 'top' : ''}>{home}</span>
    </div>
  );
}

/** The best of each team in something, with a bar that splits what both add up to. */
function LeaderRow({ label, away, home }: { label: string; away?: { value: number; who: string }; home?: { value: number; who: string } }) {
  if (!away && !home) return null;
  const [a, h] = [away?.value ?? 0, home?.value ?? 0];
  return (
    <div className="rg-lead">
      <div>
        <b className={a >= h ? 'top' : ''}>{away?.value ?? '–'}</b><span className={a >= h ? 'top' : ''}>{away?.who}</span>
        <small>{label}</small>
        <span className={h >= a ? 'top' : ''}>{home?.who}</span><b className={h >= a ? 'top' : ''}>{home?.value ?? '–'}</b>
      </div>
      <div className="rg-bar" aria-hidden><i className={a >= h ? 'top' : ''} style={{ flexGrow: a }} /><i className={h >= a ? 'top' : ''} style={{ flexGrow: h }} /></div>
    </div>
  );
}

const lead = (m?: Mark) => m && { value: m.value, who: whoOf(m) };
const saves = (l: Leaders) => l.goalie && { value: l.goalie.saves, who: `${surname(l.goalie.name)} (${t('de {n}', { n: l.goalie.against }).replace(' ', '\u00a0')})` };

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
  const teams = (
    <div className="rg-teams">
      {[away, home].map((s) => <span key={s.abbr}><TeamBadge team={teamByAbbr(franchise, s.abbr)} size="sm" /><b>{nameOf(s.abbr)}</b></span>)}
    </div>
  );
  const seasonMark = (l: Leaders, k: 'goals' | 'assists' | 'points') => { const m = l.season[k]; return m ? `${whoOf(m)}\u00a0·\u00a0${m.value}` : '–'; };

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

      <div className="rg-cols">
        <div>
          {leaders && (
            <Card title={t('Líderes del partido')}>
              {teams}
              <div className="rg-goals">
                {leaders.map((l, i) => <p key={i}>{l.scorers.length ? l.scorers.map((s) => `${surname(s.name)}${s.goals > 1 ? ` ×${s.goals}` : ''}`).join(', ') : t('Sin goles')}</p>)}
                <small>{t('Goles')}</small>
              </div>
              <LeaderRow label={t('Puntos')} away={lead(leaders[0].points)} home={lead(leaders[1].points)} />
              <LeaderRow label={t('Tiros')} away={lead(leaders[0].shots)} home={lead(leaders[1].shots)} />
              <LeaderRow label={t('Paradas')} away={saves(leaders[0])} home={saves(leaders[1])} />
            </Card>
          )}
          {file !== undefined && !leaders && <p className="muted rg-none">{file ? t('Los líderes de este partido aún no están disponibles.') : t('No he podido cargar los líderes del partido. Comprueba la conexión y vuelve a abrirlo.')}</p>}
          {mine && (
            <Card title={t('Tu partida')}>
              <div className="rg-mine">
                <p>{saved ? <><b>{won(saved) ? t('Ganaste') : t('Perdiste')} {saved[0]}-{saved[1]}{saved[2] ? ` ${t('(prór.)')}` : ''}</b><span className={same ? 'same' : ''}> · {same ? t('igual que en la realidad') : t('distinto a la realidad')}</span></> : t('Aún no has apuntado este partido.')}</p>
                <button className="tool" onClick={() => setScoring(true)}><Ic as={Pencil} />{saved ? t('Editar') : t('Apuntar resultado')}</button>
              </div>
            </Card>
          )}
        </div>
        <div>
          <Card title={t('Cómo queda cada equipo')}>
            {teams}
            <Compare label={t('Balance')} away={wlo(away.line)} home={wlo(home.line)} best={pointsPct(away.line) - pointsPct(home.line)} />
            <Compare label={t('Puntos')} away={away.line.pts} home={home.line.pts} best={away.line.pts - home.line.pts} />
            <Compare label={t('Últimos 10')} away={wlo(away.line.last10)} home={wlo(home.line.last10)} best={pointsPct(away.line.last10) - pointsPct(home.line.last10)} />
            <Compare label={t('Racha')} away={streakText(away.line.streak)} home={streakText(home.line.streak)} best={streak(away.line.streak) - streak(home.line.streak)} />
            <Compare label={t('Goles a favor')} away={number(pa.gf, 1)} home={number(ph.gf, 1)} best={pa.gf - ph.gf} />
            <Compare label={t('Goles en contra')} away={number(pa.ga, 1)} home={number(ph.ga, 1)} best={ph.ga - pa.ga} />
          </Card>
          {leaders && (
            <Card title={t('Quién lidera esta temporada')}>
              {teams}
              {([['goals', t('Goles')], ['assists', t('Asistencias')], ['points', t('Puntos')]] as const).map(([k, label]) => (
                <Compare key={k} label={label} away={seasonMark(leaders[0], k)} home={seasonMark(leaders[1], k)} />
              ))}
              <p className="rg-note">{t('Temporada {s}, hasta este partido incluido y solo con este equipo.', { s: seasonName(franchise.season) })}</p>
            </Card>
          )}
        </div>
      </div>
      <p className="st-note">{t('Fuente: Wikipedia')} (CC BY-SA 4.0){leaders && <> · {t('Líderes: SportsDataverse')} (CC BY 4.0)</>}</p>
      {scoring && mine && <ScoreSheet franchise={franchise} games={schedule[me!]} game={mine} onChange={onChange} onClose={() => setScoring(false)} />}
    </div>
  );
}
