import { useState } from 'react';
import type { Franchise } from '../types';
import { byDivision, defaultTeams, switchTeam, teamsOf, type LeagueTeam } from '../league';
import { t } from '../i18n';

/** Rename teams on this device and pick which one is yours. Player assignments follow the rename. */
export default function LeagueEditor({ franchise, onChange }: { franchise: Franchise; onChange: (f: Franchise) => void }) {
  const teams = teamsOf(franchise);
  const [draft, setDraft] = useState<Record<string, string>>({});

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

  return (
    <section className="card">
      <h2 style={{ marginTop: 0 }}>{t('Liga')}</h2>
      <p className="muted">
        {t('32 equipos en 2 conferencias y 4 divisiones, con la estructura de la temporada 2026-27. Puedes cambiar el nombre de cualquier equipo; los cambios se guardan en este dispositivo.')}
      </p>
      {byDivision(teams).map((l) => (
        <div key={l.league}>
          <h3 className="leaguehead">{t(l.league)}</h3>
          <div className="divgrid">
            {l.divisions.map((d) => (
              <div key={d.division} className="divbox">
                <h4>{t(d.division)}</h4>
                {d.teams.map((tm) => (
                  <div key={tm.id} className={`teamrow ${franchise.myTeamId === tm.id ? 'mine' : ''}`}>
                    <span className="swatch" style={{ background: tm.color, borderColor: tm.color2 }} />
                    <input
                      aria-label={t('Nombre de {abbr}', { abbr: tm.abbr })}
                      value={draft[tm.id] ?? tm.name}
                      onChange={(e) => setDraft({ ...draft, [tm.id]: e.target.value })}
                      onBlur={(e) => rename(tm, e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                    />
                    <button className={franchise.myTeamId === tm.id ? 'chip on' : 'chip'} onClick={() => onChange(switchTeam(franchise, tm))} title={t('Marcar como mi equipo')}>
                      {franchise.myTeamId === tm.id ? `★ ${tm.abbr}` : tm.abbr}
                    </button>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      ))}
      <button onClick={reset}>{t('Restaurar nombres originales')}</button>
    </section>
  );
}
