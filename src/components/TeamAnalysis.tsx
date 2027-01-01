import { levelLabel, type Player, ovrText } from '../types';
import { teamDepth, teamSummary, SLOTS, type PositionDepth } from '../analysis';
import { t } from '../i18n';
import { RosterBox, RosterList, RosterNums, RosterPlayer, RosterSection } from './RosterArt';
import type { TableTeam } from './TableArt';

/** Numbers of a team at a glance. `budget` only exists for yours. */
export function TeamStats({ players, budget }: { players: Player[]; budget?: number }) {
  const s = teamSummary(players);
  return (
    <>
      <RosterNums items={[
        [`${s.firstCount}/23`, t('Primer equipo')],
        [s.avgOvr ? s.avgOvr.toFixed(1) : '—', t('Media OVR')],
        [s.avgAge ? s.avgAge.toFixed(1) : '—', t('Edad media')],
      ]} />
      {/* Contracts come from a photo or by hand: without them there is nothing to add up */}
      {s.contracts && <RosterNums items={[[`${s.payroll.toFixed(1)} M$`, budget ? `${t('Nómina')} ${t('de {n} M$', { n: budget })}${s.payroll > budget ? ' ⚠' : ''}` : t('Nómina')], [String(s.expiring), t('Contratos que acaban')]]} />}
    </>
  );
}

/** What a team lacks and who plays where. */
export function TeamPositions({ team, depth, onSelect }: { team: TableTeam; depth: PositionDepth[]; onSelect: (p: Player) => void }) {
  const needs = depth.filter((d) => d.flags.length);
  return (
    <>
      <h2 className="ui-h">{t('Puntos a reforzar')}</h2>
      {needs.length === 0 ? <p className="muted">{t('No veo huecos claros con los datos actuales.')}</p> : (
        <RosterBox><ul>{needs.map((d) => <RosterPlayer key={d.position} team={team} say num={d.position} name={d.flags[0]} sub={d.flags.slice(1).join(' · ')} />)}</ul></RosterBox>
      )}
      <h2 className="ui-h">{t('Profundidad por posición')}</h2>
      <div className="depth">
        {depth.map((d) => (
          <section key={d.position}>
            <RosterBox>
              <RosterSection>{d.position} · {d.starterAvg !== null ? `${t('media')} ${d.starterAvg.toFixed(0)}` : t('vacío')} · {t('{n} plaza(s)', { n: SLOTS[d.position] })}</RosterSection>
              <div className="rt-body"><RosterList team={team} players={d.players.slice(0, SLOTS[d.position] + 2).map((p) => ({
                id: p.id, pos: d.starters.includes(p) ? String(d.starters.indexOf(p) + 1) : '–', name: p.name, onClick: () => onSelect(p), value: ovrText(p),
                extra: [p.primaryPosition !== d.position && p.primaryPosition, p.level !== 'NHL' && levelLabel(p.level), `${p.age}${t('a')}`].filter(Boolean).join(' · '),
              }))} /></div>
            </RosterBox>
          </section>
        ))}
      </div>
    </>
  );
}

export const weakSpots = (players: Player[]) => teamDepth(players).filter((d) => d.flags.length).length;
