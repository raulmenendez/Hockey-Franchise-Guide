import { Camera, Images, Loader2 } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { createPortal } from 'react-dom';
import { playsPosition, type Line, type Slot } from '../analysis';
import { OVERALL_CHARACTERS, mergePicks, overallOf, parseLines, type Picks } from '../linesOcr';
import { loadImage, readLines, recognizeNames } from '../ocr';
import { ovrText, type Player, type Position } from '../types';
import { Ic } from './Icon';
import Overlay, { CloseButton } from './Overlay';
import { t } from '../i18n';

type Side = 'mine' | 'theirs';
type Both<T> = Record<Side, T>;
interface Props {
  /** Side on the screen: the one the review opens on */
  side: Side; names: Both<string>; teams: Both<Player[]>; lines: Both<Line[]>;
  /** The spots read of each side, as you left them in the review, and the overalls of the game (by player id) */
  onSave: (read: Both<Picks>, overalls: Record<string, number>) => void;
}

const isTouch = () => !!window.matchMedia?.('(pointer: coarse)').matches;
const SIDES: Side[] = ['mine', 'theirs'];

/** Fills the lines from photos of the game: taken now with the camera, or from the gallery or the computer. */
export default function LinesPhoto(props: Props) {
  const [files, setFiles] = useState<File[] | null>(null);
  return (
    <>
      <PhotoButtons onFiles={setFiles} />
      {files && <Review {...props} files={files} onClose={() => setFiles(null)} />}
    </>
  );
}

function PhotoButtons({ onFiles, disabled }: { onFiles: (f: File[]) => void; disabled?: boolean }) {
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const pick = (e: ChangeEvent<HTMLInputElement>) => {
    const list = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (list.length) onFiles(list);
  };
  return (
    <div className="lp-buttons">
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={pick} />
      <input ref={gallery} type="file" accept="image/*" multiple hidden onChange={pick} />
      {isTouch() && <button type="button" disabled={disabled} onClick={() => camera.current?.click()}><Ic as={Camera} />{t('Hacer foto')}</button>}
      <button type="button" disabled={disabled} onClick={() => gallery.current?.click()}><Ic as={Images} />{t('Subir foto')}</button>
    </div>
  );
}

function Review({ side: first, names, teams, lines, files, onSave, onClose }: Props & { files: File[]; onClose: () => void }) {
  const [side, setSide] = useState(first);
  const [read, setRead] = useState<Both<Picks>>({ mine: {}, theirs: {} });
  /** The overalls that the photos show, by player id */
  const [overalls, setOveralls] = useState<Record<string, number>>({});
  const [useOveralls, setUseOveralls] = useState(true);
  const [busy, setBusy] = useState(true);
  const [progress, setProgress] = useState(0);
  const [note, setNote] = useState('');
  const alive = useRef(true);

  const readAll = async (list: File[]) => {
    setBusy(true); setNote('');
    let failed = 0, found = 0;
    const total: Both<number> = { mine: 0, theirs: 0 };
    for (const [i, file] of list.entries()) {
      try {
        const img = await loadImage(file);
        const passes = await recognizeNames(img, (p) => alive.current && setProgress((i + p) / list.length));
        if (!alive.current) return;
        const got = parseLines(passes.flat(), teams.mine, teams.theirs);
        const cards = await readLines(img, got.overalls.map((x) => x.box), OVERALL_CHARACTERS);
        if (!alive.current) return;
        const read = got.overalls.flatMap(({ id }, k) => { const n = overallOf(cards[k]); return n ? [[id, n] as const] : []; });
        if (read.length) setOveralls((old) => ({ ...old, ...Object.fromEntries(read) }));
        for (const s of SIDES) total[s] += Object.keys(got[s]).length;
        found += Number(Object.keys({ ...got.mine, ...got.theirs }).length > 0);
        setRead((old) => ({ mine: mergePicks(old.mine, got.mine), theirs: mergePicks(old.theirs, got.theirs) }));
      } catch (e) { console.error(e); failed++; }
      if (!alive.current) return;
    }
    // The photo was of the other team: show that one
    const other: Side = first === 'mine' ? 'theirs' : 'mine';
    if (!total[first] && total[other]) setSide(other);
    if (failed) setNote(t('No he podido leer una de las fotos. Prueba otra vez.'));
    else if (found < list.length) setNote(t('No he reconocido a ningún jugador de los dos equipos. Haz la foto recta y cerca de la tele, con los nombres enteros.'));
    setBusy(false);
  };
  const started = useRef(false);
  useEffect(() => {
    alive.current = true;
    if (!started.current) { started.current = true; void readAll(files); }
    return () => { alive.current = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const everyone = [...teams.mine, ...teams.theirs];
  const news = Object.entries(overalls).filter(([id, n]) => everyone.some((p) => p.id === id && (p.overall !== n || p.estimated)));
  const picks = read[side];
  const count = (s: Side) => Object.keys(read[s]).length;
  const total = lines[side].reduce((n, l) => n + l.spots.length, 0);
  const set = (slot: Slot, id: string) => setRead((old) => {
    const { [slot]: _, ...rest } = old[side];
    return { ...old, [side]: id ? mergePicks(rest, { [slot]: id }) : rest };
  });
  const options = (pos: Position) => {
    const by = [...teams[side]].sort((a, b) => Number(b.level === 'NHL') - Number(a.level === 'NHL') || b.overall - a.overall);
    return [by.filter((p) => playsPosition(p, pos)), by.filter((p) => !playsPosition(p, pos))];
  };
  const titles: Record<Line['kind'], string> = { forward: t('Delanteros'), defense: t('Defensas'), goalie: t('Porteros') };

  return createPortal(
    <Overlay className="sheet linesphoto" label={t('Líneas de la foto')} onClose={onClose}>
      <div className="mn-head"><h2>{t('Líneas de la foto')}</h2><CloseButton onClick={onClose} /></div>
      {busy ? <p className="lp-busy" role="status"><Loader2 size={18} className="spin" aria-hidden />{t('Leyendo la foto…')} {Math.round(progress * 100)}%</p> : <>
        {note && <p className="sy-hint">{note}</p>}
        <div className="segmented small" role="tablist">
          {SIDES.map((s) => <button key={s} className={side === s ? 'on' : ''} role="tab" aria-selected={side === s} onClick={() => setSide(s)}>{names[s]} · {count(s)}</button>)}
        </div>
        <p className="muted small-print">{t('{n} de {total} puestos leídos. Revísalos: los que dejes vacíos siguen como estaban.', { n: count(side), total })}</p>
        {(['forward', 'defense', 'goalie'] as const).map((kind) => (
          <div key={kind} className={`ln-group ${kind}`}>
            <h4>{titles[kind]}</h4>
            {lines[side].filter((l) => l.kind === kind).map((l) => (
              <div key={l.n} className="lp-row">
                {l.spots.map((x) => {
                  const [own, rest] = options(x.position);
                  const option = (p: Player) => <option key={p.id} value={p.id}>{p.name.replace(/^(\S)\S* /, '$1. ')} · {useOveralls && overalls[p.id] ? overalls[p.id] : ovrText(p)}</option>;
                  return (
                    <label key={x.slot} className={picks[x.slot] ? 'read' : ''}><small>{x.slot}</small>
                      <select value={picks[x.slot] ?? ''} onChange={(e) => set(x.slot, e.target.value)}>
                        <option value="">—</option>
                        {own.map(option)}
                        {rest.length > 0 && <optgroup label={t('De otras posiciones')}>{rest.map(option)}</optgroup>}
                      </select>
                    </label>
                  );
                })}
              </div>
            ))}
          </div>
        ))}
        {news.length > 0 && <label className="lp-ovr"><input type="checkbox" checked={useOveralls} onChange={(e) => setUseOveralls(e.target.checked)} />{news.length === 1 ? t('Actualizar también 1 media con la del juego') : t('Actualizar también {n} medias con las del juego', { n: news.length })}</label>}
        <p className="muted small-print">{t('¿Faltan líneas? Añade otra foto y se suman a estas.')}</p>
        <PhotoButtons onFiles={(f) => void readAll(f)} />
        <div className="row lp-foot">
          <button className="primary" disabled={!count('mine') && !count('theirs')} onClick={() => { onSave(read, useOveralls ? Object.fromEntries(news) : {}); onClose(); }}>{t('Guardar líneas')}</button>
          <button onClick={onClose}>{t('Cancelar')}</button>
        </div>
      </>}
    </Overlay>,
    document.body,
  );
}
