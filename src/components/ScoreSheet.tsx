import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Franchise, Score } from '../types';
import { myTeam, nickname, teamByAbbr } from '../league';
import { gameKey, realResult, shortDate, weekday, type Game } from '../schedule';
import { savedResult, scoreText } from '../gameday';
import TeamBadge from './TeamBadge';
import { t } from '../i18n';

/**
 * Quick score: only the two scores, with the number pad already open. Rival and home/away come
 * from the real schedule; «Guardar y siguiente» goes on to your next game with no result.
 */
export default function ScoreSheet({ franchise, games, game: first, onChange, onClose }: {
  franchise: Franchise; games: Game[]; game: Game; onChange: (f: Franchise) => void; onClose: () => void;
}) {
  const [game, setGame] = useState(first);
  const saved = savedResult(franchise, game);
  const [a, setA] = useState(saved ? String(saved[0]) : '');
  const [b, setB] = useState(saved ? String(saved[1]) : '');
  const [ot, setOt] = useState(!!saved?.[2]);
  const mineRef = useRef<HTMLInputElement>(null);
  const theirRef = useRef<HTMLInputElement>(null);
  useEffect(() => { const s = savedResult(franchise, game); setA(s ? String(s[0]) : ''); setB(s ? String(s[1]) : ''); setOt(!!s?.[2]); mineRef.current?.focus(); }, [game]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const me = myTeam(franchise)!;
  const rival = teamByAbbr(franchise, game.rival);
  const real = realResult(game);
  const valid = a !== '' && b !== '' && a !== b;
  // Only a one-goal game can have ended in overtime or a shootout.
  const close = valid && Math.abs(Number(a) - Number(b)) === 1;
  const results = franchise.results ?? {};
  const write = (r: Score | null) => {
    const { [gameKey(game)]: _, ...rest } = results;
    const next = { ...franchise, results: r ? { ...rest, [gameKey(game)]: r } : rest };
    // Without its result, the stats of a game go too.
    if (!r && next.gameStats) { const { [gameKey(game)]: _stats, ...stats } = next.gameStats; next.gameStats = stats; }
    onChange(next);
    return next;
  };
  const save = (andNext: boolean) => {
    if (!valid) return;
    const f = write(close && ot ? [Number(a), Number(b), 1] : [Number(a), Number(b)]);
    if (!andNext) return onClose();
    const idx = games.findIndex((g) => gameKey(g) === gameKey(game));
    const nxt = games.slice(idx + 1).find((g) => !f.results?.[gameKey(g)]);
    if (nxt) setGame(nxt); else onClose();
  };

  // Outside the agenda column, which would otherwise trap the fixed sheet in browsers where containers do so.
  return createPortal(
    <div className="modal top hw" onClick={onClose}>
      <form className="sheet scoresheet" onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); save(true); }}>
        <div className="calhead">
          <h2>{t('Resultado')}</h2>
          <button type="button" className="ghost-dark close" onClick={onClose} aria-label={t('Cerrar')}>✕</button>
        </div>
        <p className="muted" style={{ margin: '0 0 0.6rem' }}>
          {weekday(game.date)} {shortDate(game.date)} · {game.away ? t('Fuera') : t('En casa')}
          {real && <> · {t('Realidad')}: <b className={real[0] > real[1] ? 'w' : 'l'}>{scoreText(real)}</b></>}
        </p>
        <div className="scorerow">
          <label><TeamBadge team={me} /><span>{nickname(me)}</span>
            <input ref={mineRef} type="number" inputMode="numeric" min={0} max={20} value={a} aria-label={t('Tus goles')}
              onChange={(e) => { setA(e.target.value); if (e.target.value.length >= 2 || Number(e.target.value) >= 2) theirRef.current?.focus(); }} />
          </label>
          <span className="dash">–</span>
          <label><TeamBadge team={rival} /><span>{rival ? nickname(rival) : game.rival}</span>
            <input ref={theirRef} type="number" inputMode="numeric" min={0} max={20} value={b} aria-label={t('Goles del rival')} onChange={(e) => setB(e.target.value)} />
          </label>
        </div>
        {a !== '' && a === b && <p className="error">{t('En la NHL no hay empates: el que gana en la prórroga o en la tanda suma un gol más.')}</p>}
        <label className={`ot-check ${close ? '' : 'off'}`}><input type="checkbox" checked={close && ot} disabled={!close} onChange={(e) => setOt(e.target.checked)} />{t('Acabó en la prórroga o en la tanda de penaltis')}</label>
        <div className="row">
          <button type="submit" className="primary" disabled={!valid}>{t('Guardar y siguiente')}</button>
          <button type="button" disabled={!valid} onClick={() => save(false)}>{t('Guardar')}</button>
          {saved && <button type="button" className="danger" onClick={() => { write(null); onClose(); }}>{t('Borrar')}</button>}
        </div>
      </form>
    </div>,
    document.body,
  );
}
