// Copies the OCR engine and English language data into public/ocr so the app
// works offline and never depends on a CDN.
import { cpSync, mkdirSync, readdirSync } from 'node:fs';
// A folder per engine version: devices keep these files, and an old worker with a new engine would fail.
const out = 'public/ocr/v7';
mkdirSync(out, { recursive: true });
cpSync('node_modules/tesseract.js/dist/worker.min.js', `${out}/worker.min.js`);
for (const f of readdirSync('node_modules/tesseract.js-core')) {
  if (/lstm\.wasm\.js$/.test(f)) cpSync(`node_modules/tesseract.js-core/${f}`, `${out}/${f}`);
}
cpSync('node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', `${out}/eng.traineddata.gz`);
console.log('OCR files copied to', out);
