import { useState } from 'react';
import { RETIRED, CONTRACT_STATUSES, LEVELS, levelLabel, POSITIONS, RATING_GROUPS, isGoalie, type Hand, type Player, type Position, type Ratings } from '../types';
import { newId } from '../storage';
import type { LeagueTeam } from '../league';
import TeamSelect from './TeamSelect';
import { XFactorFields } from './XFactors';
import { t } from '../i18n';

interface Props { player: Player | null; defaultTeam?: string; teams: LeagueTeam[]; onSave: (p: Player) => void; onDelete?: () => void; onClose: () => void }

const blank = (): Player => ({
  id: newId(), name: '', primaryPosition: 'C', secondaryPositions: [], age: 25, overall: 75,
  shoots: 'L', level: 'NHL', contract: { salary: 1, yearsLeft: 1, status: 'Firmado' }, ratings: {},
});

export default function PlayerForm({ player, defaultTeam, teams, onSave, onDelete, onClose }: Props) {
  const [p, setP] = useState<Player>(() => (player ? structuredClone(player) : { ...blank(), team: defaultTeam }));
  const set = <K extends keyof Player>(k: K, v: Player[K]) => setP((x) => ({ ...x, [k]: v }));
  const setC = (k: keyof Player['contract'], v: string | number) => setP((x) => ({ ...x, contract: { ...x.contract, [k]: v } }));
  const setR = (k: keyof Ratings, v: string) =>
    setP((x) => ({ ...x, ratings: { ...x.ratings, [k]: v === '' ? undefined : Number(v) } }));
  const toggleSecondary = (pos: Position) =>
    set('secondaryPositions', p.secondaryPositions.includes(pos) ? p.secondaryPositions.filter((x) => x !== pos) : [...p.secondaryPositions, pos]);

  // Goalies are kept with their overall only.
  const groups = isGoalie(p.primaryPosition) ? [] : RATING_GROUPS;

  return (
    <div className="modal" onClick={onClose}>
      <form
        className="sheet form"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => { e.preventDefault(); onSave(p); }}
      >
        <h2>{player ? t('Editar jugador') : t('Nuevo jugador')}</h2>
        <label>{t('Nombre')}<input required value={p.name} onChange={(e) => set('name', e.target.value)} /></label>
        <div className="grid">
          <label>{t('Dónde está')}
            <TeamSelect teams={teams} value={p.team ?? ''} onChange={(v) => set('team', v || undefined)} placeholder={t('Mi equipo')} extra={[{ value: 'FA', label: t('Agente libre') }, { value: RETIRED, label: t('Retirado') }]} />
          </label>
        </div>
        <div className="grid">
          <label>{t('Posición')}
            <select value={p.primaryPosition} onChange={(e) => set('primaryPosition', e.target.value as Position)}>
              {POSITIONS.map((x) => <option key={x}>{x}</option>)}
            </select>
          </label>
          <label>{t('Nivel')}
            <select value={p.level} onChange={(e) => set('level', e.target.value as Player['level'])}>
              {LEVELS.map((x) => <option key={x} value={x}>{levelLabel(x)}</option>)}
            </select>
          </label>
          <label>OVR<input type="number" min={0} max={99} value={p.overall} onChange={(e) => setP((x) => ({ ...x, overall: Number(e.target.value), estimated: undefined }))} /></label>
          <label>{t('Potencial')}<input value={p.potential ?? ''} maxLength={2} onChange={(e) => set('potential', e.target.value.toUpperCase() || undefined)} placeholder="A/B/C/D" /></label>
          <label>{t('Edad')}<input type="number" min={15} max={50} value={p.age} onChange={(e) => set('age', Number(e.target.value))} /></label>
          <label>{isGoalie(p.primaryPosition) ? t('Atrapa') : t('Tira')}
            <select value={p.shoots} onChange={(e) => set('shoots', e.target.value as Hand)}>
              <option value="L">{t('Zurda')}</option><option value="R">{t('Derecha')}</option>
            </select>
          </label>
        </div>
        {p.estimated && <p className="small-print muted">{t('La media es estimada: escribe la del juego.')} <button type="button" className="linkish" onClick={() => set('estimated', undefined)}>{t('Es la misma que en el juego')}</button></p>}
        <fieldset>
          <legend>{t('Posiciones secundarias')}</legend>
          <div className="chips">
            {POSITIONS.filter((x) => x !== p.primaryPosition).map((x) => (
              <button type="button" key={x} className={p.secondaryPositions.includes(x) ? 'chip on' : 'chip'} onClick={() => toggleSecondary(x)}>{x}</button>
            ))}
          </div>
        </fieldset>
        <label className="pf-check"><input type="checkbox" checked={!!p.injured} onChange={(e) => set('injured', e.target.checked ? {} : undefined)} />{t('Lesionado')}</label>
        <fieldset>
          <legend>X-Factors <span className="muted">({t('opcional')})</span></legend>
          <XFactorFields value={p.xFactors ?? []} onChange={(x) => set('xFactors', x.length ? x : undefined)} goalie={isGoalie(p.primaryPosition)} />
        </fieldset>
        <fieldset>
          <legend>{t('Contrato')}</legend>
          <div className="grid">
            <label>{t('Salario')} (M$)<input type="number" step="0.1" min={0} value={p.contract.salary} onChange={(e) => setC('salary', Number(e.target.value))} /></label>
            <label>{t('Años restantes')}<input type="number" min={0} max={15} value={p.contract.yearsLeft} onChange={(e) => setC('yearsLeft', Number(e.target.value))} /></label>
            <label>{t('Estado')}
              <select value={p.contract.status} onChange={(e) => setC('status', e.target.value)}>
                {CONTRACT_STATUSES.map((x) => <option key={x} value={x}>{t(x)}</option>)}
              </select>
            </label>
          </div>
        </fieldset>
        {groups.map((g) => (
          <fieldset key={g.title}>
            <legend>{t(g.title)} <span className="muted">({t('opcional')})</span></legend>
            <div className="grid">
              {g.fields.map((f) => (
                <label key={f.key}>{t(f.label)}
                  <input type="number" min={0} max={99} value={p.ratings[f.key] ?? ''} onChange={(e) => setR(f.key, e.target.value)} />
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        <label>{t('Notas')}<textarea value={p.notes ?? ''} onChange={(e) => set('notes', e.target.value || undefined)} /></label>
        <div className="row">
          <button type="submit" className="primary">{t('Guardar')}</button>
          <button type="button" onClick={onClose}>{t('Cancelar')}</button>
          {onDelete && <button type="button" className="danger" onClick={() => window.confirm(t('¿Quitar a {name}?', { name: p.name })) && onDelete()}>{t('Quitar')}</button>}
        </div>
      </form>
    </div>
  );
}
