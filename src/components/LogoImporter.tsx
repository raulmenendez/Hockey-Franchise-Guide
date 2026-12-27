import { useRef, useState } from 'react';
import { clearLogos, importLogosFromZip, saveLogos, useLogoIsSmall, useLogos, type LogoImportResult } from '../logos';
import { LEAGUE } from '../leagueLogo';
import LeagueLogoImporter from './LeagueLogoImporter';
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
    <section className="card">
      <h2>{t('Logos de los equipos (opcional)')}</h2>
      <p className="muted">
        {t('La app no incluye logos. Si tienes los tuyos, sube un .zip con una imagen por equipo y se verán en lugar de las siglas. Se guardan solo en este dispositivo y nunca se suben a ningún servidor.')}
      </p>
      <input ref={input} type="file" accept=".zip,application/zip,application/x-zip-compressed" hidden onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ''; }} />
      <div className="row">
        <button className="primary" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? t('Importando…') : count ? t('Sustituir por otro ZIP') : t('Importar logos (.zip)')}
        </button>
        {count > 0 && (
          <>
            <span className="muted">{t('{n} de 32 equipos con logo', { n: count })}</span>
            {!removing && <button disabled={busy} onClick={() => setRemoving(true)}>{t('Quitar logos')}</button>}
          </>
        )}
      </div>
      {small && !removing && <p className="muted">{t('Importa tu ZIP otra vez para ver el logo de la cabecera más nítido.')}</p>}
      {count > 0 && !removing && <p className="muted small-print">{t('El ZIP nuevo sustituye a todos los logos que tienes ahora.')}</p>}
      {removing && (
        <div className="row">
          <span>{t('¿Quitar todos los logos de este dispositivo?')}</span>
          <button onClick={() => { void clearLogos(); setResult(null); setRemoving(false); }}>{t('Sí, quitar')}</button>
          <button onClick={() => setRemoving(false)}>{t('Cancelar')}</button>
        </div>
      )}
      {result && (
        <p className={result.error ? 'error' : 'muted'}>
          {result.error
            ? t('Error al importar: {msg}', { msg: result.error })
            : <>✓ {(result.imported > 0 || !result.league) && t('{n} logos importados.', { n: result.imported })}{result.league && `${result.imported > 0 ? ' ' : ''}${t('Logo de la {league} guardado.', { league: LEAGUE.name })}`}{result.skipped.length > 0 && ' ' + t('{n} archivos ignorados (no se reconoce el equipo): {list}', { n: result.skipped.length, list: result.skipped.slice(0, 5).join(', ') + (result.skipped.length > 5 ? '…' : '') })}</>}
        </p>
      )}
      <p className="muted small-print">{t('Nombra cada imagen con el equipo, por ejemplo:')}</p>
      <ul className="muted small-print logo-names">
        <li>new-york-rangers.png</li>
        <li>rangers.png</li>
        <li>NYR.png</li>
      </ul>
      {count > 0 && (
        <div className="logo-strip">
          {Object.entries(logos).sort().map(([abbr, src]) => <img key={abbr} src={src} alt={abbr} title={abbr} />)}
        </div>
      )}
      <LeagueLogoImporter />
    </section>
  );
}
