import { Ic } from './components/Icon';
import { ArrowLeftRight, CalendarDays, Camera, PenLine } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Franchise } from './types';
import { lastOpenSave, loadFranchises, newId, rememberOpenSave, saveFranchises } from './storage';
import FranchiseView from './components/FranchiseView';
import { demoFranchise } from './demo';
import { byDivision, defaultTeams, myTeam, nickname, type LeagueTeam } from './league';
import SaveInfo from './components/SaveInfo';
import TeamBadge from './components/TeamBadge';
import InstallButton from './components/InstallButton';
import { Legal, SourcesDialog } from './components/SourcesDialog';
import { OPENING_DAY, SEASON, seasonName } from './schedule';
import { fillOveralls, loadRosters, rosterPlayers } from './rosters';
import { t, tx, usePrefs } from './i18n';
import { QuickPrefs } from './components/Preferences';
import { ChooseSaveDialog, CloudConflictDialog, CloudSyncPanel } from './components/CloudSync';
import { connectSaves, noteSaves, noteTouchUp, useCloudSync } from './cloud/sync';
import { notify } from './notices';

export default function App() {
  usePrefs(); // re-render everything when the language or theme changes
  const [franchises, setFranchises] = useState<Franchise[]>(loadFranchises);
  const [openId, setOpenId] = useState<string | null>(() => lastOpenSave(loadFranchises()));
  useEffect(() => { if (openId) rememberOpenSave(openId); }, [openId]);

  const synced = useCloudSync().user !== null;

  useEffect(() => connectSaves(setFranchises), []);
  useEffect(() => {
    if (saveFranchises(franchises)) noteSaves(franchises);
    else notify(t('No queda espacio en este dispositivo: los últimos cambios no se han guardado.'));
  }, [franchises]);

  const open = franchises.find((f) => f.id === openId) ?? null;

  const update = (f: Franchise) =>
    setFranchises((list) => list.map((x) => (x.id === f.id ? { ...f, updatedAt: new Date().toISOString() } : x)));

  const remove = (id: string) => {
    if (!window.confirm(synced ? t('¿Borrar esta franquicia y todos sus datos? Se borrará también de tus otros dispositivos.') : t('¿Borrar esta franquicia y todos sus datos?'))) return;
    setFranchises((list) => list.filter((x) => x.id !== id));
    setOpenId(null);
  };

  const start = (team: LeagueTeam) => {
    const now = new Date().toISOString();
    const teams = defaultTeams();
    const f: Franchise = {
      id: newId(), name: team.name, team: team.name, season: SEASON, teams, myTeamId: team.id, currentDate: OPENING_DAY,
      strategy: 'balanced', players: [], createdAt: now, updatedAt: now,
    };
    setFranchises((l) => [...l, f]);
    setOpenId(f.id);
    // Start with the real rosters of the 32 teams when the app has them.
    loadRosters().then((file) => {
      if (!file) return;
      const players = rosterPlayers(f, file);
      setFranchises((l) => l.map((x) => (x.id === f.id && !x.players.length ? { ...x, players, rosterDay: file.activeDate } : x)));
    });
  };

  // A save without players (made before the app had rosters, or offline): load the real ones.
  const emptyId = open && !open.players.length ? open.id : null;
  useEffect(() => {
    if (!emptyId) return;
    loadRosters().then((file) => {
      if (!file) return;
      setFranchises((l) => l.map((x) => (x.id === emptyId && !x.players.length ? { ...x, players: rosterPlayers(x, file), rosterDay: file.activeDate, updatedAt: new Date().toISOString() } : x)));
    });
  }, [emptyId]);

  // Estimated overalls follow the ones of the file.
  const currentId = open?.id;
  useEffect(() => {
    if (!currentId) return;
    loadRosters().then((file) => {
      if (file) setFranchises((l) => l.map((x) => (x.id === currentId ? noteTouchUp(x, fillOveralls(x, file)) : x)));
    });
  }, [currentId]);

  if (open) return (
    <>
      <FranchiseView key={open.id} franchise={open} onChange={update} saves={franchises} onOpenSave={setOpenId} onBack={() => setOpenId(null)} onDelete={() => remove(open.id)} />
      <ChooseSaveDialog saves={franchises} openId={open.id} onOpen={setOpenId} />
      <CloudConflictDialog />
      <SourcesDialog />
    </>
  );

  return (
    <div className="home hw">
      <div className="homestripes" aria-hidden />
      <header className="homehero">
        <div className="brand">
          <img className="logo" src={`${import.meta.env.BASE_URL}icon.svg`} alt="" />
          <div><p className="kicker">Hockey Franchise Guide</p><p className="brandname">{t('Temporada')} {seasonName(SEASON)}</p></div>
          <QuickPrefs />
        </div>
        <h1>{t('Lleva tu franquicia al día con el calendario real')}</h1>
        <p className="lead">
          {t('En la primera temporada tu partida juega el calendario real de 2026-27. La app te dice qué toca cada día, cómo va tu equipo frente a la realidad y te ayuda con fichajes, traspasos y el draft.')}
        </p>
        <div className="chips">
          <span><Ic as={CalendarDays} />{t('Agenda real')}</span><span><Ic as={ArrowLeftRight} />{tx('Traspasos', 'Trades')}</span><span><Ic as={PenLine} />{t('Agentes libres')}</span><span><Ic as={Camera} />{t('Fotos')}</span>
        </div>
        <InstallButton />
      </header>

      <main className="content">
        <CloudSyncPanel />
        {franchises.length > 0 && (
          <section>
            <h2 className="eyebrow-dark">{t('Tus partidas')}</h2>
            <div className="saves">
              {franchises.map((f) => {
                const tm = myTeam(f);
                return (
                  <button key={f.id} className="save" onClick={() => setOpenId(f.id)} style={{ borderColor: tm?.color }}>
                    <TeamBadge team={tm} />
                    <SaveInfo save={f} />
                    <span className="go">›</span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        <section>
          <h2 className="eyebrow-dark">{franchises.length ? t('Empezar otra partida') : t('¿Con qué equipo juegas?')}</h2>
          <p className="muted">{t('La app toma los colores de tu equipo. Puedes cambiarlo más tarde en el menú.')}</p>
          {byDivision(defaultTeams()).map((l) => (
            <div key={l.league}>
              <h3 className="leaguetitle">{t(l.league)}</h3>
              {l.divisions.map((d) => (
                <div key={d.division}>
                  <h4 className="divtitle">{t(d.division)}</h4>
                  <div className="teamgrid">
                    {d.teams.map((tm) => (
                      <button key={tm.id} className="teampick" onClick={() => start(tm)}>
                        <TeamBadge team={tm} />
                        <span><small>{tm.city}</small><strong>{nickname(tm)}</strong></span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ))}
          <p className="center"><button className="linkish" onClick={() => { const d = demoFranchise(); setFranchises((l) => [...l, d]); setOpenId(d.id); }}>{t('O prueba con una partida de ejemplo')}</button></p>
        </section>
        <Legal />
      </main>
      <CloudConflictDialog />
      <SourcesDialog />
    </div>
  );
}
