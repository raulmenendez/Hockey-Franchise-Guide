/** Injuries of your save, as in the basketball app: you mark who is out and who takes his spot in the lines. */
import { playsPosition, teamLines, type LineSpot } from './analysis';
import { myTeam, teamsOf } from './league';
import type { Franchise, Player } from './types';

/** The lines of a player's team, with the injured in or out. */
function spotsOf(f: Franchise, p: Player, healed = false): LineSpot[] {
  const team = p.team ? teamsOf(f).find((x) => x.name === p.team) : myTeam(f);
  // Free agents and retired players have no lines.
  if (!team) return [];
  const roster = f.players.filter((x) => x.team === p.team).map((x) => (healed && x.id === p.id ? { ...x, injured: undefined } : x));
  return teamLines(roster, p.team ? f.rivalLines?.[team.abbr] : f.myLines).flatMap((l) => l.spots);
}

/** Where he plays when he is healthy, if he is in the lines. */
export const spotOfPlayer = (f: Franchise, p: Player) => spotsOf(f, p, true).find((x) => x.player?.id === p.id);

/** Who can take the spot of a player: his teammates who play there, the ones out of the lines first. */
export function substitutes(f: Franchise, p: Player): { player: Player; slot?: string }[] {
  const spot = spotOfPlayer(f, p);
  const position = spot?.position ?? p.primaryPosition;
  const lines = spotsOf(f, p, true);
  return f.players.filter((x) => x.team === p.team && x.id !== p.id && !x.injured && playsPosition(x, position))
    .map((player) => ({ player, slot: lines.find((x) => x.player?.id === player.id)?.slot }))
    .sort((a, b) => Number(!!a.slot) - Number(!!b.slot) || Number(b.player.level === 'NHL') - Number(a.player.level === 'NHL') || b.player.overall - a.player.overall);
}

/** Marks a player as injured, with who takes his spot when you chose one, or as healthy again. */
export const setInjury = (f: Franchise, id: string, injured?: Player['injured']): Franchise =>
  ({ ...f, players: f.players.map((p) => (p.id === id ? { ...p, injured } : p)) });
