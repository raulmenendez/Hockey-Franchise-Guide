import { Ic } from './Icon';
import { Camera, Images } from 'lucide-react';
import { useRef, useState, type ChangeEvent } from 'react';
import { FREE_AGENT, isMine, isRetired, teamLabel, type Franchise, type Player, type Position, ovrText } from '../types';
import { DEFAULT_PREP, loadImage, readLines, recognizeNames, recognizeTable } from '../ocr';
import { readRoster } from '../rosterOcr';
import { looksLikeTrade, playerNamed, readTrade, type TradePick, type TradeRead } from '../tradeOcr';
import { closestPlayer } from '../players';
import { newId } from '../storage';
import { isTouch } from './SyncPhotos';
import { t } from '../i18n';

type Side = 'give' | 'get' | 'skip';
interface Row { side: Side; player: Player; known: boolean; /** Something to look at before adding him */ note?: string }

const contractText = ({ contract: { salary, yearsLeft } }: Player) =>
  [salary > 0 && `${+salary.toFixed(3)} M$`, yearsLeft === 1 ? t('último año') : yearsLeft > 1 && t('{n} años de contrato', { n: yearsLeft })].filter(Boolean).join(' · ');

/** What the photo offers: `players` are the ones it tells something new about (contract, team), as they are now. */
export interface PhotoOffer { give: string[]; get: Player[]; partner?: string; players: Player[] }

/** The offer of «Propose Trade» as rows to review: each player on his side, with the contract the screen shows. */
function rowsOf(read: TradeRead, f: Franchise): Row[] {
  return read.items.map(({ side, name, player, pos, salary, years, retained }) => {
    const team = side === 'give' ? undefined : read.partner ?? (player && !isMine(player) && player.team !== FREE_AGENT ? player.team : t('Otro equipo'));
    const was = player?.contract ?? { salary: 0, yearsLeft: salary ? 1 : 0, status: 'Firmado' as const };
    const contract = { salary: salary ?? was.salary, yearsLeft: years ?? was.yearsLeft, status: was.status === 'Agente libre' ? 'Firmado' as const : was.status };
    const notes = [
      !player && t('nuevo, revisa sus datos'),
      player && player.team !== team && t('en tu partida está en {team}', { team: isMine(player) ? t('tu equipo') : teamLabel(player) }),
      retained && t('retienen {n} M$', { n: retained }),
    ].filter(Boolean);
    return {
      side, known: !!player, note: notes.join(' · ') || undefined,
      player: player ? { ...player, team, contract, seen: f.season } : {
        id: newId(), name, primaryPosition: pos ?? 'C', secondaryPositions: [], age: 27, overall: 78, shoots: 'L', level: 'NHL', ratings: {}, contract, team, seen: f.season,
      },
    };
  });
}

/** Reads the trade offer screen of the game, or any other list of players: the ones on your roster go to "Das", the rest to "Recibes". */
export default function TradeFromPhoto({ franchise, onRead }: { franchise: Franchise; onRead: (offer: PhotoOffer) => void }) {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [rows, setRows] = useState<Row[]>([]);
  const [picks, setPicks] = useState<TradePick[]>([]);
  const [partner, setPartner] = useState<string>();
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const touch = isTouch();

  const read = async (file?: File) => {
    if (!file) return;
    setBusy(true); setError(''); setRows([]); setPicks([]); setPartner(undefined);
    try {
      const img = await loadImage(file);
      const passes = await recognizeNames(img, setProgress);
      if (looksLikeTrade(passes.map((p) => p.map((w) => w.text).join(' ')))) {
        const offer = await readTrade(passes, franchise, (boxes, characters) => readLines(img, boxes, characters));
        if (offer) { setRows(rowsOf(offer, franchise)); setPicks(offer.picks); setPartner(offer.partner); }
        else setError(t('He visto la pantalla del traspaso, pero no he podido leer a los jugadores. Prueba con una foto más recta y cercana.'));
        return;
      }
      const [a, b] = await recognizeTable(img, DEFAULT_PREP, setProgress);
      const mine = franchise.players.filter(isMine);
      const others = franchise.players.filter((p) => !isMine(p) && !isRetired(p));
      const parsed = readRoster([a.text, b.text]).rows.filter((r) => r.name.length >= 3);
      setRows(parsed.map((r) => {
        const m = closestPlayer(r.name, mine) ?? playerNamed(r.name, mine);
        if (m) return { side: 'give', player: m, known: true };
        const o = closestPlayer(r.name, others) ?? playerNamed(r.name, others);
        if (o) return { side: 'get', player: o, known: true };
        const p: Player = {
          id: newId(), name: r.name, primaryPosition: (r.pos || 'C') as Position, secondaryPositions: [], age: r.age ?? 27,
          overall: r.ovr ?? 78, potential: r.potential, shoots: r.shoots ?? 'L', level: 'NHL', ratings: {},
          contract: { salary: r.salary ?? 0, yearsLeft: r.years ?? 1, status: 'Firmado' }, team: t('Otro equipo'),
        };
        return { side: 'get', player: p, known: false, note: t('nuevo, revisa sus datos') };
      }));
      if (!parsed.length) setError(t('No he reconocido jugadores en la foto. Prueba con una foto más recta y cercana a la tabla.'));
    } catch {
      setError(t('El lector de texto ha fallado con esta imagen.'));
    } finally { setBusy(false); }
  };

  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    void read(file);
  };

  const apply = () => {
    const of = (side: Side) => rows.filter((r) => r.side === side).map((r) => r.player);
    // Moved by hand to the other side, he is a player of that team.
    const give = of('give').map((p) => ({ ...p, team: undefined }));
    const get = of('get').map((p) => (isMine(p) ? { ...p, team: partner ?? t('Otro equipo') } : p));
    // Those of the save, and the ones you give: a new one you get joins it when the trade is done.
    const known = new Set(franchise.players.map((p) => p.id));
    onRead({ give: give.map((p) => p.id), get, partner, players: [...give, ...get.filter((p) => known.has(p.id))] });
    setPicks([]);
    setRows([]);
  };

  return (
    <section className="card">
      <div className="row" style={{ margin: 0 }}>
        <input ref={input} type="file" accept="image/*" hidden onChange={onFile} />
        <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={onFile} />
        <button type="button" disabled={busy} onClick={() => (touch ? camera : input).current?.click()}>
          {busy ? `${t('Leyendo…')} ${Math.round(progress * 100)}%` : <><Ic as={Camera} />{t('Leer oferta desde foto')}</>}
        </button>
        {touch && !busy && <button type="button" onClick={() => input.current?.click()}><Ic as={Images} />{t('Galería')}</button>}
        <span className="muted">{t('Haz una foto a la pantalla de la oferta de traspaso.')}</span>
      </div>
      {error && <p className="error">{error}</p>}
      {rows.length + picks.length > 0 && partner && <p className="muted">{t('Traspaso con')} <b>{partner}</b></p>}
      {rows.length > 0 && (
        <>
          <ul className="chiplist">
            {rows.map((r, i) => (
              <li key={i}>
                <select value={r.side} style={{ width: 'auto' }} onChange={(e) => setRows(rows.map((x, k) => (k === i ? { ...x, side: e.target.value as Side } : x)))}>
                  <option value="give">{t('Das')}</option><option value="get">{t('Recibes')}</option><option value="skip">{t('Ignorar')}</option>
                </select>
                <span className="ovr">{ovrText(r.player)}</span>
                <span className="offered">
                  {r.player.name}
                  <small className="muted">{[r.player.primaryPosition, contractText(r.player), r.note].filter(Boolean).join(' · ')}</small>
                </span>
              </li>
            ))}
          </ul>
          <button className="primary" style={{ marginTop: '0.6rem' }} onClick={apply}>{t('Añadir al traspaso')}</button>
        </>
      )}
      {picks.length > 0 && (
        <p className="muted">{t('También hay elecciones del draft, que la app no valora')}: {picks.map((p) => `${p.side === 'give' ? t('Das') : t('Recibes')} ${p.year ? t('ronda {n} de {y}', { n: p.round, y: p.year }) : t('ronda {n}', { n: p.round })}`).join(', ')}.</p>
      )}
    </section>
  );
}
