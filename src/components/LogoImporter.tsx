import { Loader2, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { clearLogos, importLogosFromZip, saveLogos, useLogoIsSmall, useLogos, type LogoImportResult } from '../logos';
import { LEAGUE } from '../leagueLogo';
import { t } from '../i18n';

/** Optional: each player can add the team logos they have on their device, from a zip. */
export default function LogoImporter({ myAbbr }: { /** Your team, whose logo goes in the header */ myAbbr?: string }) {
  const logos = useLogos();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<LogoImportResult | null>(null);
  const [removing, setRemoving] = useState(false);
  const small = useLogoIsSmall(myAbbr);
  const count = Object.keys(logos).length;

  const onFile = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    setResult(null);
    setRemoving(false);
    try {
      const { logos: found, big, result: r } = await importLogosFromZip(file);
      if (r.imported > 0 && !(await saveLogos(found, big))) setResult({ ...r, imported: 0, error: t('Este navegador no pudo guardar las imágenes.') });
      else setResult(r);
    } catch (e) {
      setResult({ imported: 0, skipped: [], error: String(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="cf-act">
      <p>{t('La app no incluye logos. Si tienes los tuyos, sube un .zip con una imagen por equipo y se verán en lugar de las siglas.')}</p>
      {count > 0 && <p><strong>{t('{n} de 32 equipos con logo', { n: count })}</strong></p>}
      <input ref={input} type="file" accept=".zip,application/zip,application/x-zip-compressed" hidden onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ''; }} />
      <button type="button" className="cf-btn ui-go" disabled={busy} onClick={() => input.current?.click()}>
        {busy ? <Loader2 size={19} className="spin" aria-hidden /> : <Upload size={19} aria-hidden />}
        {busy ? t('Importando…') : count ? t('Sustituir por otro ZIP') : t('Importar logos (.zip)')}
      </button>
      {small && !removing && !result && <p>{t('Importa tu ZIP otra vez para ver el logo de la cabecera más nítido.')}</p>}
      {result && (
        <p role="status" className={result.error ? 'bad' : result.imported > 0 || result.league ? 'good' : ''}>
          {result.error
            ? t('Error al importar: {msg}', { msg: result.error })
            : <>{(result.imported > 0 || !result.league) && t('{n} logos importados.', { n: result.imported })}{result.league && `${result.imported > 0 ? ' ' : ''}${t('Logo de la {league} guardado.', { league: LEAGUE.name })}`}{result.skipped.length > 0 && ' ' + t('{n} archivos ignorados (no se reconoce el equipo): {list}', { n: result.skipped.length, list: result.skipped.slice(0, 5).join(', ') + (result.skipped.length > 5 ? '…' : '') })}</>}
        </p>
      )}
      {count > 0 && (removing ? (
        <>
          <p><strong>{t('¿Quitar todos los logos de este dispositivo?')}</strong></p>
          <div className="cf-two">
            <button type="button" className="cf-btn danger" onClick={() => { void clearLogos(); setResult(null); setRemoving(false); }}>{t('Sí, quitar')}</button>
            <button type="button" className="cf-btn" onClick={() => setRemoving(false)}>{t('Cancelar')}</button>
          </div>
        </>
      ) : <button type="button" className="cf-btn" disabled={busy} onClick={() => setRemoving(true)}><Trash2 size={19} aria-hidden />{t('Quitar logos')}</button>)}
      <details>
        <summary>{t('Cómo nombrar las imágenes')}</summary>
        <p>{t('Nombra cada imagen con el equipo, por ejemplo:')}</p>
        <ul className="cf-names"><li>new-york-rangers.png</li><li>rangers.png</li><li>NYR.png</li></ul>
        <p>{t('Se guardan solo en este dispositivo y nunca se suben a ningún servidor.')} {count > 0 && t('El ZIP nuevo sustituye a todos los logos que tienes ahora.')}</p>
      </details>
    </div>
  );
}
