/**
 * The numbers of NHL 27, told apart by their shape: the narrow ones (records, standings) and the wide ones
 * (scores of Box Scores). The general reader mixes them up; here each figure is compared with the ten of the game.
 */
import { cutLine, type LineBox } from './ocr';
import SHAPES from './data/game-digits.json';

export type Lettering = keyof typeof SHAPES;
const GX = 10, GY = 16;
/** A figure, or a dash, and where it is (centre, in pixels of the prepared image). `margin`: how clearly it is that one and not `next`. */
export interface Figure { text: string; x: number; margin: number; next?: string }
interface Part { x0: number; x1: number; y0: number; y1: number; dash?: true }

/** The shape of a piece as a small drawing (0–1), and its width over its height last. */
export function shapeOf(ink: Uint8Array, w: number, p: Part): number[] {
  const out: number[] = [];
  const pw = p.x1 - p.x0 + 1, ph = p.y1 - p.y0 + 1;
  for (let gy = 0; gy < GY; gy++) for (let gx = 0; gx < GX; gx++) {
    let sum = 0, n = 0;
    for (let y = p.y0 + Math.floor((gy * ph) / GY); y < Math.max(p.y0 + Math.floor((gy * ph) / GY) + 1, p.y0 + Math.floor(((gy + 1) * ph) / GY)); y++) {
      for (let x = p.x0 + Math.floor((gx * pw) / GX); x < Math.max(p.x0 + Math.floor((gx * pw) / GX) + 1, p.x0 + Math.floor(((gx + 1) * pw) / GX)); x++) { sum += ink[y * w + x]; n++; }
    }
    out.push(sum / n / 255);
  }
  return [...out, pw / ph];
}

function closest(shape: number[], lettering: Lettering): { text: string; far: number; margin: number; next: string } {
  const ranked = SHAPES[lettering].map((s, n) => {
    let far = Math.abs(shape[GX * GY] - s[GX * GY]) * 0.6;
    for (let i = 0; i < GX * GY; i++) far += Math.abs(shape[i] - s[i]) / (GX * GY);
    return { text: String(n), far };
  }).sort((a, b) => a.far - b.far);
  return { ...ranked[0], margin: ranked[1].far - ranked[0].far, next: ranked[1].text };
}

/**
 * The figures of a line, column by column: a dash only has ink at mid height, and touches the figures
 * beside it when the photo is blurred, so it is what sets them apart.
 */
export function figuresOf(ink: Uint8Array, w: number, h: number, lettering: Lettering = 'narrow'): Part[] {
  // The band of the text: the rows with ink around the middle one.
  const rowInk = Array.from({ length: h }, (_, y) => { let n = 0; for (let x = 0; x < w; x++) if (ink[y * w + x] >= 128) n++; return n; });
  const busiest = Math.max(...rowInk);
  if (busiest < h * 0.08) return [];
  let top = Math.round(h / 2), bottom = top;
  while (top > 0 && rowInk[top - 1] > 1) top--;
  while (bottom < h - 1 && rowInk[bottom + 1] > 1) bottom++;
  const T = bottom - top + 1;
  if (T < h * 0.3) return [];
  const has = (x: number, from: number, to: number) => { for (let y = top + Math.round(T * from); y < top + T * to; y++) if (ink[y * w + x] >= 128) return true; return false; };
  // The dash of the wide ones sits lower.
  const low = lettering === 'wide' ? 0.86 : 0.72;
  const kind = Array.from({ length: w }, (_, x) => (has(x, 0, 0.34) || has(x, low, 1) ? 'figure' : has(x, 0.34, low) ? 'dash' : ''));
  const runs: { kind: string; x0: number; x1: number }[] = [];
  kind.forEach((k, x) => { const last = runs[runs.length - 1]; if (last?.kind === k) last.x1 = x; else runs.push({ kind: k, x0: x, x1: x }); });
  // The wide ones and their dash never touch: what is joined is one figure.
  if (lettering === 'wide') for (let i = 1; i < runs.length; i++) if (runs[i].kind && runs[i - 1].kind) {
    runs.splice(i - 1, 2, { kind: runs[i].kind === runs[i - 1].kind ? runs[i].kind : 'figure', x0: runs[i - 1].x0, x1: runs[i].x1 });
    i--;
  }
  const out: Part[] = [];
  const add = (x0: number, x1: number) => {
    let y0 = top, y1 = bottom;
    const inked = (y: number) => { for (let x = x0; x <= x1; x++) if (ink[y * w + x] >= 128) return true; return false; };
    while (y0 < y1 && !inked(y0)) y0++;
    while (y1 > y0 && !inked(y1)) y1--;
    if (y1 - y0 + 1 < T * 0.7) return;
    const part = { x0, x1, y0, y1 };
    // The wide ones stand well apart.
    if (lettering === 'wide') { out.push(part); return; }
    const far = (p: Part) => closest(shapeOf(ink, w, p), lettering).far;
    const wide = (x1 - x0 + 1) / T;
    // Two that touch: wherever they part, each half must look like a figure, more than the whole does.
    let best: { cut: number; far: number } = { cut: -1, far: wide > 0.85 ? Infinity : far(part) };
    if (wide > 0.5) for (let cut = Math.round(x0 + T * 0.18); cut <= x1 - T * 0.18; cut++) {
      const both = (far({ ...part, x1: cut - 1 }) + far({ ...part, x0: cut + 1 })) / 2 + 0.02;
      if (both < best.far) best = { cut, far: both };
    }
    if (best.cut < 0) { out.push(part); return; }
    add(x0, best.cut - 1);
    add(best.cut + 1, x1);
  };
  runs.forEach((r, i) => {
    if (r.kind === 'figure') add(r.x0, r.x1);
    else if (r.kind === 'dash' && r.x1 - r.x0 + 1 >= T * 0.07 && runs.slice(0, i).some((x) => x.kind === 'figure') && runs.slice(i + 1).some((x) => x.kind === 'figure')) out.push({ x0: r.x0, x1: r.x1, y0: top, y1: bottom, dash: true });
  });
  return out;
}

/** The figures of each line. A shape that is like none of the ten is «?». */
export function readFigures(img: HTMLImageElement, boxes: LineBox[], lettering: Lettering = 'narrow'): Figure[][] {
  return boxes.map((b) => {
    const cut = cutLine(img, b, 80);
    if (!cut) return [];
    return figuresOf(cut.ink, cut.w, cut.h, lettering).map((p) => {
      const x = ((p.x0 + p.x1) / 2 - cut.w / 2) / cut.k + b.x;
      if (p.dash) return { text: '-', x, margin: 1 };
      const c = closest(shapeOf(cut.ink, cut.w, p), lettering);
      return c.far > 0.3 ? { text: '?', x, margin: 0 } : { text: c.text, x, margin: c.margin, next: c.next };
    });
  });
}
