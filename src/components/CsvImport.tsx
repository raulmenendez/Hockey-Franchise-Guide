import { FileUp } from 'lucide-react';
import { useState } from 'react';
import { parseRosterCsv, CSV_TEMPLATE, type CsvResult } from '../csv';
import { t } from '../i18n';
import { notify } from '../notices';
import { mergeByName } from '../players';
import { levelLabel, ovrText, type Franchise, type Player } from '../types';
import { SetupSection } from './SetupArt';

/** Your roster from a spreadsheet: pasted or as a CSV file, with a look at it before it goes in. */
export default function CsvImport({ franchise, onChange }: { franchise: Franchise; onChange: (f: Franchise) => void }) {
  const [text, setText] = useState('');
  const [preview, setPreview] = useState<CsvResult | null>(null);
  const [mode, setMode] = useState<'add' | 'replace'>('add');

  const apply = () => {
    if (!preview) return;
    const read = preview.players.map((p) => ({ ...p, seen: franchise.season }));
    const players: Player[] = mode === 'replace' ? read : mergeByName(franchise.players, read);
    onChange({ ...franchise, players });
    notify(t('Importados {n} jugadores.', { n: preview.players.length }));
    setPreview(null);
    setText('');
  };

  return (
    <SetupSection title={t('Importar plantilla (CSV)')}>
      <div className="cf-act">
        <p>{t('Pega una tabla copiada de una hoja de cálculo o sube un CSV. Columnas mínimas: Nombre y Pos.')}</p>
        <details>
          <summary>{t('Las demás columnas')}</summary>
          <p>{t('Secundarias, Edad, OVR, Pot, Tiro (L o R), Nivel, Salario, Años, Contrato y atributos (ACL, SPD, DEK, PAS, SLP, WSP). También puedes hacerlo con una foto de la pantalla en la pestaña Foto.')}</p>
        </details>
        <textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder={CSV_TEMPLATE} aria-label={t('Importar plantilla (CSV)')} />
        <div className="cf-two">
          <label className="cf-btn"><FileUp size={19} aria-hidden />{t('Subir CSV')}<input type="file" accept=".csv,.txt,.tsv" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void f.text().then(setText); }} /></label>
          <button type="button" className="cf-btn" onClick={() => setText(CSV_TEMPLATE)}>{t('Ver ejemplo')}</button>
        </div>
        <button type="button" className="cf-btn ui-go" disabled={!text.trim()} onClick={() => setPreview(parseRosterCsv(text))}>{t('Revisar')}</button>
        {preview && (
          <>
            {preview.errors.map((e) => <p key={e} className="bad">{e}</p>)}
            {preview.unknownColumns.length > 0 && <p>{t('Columnas ignoradas')}: {preview.unknownColumns.join(', ')}</p>}
            {preview.players.length > 0 && (
              <>
                <p><strong>{t('{n} jugadores listos:', { n: preview.players.length })}</strong></p>
                <ul className="compact">
                  {preview.players.slice(0, 40).map((p) => <li key={p.id}>{ovrText(p)} · {p.name} · {p.primaryPosition} · {p.age}{t('a')} · {levelLabel(p.level)}</li>)}
                </ul>
                <div>
                  <label className="cf-radio"><input type="radio" checked={mode === 'add'} onChange={() => setMode('add')} />{t('Añadir / actualizar por nombre')}</label>
                  <label className="cf-radio"><input type="radio" checked={mode === 'replace'} onChange={() => setMode('replace')} />{t('Reemplazar toda la plantilla')}</label>
                </div>
                <button type="button" className="cf-btn ui-go" onClick={apply}>{t('Importar')}</button>
              </>
            )}
          </>
        )}
      </div>
    </SetupSection>
  );
}
