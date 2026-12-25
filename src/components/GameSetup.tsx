import { useState } from 'react';
import { SETUP_GROUPS, SETUP_SOURCES, SLIDER_GROUPS } from '../data/gameSetup';
import { t, tx } from '../i18n';

/** Recommended game settings and sliders so the simulation stays close to real hockey. */
export default function GameSetup() {
  const [tab, setTab] = useState<'settings' | 'sliders'>('settings');
  return (
    <>
      <section className="hero-card setuphero">
        <p className="eyebrow">{t('Configurar el juego')}</p>
        <h2>{t('Ajustes recomendados para una simulación realista')}</h2>
        <p className="muted-light">{t('Ponlos antes de empezar la temporada para que tu partida se parezca lo más posible a la temporada real.')}</p>
        <div className="segmented small">
          <button className={tab === 'settings' ? 'on' : ''} onClick={() => setTab('settings')}>{t('Ajustes')}</button>
          <button className={tab === 'sliders' ? 'on' : ''} onClick={() => setTab('sliders')}>Sliders</button>
        </div>
      </section>

      {tab === 'settings' && SETUP_GROUPS.map((g) => (
        <section key={g.id} className="card">
          <h3 className="sectiontitle">{tx(g.es, g.en)}</h3>
          {g.noteEs && <p className="muted" style={{ marginTop: 0 }}>{tx(g.noteEs, g.noteEn ?? g.noteEs)}</p>}
          <ul className="setuplist">
            {g.rows.map((r) => (
              <li key={r.setting}>
                <div className="setuphead"><b>{r.setting}</b><span className={`setval ${r.tone}`}>{r.value}</span></div>
                <p>{tx(r.es, r.en)}</p>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {tab === 'sliders' && (
        <>
          <section className="card">
            <h3 className="sectiontitle">{t('Sliders de simulación (0-100)')}</h3>
            <p className="muted" style={{ marginTop: 0 }}>
              {t('Valores de la comunidad para que las estadísticas se parezcan a las reales. Son para dificultad Superstar y periodos de 9 minutos. Con dos números, el primero es la CPU y el segundo tú; lo que no aparece, déjalo por defecto.')}
            </p>
          </section>
          <div className="slidergrid">
            {SLIDER_GROUPS.map((g) => (
              <section key={g.es} className="card">
                <h3 className="sectiontitle">{tx(g.es, g.en)}</h3>
                <ul className="sliders">
                  {g.sliders.map((s) => (
                    <li key={s.name}>
                      <span>{s.name}</span>
                      <span className="sbar" aria-hidden><i style={{ width: `${parseInt(String(s.value), 10)}%` }} /></span>
                      <b>{s.value}</b>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}

      <p className="muted small-print">
        {t('Los nombres de los menús pueden cambiar un poco entre versiones del juego. Fuentes:')}{' '}
        {SETUP_SOURCES.map((s, i) => <span key={s.url}>{i ? ' · ' : ''}<a href={s.url} target="_blank" rel="noreferrer">{s.label}</a></span>)}
      </p>
    </>
  );
}
