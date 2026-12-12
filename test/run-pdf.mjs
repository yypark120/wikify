// Run the PDF pipeline (pdf-parse.mjs -> WikifyCore) over test/pdfs/*.pdf.
//   node test/run-pdf.mjs [name ...] [--html]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { pdfToInput } from '../extension/pdf-parse.mjs';
import { createCanvas } from '@napi-rs/canvas';
import { createWorker } from 'tesseract.js';

const require = createRequire(import.meta.url);
const { JSDOM, VirtualConsole } = require('jsdom');
const here = path.dirname(fileURLToPath(import.meta.url));
const EXT = path.join(here, '..', 'extension');
const SRC = ['core.js', 'wiki-css.js'].map((f) => fs.readFileSync(path.join(EXT, f), 'utf8'));
const args = process.argv.slice(2);
const wantHtml = args.includes('--html');
const names = args.filter((a) => !a.startsWith('--'));
const dir = path.join(here, 'pdfs');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.pdf') && (!names.length || names.some((n) => f.startsWith(n))));
const squash = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const cut = (s, n = 110) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

for (const f of files) {
  const t0 = Date.now();
  let input;
  try {
    let worker = null;
    const ocr = async (canvas) => {
      if (!worker) worker = await createWorker('eng', 1, { langPath: path.resolve('node_modules/@tesseract.js-data/eng/4.0.0_best_int'), cacheMethod: 'none' });
      const { data } = await worker.recognize(canvas.toBuffer('image/png'), {}, { blocks: true });
      const out = [];
      for (const blk of data.blocks || []) for (const par of blk.paragraphs || []) for (const ln of par.lines || []) {
        const text = String(ln.text || '').replace(/\s+/g, ' ').trim();
        if (text && ln.bbox) out.push({ text, x0: ln.bbox.x0, y0: ln.bbox.y0, x1: ln.bbox.x1, y1: ln.bbox.y1, words: (ln.words || []).filter((w) => w.bbox).map((w) => ({ text: w.text, x0: w.bbox.x0, y0: w.bbox.y0, x1: w.bbox.x1, y1: w.bbox.y1 })) });
      }
      return out;
    };
    try {
      input = await pdfToInput(pdfjs, new Uint8Array(fs.readFileSync(path.join(dir, f))), { fileName: f, makeCanvas: (w, h) => createCanvas(w, h), standardFontDataUrl: path.resolve('node_modules/pdfjs-dist/standard_fonts') + '/', ocr });
    } finally { if (worker) await worker.terminate(); }
  } catch (e) { console.log(`✗ ${f}: ${e.message}`); continue; }
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only', virtualConsole: new VirtualConsole() });
  const w = dom.window;
  w.matchMedia = () => ({ matches: false });
  SRC.forEach((s) => w.eval(s));
  const root = w.WikifyCore.build(input, { doc: w.document, theme: 'light' });
  const content = root.querySelector('.content');
  const blocks = [...content.children].filter((b) => !b.matches('.infobox'));
  console.log(`\n=== ${f}  (${Date.now() - t0}ms)`);
  console.log('title :', squash(root.querySelector('.title').textContent));
  console.log('info  :', [...root.querySelectorAll('.infobox tr')].map((r) => `${squash(r.children[0].textContent)}=${cut(squash(r.children[1].textContent), 70)}`).join(' | '));
  console.log('cats  :', input.categories.join(', '));
  console.log('words :', (squash(content.textContent).match(/\S+/g) || []).length, ' blocks:', blocks.length);
  console.log('heads :', [...content.querySelectorAll('h2,h3,h4')].map((h) => h.tagName.toLowerCase().slice(1) + ':' + cut(squash(h.textContent), 40)).join(' / '));
  console.log('first :');
  blocks.slice(0, 5).forEach((b) => console.log('   ' + b.tagName.toLowerCase() + ': ' + cut(squash(b.textContent), 160)));
  const figs = content.querySelectorAll('.thumb'), eqs = content.querySelectorAll('.wk-eq');
  console.log('figs  :', figs.length, ' uncaptioned:', [...figs].filter((t) => !squash((t.querySelector('.thumbcaption') || {}).textContent)).length, ' equations:', eqs.length, '(MathML', [...eqs].filter((e) => e.querySelector('math')).length + ', numbered', [...eqs].filter((e) => e.querySelector('.wk-eqno')).length + ')');
  const shorts = blocks.filter((b) => b.tagName === 'P' && squash(b.textContent).length < 60);
  console.log(`short paragraphs (${shorts.length}):`, shorts.slice(0, 12).map((b) => JSON.stringify(cut(squash(b.textContent), 40))).join(' '));
  if (wantHtml) {
    fs.mkdirSync(path.join(here, 'out'), { recursive: true });
    const css = w.__WIKIFY_CSS.replace('position: fixed;\n  inset: 0;', 'position: relative;').replace(/calc\(100vh - 82px\)/g, 'none');
    fs.writeFileSync(path.join(here, 'out', f.replace(/\.pdf$/, '.html')),
      `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0}${css}.bar,.toc{position:static!important}</style></head><body>${root.outerHTML}</body></html>`);
  }
}
