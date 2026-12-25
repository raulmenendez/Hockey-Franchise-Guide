/** Shared by the data scripts: Wikipedia's raw pages and the 32 teams. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Team name in Wikipedia → [abbreviation used in the app (src/league.ts), other ways the schedules write it] */
export const TEAMS = {
  'Anaheim Ducks': ['ANA', 'Anaheim'], 'Boston Bruins': ['BOS', 'Boston'], 'Buffalo Sabres': ['BUF', 'Buffalo'],
  'Calgary Flames': ['CGY', 'Calgary'], 'Carolina Hurricanes': ['CAR', 'Carolina'], 'Chicago Blackhawks': ['CHI', 'Chicago'],
  'Colorado Avalanche': ['COL', 'Colorado'], 'Columbus Blue Jackets': ['CBJ', 'Columbus', 'Colombus'], 'Dallas Stars': ['DAL', 'Dallas'],
  'Detroit Red Wings': ['DET', 'Detroit'], 'Edmonton Oilers': ['EDM', 'Edmonton'], 'Florida Panthers': ['FLA', 'Florida'],
  'Los Angeles Kings': ['LAK', 'Los Angeles', 'LA Kings', 'LA'], 'Minnesota Wild': ['MIN', 'Minnesota'],
  'Montreal Canadiens': ['MTL', 'Montreal', 'Montréal'], 'Nashville Predators': ['NSH', 'Nashville'],
  'New Jersey Devils': ['NJD', 'New Jersey'], 'New York Islanders': ['NYI', 'NY Islanders', 'N.Y. Islanders', 'Islanders'],
  'New York Rangers': ['NYR', 'NY Rangers', 'N.Y. Rangers', 'Rangers'], 'Ottawa Senators': ['OTT', 'Ottawa'],
  'Philadelphia Flyers': ['PHI', 'Philadelphia'], 'Pittsburgh Penguins': ['PIT', 'Pittsburgh'], 'San Jose Sharks': ['SJS', 'San Jose'],
  'Seattle Kraken': ['SEA', 'Seattle'], 'St. Louis Blues': ['STL', 'St. Louis'], 'Tampa Bay Lightning': ['TBL', 'Tampa Bay'],
  'Toronto Maple Leafs': ['TOR', 'Toronto'], 'Utah Mammoth': ['UTA', 'Utah'], 'Vancouver Canucks': ['VAN', 'Vancouver'],
  'Vegas Golden Knights': ['VGK', 'Vegas', 'Las Vegas'], 'Washington Capitals': ['WSH', 'Washington'], 'Winnipeg Jets': ['WPG', 'Winnipeg'],
};
const byName = new Map(Object.entries(TEAMS).flatMap(([name, [abbr, ...other]]) => [name, abbr, ...other].map((x) => [x.toLowerCase(), abbr])));
export const abbrOf = (s) => byName.get(String(s ?? '').trim().toLowerCase());

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let last = 0;
/** Raw text of a page. WIKI_CACHE=folder keeps the pages, to try a script again without downloading them. */
export async function page(title) {
  const cache = process.env.WIKI_CACHE;
  const file = cache && join(cache, title.replace(/[^A-Za-z0-9]/g, '_') + '.txt');
  if (file && existsSync(file)) return readFileSync(file, 'utf8');
  for (let i = 0; ; i++) {
    await wait(Math.max(0, last + 1200 - Date.now()));
    last = Date.now();
    const res = await fetch(`https://en.wikipedia.org/w/index.php?${new URLSearchParams({ title, action: 'raw' })}`, { headers: { 'User-Agent': 'franchise-guide-build/1.0' } });
    if (res.ok) {
      const text = await res.text();
      if (file) { mkdirSync(cache, { recursive: true }); writeFileSync(file, text); }
      return text;
    }
    if (res.status === 404 || i >= 5) throw new Error(`${title}: HTTP ${res.status}`);
    await wait(5000 * (i + 1));
  }
}

/** Without notes and comments. */
export const clean = (s) => s.replace(/<!--[\s\S]*?-->/g, '').replace(/<ref[^>]*\/>/g, '').replace(/<ref[\s\S]*?<\/ref>/g, '');
/** Text of a cell: links by the name they show, no templates or tags. */
export const plain = (s) => {
  let x = s.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/\{\{sort ?name\|([^|}]*)\|([^|}]*)[^}]*\}\}/gi, '$1 $2');
  while (/\{\{[^{}]*\}\}/.test(x)) x = x.replace(/\{\{[^{}]*\}\}/g, '');
  return x.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/'{2,}/g, '').replace(/\s+/g, ' ').trim();
};
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** "October 3" or "October 3, 2026" → ISO day; without a year, the one of the season that starts in `start`. */
export function isoDay(text, start) {
  const m = text.match(new RegExp(`(${MONTHS.map((x) => `${x.slice(0, 3)}(?:${x.slice(3)})?`).join('|')})\\.? (\\d{1,2})(?:, (\\d{4}))?`));
  if (!m) return null;
  const month = MONTHS.findIndex((x) => x.startsWith(m[1].slice(0, 3))) + 1;
  return `${m[3] ?? (month >= 7 ? start : start + 1)}-${String(month).padStart(2, '0')}-${m[2].padStart(2, '0')}`;
}
export const norm = (s) =>
  s.replace(/[øØ]/g, 'o').replace(/[æÆ]/g, 'ae').replace(/[đĐ]/g, 'd').replace(/[łŁ]/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\b(jr|sr|ii|iii|iv)\b/g, ' ').replace(/\s+/g, ' ').trim();
export const today = () => new Date().toISOString().slice(0, 10);
/** One item per line, so the changes of an update can be read. */
export const lines = (head, key, list) => `{${JSON.stringify(head).slice(1, -1)},"${key}":[\n${list.map((x) => JSON.stringify(x)).join(',\n')}\n]}\n`;
/** Players of a roster template: its fields, the title of the player's article and where they are in the text. */
export const rosterEntries = (text) =>
  [...text.matchAll(/\{\{Ice hockey team player([\s\S]*?)\}\}/gi)].flatMap((m) => {
    const body = plain(m[1].replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1'));
    const v = Object.fromEntries(body.split('|').map((x) => x.split('=')).filter((x) => x.length > 1).map(([k, ...x]) => [k.trim(), x.join('=').trim()]));
    const name = `${v.first ?? ''} ${v.last}`.trim();
    return v.last ? [{ ...v, name, article: v.dab || name, index: m.index }] : [];
  });
