import { byDivision, type LeagueTeam } from '../league';
import { t } from '../i18n';

interface Props {
  teams: LeagueTeam[];
  /** Team name, '' for none */
  value: string;
  onChange: (name: string) => void;
  placeholder?: string;
  extra?: { value: string; label: string }[];
}

/** Team picker grouped by league and division. Works with team names, which is what players store. */
export default function TeamSelect({ teams, value, onChange, placeholder, extra = [] }: Props) {
  const known = extra.some((e) => e.value === value) || teams.some((tm) => tm.name === value) || !value;
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {extra.map((e) => <option key={e.value} value={e.value}>{e.label}</option>)}
      {!known && <option value={value}>{value}</option>}
      {byDivision(teams).map((l) => l.divisions.map((d) => d.teams.length > 0 && (
        <optgroup key={l.league + d.division} label={`${t(l.league)} · ${t(d.division)}`}>
          {d.teams.map((tm) => <option key={tm.id} value={tm.name}>{tm.name}</option>)}
        </optgroup>
      )))}
    </select>
  );
}
