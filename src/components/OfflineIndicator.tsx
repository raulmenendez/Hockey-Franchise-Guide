import { WifiOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { t, usePrefs } from '../i18n';

/** Says that there is no connection; everything saved on the device keeps working. */
export default function OfflineIndicator() {
  usePrefs(); // follow language changes
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); };
  }, []);
  if (online) return null;
  return <div className="offline" role="status"><WifiOff size={14} aria-hidden />{t('Sin conexión: tus datos y plantillas guardados siguen disponibles')}</div>;
}
