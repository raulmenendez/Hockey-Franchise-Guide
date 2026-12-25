import { ArrowDownLeft, ArrowUpRight, Star } from 'lucide-react';
import type { CSSProperties } from 'react';
import { nickname, teamByAbbr } from '../league';
import { shortDate } from '../schedule';
import { headline, mainSkills, MAX_FRANCHISE, resetFranchise, type StarMove, type TeamStars } from '../stars';
import { teamTheme } from '../teamTheme';
import { FREE_AGENT, RETIRED, type Franchise, type Player, ovrText } from '../types';
import { t } from '../i18n';
import { Ic } from './Icon';

const theme = (s: TeamStars) => teamTheme(s.team.color ?? '#0b1f3a', s.team.color2 ?? '#c8102e') as CSSProperties;
const place = (f: Franchise, abbr: string) => { const tm = teamByAbbr(f, abbr); return tm ? nickname(tm) : abbr; };

/** Gold chip of a franchise player, like the honours of the basketball app. */
export function FranchiseBadge({ short }: { short?: boolean }) {
  return (
    <span className={`str-badge ${short ? 'short' : ''}`} title={t('Jugador franquicia')}>
      <Star aria-hidden />{short ? <span className="sr-only">{t('Jugador franquicia')}</span> : t('Franquicia')}
    </span>
  );
}

/** Band in the team's colours with its star: overall, name and what he is good at. */
function Hero({ s, star, onSelect }: { s: TeamStars; star: Player; onSelect: (p: Player) => void }) {
  const skills = mainSkills(star);
  return (
    <button className="str-hero" onClick={() => onSelect(star)}>
      <span className="str-main">
        <span className="str-ovr">{ovrText(star)}</span>
        <span className="str-who">
          {s.franchise.includes(star) && <FranchiseBadge />}
          <b>{star.name}</b>
          <small>{star.primaryPosition}{star.secondaryPositions.length ? `/${star.secondaryPositions.slice(0, 2).join('/')}` : ''}{star.age ? ` · ${t('{n} años', { n: star.age })}` : ''}</small>
        </span>
      </span>
      {skills.length > 0 && (
        <span className="str-skills">
          {skills.map((k) => (
            <span key={k.label}><small>{t(k.label)}</small><b>{k.value}</b><i aria-hidden><i style={{ width: `${Math.min(100, k.value)}%` }} /></i></span>
          ))}
        </span>
      )}
    </button>
  );
}

/** The stars of a team on top of its roster: the franchise player, its next best and the real moves that would change them. */
export function TeamStarsCard({ s, franchise, changes, onChange, onSelect, onOpenMove }: {
  s: TeamStars; franchise: Franchise; changes: StarMove[]; onChange: (f: Franchise) => void; onSelect: (p: Player) => void; onOpenMove: (c: StarMove) => void;
}) {
  const { star, rest } = headline(s);
  if (!star) return null;
  return (
    <section className="str-card" style={theme(s)} aria-label={t('Estrellas')}>
      <Hero s={s} star={star} onSelect={onSelect} />
      <div className="str-rest">
        {rest.map((p) => (
          <button key={p.id} className="str-line" onClick={() => onSelect(p)}>
            <span className="pos">{p.primaryPosition}</span>
            <span className="nm">{p.name}</span>
            {s.franchise.includes(p) && <FranchiseBadge short />}
            <b>{ovrText(p)}</b>
          </button>
        ))}
      </div>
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
    </section>
  );
}
