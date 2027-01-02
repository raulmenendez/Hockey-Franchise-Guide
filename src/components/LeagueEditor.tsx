import { Star } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import type { Franchise } from '../types';
import { byDivision, defaultTeams, switchTeam, teamsOf, type LeagueTeam } from '../league';
import { t } from '../i18n';
import { useLogos } from '../logos';
import { inkOn } from './SeasonMonth';
import { SetupSection } from './SetupArt';

/** Rename teams on this device and pick which one is yours. Player assignments follow the rename. */
export default function LeagueEditor({ franchise, onChange }: { franchise: Franchise; onChange: (f: Franchise) => void }) {
  const teams = teamsOf(franchise);
  const logos = useLogos();
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [picked, setPicked] = useState<string | null>(null);

  const rename = (tm: LeagueTeam, name: string) => {
    const clean = name.trim();
    setDraft(({ [tm.id]: _, ...rest }) => rest);
    if (!clean || clean === tm.name || teams.some((x) => x.id !== tm.id && x.name === clean)) return;
    onChange({
      ...franchise,
      teams: teams.map((x) => (x.id === tm.id ? { ...x, name: clean } : x)),
      team: franchise.myTeamId === tm.id ? clean : franchise.team,
      players: franchise.players.map((p) => (p.team === tm.name ? { ...p, team: clean } : p)),
    });
  };

  const reset = () => {
    const defs = new Map(defaultTeams().map((x) => [x.id, x.name]));
    const colors = new Map(defaultTeams().map((x) => [x.id, x]));
    const renamed = new Map(teams.map((x) => [x.name, defs.get(x.id) ?? x.name]));
    onChange({
      ...franchise,
      teams: teams.map((x) => ({ ...x, name: defs.get(x.id) ?? x.name, color: colors.get(x.id)?.color ?? x.color, color2: colors.get(x.id)?.color2 ?? x.color2 })),
      team: franchise.myTeamId ? defs.get(franchise.myTeamId) ?? franchise.team : franchise.team,
      players: franchise.players.map((p) => (p.team && renamed.has(p.team) ? { ...p, team: renamed.get(p.team) } : p)),
    });
  };

  const team = teams.find((x) => x.id === picked);
  const mine = franchise.myTeamId === picked;
  const renamed = teams.some((x) => defaultTeams().some((d) => d.id === x.id && d.name !== x.name));
  return (
    <SetupSection title={t('Equipos de tu liga')} note={t('{n} equipos', { n: teams.length })}>
      <div className="cf-act" aria-live="polite">
        {team ? (
          <>
            <h3>{team.name}</h3>
            <label className="cf-field">{t('Nombre de {abbr}', { abbr: team.abbr })}
              <input key={team.id} value={draft[team.id] ?? team.name} onChange={(e) => setDraft({ ...draft, [team.id]: e.target.value })} onBlur={(e) => rename(team, e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
            </label>
            {mine ? <p><strong>{t('Es tu equipo.')}</strong></p> : <button type="button" className="cf-btn" onClick={() => onChange(switchTeam(franchise, team))}><Star size={19} aria-hidden />{t('Marcar como mi equipo')}</button>}
          </>
        ) : <p>{t('Toca un equipo para cambiarle el nombre o marcarlo como el tuyo.')}</p>}
      </div>
      {byDivision(teams).flatMap((l) => l.divisions).map((d) => (
        <div key={d.division}>
          <h3 className="cf-sub">{t(d.division)}</h3>
          <ul className="cf-crests">
            {d.teams.map((tm) => (
              <li key={tm.id}>
                <button type="button" className={[logos[tm.abbr] && 'logo', franchise.myTeamId === tm.id && 'mine'].filter(Boolean).join(' ')} aria-pressed={tm.id === picked} aria-label={tm.name} title={tm.name}
                  onClick={() => setPicked(tm.id === picked ? null : tm.id)} style={{ '--x': tm.color, '--y': tm.color2, '--on': inkOn(tm.color ?? '#334155') } as CSSProperties}>
                  {logos[tm.abbr] ? <img src={logos[tm.abbr]} alt="" draggable={false} /> : tm.abbr}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {renamed && <div className="cf-act"><button type="button" className="cf-btn" onClick={reset}>{t('Restaurar nombres originales')}</button></div>}
    </SetupSection>
  );
}
