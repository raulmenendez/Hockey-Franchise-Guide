import SyncPhotos from './SyncPhotos';
import { loadSchedule, type Schedule } from '../schedule';
import { Ic } from './Icon';
import { Camera, RotateCw, TriangleAlert } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { LEVELS, levelLabel, POSITIONS, type Franchise, type Level, type Player, type Position } from '../types';
import { DEFAULT_PREP, loadImage, preprocess, recognizeTable, type PrepOptions } from '../ocr';
import { parseRosterText, readRoster, type OcrRow } from '../rosterOcr';
import { closestPlayer, mergeByName } from '../players';
import { newId } from '../storage';
import TeamSelect from './TeamSelect';
import { rivalTeams } from '../league';
import { notify } from '../notices';
import { t } from '../i18n';

interface Props { franchise: Franchise; onChange: (f: Franchise) => void; onDone: () => void }

export default function PhotoImport({ franchise, onChange, onDone }: Props) {
  const [schedule, setSchedule] = useState<Schedule | null>(null);
  useEffect(() => { loadSchedule(franchise.season).then(setSchedule); }, [franchise.season]);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [prep, setPrep] = useState<PrepOptions>(DEFAULT_PREP);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [text, setText] = useState('');
  const [confidence, setConfidence] = useState<number | null>(null);
  const [rows, setRows] = useState<OcrRow[]>([]);
  const [level, setLevel] = useState<Level>('NHL');
  const [dest, setDest] = useState<'' | 'FA' | 'other'>('');
  const [otherTeam, setOtherTeam] = useState('');
  const [error, setError] = useState('');
  const preview = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);

  // Re-draw the prepared image whenever the photo or the adjustments change
  useEffect(() => {
    if (!img || !preview.current) return;
    canvas.current = preprocess(img, prep);
    preview.current.replaceChildren(canvas.current);
  }, [img, prep]);

  const pick = async (file?: File) => {
    if (!file) return;
    setError(''); setText(''); setRows([]); setConfidence(null); setPrep(DEFAULT_PREP);
    try { setImg(await loadImage(file)); } catch { setError(t('No he podido abrir esa imagen.')); }
  };

  const read = async () => {
    if (!img) return;
    setBusy(true); setProgress(0); setError('');
    try {
      const reads = await recognizeTable(img, prep, setProgress);
      const { rows: found, text: best } = readRoster([reads[0].text, reads[1].text]);
      setText(best);
      setConfidence(reads.find((r) => r.text === best)!.confidence);
      setRows(snap(found));
    } catch (e) {
      setError(t('El lector de texto ha fallado. Prueba otra vez o con otra foto.'));
      console.error(e);
    } finally { setBusy(false); }
  };

  // Fix small OCR typos in names of players we already have (Bermios → Berrios)
  const snap = (rs: OcrRow[]) => rs.map((r) => {
    const match = r.name ? closestPlayer(r.name, franchise.players) : undefined;
    return match && match.name !== r.name ? { ...r, name: match.name, warnings: [...r.warnings, t('Leído como "{name}"', { name: r.name })] } : r;
  });

  const setRow = (i: number, patch: Partial<OcrRow>) => setRows((rs) => rs.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  const chosen = rows.filter((r) => r.include && r.name && r.pos);

  const save = () => {
    const players: Player[] = chosen.map((r) => ({
      id: newId(), name: r.name, primaryPosition: r.pos as Position, secondaryPositions: [],
      age: r.age ?? 25, overall: r.ovr ?? 72, potential: r.potential, shoots: r.shoots ?? 'L', level,
      contract: { salary: r.salary ?? 0, yearsLeft: dest === 'FA' ? 0 : r.years ?? (r.salary !== undefined ? 1 : 0), status: dest === 'FA' ? 'Agente libre' : 'Firmado' }, ratings: {},
      seen: franchise.season,
      team: dest === 'FA' ? 'FA' : dest === 'other' ? otherTeam.trim() || t('Otro equipo') : undefined,
    }));
    // keep what the user already had for existing players (contract, ratings) unless the photo shows it
    const existing = new Map(franchise.players.map((p) => [p.name.trim().toLowerCase(), p]));
    const merged = players.map((p) => {
      const old = existing.get(p.name.trim().toLowerCase());
      if (!old) return p;
      const r = chosen.find((x) => x.name === p.name)!;
      return { ...p, overall: r.ovr ?? old.overall, estimated: r.ovr ? undefined : old.estimated, age: r.age ?? old.age, shoots: r.shoots ?? old.shoots, seen: franchise.season, team: p.team, contract: { ...(r.salary !== undefined || dest === 'FA' ? p.contract : old.contract), ...(r.years !== undefined && dest !== 'FA' ? { yearsLeft: r.years } : r.salary !== undefined && dest !== 'FA' ? { yearsLeft: old.contract.yearsLeft } : {}) }, potential: r.potential ?? old.potential, secondaryPositions: old.secondaryPositions };
    });
    onChange({ ...franchise, players: mergeByName(franchise.players, merged) });
    notify(t('Importados {n} jugadores.', { n: merged.length }));
    onDone();
  };

  return (
    <>
      {schedule && (
        <section className="card hw">
          <h2>{t('Varias fotos a la vez')}</h2>
          <p className="muted">{t('Elige o haz varias fotos de tu partida (clasificación, resultados de tus partidos y plantillas). La app reconoce cada pantalla y te enseña una sola revisión.')}</p>
          <SyncPhotos franchise={franchise} schedule={schedule} onChange={onChange} />
        </section>
      )}
      <section className="card">
        <h2>{t('Leer jugadores desde una foto')}</h2>
        <p className="muted">
          {t('Haz una foto a la pantalla de plantilla, de agentes libres o de otro equipo (o una captura de Xbox/PS). Funciona sin internet y sin coste: el texto se lee en tu propio dispositivo. Para mejores resultados, foto recta, sin reflejos y con la tabla ocupando casi toda la imagen.')}
        </p>
        <div className="row">
          <label className="filebtn primary-like"><Ic as={Camera} />{t('Hacer foto')}<input type="file" accept="image/*" capture="environment" hidden onChange={(e) => pick(e.target.files?.[0])} /></label>
          <label className="filebtn">{t('Elegir imagen')}<input type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} /></label>
        </div>
        {error && <p className="error">{error}</p>}
      </section>

      {img && (
        <section className="card">
          <h2>{t('Ajustar la imagen')}</h2>
          <p className="muted">{t('Recorta lo que no sea la tabla (menús, bordes de la tele) para que la lectura sea más limpia.')}</p>
          <div className="grid">
            {(['cropTop', 'cropBottom', 'cropLeft', 'cropRight'] as const).map((k) => (
              <label key={k} className="range">
                {t({ cropTop: 'Recortar arriba', cropBottom: 'Recortar abajo', cropLeft: 'Recortar izquierda', cropRight: 'Recortar derecha' }[k])} ({prep[k]}%)
                <input type="range" min={0} max={45} value={prep[k]} onChange={(e) => setPrep({ ...prep, [k]: Number(e.target.value) })} />
              </label>
            ))}
          </div>
          <div className="row">
            <button onClick={() => setPrep({ ...prep, rotate: ((prep.rotate + 90) % 360) as PrepOptions['rotate'] })}><Ic as={RotateCw} />{t('Girar')}</button>
            <button className="primary" disabled={busy} onClick={read}>{busy ? `${t('Leyendo…')} ${Math.round(progress * 100)}%` : t('Leer texto')}</button>
          </div>
          <div className="ocrpreview" ref={preview} />
        </section>
      )}

      {text && (
        <section className="card">
          <h2>{t('Revisar jugadores')}</h2>
          {confidence !== null && confidence < 60 && (
            <p className="error">{t('La lectura ha salido con poca confianza ({n}%). Revisa bien los datos o prueba con una foto más nítida.', { n: Math.round(confidence) })}</p>
          )}
          {rows.length === 0 ? (
            <p className="muted">{t('No he reconocido filas de jugadores. Puedes corregir el texto de abajo y volver a interpretarlo.')}</p>
          ) : (
            <>
              <div className="row">
                <label>{t('Son de')}{' '}
                  <select value={dest} onChange={(e) => setDest(e.target.value as typeof dest)} style={{ width: 'auto' }}>
                    <option value="">{t('Mi equipo')}</option><option value="FA">{t('Agentes libres')}</option><option value="other">{t('Otro equipo')}</option>
                  </select>
                </label>
                {dest === 'other' && <span style={{ width: 'auto' }}><TeamSelect teams={rivalTeams(franchise)} value={otherTeam} onChange={setOtherTeam} placeholder={t('Elige equipo…')} /></span>}
                <label>{t('Nivel')}{' '}
                  <select value={level} onChange={(e) => setLevel(e.target.value as Level)} style={{ width: 'auto' }}>
                    {LEVELS.map((l) => <option key={l} value={l}>{levelLabel(l)}</option>)}
                  </select>
                </label>
              </div>
              <div className="tablewrap">
                <table className="roster ocr">
                  <thead><tr><th></th><th>{t('Nombre')}</th><th>Pos</th><th>OVR</th><th>{t('Edad')}</th><th>Pot</th><th>M$</th><th>{t('Años')}</th><th></th></tr></thead>
                  <tbody>
                    {rows.map((r, i) => (
                      <tr key={i} className={r.include ? '' : 'off'}>
                        <td><input type="checkbox" checked={r.include} onChange={(e) => setRow(i, { include: e.target.checked })} /></td>
                        <td><input value={r.name} onChange={(e) => setRow(i, { name: e.target.value })} /></td>
                        <td>
                          <select value={r.pos} onChange={(e) => setRow(i, { pos: e.target.value as Position })}>
                            <option value="">?</option>
                            {POSITIONS.map((p) => <option key={p}>{p}</option>)}
                          </select>
                        </td>
                        <td><input type="number" className={r.ovr === undefined ? 'missing' : ''} value={r.ovr ?? ''} onChange={(e) => setRow(i, { ovr: e.target.value ? Number(e.target.value) : undefined })} /></td>
                        <td><input type="number" className={r.age === undefined ? 'missing' : ''} value={r.age ?? ''} onChange={(e) => setRow(i, { age: e.target.value ? Number(e.target.value) : undefined })} /></td>
                        <td><input value={r.potential ?? ''} maxLength={2} onChange={(e) => setRow(i, { potential: e.target.value.toUpperCase() || undefined })} /></td>
                        <td><input type="number" step="0.1" value={r.salary ?? ''} onChange={(e) => setRow(i, { salary: e.target.value ? Number(e.target.value) : undefined })} /></td>
                        <td><input type="number" value={r.years ?? ''} onChange={(e) => setRow(i, { years: e.target.value ? Number(e.target.value) : undefined })} /></td>
                        <td className="muted" title={[...r.warnings, r.raw].join(' · ')}>{r.warnings.length ? <Ic as={TriangleAlert} className="warnic" /> : ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button className="primary" disabled={!chosen.length} onClick={save}>{t('Guardar {n} jugador(es) en la plantilla', { n: chosen.length })}</button>
              <p className="muted">{t('Si un jugador ya existe (mismo nombre), se actualiza en vez de duplicarse.')}</p>
            </>
          )}
          <details>
            <summary className="muted">{t('Texto leído (puedes corregirlo)')}</summary>
            <textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} />
            <button onClick={() => setRows(snap(parseRosterText(text)))}>{t('Volver a interpretar')}</button>
          </details>
        </section>
      )}
    </>
  );
}
