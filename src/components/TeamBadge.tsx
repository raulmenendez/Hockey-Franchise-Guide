import type { LeagueTeam } from '../league';
import { useLogos } from '../logos';

/** Square badge with the team's abbreviation in its colours, or the logo the player imported on this device. */
export default function TeamBadge({ team, size = 'md' }: { team?: LeagueTeam; size?: 'sm' | 'md' | 'lg' }) {
  const logos = useLogos();
  if (!team) return <span className={`badge ${size}`}>?</span>;
  const logo = logos[team.abbr];
  if (logo) {
    return (
      <span className={`badge logo ${size}`} title={team.name}>
        <img src={logo} alt={team.abbr} draggable={false} />
      </span>
    );
  }
  return (
    <span className={`badge ${size}`} style={{ background: team.color, boxShadow: `inset 0 -4px 0 ${team.color2}` }}>
      {team.abbr}
    </span>
  );
}
