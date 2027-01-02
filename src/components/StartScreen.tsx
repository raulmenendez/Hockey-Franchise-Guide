import { ArrowLeftRight, CalendarDays, Camera, PenLine, SlidersHorizontal, Trash2 } from 'lucide-react';
import { useMemo } from 'react';
import { getLang, t, tx } from '../i18n';
import { byDivision, defaultTeams, myTeam, nickname, type LeagueTeam } from '../league';
import { useSchedule } from '../mySchedule';
import { OPENING_DAY, SEASON, seasonName, wlo } from '../schedule';
import { lastOpenSave } from '../storage';
import { teamLine } from '../teamLine';
import { teamTheme } from '../teamTheme';
import type { Franchise } from '../types';
import { CloudSyncPanel } from './CloudSync';
import { CoverHero, CoverTile, CoverTiles, type CoverAction } from './CoverArt';
import { TeamArt } from './HockeyArt';
import { Ic } from './Icon';
import InstallButton from './InstallButton';
import { QuickPrefs } from './Preferences';
import { Legal } from './SourcesDialog';
import TeamBadge from './TeamBadge';

interface Props {
  saves: Franchise[];
  onOpen: (id: string) => void;
  /** Opens a save on its game settings */
  onSetUp: (id: string) => void;
  onDelete: (id: string) => void;
  onStart: (team: LeagueTeam) => void;
  onDemo: () => void;
}

const dayOf = (f: Franchise) => new Date(`${f.currentDate ?? OPENING_DAY}T12:00:00`).toLocaleDateString(getLang() === 'en' ? 'en-US' : 'es-ES', { day: 'numeric', month: 'short', year: 'numeric' }).replace('.', '');
/** The card of a team: its second colour behind the drawing and the first one, dark enough to read on it, under the words. */
const coverColors = (team?: LeagueTeam) => {
  if (!team?.color) return { from: '#e8772e', to: '#13233f' };
  const theme = teamTheme(team.color, team.color2 ?? '#ffffff');
  return { from: theme['--team-slab'], to: theme['--team-bg'] };
};

/** The save you were in, in large: its team, its day, how it is doing and the button to go on. */
function MainSave({ save, actions, onOpen }: { save: Franchise; actions: CoverAction[]; onOpen: () => void }) {
  const team = myTeam(save);
  const schedule = useSchedule(save);
  const line = useMemo(() => teamLine(save, (team && schedule?.[team.abbr]) || []), [save, schedule, team]);
  const name = team ? nickname(team) : save.team;
  const facts = [
    { value: dayOf(save), label: t('Día de tu partida') },
    ...(line.record ? [{ value: wlo(line.record), label: t('Balance') }] : []),
  ];
  return (
    <CoverHero title={name} sub={`${t('Temporada')} ${seasonName(save.season)}`} {...coverColors(team)} art={<TeamArt team={team} />} pill={t('Tu partida')} facts={facts} go={t('Continuar')}
      label={[t('Continuar'), save.team, dayOf(save)].join(' · ')} onOpen={onOpen} actions={actions} />
  );
}

/** Start screen: your save in large and, with none yet, what the app does and the teams to start with. */
export default function StartScreen({ saves, onOpen, onSetUp, onDelete, onStart, onDemo }: Props) {
  const main = saves.find((f) => f.id === lastOpenSave(saves));
  const others = saves.filter((f) => f !== main);
  const actions = (f: Franchise): CoverAction[] => [
    { label: t('Borrar la partida: {name}', { name: `${f.team}, ${dayOf(f)}` }), icon: <Trash2 size={19} aria-hidden />, onClick: () => onDelete(f.id), danger: true },
    { label: t('Configurar el juego'), icon: <SlidersHorizontal size={19} aria-hidden />, onClick: () => onSetUp(f.id) },
  ];
  const about = (
    <section className="hm-about">
      <h2 className="ui-title">{t('Lleva tu franquicia al día con el calendario real')}</h2>
      <p>{t('En la primera temporada tu partida juega el calendario real de 2026-27. La app te dice qué toca cada día, cómo va tu equipo frente a la realidad y te ayuda con fichajes, traspasos y el draft.')}</p>
      <ul>
        <li><Ic as={CalendarDays} />{t('Agenda real')}</li><li><Ic as={ArrowLeftRight} />{tx('Traspasos', 'Trades')}</li><li><Ic as={PenLine} />{t('Agentes libres')}</li><li><Ic as={Camera} />{t('Fotos')}</li>
      </ul>
    </section>
  );

  return (
    <div className="home hw">
      <div className="homestripes" aria-hidden />
      <main className="hm">
        <header className="brand">
          <img className="logo" src={`${import.meta.env.BASE_URL}icon.svg`} alt="" />
          <div><h1>Hockey Franchise Guide</h1><p>{t('Temporada')} {seasonName(SEASON)}</p></div>
          <QuickPrefs />
        </header>

        {main ? <MainSave key={main.id} save={main} actions={actions(main)} onOpen={() => onOpen(main.id)} /> : about}

        {others.length > 0 && (
          <section>
            <h2 className="ui-title">{t('Tus otras partidas')}</h2>
            <CoverTiles>
              {others.map((f) => {
                const team = myTeam(f);
                return (
                  <CoverTile key={f.id} title={team ? nickname(team) : f.team} sub={[seasonName(f.season), dayOf(f)]} {...coverColors(team)} art={<TeamArt team={team} />}
                    label={[t('Abrir partida'), f.team, dayOf(f)].join(' · ')} onOpen={() => onOpen(f.id)} actions={actions(f).reverse()} />
                );
              })}
            </CoverTiles>
          </section>
        )}

        <div className="hm-tools"><CloudSyncPanel /><InstallButton /></div>

        <section>
          <h2 className="ui-title">{saves.length ? t('Empezar otra partida') : t('¿Con qué equipo juegas?')}</h2>
          <p className="hm-note">{t('La app toma los colores de tu equipo. Puedes cambiarlo más tarde en el menú.')}</p>
          {byDivision(defaultTeams()).map((l) => (
            <div key={l.league}>
              <h3 className="leaguetitle">{t(l.league)}</h3>
              {l.divisions.map((d) => (
                <div key={d.division}>
                  <h4 className="divtitle">{t(d.division)}</h4>
                  <div className="teamgrid">
                    {d.teams.map((tm) => (
                      <button key={tm.id} className="teampick" onClick={() => onStart(tm)}>
                        <TeamBadge team={tm} />
                        <span><small>{tm.city}</small><strong>{nickname(tm)}</strong></span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ))}
          <p className="center"><button className="linkish" onClick={onDemo}>{t('O prueba con una partida de ejemplo')}</button></p>
        </section>
        {main && about}
        <Legal />
      </main>
    </div>
  );
}
