#!/usr/bin/env node
/**
 * Market rumors of the real season: reads public RSS feeds and writes a small list of headlines,
 * each with the teams and players it talks about and its kind (trade, signing, other).
 * Same system as the basketball app.
 *
 * Only the headline, link, date and source are kept: the article stays on the source's site (the
 * app links to it). Each run merges with the previous list, so headlines that left the feeds stay
 * for RUMOR_DAYS days.
 *
 * Runs every hour in GitHub Actions (.github/workflows/rumors.yml), which publishes the result on
 * the `data-rumors` branch; the app reads it from raw.githubusercontent.com.
 *
 *   node scripts/build-rumors.mjs [--previous <url|file>] [--out <file>] [--sample <rss-file>]
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const RUMOR_DAYS = 14;
const MAX_ITEMS = 250;

/** `pages`: older pages read on the first run, to start with the two weeks. `market`: a general news feed, so only its headlines about trades and contracts are kept. */
const FEEDS = [
  { source: 'Pro Hockey Rumors', url: 'https://www.prohockeyrumors.com/feed', pages: 12 },
  { source: 'ESPN', url: 'https://www.espn.com/espn/rss/nhl/news', market: true },
];

const args = process.argv.slice(2);
const arg = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };

/** Words that name a team (case-sensitive). Cities with two teams are left out. */
const TEAM_WORDS = {
  ANA: ['Ducks', 'Anaheim'], BOS: ['Bruins', 'Boston'], BUF: ['Sabres', 'Buffalo'], CAR: ['Hurricanes', 'Canes', 'Carolina'],
  CBJ: ['Blue Jackets', 'Columbus'], CGY: ['Flames', 'Calgary'], CHI: ['Blackhawks', 'Hawks', 'Chicago'], COL: ['Avalanche', 'Avs', 'Colorado'],
  DAL: ['Stars', 'Dallas'], DET: ['Red Wings', 'Wings', 'Detroit'], EDM: ['Oilers', 'Edmonton'], FLA: ['Panthers', 'Florida'],
  LAK: ['Kings', 'Los Angeles'], MIN: ['Wild', 'Minnesota'], MTL: ['Canadiens', 'Habs', 'Montreal'], NJD: ['Devils', 'New Jersey'],
  NSH: ['Predators', 'Preds', 'Nashville'], NYI: ['Islanders', 'Isles'], NYR: ['Rangers'], OTT: ['Senators', 'Sens', 'Ottawa'],
  PHI: ['Flyers', 'Philadelphia'], PIT: ['Penguins', 'Pens', 'Pittsburgh'], SEA: ['Kraken', 'Seattle'], SJS: ['Sharks', 'San Jose'],
  STL: ['Blues', 'St. Louis'], TBL: ['Lightning', 'Bolts', 'Tampa Bay'], TOR: ['Maple Leafs', 'Leafs', 'Toronto'], UTA: ['Mammoth', 'Utah'],
  VAN: ['Canucks', 'Vancouver'], VGK: ['Golden Knights', 'Vegas'], WPG: ['Jets', 'Winnipeg'], WSH: ['Capitals', 'Caps', 'Washington'],
};
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
const TEAM_RES = Object.entries(TEAM_WORDS).map(([id, words]) => [id, new RegExp(`(?<![A-Za-z])(?:${words.map(escape).join('|')})(?![A-Za-z])`)]);

export const teamsIn = (text) =>
  TEAM_RES.flatMap(([id, re]) => { const m = re.exec(text); return m ? [[m.index, id]] : []; }).sort((a, b) => a[0] - b[0]).map(([, id]) => id);

const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[‘’]/g, "'");
const SUFFIX = /\s+(Jr\.?|Sr\.?|II|III|IV)$/;
const nameKey = (s) => plain(s).replace(SUFFIX, '').toLowerCase().replace(/[^a-z]/g, '');

/** The app's players with the team they are in now: the rosters, plus the real moves made after them. */
export async function loadPlayers() {
  const read = async (f) => JSON.parse(await readFile(resolve(ROOT, 'public/data', f), 'utf8'));
  const rosters = await read('rosters-2026.json');
  const { moves } = await read('moves-2026.json');
  const players = new Map();
  for (const [team, roster] of Object.entries(rosters.teams)) {
    for (const [name] of roster) {
      const k = nameKey(name);
      // Two players with the same name (Sebastian Aho): the headline does not say which team it is about.
      players.set(k, { name, team: players.has(k) && players.get(k).team !== team ? null : team });
    }
  }
  // Players who are not in the rosters are known by their moves
  const move = (name, team) => {
    const p = players.get(nameKey(name));
    if (!p) players.set(nameKey(name), { name, team });
    else if (p.team !== null) p.team = team;
  };
  for (const m of moves) {
    if (m.d <= rosters.activeDate) continue;
    if (m.k === 't') for (const [team, list] of m.legs) for (const [name] of list) move(name, team);
    // Free agents belong to no team ('' and not null: they can sign later)
    else move(m.n, m.k === 's' || m.k === 'w' ? m.to : '');
  }
  return [...players.values()].map((p) => {
    const bare = plain(p.name).replace(SUFFIX, '');
    return { ...p, full: new RegExp(`(?<![A-Za-z])${escape(bare)}(?![a-z])`, 'i'), last: bare.split(/\s+/).pop() };
  });
}

/**
 * Players a headline is about: full names in it, and bare surnames when exactly one player with
 * that surname is named in full in the article's opening.
 */
export function playersIn(title, body, players) {
  const text = plain(title), opening = plain(body);
  const out = new Set(players.filter((p) => p.full.test(text)));
  const words = new Set(text.split(/[^A-Za-z'-]+/).map((w) => w.replace(/'s?$/, '')).filter((w) => /^[A-Z]/.test(w)));
  for (const w of words) {
    const named = players.filter((p) => p.last === w && p.full.test(opening));
    if (named.length === 1) out.add(named[0]);
  }
  const pos = (p) => { const i = text.search(p.full); return i >= 0 ? i : text.indexOf(p.last); };
  return [...out].sort((a, b) => pos(a) - pos(b));
}

const TRADE = /\b(trade[sd]?|trading|deal for|acquir\w*|swap\w*)\b/;
const INJURY = /\b(injur\w*|surgery|sprain\w*|strain\w*|torn|tear|fractur\w*|sidelined|mri|soreness|inflammation|concussion|upper-body|lower-body|rehab\w*|shut down|day-to-day|injured reserve|ltir|on ir|to ir)\b/;
const SIGNING = /\b(sign\w*|re-sign\w*|free agen\w*|waive\w*|claim\w*|releas\w*|buyout|extension|contract|deal|agree\w*|non-tender\w*|qualifying offer|offer sheet|entry-level|elc|arbitration|terminat\w*)\b/;
/** The headline decides; the opening only when the headline does not say. */
export function kindOf(title, body) {
  const h = title.toLowerCase(), b = body.toLowerCase();
  if (TRADE.test(h)) return 'trade';
  if (INJURY.test(h)) return 'injury';
  if (SIGNING.test(h)) return 'signing';
  if (TRADE.test(b)) return 'trade';
  if (SIGNING.test(b)) return 'signing';
  return INJURY.test(b) ? 'injury' : 'other';
}

const NOT_MARKET = /coaching staff|\bcoach\b|coordinator|front office|baseball ops|personnel moves|player development|interim gm|passes away/i;
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (s) =>
  s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
const tag = (xml, name) => {
  const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? decode(m[1]).trim() : '';
};
const stripHtml = (html) => decode(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

export function parseFeed(xml, { source, market }, players) {
  const items = [];
  for (const [it] of xml.matchAll(/<item\b[\s\S]*?<\/item>/gi)) {
    const title = stripHtml(tag(it, 'title'));
    const link = tag(it, 'link');
    const when = new Date(tag(it, 'pubDate') || tag(it, 'dc:date'));
    if (!title || !/^https:\/\//.test(link) || Number.isNaN(when.getTime())) continue;
    // Chats, polls, old history and news about coaches and executives are not about the market
    if (NOT_MARKET.test(title)) continue;
    if (/\bchat\b|this da(?:te|y) in|^poll:|mailbag|the opener|podcast|wiretap/i.test(title)) continue;
    const body = stripHtml(tag(it, 'content:encoded') || tag(it, 'description')).slice(0, 1500);
    const who = playersIn(title, body, players);
    const teams = teamsIn(plain(title));
    for (const p of who) if (p.team && !teams.includes(p.team)) teams.push(p.team);
    if (!teams.length) teams.push(...teamsIn(plain(body.slice(0, 400))).slice(0, 3));
    if (!teams.length && !who.length) continue;
    const kind = kindOf(title, body.slice(0, 300));
    // Only market news, as in the basketball app: injury reports are left out.
    if (kind === 'injury') continue;
    if (market && !TRADE.test(title.toLowerCase()) && !SIGNING.test(title.toLowerCase())) continue;
    items.push({
      id: link.replace(/^https:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/$/, ''),
      title, link, date: when.toISOString(), source, kind,
      teams: teams.slice(0, 5), players: who.slice(0, 8).map((p) => p.name),
    });
  }
  return items;
}

async function readPrevious(from) {
  if (!from) return [];
  try {
    const text = /^https?:/.test(from) ? await (await fetch(from)).text() : await readFile(from, 'utf8');
    const json = JSON.parse(text);
    return Array.isArray(json.items) ? json.items : [];
  } catch {
    return [];
  }
}

async function main() {
  const players = await loadPlayers();
  const previous = await readPrevious(arg('--previous'));
  const fresh = [];
  const sample = arg('--sample');
  if (sample) fresh.push(...parseFeed(await readFile(sample, 'utf8'), FEEDS[0], players));
  else {
    for (const feed of FEEDS) {
      const pages = previous.some((i) => i.source === feed.source) ? 1 : feed.pages ?? 1;
      for (let page = 1; page <= pages; page++) {
        try {
          const res = await fetch(page > 1 ? `${feed.url}?paged=${page}` : feed.url, { headers: { 'User-Agent': 'FranchiseGuideRumors/1.0 (+GitHub Actions)' }, signal: AbortSignal.timeout(30000) });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const xml = await res.text();
          const items = parseFeed(xml, feed, players);
          console.log(`${feed.source}${page > 1 ? ` (page ${page})` : ''}: ${items.length} headlines of ${xml.match(/<item\b/gi)?.length ?? 0}`);
          fresh.push(...items);
        } catch (e) {
          console.warn(`${feed.source}: ${e.message}`);
          break;
        }
      }
    }
  }
  if (!fresh.length) {
    console.error('No feed answered: the published list stays as it is.');
    process.exit(1);
  }

  const cutoff = Date.now() - RUMOR_DAYS * 86400e3;
  const byId = new Map([...previous, ...fresh].map((i) => [i.id, i])); // fresh wins
  const items = [...byId.values()].filter((i) => Date.parse(i.date) >= cutoff).sort((a, b) => b.date.localeCompare(a.date)).slice(0, MAX_ITEMS);
  const sources = FEEDS.map((f) => f.source).filter((s) => items.some((i) => i.source === s));

  const out = resolve(arg('--out') ?? 'rumors.json');
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, JSON.stringify({ updatedAt: new Date().toISOString(), sources, items }) + '\n');
  console.log(`${items.length} headlines (${fresh.length} read now) → ${out}`);
  for (const i of items) console.log(`  ${i.date.slice(0, 16)} ${i.source} [${i.kind}] ${i.teams.join(',')} | ${i.players.join(', ')} | ${i.title}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
