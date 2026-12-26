import { Download, Share } from 'lucide-react';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { t } from '../i18n';
import { installApp, useInstallState } from '../pwaInstall';
import { Ic } from './Icon';
import Overlay, { CloseButton } from './Overlay';

/** Installs the app, or says how on an iPhone. Nothing when it is installed or the browser cannot. */
export default function InstallButton() {
  const state = useInstallState();
  const [guide, setGuide] = useState(false);
  if (state === 'none') return null;
  const title = state === 'ios' ? t('Instalar en iPhone / iPad') : t('Instalar app');
  return (
    <>
      <button className="installbtn" onClick={() => (state === 'ios' ? setGuide(true) : void installApp())}><Ic as={Download} />{title}</button>
      {guide && createPortal(
        <Overlay className="sheet" label={title} onClose={() => setGuide(false)}>
          <div className="mn-head"><h2>{title}</h2><CloseButton onClick={() => setGuide(false)} /></div>
          <p className="muted">{t('A pantalla completa y sin conexión, mientras juegas.')}</p>
          <ol className="installsteps">
            <li><span>{t('Toca el botón')} <b>{t('Compartir')} <Share size={15} aria-hidden /></b> {t('de la barra de Safari.')}</span></li>
            <li><span>{t('Baja y toca')} <b>{t('Añadir a pantalla de inicio')}</b>.</span></li>
          </ol>
          <button className="primary installok" onClick={() => setGuide(false)}>{t('Entendido')}</button>
        </Overlay>, document.body)}
    </>
  );
}
