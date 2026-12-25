import { useState } from 'react';
import { levelLabel, type Franchise, type Player, ovrText } from '../types';
import { parseRosterCsv, CSV_TEMPLATE, type CsvResult } from '../csv';
import { mergeByName } from '../players';
import LeagueEditor from './LeagueEditor';
import { seasonName } from '../schedule';
import { t } from '../i18n';
import { CloseSeasonButton } from './CloseSeason';
import { notify } from '../notices';

interface Props { franchise: Franchise; onChange: (f: Franchise) => void }

export default function ImportExport({ franchise, onChange }: Props) {
  const [text, setText] = useState('');
  const [preview, setPreview] = useState<CsvResult | null>(null);
  const [mode, setMode] = useState<'add' | 'replace'>('add');

  const readFile = (file: File, cb: (s: string) => void) => file.text().then(cb);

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
    <>
      <section className="card">
        <h2>{t('Importar plantilla (CSV)')}</h2>
        <p className="muted">
          {t('Pega una tabla copiada de una hoja de cálculo o sube un CSV. Columnas mínimas: Nombre y Pos. Opcionales: Secundarias, Edad, OVR, Pot, Tiro (L o R), Nivel, Salario, Años, Contrato y atributos (ACL, SPD, DEK, PAS, SLP, WSP). También puedes hacerlo con una foto de la pantalla en la pestaña Foto.')}
        </p>
        <textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder={CSV_TEMPLATE} />
        <div className="row">
          <label className="filebtn">{t('Subir CSV')}<input type="file" accept=".csv,.txt,.tsv" hidden onChange={(e) => e.target.files?.[0] && readFile(e.target.files[0], setText)} /></label>
          <button onClick={() => setText(CSV_TEMPLATE)}>{t('Ver ejemplo')}</button>
          <button className="primary" disabled={!text.trim()} onClick={() => setPreview(parseRosterCsv(text))}>{t('Revisar')}</button>
        </div>
        {preview && (
          <div className="preview">
            {preview.errors.map((e) => <p key={e} className="error">{e}</p>)}
            {preview.unknownColumns.length > 0 && <p className="muted">{t('Columnas ignoradas')}: {preview.unknownColumns.join(', ')}</p>}
            {preview.players.length > 0 && (
              <>
                <p>{t('{n} jugadores listos:', { n: preview.players.length })}</p>
                <ul className="compact">
                  {preview.players.slice(0, 40).map((p) => <li key={p.id}>{ovrText(p)} · {p.name} · {p.primaryPosition} · {p.age}{t('a')} · {levelLabel(p.level)}</li>)}
                </ul>
                <div className="row">
                  <label><input type="radio" checked={mode === 'add'} onChange={() => setMode('add')} /> {t('Añadir / actualizar por nombre')}</label>
                  <label><input type="radio" checked={mode === 'replace'} onChange={() => setMode('replace')} /> {t('Reemplazar toda la plantilla')}</label>
                </div>
                <button className="primary" onClick={apply}>{t('Importar')}</button>
              </>
            )}
          </div>
        )}
      </section>

      <LeagueEditor franchise={franchise} onChange={onChange} />

      <section className="card">
        <h2>{t('Ajustes de la franquicia')}</h2>
        <div className="grid">
          <label>{t('Presupuesto')} (M$)<input type="number" step="0.1" value={franchise.budget ?? ''} onChange={(e) => onChange({ ...franchise, budget: e.target.value ? Number(e.target.value) : undefined })} /></label>
        </div>
        <p className="muted">{t('Temporada')}: <b>{seasonName(franchise.season)}</b></p>
        <CloseSeasonButton franchise={franchise} onChange={onChange} />
      </section>
    </>
  );
}
