/** Whether a logo fills its box with a background of its own, instead of being cut out (transparent around the crest). */
export function hasOwnBackground(img: HTMLImageElement): boolean {
  const n = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return false;
  ctx.drawImage(img, 0, 0, n, n);
  const { data } = ctx.getImageData(0, 0, n, n);
  const solid = (x: number, y: number) => data[(y * n + x) * 4 + 3] > 200;
  // Imported logos are centred in a square, so look at the box the picture really takes.
  let x0 = n, y0 = n, x1 = -1, y1 = -1;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (solid(x, y)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return x1 > x0 && y1 > y0 && solid(x0, y0) && solid(x1, y0) && solid(x0, y1) && solid(x1, y1);
}
