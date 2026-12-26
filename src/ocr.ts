import { PSM, createWorker, type Worker } from 'tesseract.js';

let workerPromise: Promise<Worker> | null = null;
let progressCb: ((p: number) => void) | null = null;

/** One shared OCR worker. All files are served from /ocr (scripts/copy-ocr.mjs), so it works offline and costs nothing. */
function getWorker(): Promise<Worker> {
  if (!workerPromise) {
    const base = new URL('./ocr/v7/', document.baseURI).href;
    workerPromise = createWorker('eng', 1, {
      workerPath: base + 'worker.min.js',
      corePath: base,
      langPath: base,
      gzip: true,
      logger: (m) => { if (m.status === 'recognizing text' && progressCb) progressCb(m.progress); },
    }).then(async (w) => {
      // Treat the screen as one block of text in rows; keep spaces so columns stay apart.
      await w.setParameters({ preserve_interword_spaces: '1' });
      return w;
    });
  }
  return workerPromise;
}

/** A word read in the photo, with its box (in pixels of the prepared image). */
export interface OcrWord { text: string; x0: number; y0: number; x1: number; y1: number }
export interface OcrResult { text: string; confidence: number; words: OcrWord[] }

/** `sparse`: loose texts here and there, as in the lines of a team, instead of a table in rows. */
export async function recognize(image: HTMLCanvasElement, onProgress?: (p: number) => void, sparse = false): Promise<OcrResult> {
  const w = await getWorker();
  await w.setParameters({ tessedit_pageseg_mode: sparse ? PSM.SPARSE_TEXT : PSM.SINGLE_BLOCK });
  progressCb = onProgress ?? null;
  const { data } = await w.recognize(image, {}, { text: true, blocks: true });
  progressCb = null;
  const words: OcrWord[] = [];
  for (const b of data.blocks ?? []) for (const p of b.paragraphs) for (const l of p.lines) for (const wd of l.words) words.push({ text: wd.text, ...wd.bbox });
  return { text: data.text, confidence: data.confidence, words };
}

export interface PrepOptions { rotate: 0 | 90 | 180 | 270; cropTop: number; cropBottom: number; cropLeft: number; cropRight: number }
export const DEFAULT_PREP: PrepOptions = { rotate: 0, cropTop: 0, cropBottom: 0, cropLeft: 0, cropRight: 0 };

export function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

/** Scale preprocess() uses for a photo (no crop), to map word boxes back to the photo. */
export const prepScale = (img: HTMLImageElement) => scaleFor(img.naturalWidth);
const scaleFor = (width: number) => Math.min(2400 / width, 2);

/** The photo on a canvas at the size it is read, with the crop and the turn you choose when reading a roster by hand. */
function draw(img: HTMLImageElement, o: PrepOptions) {
  const sx = (img.naturalWidth * o.cropLeft) / 100;
  const sy = (img.naturalHeight * o.cropTop) / 100;
  const sw = img.naturalWidth * (1 - (o.cropLeft + o.cropRight) / 100);
  const sh = img.naturalHeight * (1 - (o.cropTop + o.cropBottom) / 100);
  const rotated = o.rotate === 90 || o.rotate === 270;
  const scale = scaleFor(rotated ? sh : sw);
  const c = document.createElement('canvas');
  c.width = Math.round((rotated ? sh : sw) * scale);
  c.height = Math.round((rotated ? sw : sh) * scale);
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate((o.rotate * Math.PI) / 180);
  ctx.drawImage(img, sx, sy, sw, sh, (-sw * scale) / 2, (-sh * scale) / 2, sw * scale, sh * scale);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return { c, ctx, data: ctx.getImageData(0, 0, c.width, c.height) };
}

/**
 * Prepares a photo of the TV for the OCR exactly as the basketball app does (photoOcr.ts there):
 * up to 2400 px wide, in grey, inverted (the game shows light text on dark) and with the contrast
 * stretched. With `threshold` (0–1, share of the brightest grey), only the brightest pixels become
 * black text on white: it keeps the white letters of a busy screen (photos, logos behind) and
 * drops the rest.
 */
export function preprocess(img: HTMLImageElement, o: PrepOptions, threshold?: number): HTMLCanvasElement {
  const { c, ctx, data } = draw(img, o);
  const px = data.data;
  const hist = new Uint32Array(256);
  for (let i = 0; i < px.length; i += 4) {
    const g = 255 - Math.round(0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]);
    px[i] = g;
    hist[g]++;
  }
  // Stretch between the 1st and 99th percentile.
  const total = c.width * c.height;
  let lo = 0;
  let hi = 255;
  for (let acc = 0; lo < 255 && (acc += hist[lo]) < total * 0.01; lo++);
  for (let acc = 0; hi > 0 && (acc += hist[hi]) < total * 0.01; hi--);
  const span = Math.max(1, hi - lo);
  // Inverted grey: 0 is the brightest pixel of the photo.
  const cut = threshold === undefined ? -1 : Math.round(lo + threshold * span);
  for (let i = 0; i < px.length; i += 4) {
    const g = cut >= 0 ? (px[i] <= cut ? 0 : 255) : Math.max(0, Math.min(255, Math.round(((px[i] - lo) * 255) / span)));
    px[i] = px[i + 1] = px[i + 2] = g;
  }
  ctx.putImageData(data, 0, 0);
  return c;
}

/**
 * A second opinion for the photos the basketball reading finds hard (taken at an angle, blurred or
 * with glare): each pixel is compared with the mean around it, so light and dark rows and a lamp on
 * the screen do not matter. On a light background ink is what is darker, on a dark one what is lighter.
 */
export function preprocessLocal(img: HTMLImageElement, o: PrepOptions = DEFAULT_PREP): HTMLCanvasElement {
  const { c, ctx, data } = draw(img, o);
  const W = c.width, H = c.height;
  const px = data.data;
  const gray = new Uint8ClampedArray(W * H);
  // Mostly how bright it looks (white on an orange card), with a bit of the brightest channel for coloured text.
  for (let i = 0, j = 0; i < px.length; i += 4, j++) gray[j] = Math.max(px[i], px[i + 1], px[i + 2]) * 0.2 + (0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]) * 0.8;
  const integral = new Float64Array((W + 1) * (H + 1));
  for (let y = 0; y < H; y++) {
    let row = 0;
    for (let x = 0; x < W; x++) {
      row += gray[y * W + x];
      integral[(y + 1) * (W + 1) + x + 1] = integral[y * (W + 1) + x + 1] + row;
    }
  }
  /** Mean of the square of side 2r+1 around a pixel. */
  const mean = (x: number, y: number, r: number) => {
    const x0 = Math.max(0, x - r), x1 = Math.min(W, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(H, y + r + 1);
    return (integral[y1 * (W + 1) + x1] - integral[y0 * (W + 1) + x1] - integral[y1 * (W + 1) + x0] + integral[y0 * (W + 1) + x0]) / ((x1 - x0) * (y1 - y0));
  };
  const r = Math.max(8, Math.round(Math.max(W, H) / 80));
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const around = mean(x, y, r);
      // The pixel with its neighbours: the grain of a dark photo is not ink.
      const g = mean(x, y, 1);
      const ink = around >= 128 ? g < around - 22 : g > around + 22;
      const i = (y * W + x) * 4;
      px[i] = px[i + 1] = px[i + 2] = ink ? 0 : 255;
    }
  }
  ctx.putImageData(data, 0, 0);
  return c;
}

/**
 * The two readings of a table (standings, calendar, roster): the basketball app's, and the second
 * opinion of preprocessLocal(). Boxes are in the same pixels in both.
 */
export async function recognizeTable(img: HTMLImageElement, o: PrepOptions = DEFAULT_PREP, onProgress?: (p: number) => void): Promise<[OcrResult, OcrResult]> {
  const main = await recognize(preprocess(img, o), (p) => onProgress?.(p / 2));
  return [main, await recognize(preprocessLocal(img, o), (p) => onProgress?.(0.5 + p / 2))];
}

/**
 * One character in each place of a photo (in pixels of the prepared image), black on white and on its own:
 * a number alone in a box is easily missed when the whole screen is read. Null when it is not clear.
 */
export async function readCharacters(img: HTMLImageElement, places: { x: number; y: number; h: number }[], characters: string): Promise<(string | null)[]> {
  const { c } = draw(img, DEFAULT_PREP);
  const w = await getWorker();
  await w.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_CHAR, tessedit_char_whitelist: characters });
  const out: (string | null)[] = [];
  for (const p of places) {
    const side = Math.round(p.h * 1.5);
    const box = document.createElement('canvas');
    box.width = box.height = 128;
    const ctx = box.getContext('2d', { willReadFrequently: true })!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, 128, 128);
    ctx.drawImage(c, p.x - side / 2, p.y - side / 2, side, side, 16, 16, 96, 96);
    const data = ctx.getImageData(16, 16, 96, 96);
    const grey = Array.from({ length: 96 * 96 }, (_, i) => 0.299 * data.data[i * 4] + 0.587 * data.data[i * 4 + 1] + 0.114 * data.data[i * 4 + 2]);
    const [lo, hi] = [Math.min(...grey), Math.max(...grey)];
    const light = grey.map((g) => g > (lo + hi) / 2);
    // The ink is what there is less of.
    const ink = light.filter(Boolean).length <= grey.length / 2;
    light.forEach((l, i) => { data.data[i * 4] = data.data[i * 4 + 1] = data.data[i * 4 + 2] = l === ink ? 0 : 255; });
    ctx.putImageData(data, 16, 16);
    const { data: read } = await w.recognize(box);
    const text = read.text.trim();
    out.push(hi - lo > 60 && text.length === 1 && read.confidence >= 70 ? text : null);
  }
  await w.setParameters({ tessedit_char_whitelist: '' });
  return out;
}

/** Wipes what comes into a cut line from outside (the foot of a logo, a rule): the light shapes that touch its edge. */
function cleanEdges(grey: Uint8Array, w: number, h: number, light: number, dark: number) {
  const seen = new Uint8Array(w * h);
  const todo: number[] = [];
  const add = (i: number) => { if (!seen[i] && grey[i] > light) { seen[i] = 1; todo.push(i); } };
  for (let x = 0; x < w; x++) { add(x); add((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { add(y * w); add(y * w + w - 1); }
  while (todo.length) {
    const i = todo.pop()!, x = i % w;
    if (x) add(i - 1);
    if (x < w - 1) add(i + 1);
    if (i >= w) add(i - w);
    if (i < w * (h - 1)) add(i + w);
  }
  // With its blurred rim.
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (seen[y * w + x]) {
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const X = x + dx, Y = y + dy;
      if (X >= 0 && Y >= 0 && X < w && Y < h) grey[Y * w + X] = Math.min(grey[Y * w + X], dark);
    }
  }
}

/** A piece of a photo with one line of text: its centre, size and slope, in pixels of the prepared image. `narrow`: letters so narrow that they read better widened. `dark`: dark text on a light label. `coloured`: the text may be red, which in grey is as dark as the blue behind it. */
export interface LineBox { x: number; y: number; w: number; h: number; slope?: number; narrow?: boolean; dark?: boolean; coloured?: boolean }

const EDGE = 12;
/** A line of light text cut out of the photo at its full size, `H` pixels high: how much ink (0–255) each pixel has. Null when nothing is written. */
export function cutLine(img: HTMLImageElement, b: LineBox, H: number): { ink: Uint8Array; w: number; h: number; k: number } | null {
  const toPhoto = 1 / prepScale(img);
  const k = H / b.h;
  const c = document.createElement('canvas');
  c.width = Math.round(b.w * k) + 2 * EDGE;
  c.height = H + 2 * EDGE;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate(-Math.atan(b.slope ?? 0));
  ctx.scale(k / toPhoto, k / toPhoto);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, -b.x * toPhoto, -b.y * toPhoto);
  const px = ctx.getImageData(0, 0, c.width, c.height).data;
  const grey = new Uint8Array(c.width * c.height);
  const hist = new Uint32Array(256);
  for (let j = 0; j < grey.length; j++) {
    grey[j] = b.coloured ? Math.max(px[j * 4], px[j * 4 + 1], px[j * 4 + 2]) : Math.round(0.299 * px[j * 4] + 0.587 * px[j * 4 + 1] + 0.114 * px[j * 4 + 2]);
    if (b.dark) grey[j] = 255 - grey[j];
    hist[grey[j]]++;
  }
  const at = (share: number) => { let v = 0; for (let acc = 0; v < 255 && (acc += hist[v]) < grey.length * share; v++); return v; };
  const lo = at(0.2), hi = at(0.985);
  if (hi - lo < 35) return null;
  cleanEdges(grey, c.width, c.height, (lo + hi) / 2, lo);
  return { ink: grey.map((g) => Math.max(0, Math.min(255, ((g - lo) * 255) / (hi - lo)))), w: c.width, h: c.height, k };
}

function widened(c: HTMLCanvasElement): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = Math.round(c.width * 1.6) + 2 * EDGE;
  out.height = c.height + 2 * EDGE;
  const ctx = out.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(c, EDGE, EDGE, out.width - 2 * EDGE, c.height);
  return out;
}

/**
 * Small lines of text, each read on its own. Several readings of each, in grey and in black and white at
 * two sizes: they do not fail in the same letters. Lines with nothing written come back empty.
 */
export async function readLines(img: HTMLImageElement, boxes: LineBox[], characters: string): Promise<OcrResult[][]> {
  const w = await getWorker();
  await w.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE, tessedit_char_whitelist: characters });
  const out: OcrResult[][] = [];
  try {
    for (const b of boxes) {
      const reads: OcrResult[] = [];
      for (const H of b.narrow ? [130, 90, 60, 40] : [130, 100]) {
        const cut = cutLine(img, b, H);
        if (!cut) break;
        const c = document.createElement('canvas');
        c.width = cut.w;
        c.height = cut.h;
        const ctx = c.getContext('2d')!;
        const data = ctx.createImageData(cut.w, cut.h);
        for (const value of [(v: number) => 255 - v, (v: number) => (v > 127 ? 0 : 255)]) {
          cut.ink.forEach((v, j) => { data.data[j * 4] = data.data[j * 4 + 1] = data.data[j * 4 + 2] = value(v); data.data[j * 4 + 3] = 255; });
          ctx.putImageData(data, 0, 0);
          const { data: d } = await w.recognize(b.narrow ? widened(c) : c);
          reads.push({ text: d.text.trim(), confidence: d.confidence, words: [] });
        }
      }
      out.push(reads);
    }
  } finally {
    await w.setParameters({ tessedit_char_whitelist: '' });
  }
  return out;
}

/** Shares of the brightest grey kept as text in each reading of names, as in the basketball app. */
const THRESHOLDS = [0.28, 0.16, 0.22];

/**
 * The basketball app's reading of a screen with names all over it (not a table): three readings of
 * loose words, each with its own threshold, because each one reads some words better. The second
 * opinion of preprocessLocal() goes last.
 */
export async function recognizeNames(img: HTMLImageElement, onProgress?: (p: number) => void): Promise<OcrWord[][]> {
  const images = [...THRESHOLDS.map((th) => () => preprocess(img, DEFAULT_PREP, th)), () => preprocessLocal(img)];
  const passes: OcrWord[][] = [];
  for (const [i, image] of images.entries()) passes.push((await recognize(image(), (p) => onProgress?.((i + p) / images.length), true)).words);
  return passes;
}
