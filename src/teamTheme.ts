/** Colours of the agenda and Game Day from your team, legible on any team: like the basketball app. */
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (c: number[]) => `#${c.map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join('')}`;
const lum = (h: string) => {
  const [r, g, b] = rgb(h).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const mix = (a: string, b: string, t: number) => { const [p, q] = [rgb(a), rgb(b)]; return hex(p.map((v, i) => v + (q[i] - v) * t)); };

const CREAM = '#faf6ee';
const WHITE = '#ffffff';

export function teamTheme(color: string, color2: string) {
  // Background of the dark bands (save card, game header): dark enough for white text.
  let bg = color;
  for (let i = 0; i < 8 && contrast(bg, WHITE) < 4.5; i++) bg = mix(bg, '#000000', 0.15);
  // Accent on those bands (date arrow, milestones, labels): the second colour when it stands out.
  // It sits on a dark band, so it must be lighter than the band (a black second colour won't do).
  const fits = (c: string) => lum(c) > lum(bg) && contrast(c, bg) >= 2.6;
  let accent = fits(color2) ? color2 : fits(color) ? color : lum(color2) > lum(bg) ? color2 : mix(color, WHITE, 0.45);
  for (let i = 0; i < 6 && contrast(accent, bg) < 2.6; i++) accent = mix(accent, WHITE, 0.25);
  // Accent as text on the cream page: darken it until it reads.
  let ink = contrast(color2, CREAM) >= 3 ? color2 : bg;
  for (let i = 0; i < 6 && contrast(ink, CREAM) < 4; i++) ink = mix(ink, '#000000', 0.2);
  // Text on an accent-coloured button.
  const onAccent = contrast(accent, WHITE) >= 3 ? WHITE : '#0b1628';
  // Buttons on the cream cards: a white accent (Toronto, Detroit...) would not be seen there.
  const cta = contrast(accent, CREAM) >= 1.4 ? accent : bg;
  // Slanted block behind the logo of the header: the second colour or, when it would melt into the band, white.
  const slab = contrast(color2, bg) >= 1.6 ? color2 : WHITE;
  const onSlab = contrast(slab, WHITE) >= 2.6 ? WHITE : bg;
  return { '--team-slab': slab, '--team-on-slab': onSlab, '--team-cta': cta, '--team-on-cta': cta === accent ? onAccent : WHITE, '--team-bg': bg, '--team-accent': accent, '--team-ink': ink, '--team-on-accent': onAccent } as Record<string, string>;
}
