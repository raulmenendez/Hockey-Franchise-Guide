import type { TableTeam } from './components/TableArt';
import { nickname, teamByAbbr } from './league';
import { useLogos } from './logos';
import type { Franchise } from './types';

/** How the standings and the results paint a team of your save. */
export function useTableTeam(franchise: Franchise) {
  const logos = useLogos();
  return (abbr: string): TableTeam => {
    const tm = teamByAbbr(franchise, abbr);
    return { id: abbr, abbr, name: tm ? nickname(tm) : abbr, logo: logos[abbr], color: tm?.color, color2: tm?.color2 };
  };
}
