import { ArrowDownLeft, ArrowUpRight, Star } from 'lucide-react';
import { nickname, teamByAbbr } from '../league';
import { shortDate } from '../schedule';
import { MAX_FRANCHISE, resetFranchise, type StarMove, type TeamStars } from '../stars';
import { FREE_AGENT, RETIRED, type Franchise } from '../types';
import { t } from '../i18n';
import { Ic } from './Icon';

const place = (f: Franchise, abbr: string) => { const tm = teamByAbbr(f, abbr); return tm ? nickname(tm) : abbr; };

/** Gold chip of a franchise player, like the honours of the basketball app. */
export function FranchiseBadge({ short }: { short?: boolean }) {
  return (
    <span className={`str-badge ${short ? 'short' : ''}`} title={t('Jugador franquicia')}>
      <Star aria-hidden />{short ? <span className="sr-only">{t('Jugador franquicia')}</span> : t('Franquicia')}
    </span>
  );
}

/** Under the band of a team: the real moves that would change its stars, and how its franchise players are chosen. */
export function StarNotes({ s, franchise, changes, onChange, onOpenMove }: { s: TeamStars; franchise: Franchise; changes: StarMove[]; onChange: (f: Franchise) => void; onOpenMove: (c: StarMove) => void }) {
  if (!s.players.length) return null;
  return (
    <div className="str-notes">
      {changes.length > 0 && (
        <div className="str-alerts">
          {changes.slice(0, 3).map((c) => {
            const out = c.from === s.team.abbr;
            return (
              <button key={c.move.id + c.player.id} className={c.due ? 'due' : ''} onClick={() => onOpenMove(c)}>
                <Ic as={out ? ArrowUpRight : ArrowDownLeft} />
                <span>{out ? (c.to === RETIRED ? t('{name} se retira', { name: c.player.name }) : c.to === FREE_AGENT ? t('{name} queda libre', { name: c.player.name }) : t('{name} se va a los {team}', { name: c.player.name, team: place(franchise, c.to) })) : t('Llega {name}', { name: c.player.name })}</span>
                <small>{shortDate(c.move.d)} ›</small>
              </button>
            );
          })}
          {changes.length > 3 && <small>{t('y {n} más', { n: changes.length - 3 })}</small>}
        </div>
      )}
      <p className="str-hint">
        <Ic as={Star} />
        <span>
          {s.custom ? t('Has elegido tú los jugadores franquicia.') : t('La app propone el jugador franquicia.')}{' '}
          {t('Toca la estrella de la lista para cambiarlo; puedes marcar hasta {n}.', { n: MAX_FRANCHISE })}
          {s.custom && <> <button className="linkish" onClick={() => onChange(resetFranchise(franchise, s.team.id))}>{t('Volver a la propuesta')}</button></>}
        </span>
      </p>
    </div>
  );
}
