import { useEffect, useState } from 'react';
import type { Franchise } from './types';
import { lastOpenSave, loadFranchises, newId, rememberOpenSave, saveFranchises } from './storage';
import FranchiseView from './components/FranchiseView';
import { demoFranchise } from './demo';
import { defaultTeams, type LeagueTeam } from './league';
import StartScreen from './components/StartScreen';
import type { Tab } from './components/Header';
import { clearSetupTicks } from './setupTicks';
import { SourcesDialog } from './components/SourcesDialog';
import { OPENING_DAY, SEASON } from './schedule';
import { fillOveralls, loadRosters, rosterPlayers } from './rosters';
import { t, usePrefs } from './i18n';
import { ChooseSaveDialog, CloudConflictDialog } from './components/CloudSync';
import { connectSaves, noteSaves, noteTouchUp, useCloudSync } from './cloud/sync';
import { notify } from './notices';

export default function App() {
  usePrefs(); // re-render everything when the language or theme changes
  const [franchises, setFranchises] = useState<Franchise[]>(loadFranchises);
  const [openId, setOpenId] = useState<string | null>(() => lastOpenSave(loadFranchises()));
  /** Section the save opens on, when it comes from a button of the start screen */
  const [startOn, setStartOn] = useState<Tab | undefined>();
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
    clearSetupTicks(id);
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
      <FranchiseView key={open.id} franchise={open} onChange={update} saves={franchises} startOn={startOn} onOpenSave={(id) => { setStartOn(undefined); setOpenId(id); }} onBack={() => { setStartOn(undefined); setOpenId(null); }} onDelete={() => remove(open.id)} />
      <ChooseSaveDialog saves={franchises} openId={open.id} onOpen={setOpenId} />
      <CloudConflictDialog />
      <SourcesDialog />
    </>
  );

  return (
    <>
      <StartScreen saves={franchises} onOpen={setOpenId} onSetUp={(id) => { setStartOn('setup'); setOpenId(id); }} onDelete={remove} onStart={start}
        onDemo={() => { const d = demoFranchise(); setFranchises((l) => [...l, d]); setOpenId(d.id); }} />
      <CloudConflictDialog />
      <SourcesDialog />
    </>
  );
}
