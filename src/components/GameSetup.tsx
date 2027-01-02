import { useState } from 'react';
import { SETUP_GROUPS, SETUP_SOURCES, SLIDER_GROUPS } from '../data/gameSetup';
import { t, tx } from '../i18n';
import { myTeam } from '../league';
import { seasonName } from '../schedule';
import { useSetupTicks } from '../setupTicks';
import { teamTheme } from '../teamTheme';
import type { Franchise } from '../types';
import { IceArt } from './HockeyArt';
import { Notes, SetupHero, SetupProgress, SetupSection, SliderRows, TickRows } from './SetupArt';

/** What you only need when you play online: notes, not settings to tick. */
const ONLINE = 'connected';
const TICKED = SETUP_GROUPS.filter((g) => g.id !== ONLINE);
const online = SETUP_GROUPS.find((g) => g.id === ONLINE);

/** «Configurar el juego»: the settings to put in NHL 27, to tick off as you go, and the sliders. */
export default function GameSetup({ franchise }: { franchise: Franchise }) {
  const [tab, setTab] = useState<'settings' | 'sliders'>('settings');
  const [ticks, toggle] = useSetupTicks(franchise.id);
  const me = myTeam(franchise);
  const bg = me?.color ? teamTheme(me.color, me.color2 ?? me.color)['--team-bg'] : '#13233f';
  const ids = TICKED.flatMap((g) => g.rows.map((r) => `${g.id}:${r.setting}`));
  const done = ids.filter((id) => ticks.has(id)).length;
  return (
    <div className="cf">
      <SetupHero from={bg} to={bg} art={<IceArt />} kicker={t('Configurar el juego')} title="NHL 27" range={`${t('Temporada')} ${seasonName(franchise.season)}`} />

      <div className="ui-tabs" role="tablist" aria-label={t('Configurar el juego')}>
        <button type="button" role="tab" aria-selected={tab === 'settings'} onClick={() => setTab('settings')}>{t('Ajustes')}</button>
        <button type="button" role="tab" aria-selected={tab === 'sliders'} onClick={() => setTab('sliders')}>Sliders</button>
      </div>

      {tab === 'settings' && (
        <>
          <SetupProgress count={done} of={ids.length} title={t('{a} de {n}', { a: done, n: ids.length })} text={done === ids.length ? t('Todo listo para empezar') : t('Toca cada ajuste cuando lo pongas')} />
          <div className="cf cf-cols">
            {TICKED.map((g) => (
              <SetupSection key={g.id} title={tx(g.es, g.en)}>
                {g.noteEs && <p className="cf-pad">{tx(g.noteEs, g.noteEn ?? g.noteEs)}</p>}
                <TickRows ticks={new Set(g.rows.filter((r) => ticks.has(`${g.id}:${r.setting}`)).map((r) => r.setting))} onTick={(id) => toggle(`${g.id}:${id}`)} whyLabel={(name) => t('Por qué: {name}', { name })}
                  rows={g.rows.map((r) => ({ id: r.setting, name: r.setting, value: r.value, tone: r.tone, why: tx(r.es, r.en) }))} />
              </SetupSection>
            ))}
          </div>
          {online && (
            <SetupSection title={tx(online.es, online.en)}>
              {online.noteEs && <p className="cf-pad">{tx(online.noteEs, online.noteEn ?? online.noteEs)}</p>}
              <Notes items={online.rows.map((r) => ({ title: `${r.setting}: ${r.value}`, body: tx(r.es, r.en) }))} />
            </SetupSection>
          )}
        </>
      )}

      {tab === 'sliders' && (
        <>
          <SetupSection title={t('Sliders de simulación (0-100)')}>
            <p className="cf-pad">{t('Valores de la comunidad para que las estadísticas se parezcan a las reales. Son para dificultad Superstar y periodos de 9 minutos. Con dos números, el primero es la CPU y el segundo tú; lo que no aparece, déjalo por defecto.')}</p>
          </SetupSection>
          <div className="cf cf-cols">
            {SLIDER_GROUPS.map((g) => (
              <SetupSection key={g.es} title={tx(g.es, g.en)}><SliderRows rows={g.sliders.map((s) => ({ name: s.name, value: String(s.value) }))} /></SetupSection>
            ))}
          </div>
        </>
      )}

      <p className="cf-src">
        {t('Los nombres de los menús pueden cambiar un poco entre versiones del juego. Fuentes:')}{' '}
        {SETUP_SOURCES.map((s, i) => <span key={s.url}>{i ? ' · ' : ''}<a href={s.url} target="_blank" rel="noreferrer">{s.label}</a></span>)}
      </p>
    </div>
  );
}
