/**
 * An estimated overall for each player, from his numbers (scripts/build-stats.mjs) and nothing of the game's:
 * forwards, defensemen and goalies are ranked by what they produced over three seasons and how much they
 * played, and each rank gets the overall that a hockey game usually gives it.
 * Defensemen also count by their ice time, plus-minus, blocks and pucks won (scripts/build-defense.mjs).
 * It cannot see the defensive work of a forward, hits or faceoffs.
 */
const WEIGHT = { 2025: 1, 2024: 0.55, 2023: 0.3 };
/** What a point in another league is worth in the NHL, roughly */
const LEAGUE = { AHL: 0.42, KHL: 0.7, SHL: 0.55, Liiga: 0.45, NL: 0.45, NCAA: 0.35, OHL: 0.25, WHL: 0.25, QMJHL: 0.22, USHL: 0.18 };
/** [rank, overall], straight lines between them */
const CURVE = {
  F: [[1, 97], [5, 94], [20, 90], [50, 87], [100, 84], [200, 81], [320, 78], [430, 75], [600, 70], [900, 62]],
  D: [[1, 95], [5, 92], [15, 89], [40, 86], [80, 83], [130, 80], [190, 77], [250, 74], [400, 66], [500, 62]],
  G: [[1, 94], [4, 91], [10, 88], [20, 85], [32, 82], [50, 78], [64, 76], [100, 70], [150, 63]],
};
const groupOf = (pos) => (pos === 'G' ? 'G' : /D$/.test(pos) ? 'D' : 'F');
const sum = (list, f) => list.reduce((n, x) => n + f(x), 0);

/** Points in 82 games expected of somebody with no NHL games, by draft pick: the first ones arrive ready. */
const promise = (draft, age, group) => (group === 'D' ? 0.6 : 1) * (!draft || age > 23 ? 11 : 11 + 32 * Math.exp(-(draft - 1) / 9));

function skater({ draft, seasons }, age, group, defense) {
  const nhl = seasons.filter((s) => s[1] === 'NHL');
  const games = sum(nhl, (s) => s[2] * WEIGHT[s[0]]);
  const points = sum(nhl, (s) => (s[3] * 1.15 + s[4]) * WEIGHT[s[0]]);
  const other = seasons.filter((s) => LEAGUE[s[1]] && s[0] >= 2024);
  const otherGames = sum(other, (s) => s[2]);
  const translated = otherGames >= 15 ? (82 * sum(other, (s) => (s[3] + s[4]) * LEAGUE[s[1]])) / otherGames : 0;
  const base = Math.max(promise(draft, age, group), translated);
  // Few games say little: they weigh as 25 of what was expected
  const rate = (82 * points + 25 * base) / (games + 25);
  // Playing every night says what the coach thinks of him, more so for a defenseman
  const regular = Math.min(1, games / 130);
  const years = age >= 33 ? 1 - 0.025 * (age - 32) : age <= 22 ? 1.06 : 1;
  return group === 'D' ? 0.5 * rate * years + regular * 8 + defending(defense) * years : rate * years + regular * 9;
}

/**
 * Work of a defenseman, in the same units as the points: above all the minutes his coach gives him, which already
 * tell who faces the best rivals. The seasons are [start, games, minutes, relative +/-, blocks, takeaways - giveaways].
 */
function defending(seasons) {
  const games = sum(seasons, (s) => s[1] * WEIGHT[s[0]]);
  // With few games, close to what a seventh defenseman does
  const mean = (i, usual) => (sum(seasons, (s) => s[i] * s[1] * WEIGHT[s[0]]) + usual * 20) / (games + 20);
  return (mean(2, 15) - 15) * 5 + mean(3, -0.02) * 45 + (mean(4, 1.4) - 1.4) * 5 + (mean(5, -0.55) + 0.55) * 8;
}

function goalie({ draft, seasons }, age) {
  const shots = (s) => (s[5] < 1 ? s[4] / (1 - s[5]) : 0) * WEIGHT[s[0]];
  const nhl = seasons.filter((s) => s[1] === 'NHL');
  const seen = sum(nhl, shots);
  // Unknown goalies start a bit under the league's average
  const sv = (sum(nhl, (s) => s[5] * shots(s)) + 0.892 * 1000) / (seen + 1000);
  const games = sum(nhl, (s) => s[2] * WEIGHT[s[0]]);
  const ahl = seasons.filter((s) => s[1] === 'AHL');
  const farm = ahl.length ? Math.max(-1, Math.min(4, (sum(ahl, (s) => s[5] * s[2]) / sum(ahl, (s) => s[2]) - 0.9) * 200)) : 0;
  return (sv - 0.892) * 1000 + Math.min(1, games / 95) * 14 + (nhl.length ? 0 : farm) + (draft && draft <= 40 && age <= 24 ? 2 : 0) - Math.max(0, age - 36) * 0.8;
}

function onCurve(curve, rank) {
  const i = curve.findIndex(([r]) => r >= rank);
  if (i < 0) return curve.at(-1)[1];
  if (!i) return curve[0][1];
  const [[r0, o0], [r1, o1]] = [curve[i - 1], curve[i]];
  return Math.round(o0 + ((o1 - o0) * (rank - r0)) / (r1 - r0));
}

/** `list`: [{ key, pos, age, stats, defense }] → Map key → overall. Players without a single number stay out. */
export function estimates(list) {
  const out = new Map();
  for (const group of ['F', 'D', 'G']) {
    const ranked = list
      .filter((p) => groupOf(p.pos) === group && p.stats && (p.stats.seasons.length || p.stats.draft))
      .map((p) => ({ key: p.key, score: (group === 'G' ? goalie : skater)(p.stats, p.age ?? 26, group, p.defense ?? []) }))
      .sort((a, b) => b.score - a.score || (a.key < b.key ? -1 : 1));
    ranked.forEach((p, i) => out.set(p.key, onCurve(CURVE[group], i + 1)));
  }
  return out;
}
