import { applyUpdate, dismissUpdate, useNeedRefresh } from '../pwaUpdate';
import { t, usePrefs } from '../i18n';

/** Floating card shown when a new version of the app has been downloaded. */
export default function UpdatePrompt() {
  const needRefresh = useNeedRefresh();
  usePrefs(); // follow language changes
  if (!needRefresh) return null;
  return (
    <div className="updateprompt" role="status" aria-live="polite">
      <span className="up-icon" aria-hidden>⟳</span>
      <div className="up-text">
        <b>{t('Nueva versión disponible')}</b>
        <small>{t('Tus datos se mantienen.')}</small>
      </div>
      <button className="up-go" onClick={applyUpdate}>{t('Actualizar')}</button>
      <button className="up-later" onClick={dismissUpdate} aria-label={t('Más tarde')} title={t('Más tarde')}>✕</button>
    </div>
  );
}
