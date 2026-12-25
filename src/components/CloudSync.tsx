import { Cloud, CloudOff, LogOut, RefreshCw } from 'lucide-react';
import { finishChoosing, resolveConflict, signInToSync, signOutOfSync, useCloudSync } from '../cloud/sync';
import { getLang, t, usePrefs } from '../i18n';
import { myTeam } from '../league';
import type { Franchise } from '../types';
import { OPENING_DAY, seasonName } from '../schedule';
import SaveInfo from './SaveInfo';
import TeamBadge from './TeamBadge';

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" width="16" height="16" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z" />
      <path fill="#FBBC05" d="M10.6 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.9-6.1z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.2 0-11.5-4.1-13.4-9.9l-7.9 6.1C6.6 42.6 14.6 48 24 48z" />
    </svg>
  );
}

const locale = () => (getLang() === 'en' ? 'en-US' : 'es-ES');

/** Menu and start screen: sign in with Google to have your saves on every device. Hidden if the build has no Firebase config. */
export function CloudSyncPanel() {
  const sync = useCloudSync();
  if (sync.status === 'off') return null;
  const connecting = sync.status === 'connecting';
  const time = sync.lastSync ? new Date(sync.lastSync).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' }) : null;
  const status =
    sync.status === 'syncing' ? t('Sincronizando…')
      : sync.status === 'offline' ? t('Sin conexión · se subirá al volver a tener red')
        : sync.status === 'synced' ? t('Sincronizado · {time}', { time: time ?? '' })
          : null;
  const Mark = sync.status === 'offline' || sync.status === 'error' ? CloudOff : Cloud;
  return (
    <section className="cloudsync" aria-label={t('Sincronizar entre dispositivos')}>
      <h3><Mark size={16} aria-hidden />{t('Sincronizar entre dispositivos')}</h3>
      {sync.user ? (
        <div className="cs-user">
          {sync.user.photo ? <img src={sync.user.photo} alt="" referrerPolicy="no-referrer" /> : <span className="cs-nophoto" aria-hidden />}
          <div>
            <b>{sync.user.name || sync.user.email}</b>
            {status && <small role="status">{status}</small>}
          </div>
          <button onClick={() => void signOutOfSync()}><LogOut size={15} aria-hidden />{t('Salir')}</button>
        </div>
      ) : (
        <>
          <p>{t('Tus partidas, iguales en el móvil, la tablet y el PC.')}</p>
          <button className="cs-google" onClick={() => void signInToSync()} disabled={connecting}>
            {connecting ? <RefreshCw size={16} className="spin" aria-hidden /> : <GoogleMark />}
            {connecting ? t('Conectando…') : t('Entrar con Google')}
          </button>
        </>
      )}
      {sync.error && <p className="error" role="alert">{t(sync.error.text)}{sync.error.code && ` (${sync.error.code})`}</p>}
    </section>
  );
}

const when = (d: string | number) => new Date(d).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const day = (f: Franchise) => (f.currentDate ? new Date(`${f.currentDate}T12:00:00`).toLocaleDateString(locale(), { day: 'numeric', month: 'long' }) : null);

/** First sign-in on a device that already had a save: pick the one to go on with. None is deleted. */
export function ChooseSaveDialog({ saves, openId, onOpen }: { saves: Franchise[]; openId: string; onOpen: (id: string) => void }) {
  usePrefs();
  const { choose, conflicts } = useCloudSync();
  if (!choose || conflicts.length || saves.length < 2) return null;
  const progress = (f: Franchise) => `${f.season} ${f.currentDate ?? OPENING_DAY} ${f.updatedAt}`;
  const list = [...saves].sort((a, b) => progress(b).localeCompare(progress(a))); // furthest on first
  return (
    <div className="modal top">
      <div className="sheet cs-conflict" role="alertdialog" aria-modal="true" aria-labelledby="cs-choose">
        <h2 id="cs-choose">{t('¿Con qué partida sigues aquí?')}</h2>
        <p className="muted">{t('Tu cuenta y este dispositivo tenían partidas distintas. No se borra ninguna: las demás quedan en Tus partidas.')}</p>
        <div className="saves">
          {list.map((f) => (
            <button key={f.id} className="save" style={{ borderLeftColor: myTeam(f)?.color }} onClick={() => { onOpen(f.id); finishChoosing(); }}>
              <TeamBadge team={myTeam(f)} />
              <SaveInfo save={f} note={f.id === openId ? t('Abierta ahora en este dispositivo') : t('Cambiada el {d}', { d: when(f.updatedAt) })} />
              <span className="go">›</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** A save changed on two devices without syncing in between: pick which to keep. */
export function CloudConflictDialog() {
  usePrefs();
  const c = useCloudSync().conflicts[0];
  if (!c) return null;
  const option = (f: Franchise, changed: string | number, keep: 'cloud' | 'device', label: string) => (
    <button className="cs-option" onClick={() => resolveConflict(c.id, keep)}>
      <b>{label}</b>
      {day(f) && <span>{t('La partida está en el {d}', { d: day(f)! })}</span>}
      <small>{t('Cambiada el {d}', { d: when(changed) })}</small>
    </button>
  );
  return (
    <div className="modal top">
      <div className="sheet cs-conflict" role="alertdialog" aria-modal="true" aria-labelledby="cs-title">
        <h2 id="cs-title">{t('¿Qué partida conservas?')}</h2>
        <p className="cs-save"><TeamBadge team={myTeam(c.here)} /><b>{c.here.team} · {seasonName(c.here.season)}</b></p>
        <p className="muted">{t('Ha cambiado en este dispositivo y en otro sin sincronizarse entre medias. La que no elijas se sustituye.')}</p>
        {option(c.here, c.here.updatedAt, 'device', t('La de este dispositivo'))}
        {option(c.cloud, c.cloudAt, 'cloud', t('La de mi cuenta'))}
      </div>
    </div>
  );
}
