import { ExternalLink } from 'lucide-react';
import { useEffect, useState } from 'react';
import { t, usePrefs } from '../i18n';
import Disclaimer from './Disclaimer';
import Overlay, { CloseButton } from './Overlay';

const OPEN_EVENT = 'open-sources';

/** Opens «Fuentes y licencias» from anywhere (mounted once in App). */
export const openSources = () => window.dispatchEvent(new Event(OPEN_EVENT));

interface Source {
  name: string;
  url: string;
  use: () => string;
  license?: { name: string; url: string };
  note?: () => string;
}

/** Where each piece of data comes from. Keep it in step with the scripts that build public/data. */
const SOURCES: Source[] = [
  {
    name: 'Wikipedia',
    url: 'https://en.wikipedia.org/',
    use: () => t('Calendario y resultados reales, plantillas, dorsales, estadísticas de los jugadores (de ellas salen las medias estimadas), traspasos, fichajes, retiradas y draft.'),
    license: { name: 'CC BY-SA 4.0', url: 'https://creativecommons.org/licenses/by-sa/4.0/' },
    note: () => t('Datos adaptados de artículos escritos por los colaboradores de Wikipedia; los datos adaptados se comparten con la misma licencia.'),
  },
  {
    name: 'SportsDataverse',
    url: 'https://github.com/sportsdataverse/sportsdataverse-data',
    use: () => t('Líderes de cada partido real y, para las medias estimadas, tiempo en pista, tiros bloqueados y otros datos defensivos de cada jugador, resumidos por temporada.'),
    license: { name: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' },
  },
  {
    name: 'Pro Hockey Rumors · ESPN',
    url: 'https://www.prohockeyrumors.com/',
    use: () => t('Titulares de Rumores. Cada uno lleva al artículo original.'),
  },
];

export function SourcesDialog() {
  usePrefs();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, []);
  if (!open) return null;
  const close = () => setOpen(false);
  return (
    <Overlay className="sheet sources" label={t('Fuentes y licencias')} onClose={close}>
      <div className="mn-head"><h2>{t('Fuentes y licencias')}</h2><CloseButton onClick={close} /></div>
      <ul>
        {SOURCES.map((s) => (
          <li key={s.name}>
            <div className="src-head">
              <a href={s.url} target="_blank" rel="noopener noreferrer">{s.name}<ExternalLink size={14} aria-hidden /></a>
              {s.license && <a className="src-license" href={s.license.url} target="_blank" rel="noopener noreferrer">{s.license.name}</a>}
            </div>
            <p>{s.use()}</p>
            {s.note && <p className="src-note">{s.note()}</p>}
          </li>
        ))}
      </ul>
      <Disclaimer />
    </Overlay>
  );
}

/** Notice of the unofficial app and the way to the sources: start screen and settings. */
export function Legal({ onOpen }: { onOpen?: () => void }) {
  return (
    <div className="legal">
      <Disclaimer />
      <button className="linkish" onClick={() => { onOpen?.(); openSources(); }}>{t('Fuentes y licencias')}</button>
    </div>
  );
}
