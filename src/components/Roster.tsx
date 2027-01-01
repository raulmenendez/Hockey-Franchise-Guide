import { useMemo, useState } from 'react';
import { LEVELS, levelLabel, POSITIONS, type Franchise, type Player, ovrText } from '../types';
import { Star } from 'lucide-react';
import { t } from '../i18n';
import { MAX_FRANCHISE, mainSkills, toggleFranchise, type TeamStars } from '../stars';
import { RosterPlayer, paint } from './RosterArt';
import type { TableTeam } from './TableArt';
import { InjuryButton, useInjury } from './Injury';

type SortKey = 'overall' | 'age' | 'name' | 'salary' | 'years';

/** Players of a team, to filter, sort and edit. */
export default function Roster({ franchise, team, players, stars, onChange, onSelect }: {
  franchise: Franchise; team: TableTeam; players: Player[]; stars?: TeamStars; onChange: (f: Franchise) => void;
  onSelect: (p: Player) => void;
}) {
  const injury = useInjury(franchise, onChange);
  const [level, setLevel] = useState<string>('NHL');
  const [pos, setPos] = useState<string>('');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<SortKey>('overall');

  const list = useMemo(() => {
    const r = players.filter((p) =>
      (!level || p.level === level) &&
      (!pos || p.primaryPosition === pos || p.secondaryPositions.includes(pos as Player['primaryPosition'])) &&
      (!q || p.name.toLowerCase().includes(q.toLowerCase()))
    );
    const val = (p: Player) =>
      sort === 'salary' ? p.contract.salary : sort === 'years' ? p.contract.yearsLeft : sort === 'name' ? 0 : p[sort];
    return r.sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name) : sort === 'age' ? val(a) - val(b) : val(b) - val(a)));
  }, [players, level, pos, q, sort]);

  const subOf = (p: Player) => players.find((x) => x.id === p.injured?.sub && !x.injured)?.name;

  return (
    <>
      <div className="filters">
        <input placeholder={t('Buscar…')} value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={level} onChange={(e) => setLevel(e.target.value)}>
          <option value="">{t('Todos los niveles')}</option>
          {LEVELS.map((l) => <option key={l} value={l}>{levelLabel(l)}</option>)}
        </select>
        <select value={pos} onChange={(e) => setPos(e.target.value)}>
          <option value="">{t('Todas las posiciones')}</option>
          {POSITIONS.map((p) => <option key={p}>{p}</option>)}
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
          <option value="overall">{t('Ordenar')}: OVR</option>
          <option value="age">{t('Ordenar')}: {t('Edad')}</option>
          <option value="salary">{t('Ordenar')}: {t('Salario')}</option>
          <option value="years">{t('Ordenar')}: {t('Años contrato')}</option>
          <option value="name">{t('Ordenar')}: {t('Nombre')}</option>
        </select>
      </div>
      <p className="muted">{t('{n} jugador(es)', { n: list.length })}</p>
      {list.length > 0 && (
        <div className="rt" style={paint(team)}>
          <ul>
            {list.map((p) => {
              const sub = subOf(p), star = stars?.franchise.includes(p), skills = star ? mainSkills(p) : [];
              return (
                <RosterPlayer key={p.id} num={p.primaryPosition} name={p.name} value={p.overall > 0 ? ovrText(p) : '–'} onClick={() => onSelect(p)} sub={<>
                  {p.injured && <><span className="hurt">{t('Lesionado')}</span>{sub && ` · ${t('Sale {name}', { name: sub })}`} · </>}
                  {[p.secondaryPositions.join('/'), p.age && t('{n} años', { n: p.age }), p.potential && `Pot ${p.potential}`, p.level !== 'NHL' && levelLabel(p.level),
                    p.contract.salary > 0 && `${p.contract.salary.toFixed(1)} M$`, p.contract.yearsLeft > 0 && `${t('Años contrato')}: ${p.contract.yearsLeft}`].filter(Boolean).join(' · ')}
                  {skills.length > 0 && <span className="rt-skills">{skills.map((k) => `${t(k.label)} ${k.value}`).join(' · ')}</span>}
                </>}>
                  <div className="rt-acts">
                    {stars && p.overall > 0 && <StarToggle on={!!star} full={stars.franchise.length >= MAX_FRANCHISE} name={p.name} onClick={() => onChange(toggleFranchise(franchise, stars, p))} />}
                    <InjuryButton player={p} onClick={() => injury.toggle(p)} />
                  </div>
                </RosterPlayer>
              );
            })}
          </ul>
        </div>
      )}
      {injury.sheet}
    </>
  );
}

/** Marks the franchise players of the team shown, without opening the player. */
function StarToggle({ on, full, name, onClick }: { on: boolean; full: boolean; name: string; onClick: () => void }) {
  return (
    <button className="str-pick" aria-pressed={on} disabled={!on && full} aria-label={t('Jugador franquicia: {name}', { name })} onClick={(e) => { e.stopPropagation(); onClick(); }}>
      <Star size={16} aria-hidden />
    </button>
  );
}
