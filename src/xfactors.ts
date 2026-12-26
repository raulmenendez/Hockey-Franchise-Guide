/** X-Factors: the special abilities of NHL 27's stars, as «Overview X-Factor» shows them before a game. */
import type { Franchise, Player, XFactor, XFactorTier } from './types';
import { getLang } from './i18n';

export const TIERS: XFactorTier[] = ['Specialist', 'All-Star', 'Elite'];
/** How many the game shows for a player. */
export const MAX_XFACTORS = 3;

interface Ability { name: string; es: string; en: string; goalie?: true }
/** The abilities we know, with what each one does in our own words. One that is not here is kept with the name read. */
export const ABILITIES: Ability[] = [
  { name: 'Ankle Breaker', es: 'Regates rápidos y difíciles de seguir', en: 'Fast dekes that are hard to follow' },
  { name: 'Backhand Beauty', es: 'Tiro y pase de revés', en: 'Backhand shots and passes' },
  { name: 'Big Rig', es: 'Protege el disco al ir a portería', en: 'Protects the puck driving the net' },
  { name: 'Big Tipper', es: 'Desvía tiros delante de la portería', en: 'Tips shots in front of the net' },
  { name: 'Born Leader', es: 'Da energía a su línea', en: 'Gives energy to his line' },
  { name: 'Elite Edges', es: 'Giros cerrados y ágiles', en: 'Tight, agile turns' },
  { name: 'Hipster', es: 'Cargas con la cadera', en: 'Hip checks' },
  { name: 'No Contest', es: 'Gana los discos divididos', en: 'Wins puck battles' },
  { name: 'One T', es: 'Remates de primera', en: 'One-timers' },
  { name: 'Pressure+', es: 'Aumenta la presión en ataque', en: 'Builds pressure in the offensive zone' },
  { name: 'Quick Draw', es: 'Saques neutrales', en: 'Faceoffs' },
  { name: 'Quick Pick', es: 'Intercepta pases', en: 'Intercepts passes' },
  { name: 'Quick Release', es: 'Suelta el tiro muy rápido', en: 'Gets shots off very fast' },
  { name: 'Rocket', es: 'Slap shot potente', en: 'Powerful slap shot' },
  { name: 'Second Wind', es: 'Recupera energía cuando está cansado', en: 'Gets energy back when tired' },
  { name: 'Spark Plug', es: 'Se crece con las cargas limpias', en: 'Feeds on clean hits' },
  { name: 'Stick Em Up', es: 'Roba el disco con el stick', en: 'Takes the puck with his stick' },
  { name: 'Tape to Tape', es: 'Pases precisos y potentes', en: 'Accurate, hard passes' },
  { name: 'Truculence', es: 'Cargas muy duras', en: 'Very hard hits' },
  { name: 'Warrior', es: 'Bloquea tiros', en: 'Blocks shots' },
  { name: 'Dialed In', es: 'Mejora con cada parada', en: 'Gets better with every save', goalie: true },
  { name: 'Post to Post', es: 'Cruza la portería muy rápido', en: 'Crosses the crease very fast', goalie: true },
  { name: 'Recharge', es: 'Aguanta la presión y recupera energía', en: 'Holds up under pressure and gets energy back', goalie: true },
  { name: 'Show Stopper', es: 'Paradas en ocasiones muy claras', en: 'Saves on the best chances', goalie: true },
  { name: 'Sponge', es: 'Deja pocos rebotes', en: 'Gives up few rebounds', goalie: true },
];
export const abilityNote = (name: string) => ABILITIES.find((a) => a.name === name)?.[getLang() === 'en' ? 'en' : 'es'];

/** Players of a side with X-Factors: the ones who can play first, and in each group the best ones. */
export const withXFactors = (players: Player[]) =>
  players.filter((p) => p.xFactors).sort((a, b) => Number(!!a.injured) - Number(!!b.injured) || b.overall - a.overall);

/** What a photo says of a player: that he has X-Factors and, for the one it shows open, which ones. */
export interface XFactorRow { id: string; abilities?: XFactor[] }
/** Notes the players of a photo. The ones whose abilities it does not show keep those they had. */
export function noteXFactors(f: Franchise, rows: XFactorRow[]): Franchise {
  const read = new Map(rows.map((r) => [r.id, r]));
  return { ...f, players: f.players.map((p) => { const r = read.get(p.id); return r ? { ...p, xFactors: r.abilities ?? p.xFactors ?? [] } : p; }) };
}
