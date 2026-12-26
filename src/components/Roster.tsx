import { useMemo, useState } from 'react';
import { LEVELS, levelLabel, POSITIONS, type Franchise, type Player, ovrText } from '../types';
import { Camera, Star } from 'lucide-react';
import { t } from '../i18n';
import { MAX_FRANCHISE, toggleFranchise, type TeamStars } from '../stars';
import { Ic } from './Icon';
import { InjuredTag, InjuryButton, useInjury } from './Injury';

type SortKey = 'overall' | 'age' | 'name' | 'salary' | 'years';

/** Players of a team, to filter, sort and edit. */
export default function Roster({ franchise, players, stars, onChange, onSelect, onAdd, onPhoto }: {
  franchise: Franchise; players: Player[]; stars?: TeamStars; onChange: (f: Franchise) => void;
  onSelect: (p: Player) => void; onAdd: () => void; onPhoto: () => void;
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
      <div className="row">
        <button className="primary" onClick={() => onAdd()}>+ {t('Añadir jugador')}</button>
        <button onClick={onPhoto}><Ic as={Camera} />{t('Leer fotos')}</button>
      </div>
      <p className="muted">{t('{n} jugador(es)', { n: list.length })}</p>
      <table className="roster">
        <thead>
          <tr><th>OVR</th><th>{t('Nombre')}</th><th>Pos</th><th>{t('Edad')}</th><th>Pot</th><th>{t('Salario')}</th><th>{t('Años')}</th><th><span className="sr-only">{t('Lesión')}</span></th></tr>
        </thead>
        <tbody>
          {list.map((p) => (
            <tr key={p.id} onClick={() => onSelect(p)}>
              <td className="ovr">{ovrText(p)}</td>
              <td>{stars && p.overall > 0 && <StarToggle on={stars.franchise.includes(p)} full={stars.franchise.length >= MAX_FRANCHISE} name={p.name} onClick={() => onChange(toggleFranchise(franchise, stars, p))} />}{p.name}{p.level !== 'NHL' && <span className="muted"> · {p.level}</span>}{p.injured && <> <InjuredTag />{subOf(p) && <small className="inj-sub">{t('Sale {name}', { name: subOf(p)! })}</small>}</>}</td>
              <td style={{ whiteSpace: 'nowrap' }}>{p.primaryPosition}{p.secondaryPositions.length ? <span className="muted">/{p.secondaryPositions.join('/')}</span> : null}</td>
              <td>{p.age}</td>
              <td>{p.potential ?? '–'}</td>
              <td>{p.contract.salary.toFixed(1)}</td>
              <td>{p.contract.yearsLeft}</td>
              <td><InjuryButton player={p} onClick={() => injury.toggle(p)} /></td>
            </tr>
          ))}
        </tbody>
      </table>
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
