// Generates an `ardia browse script` that captures annotated article HTML from
// real sites (the user's browser, logged-in where they are).
//
//   node test/capture.mjs <from> <to> | ardia browse script --timeout 10m --out test/fixtures/batch.json
//   node test/capture.mjs --split test/fixtures/batch.json
//
// Each fixture is the page after extension/annotate.js ran in the live tab, so
// the jsdom tests see the same hints the extension sees.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);

if (args[0] === '--split') {
  const data = JSON.parse(fs.readFileSync(args[1], 'utf8'));
  const outDir = path.join(here, 'fixtures');
  for (const r of data) {
    if (!r || !r.html) { console.log('skip', r && r.id, r && r.error); continue; }
    fs.writeFileSync(path.join(outDir, `${r.id}.html`), r.html);
    fs.writeFileSync(path.join(outDir, `${r.id}.json`), JSON.stringify({ id: r.id, url: r.url, title: r.title, captured: new Date().toISOString() }, null, 2));
    console.log('saved', r.id, (r.html.length / 1024).toFixed(0) + 'KB', r.url);
  }
  process.exit(0);
}

const sites = JSON.parse(fs.readFileSync(path.join(here, 'sites.json'), 'utf8'));
const only = args.filter((a) => !/^\d+$/.test(a));
const [from = 0, to = sites.length] = args.filter((a) => /^\d+$/.test(a)).map(Number);
const list = only.length ? sites.filter((s) => only.includes(s[0])) : sites.slice(from, to);

// annotate.js body as a function expression (it assigns self.WikifyAnnotate)
const annotateSrc = fs.readFileSync(path.join(here, '..', 'extension', 'annotate.js'), 'utf8')
  .replace(/^[\s\S]*?self\.WikifyAnnotate = /m, '')
  .replace(/;\s*$/, '');

const script = `
const SITES = ${JSON.stringify(list)};
const pick = () => {
  const host = location.hostname.replace(/^www\\./, '');
  const seen = new Set();
  const out = [];
  for (const a of document.querySelectorAll('a[href]')) {
    let u; try { u = new URL(a.href); } catch (_) { continue; }
    const h = u.hostname.replace(/^www\\./, '');
    if (!(h === host || h.endsWith('.' + host) || host.endsWith('.' + h))) continue;
    const key = u.pathname + u.search;
    if (seen.has(key) || u.pathname === '/' ) continue;
    seen.add(key);
    const segs = u.pathname.split('/').filter(Boolean);
    const slug = segs[segs.length - 1] || '';
    const text = (a.textContent || '').replace(/\\s+/g, ' ').trim();
    let s = 0;
    if (/\\/(19|20)\\d{2}\\/\\d{1,2}\\//.test(u.pathname) || /\\/(19|20)\\d{2}\\//.test(u.pathname)) s += 3;
    if ((slug.match(/-/g) || []).length >= 3) s += 3;
    if (/\\d{5,}/.test(u.pathname + u.search)) s += 1;
    if (/10\\.\\d{4,}/.test(u.href) || /\\/(article|articles|story|stories|news|content|doi|abs|paper|papers|wp|posts?|blog|fact-sheets|news-releases)\\//i.test(u.pathname)) s += 2;
    if (text.split(' ').length >= 5 && text.length < 220) s += 2;
    if (/\\/(video|videos|live|podcasts?|gallery|galleries|photos?|tags?|topics?|authors?|people|section|category|categories|newsletters?|subscribe|subscription|account|login|signin|register|about|help|games?|crosswords?|interactive|audio|weather|shop|deals|events?|jobs|careers|search|collections?|issues?|toc|journals?)(\\/|$)/i.test(u.pathname)) s -= 6;
    if (/\\.(pdf|jpg|png|zip)$/i.test(u.pathname)) s -= 9;
    if (segs.length < 2 && !/-/.test(slug)) s -= 2;
    if (s >= 5) out.push({ href: u.href.split('#')[0], s, text: text.slice(0, 80) });
  }
  return out.sort((a, b) => b.s - a.s).slice(0, 4);
};
const looksLikeArticle = () => {
  const ps = [...document.querySelectorAll('p')].filter((p) => (p.textContent || '').trim().length > 120);
  return ps.length;
};
const capture = () => {
  const WikifyAnnotate = ${annotateSrc};
  const c = WikifyAnnotate(document);
  return { url: location.href, title: document.title, html: '<!doctype html>' + c.documentElement.outerHTML };
};
const settle = async () => {
  await sleep(2200);
  try {
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight * 0.5));
    await sleep(500);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await sleep(700);
    await page.evaluate(() => window.scrollTo(0, 0));
    await sleep(300);
  } catch (_) {}
};
const results = [];
for (const [id, start, mode] of SITES) {
  try {
    await page.goto(start);
    await settle();
    if (mode !== 'direct') {
      const cands = await page.evaluate(pick);
      let ok = false;
      for (const c of cands) {
        try {
          await page.goto(c.href);
          await settle();
          if ((await page.evaluate(looksLikeArticle)) >= 4) { ok = true; break; }
        } catch (_) {}
      }
      if (!ok) { results.push({ id, error: 'no article found: ' + JSON.stringify(cands.map((c) => c.href)) }); log(id, 'no article'); continue; }
    }
    const r = await page.evaluate(capture);
    results.push({ id, ...r });
    log(id, r.url, Math.round(r.html.length / 1024) + 'KB');
  } catch (e) {
    results.push({ id, error: String((e && e.message) || e).slice(0, 200) });
    log(id, 'ERROR', String((e && e.message) || e).slice(0, 120));
  }
}
return results;
`;
process.stdout.write(script);
