import { useRef, useState } from 'react';
import { ImagePlus, Trash2 } from 'lucide-react';
import { LEAGUE, clearLeagueLogo, importLeagueLogo, useLeagueLogo } from '../leagueLogo';
import { t } from '../i18n';

/** Optional: the logo of the league, from a picture or a zip on this device. It goes on the real league and on yours. */
export default function LeagueLogoImporter() {
  const logo = useLeagueLogo();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);

  const onFile = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    setMessage(null);
    try {
      setMessage(await importLeagueLogo(file)
        ? { text: `✓ ${t('Logo de la {league} guardado.', { league: LEAGUE.name })}` }
        : { text: t('El ZIP no tiene ninguna imagen llamada {file}.', { file: `${LEAGUE.name.toLowerCase()}.png` }), bad: true });
    } catch {
      setMessage({ text: t('No se pudo leer o guardar esa imagen.'), bad: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="cf-act">
      <div className="cf-league">
        {logo && <img src={logo} alt={LEAGUE.name} />}
        <div>
          <h3>{t('Logo de la {league}', { league: LEAGUE.name })}</h3>
          <p>{t('Sale en la liga real y en la tuya. Sube una imagen, o un ZIP con una llamada {file}.', { file: `${LEAGUE.name.toLowerCase()}.png` })}</p>
        </div>
      </div>
      <input ref={input} type="file" accept="image/*,.zip,application/zip,application/x-zip-compressed" hidden onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ''; }} />
      <div className={logo ? 'cf-two' : ''}>
        <button type="button" className="cf-btn" disabled={busy} onClick={() => input.current?.click()}><ImagePlus size={19} aria-hidden />{busy ? t('Importando…') : logo ? t('Cambiar el logo') : t('Subir el logo')}</button>
        {logo && <button type="button" className="cf-btn" disabled={busy} onClick={() => { setMessage(null); void clearLeagueLogo(); }}><Trash2 size={19} aria-hidden />{t('Quitar')}</button>}
      </div>
      {message && <p className={message.bad ? 'bad' : 'good'} role="status">{message.text}</p>}
    </div>
  );
}
