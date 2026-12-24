// Self-contained CI test suite using synthetic / openly licensed fixtures.
// Runs in GitHub Actions and locally via `npm run test:ci`.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { createWorker } from 'tesseract.js';
import { pdfToInput } from '../extension/pdf-parse.mjs';
import { createOcrPool, within } from '../extension/ocr-pool.mjs';
import { buildPdf, pdfText } from './lib/build-pdf.mjs';

const require = createRequire(import.meta.url);
const { JSDOM, VirtualConsole } = require('jsdom');
const here = path.dirname(fileURLToPath(import.meta.url));
const EXT = path.join(here, '..', 'extension');
const SRC = ['readability.js', 'extract.js', 'tex.js', 'core.js', 'wiki-css.js'].map((f) => fs.readFileSync(path.join(EXT, f), 'utf8'));
const squash = (s) => String(s || '').replace(/\s+/g, ' ').trim();

function runWeb(html, url) {
  const dom = new JSDOM(html, { url, runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: new VirtualConsole() });
  const w = dom.window;
  w.Element.prototype.scrollTo = function () {};
  w.matchMedia = () => ({ matches: false });
  SRC.forEach((s) => w.eval(s));
  const input = w.WikifyExtract(w.document, url);
  assert(input, `WikifyExtract returned null for ${url}`);
  const root = w.WikifyCore.build(input, { doc: w.document, theme: 'light' });
  const res = { root, content: root.querySelector('.content'), window: w };
  return res;
}

// 1. Web: English article with TeX math, CNBC-style chart widget, WHO-style nested headings, and citations
{
  const html = `<!doctype html><html lang="en"><head><title>Sample Science Article – Example News</title>
    <meta property="og:site_name" content="Example News">
    <meta name="author" content="Ada Lovelace">
    <meta property="article:published_time" content="2026-05-01T10:00:00Z">
  </head><body><article>
    <h1>Sample Science Article</h1>
    <p>Researchers verified Einstein's identity <span class="math-tex">\\(a^2 + b^2 = c^2\\)</span> across multiple trials, confirming earlier results from <a href="https://example.org/study">the primary study</a> and related experimental data.</p>
    <script type="math/tex; mode=display">\\boxed{E = mc^2} \\tag{1}</script>
    <p>Another expression uses cancellation: <span class="math-tex">\\(\\cancel{x} + 1\\)</span>.</p>
    <div class="InteractiveChart-container"><span>RT Quote</span><p>Last | 4:59 PM EST</p></div>
    <div class="InteractiveChart-caption">Yen moves so far this year</div>
    <p>The measurements remained consistent throughout the entire observation period across all participating laboratories and instruments.</p>
    <h4>Rainfall by month, 2026</h4>
    <div class="datawrapper-embed"><iframe src="https://datawrapper.dwcdn.net/AbC12/1/" title="Rainfall"></iframe></div>
    <p>Source: Example Met Office</p>
    <p>Rainfall totals were close to the long-term average in most months, with a wetter spell recorded late in the autumn.</p>
    <div>
      <li><strong>Major Findings</strong></li>
      <p>The main experiment produced clear evidence of stability across temperature ranges in all tested chambers.</p>
      <p><strong>Subgroup Analysis</strong></p>
      <p>Within the subgroup analysis, higher frequency samples yielded lower variance and sharper peaks across detectors.</p>
      <p><a href="https://example.org/facts-1">Stability fact sheet</a></p>
      <p><a href="https://example.org/facts-2">Detector fact sheet</a></p>
    </div>
    <div class="ad-slot"><p>Advertisement</p></div>
    <p>Subscribe to our daily newsletter makes it easier.</p>
    <h2>Related Articles</h2>
    <p>You should also read these unrelated stories from last month.</p>
  </article></body></html>`;

  const { root, content, window } = runWeb(html, 'https://example.com/science/sample');
  const text = squash(content.textContent);
  assert.equal(squash(root.querySelector('.title').textContent), 'Sample Science Article');
  assert(!text.includes('Yen moves so far this year'), 'InteractiveChart-caption should be stripped');
  assert(!text.includes('Rainfall by month'), 'Plain-markup chart title above an embed should be stripped');
  assert(!text.includes('Example Met Office'), 'Source line under a chart embed should be stripped');
  assert(text.includes('Rainfall totals were close'), 'Prose after the chart should stay');
  assert(!text.includes('Last | 4:59 PM EST'), 'Chart timestamp should be stripped');
  assert(!text.includes('Advertisement'), 'Ad label should be stripped');
  assert(!text.includes('Related Articles'), 'Junk section heading should be stripped');

  // MathML checks
  const eq = content.querySelector('.wk-eq');
  assert(eq, 'Display equation wrapper .wk-eq should exist');
  assert(eq.querySelector('math[display="block"]'), 'Display MathML should exist');
  assert.equal(squash(eq.querySelector('.wk-eqno').textContent), '(1)', 'Tag number (1) should render');
  assert(content.querySelector('menclose[notation~="box"]'), '\\boxed should render <menclose notation="box">');
  assert(content.querySelector('menclose[notation~="updiagonalstrike"]'), '\\cancel should render <menclose>');

  // Heading hierarchy & See also
  const heads = [...content.querySelectorAll('h2, h3')].map((h) => `${h.tagName}:${squash(h.textContent)}`);
  assert(heads.includes('H2:Major Findings'), 'Topic li should be H2');
  assert(heads.includes('H3:Subgroup Analysis'), 'Subtopic should be H3 under H2');
  assert(heads.includes('H2:See also'), 'Lone links should collect into See also');
  assert(content.querySelector('.references li'), 'External citation should be numbered in References');
  window.close();
}

// 2. Web: Multi-language boilerplate and captions (French, Spanish, German, Japanese)
{
  const cases = [
    {
      lang: 'fr',
      url: 'https://exemple.fr/article',
      title: 'Découverte scientifique majeure',
      body: `<p>Les chercheurs ont publié une étude approfondie sur l'évolution des écosystèmes marins dans l'Atlantique Nord au cours des dernières décennies.</p>
             <p>Publicité</p>
             <p>Abonnez-vous pour lire la suite de cet article.</p>
             <p>Mis à jour : 12 décembre 2026</p>
             <figure><img src="https://exemple.fr/photo.jpg" alt="Océan Atlantique"><figcaption>Crédit photo : AFP</figcaption></figure>
             <p>Les observations confirment une augmentation progressive de la température de surface et une migration vers le nord de plusieurs espèces côtières.</p>
             <h2>À lire aussi</h2><p>Autres articles du jour.</p>`,
      keep: 'Les chercheurs ont publié',
      drop: ['Publicité', 'Abonnez-vous', 'À lire aussi'],
      capCheck: 'Credit: AFP',
    },
    {
      lang: 'es',
      url: 'https://ejemplo.es/articulo',
      title: 'Avance en energía solar',
      body: `<p>Un equipo internacional ha desarrollado nuevas células fotovoltaicas con mayor eficiencia en condiciones de baja luminosidad durante el invierno.</p>
             <p>Publicidad</p>
             <p>Para seguir leyendo, suscríbete ahora.</p>
             <h2>Artículos relacionados</h2><p>Más noticias de hoy.</p>`,
      keep: 'células fotovoltaicas',
      drop: ['Publicidad', 'Para seguir leyendo', 'Artículos relacionados'],
    },
    {
      lang: 'de',
      url: 'https://beispiel.de/artikel',
      title: 'Fortschritt in der Batterieforschung',
      body: `<p>Wissenschaftler haben einen neuen Festkörperelektrolyten vorgestellt, der höhere Ladezyklen und verbesserte thermische Stabilität ermöglicht.</p>
             <p>Anzeige</p>
             <p>Dieser Artikel ist nur für Abonnenten.</p>
             <h2>Mehr zum Thema</h2><p>Weitere Meldungen.</p>`,
      keep: 'Festkörperelektrolyten',
      drop: ['Anzeige', 'nur für Abonnenten', 'Mehr zum Thema'],
    },
    {
      lang: 'ja',
      url: 'https://example.jp/article',
      title: '新しい観測技術の開発',
      body: `<p>研究チームは高精度な宇宙望遠鏡のセンサー開発に成功し、遠方銀河の観測データが大幅に改善されたと発表しました。従来の検出器と比べて感度が約三倍に向上し、微弱な赤外線信号も安定して捉えることができます。</p>
             <p>研究チームは今後さらに観測範囲を広げ、初期宇宙の星形成プロセスを詳細に調査する計画を進めています。国際共同プロジェクトとして複数の天文台とデータを共有し、来年度から本格的な連続観測を開始する予定です。</p>
             <p>また、新しい冷却機構の導入によって長時間の連続稼働が可能となり、雑音レベルを大幅に抑えることにも成功しました。これらの成果は学術誌にも掲載され、天文学の新たな発展につながると期待されています。</p>
             <p>広告</p>
             <p>続きを読む</p>
             <h2>関連記事</h2><p>おすすめの他の記事。</p>`,
      keep: '宇宙望遠鏡',
      drop: ['広告', '続きを読む', '関連記事'],
    },
  ];
  for (const c of cases) {
    const html = `<!doctype html><html lang="${c.lang}"><head><title>${c.title}</title></head><body><article><h1>${c.title}</h1>${c.body}</article></body></html>`;
    const { root, content, window } = runWeb(html, c.url);
    const t = squash(content.textContent);
    assert(t.includes(c.keep), `${c.lang}: expected body text "${c.keep}"`);
    for (const d of c.drop) assert(!t.includes(d), `${c.lang}: expected "${d}" to be stripped`);
    if (c.capCheck) {
      const cap = squash((root.querySelector('.thumbcaption, .ib-caption') || {}).textContent);
      assert(cap.includes(c.capCheck), `${c.lang}: expected normalized credit "${c.capCheck}", got "${cap}"`);
    }
    window.close();
  }
}

// 3. TeX -> MathML stress checks
{
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only', virtualConsole: new VirtualConsole() });
  const w = dom.window;
  w.eval(fs.readFileSync(path.join(EXT, 'tex.js'), 'utf8'));
  const conv = (t, d = false) => w.WikifyTeX.convert(t, d);
  for (const tex of [
    '{a \\over b}',
    '{n \\choose k}',
    '\\xrightarrow[n\\to\\infty]{f}',
    '\\substack{i=1 \\\\ i\\neq j}',
    '\\boxed{x - y}',
    '\\cancel{a + b}',
    'x \\equiv 1 \\pmod{p}',
    '\\not\\in S',
    '\\begin{alignedat}{2} x &= 1 &\\quad y &= 2 \\end{alignedat}',
    '\\unknowncmd{z}',
  ]) {
    const mm = conv(tex, true);
    assert(mm && mm.includes('<math'), `TeX failed for ${tex}`);
    assert(!mm.includes('\\unknowncmd'), 'Unknown commands should render without raw backslash');
  }
  assert(conv('a - b').includes('<mo>−</mo>'), 'Minus operator should use U+2212');
  assert.equal(w.WikifyTeX.tag('E=mc^2 \\tag{4a}'), '4a');
  w.close();
}


// 4. PDF: structured text, HTML table reconstruction, and boxed sidebar separation
{
  let s1 = '';
  s1 += pdfText(72, 720, 20, 'F2', 'Open Benchmark Report');
  s1 += pdfText(72, 690, 11, 'F1', 'Jane Doe');
  s1 += pdfText(72, 660, 12, 'F2', 'Abstract');
  s1 += pdfText(72, 642, 10, 'F1', 'This open technical report evaluates synthetic tables and boxed sidebars in PDF documents.');
  s1 += pdfText(72, 610, 14, 'F2', '1. Introduction');
  s1 += pdfText(72, 588, 10, 'F1', 'Main column text runs down the left side of the page without being broken by');
  s1 += pdfText(72, 574, 10, 'F1', 'any adjacent sidebar box on the right side of the layout.');
  // Narrow right-hand sidebar box (x=340..540, y=470..620) with 9pt prose lines
  s1 += '0.94 g 340 470 200 150 re f 0 g\n';
  s1 += pdfText(352, 598, 12, 'F2', 'Sidebar Summary');
  s1 += pdfText(352, 578, 9, 'F1', 'This shaded sidebar contains independent notes');
  s1 += pdfText(352, 565, 9, 'F1', 'that should render inside a blockquote after');
  s1 += pdfText(352, 552, 9, 'F1', 'the main paragraph finishes cleanly.');
  s1 += pdfText(352, 535, 9, 'F1', 'Key details remain intact inside the box.');
  // Continue main text below sidebar
  s1 += pdfText(72, 430, 14, 'F2', '2. Results');
  s1 += pdfText(72, 408, 10, 'F1', 'Table 1: Model accuracy and latency across benchmarks.');
  // Ruled table at y=280..390
  s1 += '0.5 w 72 390 m 480 390 l S 72 372 m 480 372 l S 72 320 m 480 320 l S\n';
  s1 += pdfText(76, 376, 10, 'F2', 'Model');
  s1 += pdfText(220, 376, 10, 'F2', 'Accuracy');
  s1 += pdfText(340, 376, 10, 'F2', 'Latency');
  s1 += pdfText(76, 356, 10, 'F1', 'Baseline');
  s1 += pdfText(220, 356, 10, 'F1', '82.4%');
  s1 += pdfText(340, 356, 10, 'F1', '14.2 ms');
  s1 += pdfText(76, 340, 10, 'F1', 'Compact');
  s1 += pdfText(220, 340, 10, 'F1', '89.1%');
  s1 += pdfText(340, 340, 10, 'F1', '9.8 ms');
  s1 += pdfText(76, 324, 10, 'F1', 'Large');
  s1 += pdfText(220, 324, 10, 'F1', '93.7%');
  s1 += pdfText(340, 324, 10, 'F1', '21.5 ms');

  const bytes = buildPdf([{ stream: s1 }]);
  const input = await pdfToInput(pdfjs, bytes, {
    fileName: 'benchmark.pdf',
    makeCanvas: (w, h) => createCanvas(w, h),
    standardFontDataUrl: path.resolve('node_modules/pdfjs-dist/standard_fonts') + '/',
  });
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only', virtualConsole: new VirtualConsole() });
  const w = dom.window;
  w.matchMedia = () => ({ matches: false });
  SRC.slice(3).forEach((s) => w.eval(s)); // core.js, wiki-css.js
  const root = w.WikifyCore.build(input, { doc: w.document, theme: 'light' });
  const content = root.querySelector('.content');

  assert.equal(squash(root.querySelector('.title').textContent), 'Open Benchmark Report');
  const bq = content.querySelector('blockquote');
  assert(bq, 'Narrow prose sidebar should render as <blockquote>');
  assert(squash(bq.textContent).includes('Sidebar Summary'), 'Sidebar title should be preserved');
  assert(squash(bq.textContent).includes('Key details remain intact'), 'Sidebar body should be preserved');
  const tbl = content.querySelector('.table-wrap table.wikitable');
  assert(tbl, 'Positioned-text table should rebuild as <table class="wikitable">');
  assert(squash(tbl.querySelector('caption').textContent).includes('Table 1:'), 'Table caption should be preserved');
  assert.equal(tbl.querySelectorAll('tbody tr').length, 3, 'Table should have 3 data rows');
  assert.equal(squash(tbl.querySelector('tbody tr td:nth-child(2)').textContent), '82.4%');
  w.close();
}

// 4b. PDF: an unboxed sidebar (smaller type in a narrow column to the right of the body text)
{
  let st = '';
  st += pdfText(72, 730, 20, 'F2', 'Field Station Annual Review');
  st += pdfText(72, 700, 14, 'F2', '1. Overview');
  const body = 'The station recorded steady rainfall across the season and the monitoring network stayed online';
  for (let y = 680, i = 0; y >= 380; y -= 14, i++) st += pdfText(72, y, 10, 'F1', `${body.slice(0, 44 + (i % 3))} line ${i}`);
  st += pdfText(390, 616, 9, 'F2', 'Field Notes');
  ['Volunteers counted birds at dawn', 'on twelve transects and logged', 'the totals in the shared sheet', 'before the morning briefing ended.', 'Counts rose in late spring.']
    .forEach((t, i) => { st += pdfText(390, 600 - i * 11, 8, 'F1', t); });
  const input = await pdfToInput(pdfjs, buildPdf([{ stream: st }]), {
    fileName: 'station.pdf',
    makeCanvas: (w, h) => createCanvas(w, h),
    standardFontDataUrl: path.resolve('node_modules/pdfjs-dist/standard_fonts') + '/',
  });
  const dom = new JSDOM(`<!doctype html><body>${input.html}</body>`);
  const bq = dom.window.document.querySelector('blockquote');
  assert(bq, 'Unboxed sidebar should render as <blockquote>');
  assert(squash(bq.textContent).includes('Field Notes') && squash(bq.textContent).includes('Counts rose in late spring'), `Sidebar text should stay together, got "${squash(bq.textContent)}"`);
  const paras = [...dom.window.document.querySelectorAll('p')].filter((p) => !p.closest('blockquote')).map((p) => p.textContent).join(' ');
  assert(!/Volunteers counted/.test(paras), 'Sidebar text must not interleave with body paragraphs');
  dom.window.close();
}

// 5. PDF: local OCR on a scanned image-only PDF
{
  // CI runners have no system fonts: draw the scan with the Liberation Sans that ships with pdf.js
  const FONTS = path.resolve('node_modules/pdfjs-dist/standard_fonts');
  GlobalFonts.registerFromPath(path.join(FONTS, 'LiberationSans-Regular.ttf'), 'ScanSans');
  GlobalFonts.registerFromPath(path.join(FONTS, 'LiberationSans-Bold.ttf'), 'ScanSans');
  const c = createCanvas(900, 1200);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 900, 1200);
  ctx.fillStyle = '#000';
  ctx.font = 'bold 42px ScanSans';
  ctx.fillText('Scanned Archive Memo', 70, 120);
  ctx.font = 'bold 28px ScanSans';
  ctx.fillText('1. Overview', 70, 220);
  ctx.font = '22px ScanSans';
  ctx.fillText('This page is an embedded scan with zero text operators.', 70, 275);
  ctx.fillText('Local optical character recognition recovers the prose.', 70, 310);
  const jpg = c.toBuffer('image/jpeg', 95);

  // page 2: a picture with its caption and a ruled table, all inside the scan
  const c2 = createCanvas(1275, 1650);
  const x2 = c2.getContext('2d');
  x2.fillStyle = '#fff'; x2.fillRect(0, 0, 1275, 1650); x2.fillStyle = '#000';
  x2.font = '26px ScanSans';
  ['The survey team visited every site this quarter and logged', 'conditions in the field notebook for later analysis.'].forEach((t, i) => x2.fillText(t, 100, 160 + i * 40));
  const grad = x2.createLinearGradient(100, 260, 700, 660); grad.addColorStop(0, '#333'); grad.addColorStop(1, '#ccc');
  x2.fillStyle = grad; x2.fillRect(100, 260, 600, 400);
  x2.fillStyle = '#888'; x2.beginPath(); x2.arc(400, 460, 120, 0, 7); x2.fill(); x2.fillStyle = '#000';
  x2.font = '24px ScanSans'; x2.fillText('Figure 1: Aerial view of the north transect.', 100, 710);
  x2.fillText('Table 1: Counts by site.', 100, 800);
  [['Site', 'Birds', 'Insects'], ['North', '124', '3,410'], ['South', '98', '2,875'], ['East', '143', '4,002']]
    .forEach((r, i) => r.forEach((t, j) => { x2.font = (i ? '' : 'bold ') + '24px ScanSans'; x2.fillText(t, 120 + j * 260, 860 + i * 44); }));
  x2.lineWidth = 2;
  [835, 872, 1020].forEach((y) => { x2.beginPath(); x2.moveTo(100, y); x2.lineTo(900, y); x2.stroke(); });
  const jpg2 = c2.toBuffer('image/jpeg', 92);

  const bytes = buildPdf([
    { image: { w: 900, h: 1200, buf: jpg }, stream: 'q\n612 0 0 792 0 0 cm\n/Im0 Do\nQ\n' },
    { image: { w: 1275, h: 1650, buf: jpg2 }, stream: 'q\n612 0 0 792 0 0 cm\n/Im0 Do\nQ\n' },
  ]);
  let worker = null;
  const ocr = async (canvas) => {
    if (!worker) worker = await createWorker('eng', 1, { langPath: path.resolve('node_modules/@tesseract.js-data/eng/4.0.0_best_int'), cacheMethod: 'none' });
    const { data } = await worker.recognize(canvas.toBuffer('image/png'), {}, { blocks: true });
    const out = [];
    for (const blk of data.blocks || []) for (const par of blk.paragraphs || []) for (const ln of par.lines || []) {
      const text = squash(ln.text);
      if (text && ln.bbox) out.push({ text, x0: ln.bbox.x0, y0: ln.bbox.y0, x1: ln.bbox.x1, y1: ln.bbox.y1, words: (ln.words || []).filter((w) => w.bbox).map((w) => ({ text: w.text, x0: w.bbox.x0, y0: w.bbox.y0, x1: w.bbox.x1, y1: w.bbox.y1 })) });
    }
    return out;
  };
  let input;
  try {
    input = await pdfToInput(pdfjs, bytes, {
      fileName: 'scanned-memo.pdf',
      makeCanvas: (w, h) => createCanvas(w, h),
      standardFontDataUrl: path.resolve('node_modules/pdfjs-dist/standard_fonts') + '/',
      ocr,
    });
  } finally {
    if (worker) await worker.terminate();
  }
  assert(input.title.includes('Scanned Archive Memo'), `Expected OCR title, got "${input.title}"`);
  assert(input.rows.some(([k, v]) => k === 'Text source' && v === 'OCR (local)'), 'Infobox should report local OCR');
  assert(input.html.includes('1. Overview'), 'OCR should detect numbered heading');
  assert(input.html.includes('optical character recognition'), 'OCR should recover body prose');
  // the full-page scan is not a figure; the picture on page 2 is, with its caption
  assert.equal((input.html.match(/<figure>/g) || []).length, 1, 'Only the picture inside the scan should be a figure');
  assert(/<figcaption><b>Figure 1:<\/b> Aerial view/.test(input.html), 'Scanned figure should keep its caption');
  const tdom = new JSDOM(`<!doctype html><body>${input.html}</body>`);
  const stbl = tdom.window.document.querySelector('table');
  assert(stbl, 'Scanned table should rebuild as <table>');
  assert.equal(stbl.querySelectorAll('tbody tr').length, 3, 'Scanned table should have 3 data rows');
  assert.equal(squash(stbl.querySelector('tbody tr td:nth-child(3)').textContent), '3,410');
  tdom.window.close();
}

// 5b. PDF: scanned pages read in parallel stay in page order, and a failed page stops the run
{
  const names = ['alpha', 'bravo', 'charlie', 'delta', 'echo', 'foxtrot', 'golf'];
  const bytes = buildPdf(names.map(() => ({ stream: '' })));
  const run = async (ocrParallel, failAt = 0) => {
    const seen = { active: 0, peak: 0, pages: [], canvases: [] };
    const ocr = async (canvas, p) => {
      seen.peak = Math.max(seen.peak, ++seen.active);
      seen.pages.push(p);
      seen.canvases.push(canvas);
      await new Promise((r) => setTimeout(r, p === failAt ? 1 : 20 * (8 - p))); // later pages finish first
      seen.active--;
      if (p === failAt) throw new Error('worker died');
      return [{ text: `Page ${names[p - 1]} carries enough recognised words to count as prose.`, x0: 100, y0: 300, x1: 1000, y1: 324 }];
    };
    const input = await pdfToInput(pdfjs, bytes.slice(), { fileName: 'order.pdf', makeCanvas: (w, h) => createCanvas(w, h), ocr, ocrParallel }).catch((error) => ({ error }));
    return { input, seen };
  };
  const serial = await run(1);
  const parallel = await run(3);
  assert.equal(serial.seen.peak, 1);
  assert.equal(parallel.seen.peak, 3, 'ocrParallel caps how many pages are read at once');
  assert.equal(parallel.input.html, serial.input.html, 'Parallel OCR must give the same article');
  assert(names.every((n, i) => i === 0 || serial.input.html.indexOf(names[i - 1]) < serial.input.html.indexOf(n)), 'Pages out of order');
  // @napi-rs/canvas falls back to 350x150 where a browser canvas goes to 0x0
  assert(parallel.seen.canvases.every((c) => c.width <= 350 && c.height <= 150), 'Page bitmaps should be released');
  const failed = await run(3, 2);
  assert.equal(failed.input.error && failed.input.error.message, 'worker died');
  assert.equal(failed.seen.active, 0, 'Pages already in progress finish before the error is reported');
  assert(!failed.seen.pages.includes(names.length), 'No new pages after a failure');
}

// 5c. The OCR worker pool: a worker that errors or stops answering is terminated, its page is read
// again and the run goes on with one worker
{
  const make = (modes) => {
    const made = [];
    const create = async () => {
      const mode = modes[made.length] || 'ok';
      const w = { mode, pages: [], dead: false, terminate: async () => { w.dead = true; },
        recognize: (page) => {
          w.pages.push(page);
          if (mode === 'hang') return new Promise(() => {});
          if (mode === 'error') return Promise.reject(new Error('boom'));
          return new Promise((r) => setTimeout(() => r(page), 5));
        } };
      made.push(w);
      return w;
    };
    return { made, create };
  };
  const pages = [1, 2, 3, 4, 5, 6, 7, 8];
  const warn = console.warn;
  console.warn = () => {};
  try {
    for (const modes of [['ok', 'hang'], ['ok', 'error'], ['hang'], ['hang', 'hang', 'hang']]) {
      const { made, create } = make(modes);
      const pool = createOcrPool(await create(), create, { size: 3, timeout: 100 });
      assert.deepEqual(await Promise.all(pages.map((p) => pool.recognize(p))), pages, `pool lost a page with ${modes}`);
      assert(made.filter((w) => !w.dead).length === 1, `expected one worker left with ${modes}`);
      assert(made.filter((w) => w.mode !== 'ok').every((w) => w.dead), 'failed workers are terminated');
      await pool.close();
      assert(made.every((w) => w.dead), 'close() terminates every worker');
    }
    // every worker is dead: the run ends with an error instead of hanging
    const { made, create } = make(Array(99).fill('hang'));
    const pool = createOcrPool(await create(), create, { size: 2, timeout: 50 });
    const results = await Promise.allSettled(pages.map((p) => pool.recognize(p)));
    assert(results.every((r) => r.status === 'rejected'));
    assert(made.length <= 4, 'one page failing twice ends the run for all of them');
    await pool.close();
    assert(made.every((w) => w.dead));
    // extra workers that can't start: only one is tried, since its thread can't be stopped
    let tries = 0;
    const lone = make([]);
    const solo = createOcrPool(await lone.create(), async () => { tries++; throw new Error('no memory'); }, { size: 4 });
    assert.deepEqual(await Promise.all(pages.map((p) => solo.recognize(p))), pages);
    assert.equal(tries, 1);
    await solo.close();
    // a worker that only turns up after the timeout is terminated too
    let terminated = false;
    await assert.rejects(within(new Promise((r) => setTimeout(() => r({ terminate: async () => { terminated = true; } }), 30)), 5));
    await new Promise((r) => setTimeout(r, 50));
    assert(terminated);
  } finally {
    console.warn = warn;
  }
}

// 6. The vendored browser OCR bundle exports only a default object: the viewer must not
// destructure a named createWorker from it (that broke OCR in Chrome once).
{
  const esm = fs.readFileSync(path.join(EXT, 'vendor/tesseract/tesseract.esm.min.js'), 'utf8');
  const viewer = fs.readFileSync(path.join(EXT, 'viewer.js'), 'utf8');
  const named = /export\s*\{[^}]*\bcreateWorker\b/.test(esm);
  assert(named || /mod\.default/.test(viewer), 'viewer.js must read createWorker from the default export');
  for (const f of ['worker.min.js', 'eng.traineddata.gz']) {
    assert(fs.existsSync(path.join(EXT, 'vendor/tesseract', f)), `missing vendored OCR file ${f}`);
  }
  // corePath must stay a folder: the library then picks one of these three by CPU feature, so all of
  // them have to be there, unchanged from the locked npm package
  assert(/corePath: chrome\.runtime\.getURL\('vendor\/tesseract'\)/.test(viewer), 'viewer.js must pass the OCR core folder, not one core file');
  const coreDir = path.dirname(require.resolve('tesseract.js-core/package.json'));
  for (const f of ['lstm', 'simd-lstm', 'relaxedsimd-lstm'].map((n) => `tesseract-core-${n}.wasm.js`)) {
    assert(fs.readFileSync(path.join(EXT, 'vendor/tesseract', f)).equals(fs.readFileSync(path.join(coreDir, f))), `vendored ${f} differs from tesseract.js-core`);
  }
}

console.log('✓ All CI checks passed (web, math, multi-lang, PDF tables, boxed and unboxed sidebars, scanned PDF OCR with figures and tables)');
