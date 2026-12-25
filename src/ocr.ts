import { PSM, createWorker, type Worker } from 'tesseract.js';

let workerPromise: Promise<Worker> | null = null;
let progressCb: ((p: number) => void) | null = null;

/** One shared OCR worker. All files are served from /ocr, so it works offline and costs nothing. */
function getWorker(): Promise<Worker> {
  if (!workerPromise) {
    const base = new URL('./ocr/', document.baseURI).href;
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

/**
 * Prepares a photo of a TV/monitor for OCR: crop, rotate, scale, grayscale, invert light-on-dark
 * screens (the game UI is mostly white text on dark panels) and stretch contrast.
 */
export function preprocess(img: HTMLImageElement, o: PrepOptions): HTMLCanvasElement {
  const sx = (img.naturalWidth * o.cropLeft) / 100;
  const sy = (img.naturalHeight * o.cropTop) / 100;
  const sw = img.naturalWidth * (1 - (o.cropLeft + o.cropRight) / 100);
  const sh = img.naturalHeight * (1 - (o.cropTop + o.cropBottom) / 100);
  // Tesseract likes text ~30px tall; scaling photos to ~2000px wide is a good middle ground.
  const scale = Math.min(3, 2000 / Math.max(sw, sh));
  const rotated = o.rotate === 90 || o.rotate === 270;
  const c = document.createElement('canvas');
  c.width = Math.round((rotated ? sh : sw) * scale);
  c.height = Math.round((rotated ? sw : sh) * scale);
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate((o.rotate * Math.PI) / 180);
  ctx.drawImage(img, sx, sy, sw, sh, (-sw * scale) / 2, (-sh * scale) / 2, sw * scale, sh * scale);
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  const data = ctx.getImageData(0, 0, c.width, c.height);
  const px = data.data;
  const gray = new Uint8ClampedArray(c.width * c.height);
  let sum = 0;
  for (let i = 0, j = 0; i < px.length; i += 4, j++) {
    // max channel keeps coloured text (team colours, red/green numbers) readable
    const g = Math.max(px[i], px[i + 1], px[i + 2]) * 0.6 + (0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]) * 0.4;
    gray[j] = g;
    sum += g;
  }
  // Light text on dark panels (the game UI) → invert so text ends up dark on light.
  if (sum / gray.length < 128) for (let j = 0; j < gray.length; j++) gray[j] = 255 - gray[j];
  // Adaptive threshold: compare each pixel with the mean of its neighbourhood, so striped rows,
  // gradients and glare from the TV don't hide text the way a single global threshold would.
  const W = c.width, H = c.height;
  const integral = new Float64Array((W + 1) * (H + 1));
  for (let y = 0; y < H; y++) {
    let row = 0;
    for (let x = 0; x < W; x++) {
      row += gray[y * W + x];
      integral[(y + 1) * (W + 1) + x + 1] = integral[y * (W + 1) + x + 1] + row;
    }
  }
  const r = Math.max(8, Math.round(Math.max(W, H) / 60));
  for (let y = 0; y < H; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(H, y + r + 1);
    for (let x = 0; x < W; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(W, x + r + 1);
      const area = (x1 - x0) * (y1 - y0);
      const total = integral[y1 * (W + 1) + x1] - integral[y0 * (W + 1) + x1] - integral[y1 * (W + 1) + x0] + integral[y0 * (W + 1) + x0];
      const v = gray[y * W + x] < (total / area) * 0.85 ? 0 : 255;
      const i = (y * W + x) * 4;
      px[i] = px[i + 1] = px[i + 2] = v;
    }
  }
  ctx.putImageData(data, 0, 0);
  return c;
}
