// Run the extension pipeline over captured fixtures under jsdom.
//
//   node test/run.js                 one-line summary per fixture
//   node test/run.js nyt guardian    detailed report for these
//   node test/run.js --html nyt      also write test/out/nyt.html (rendered view)
//   node test/run.js --suspects      list short blocks that look like page furniture
const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');

const EXT = path.join(__dirname, '..', 'extension');
const FIX = path.join(__dirname, 'fixtures');
const OUT = path.join(__dirname, 'out');
const SRC = ['readability.js', 'extract.js', 'tex.js', 'core.js', 'wiki-css.js'].map((f) => fs.readFileSync(path.join(EXT, f), 'utf8'));

const args = process.argv.slice(2);
const wantHtml = args.includes('--html');
const suspects = args.includes('--suspects');
const ids = args.filter((a) => !a.startsWith('--'));
const all = fs.readdirSync(FIX).filter((f) => f.endsWith('.json') && !f.startsWith('batch-')).map((f) => f.slice(0, -5)).sort();
const list = ids.length ? ids : all;
const detailed = ids.length > 0;

const squash = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const cut = (s, n = 100) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
// Words that usually mean furniture survived.
const FURNITURE = /(advertis|subscribe|newsletter|sign up|sign in|log in|cookie|share this|follow us|related|recommended|read more|most popular|comments|copyright|all rights reserved|©|terms of (use|service)|privacy policy|download the app|getty images|photo:|credit:|image:|listen to|min read|skip|click here|tap here|support (our|independent)|donate)/i;

function runOne(id) {
  const meta = JSON.parse(fs.readFileSync(path.join(FIX, id + '.json'), 'utf8'));
  const html = fs.readFileSync(path.join(FIX, id + '.html'), 'utf8');
  const vc = new VirtualConsole();
  const dom = new JSDOM(html, { url: meta.url, runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: vc });
  const w = dom.window;
  w.Element.prototype.scrollTo = function () {};
  w.matchMedia = () => ({ matches: false });
  SRC.forEach((s) => w.eval(s));
  const t0 = Date.now();
  const input = w.WikifyExtract(w.document, meta.url);
  if (!input) return { id, url: meta.url, fail: 'no article' };
  const root = w.WikifyCore.build(input, { doc: w.document, theme: 'light' });
  const ms = Date.now() - t0;
  const content = root.querySelector('.content');
  const blocks = [...content.children].filter((b) => !b.matches('.infobox'));
  const cutAt = blocks.findIndex((b) => b.id === 'References' || b.id === 'External_links');
  const bodyBlocks = cutAt === -1 ? blocks : blocks.slice(0, cutAt);
  const desc = (b) => `${b.tagName.toLowerCase()}${b.className ? '.' + b.className.split(' ')[0] : ''}: ${cut(squash(b.textContent))}`;
  const info = [...root.querySelectorAll('.infobox tr')].map((r) => `${squash(r.children[0].textContent)}=${cut(squash(r.children[1].textContent), 60)}`);
  const res = {
    id, url: meta.url, ms,
    title: squash(root.querySelector('.title').textContent),
    info,
    words: (squash(content.textContent).match(/\S+/g) || []).length,
    heads: [...content.querySelectorAll('h2,h3,h4')].map((h) => h.tagName.toLowerCase() + ' ' + cut(squash(h.textContent), 60)),
    first: bodyBlocks.slice(0, 6).map(desc),
    last: bodyBlocks.slice(-6).map(desc),
    sus: bodyBlocks.filter((b) => {
      const t = squash(b.textContent);
      return (t.length < 90 && !/^H[2-4]$/.test(b.tagName) && !b.matches('.thumb, .table-wrap')) || (t.length < 300 && FURNITURE.test(t));
    }).map(desc),
    refs: content.querySelectorAll('.references li').length,
    thumbs: content.querySelectorAll('.thumb').length,
    lead: !!root.querySelector('.infobox img'),
  };
  if (wantHtml) {
    fs.mkdirSync(OUT, { recursive: true });
    const css = w.__WIKIFY_CSS
      .replace('position: fixed;\n  inset: 0;', 'position: relative;')
      .replace(/calc\(100vh - 82px\)/g, 'none');
    fs.writeFileSync(path.join(OUT, id + '.html'),
      `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0}${css}.bar,.toc{position:static!important}</style></head><body>${root.outerHTML}</body></html>`);
  }
  w.close();
  return res;
}

let fails = 0;
for (const id of list) {
  let r;
  try { r = runOne(id); } catch (e) { r = { id, fail: 'ERROR ' + (e && e.stack || e).toString().split('\n').slice(0, 3).join(' | ') }; }
  if (r.fail) { fails++; console.log(`✗ ${id.padEnd(18)} ${r.fail} ${r.url || ''}`); continue; }
  if (!detailed) {
    console.log(`✓ ${id.padEnd(18)} ${String(r.words).padStart(5)}w ${String(r.heads.length).padStart(2)}h ${String(r.refs).padStart(3)}r ${r.thumbs}i ${r.lead ? 'L' : '-'} ${String(r.sus.length).padStart(2)}?  ${cut(r.title, 70)}`);
    if (suspects && r.sus.length) r.sus.slice(0, 12).forEach((s) => console.log('      ? ' + s));
    continue;
  }
  console.log(`\n=== ${id}  ${r.url}  (${r.ms}ms)`);
  console.log('title :', r.title);
  console.log('info  :', r.info.join(' | '));
  console.log('size  :', r.words, 'words,', r.thumbs, 'images,', r.refs, 'refs');
  console.log('heads :', r.heads.join(' / ') || '(none)');
  console.log('first :'); r.first.forEach((s) => console.log('   ' + s));
  console.log('last  :'); r.last.forEach((s) => console.log('   ' + s));
  if (r.sus.length) { console.log('suspect:'); r.sus.slice(0, 20).forEach((s) => console.log('   ? ' + s)); }
}
console.log(`\n${list.length - fails}/${list.length} converted`);
