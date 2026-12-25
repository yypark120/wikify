// End-to-end check in a real browser with the extension loaded: open the toolbar panel on a
// page, pick a PDF through the panel's file input, and confirm the viewer tab opens and renders
// it: a text PDF, a scanned PDF (on-device OCR), then a text PDF picked in the toolbar popup.
//
//   npm run test:e2e                 needs Chrome for Testing or Chromium (branded Chrome
//   CHROME_PATH=/path/to/chrome ...  ignores --load-extension). Playwright's download is found
//                                    automatically: npx playwright install chromium
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { buildPdf, pdfText } from './lib/build-pdf.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');

function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const caches = [path.join(os.homedir(), 'Library/Caches/ms-playwright'), path.join(os.homedir(), '.cache/ms-playwright')];
  for (const c of caches) {
    if (!fs.existsSync(c)) continue;
    for (const d of fs.readdirSync(c).filter((n) => /^chromium-\d+$/.test(n)).sort().reverse()) {
      for (const rel of ['chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
        'chrome-mac/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing', 'chrome-linux/chrome', 'chrome-linux64/chrome']) {
        const p = path.join(c, d, rel);
        if (fs.existsSync(p)) return p;
      }
    }
  }
  return null;
}

const chrome = findChrome();
if (!chrome) { console.log(`${process.env.CI ? '✗' : 'skip:'} no Chrome for Testing / Chromium found (set CHROME_PATH or run \`npx playwright install chromium\`)`); process.exit(process.env.CI ? 1 : 0); }

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'wikify-e2e-'));
// test copy of the extension with host access, so the panel can be injected without a click
const ext = path.join(work, 'ext');
fs.cpSync(path.join(root, 'extension'), ext, { recursive: true });
const man = JSON.parse(fs.readFileSync(path.join(ext, 'manifest.json'), 'utf8'));
man.host_permissions = ['<all_urls>'];
fs.writeFileSync(path.join(ext, 'manifest.json'), JSON.stringify(man));

// inputs: a text PDF and a scanned one
const textPdf = path.join(work, 'report.pdf');
let st = pdfText(72, 720, 20, 'F2', 'End To End Report') + pdfText(72, 690, 14, 'F2', '1. Introduction');
for (let i = 0; i < 12; i++) st += pdfText(72, 660 - i * 14, 10, 'F1', `This paragraph checks that the uploaded file renders in the viewer, line ${i}.`);
fs.writeFileSync(textPdf, buildPdf([{ stream: st }]));
const scanPdf = path.join(work, 'scan.pdf');
{
  const F = path.join(root, 'node_modules/pdfjs-dist/standard_fonts');
  GlobalFonts.registerFromPath(path.join(F, 'LiberationSans-Bold.ttf'), 'E2ESans');
  GlobalFonts.registerFromPath(path.join(F, 'LiberationSans-Regular.ttf'), 'E2ESans');
  const c = createCanvas(1275, 1650);
  const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, 1275, 1650); x.fillStyle = '#000';
  x.font = 'bold 46px E2ESans'; x.fillText('Scanned Field Memo', 100, 150);
  x.font = '28px E2ESans';
  ['The survey team visited every site this quarter and logged', 'conditions in the field notebook for later analysis.'].forEach((t, i) => x.fillText(t, 100, 240 + i * 44));
  fs.writeFileSync(scanPdf, buildPdf([{ image: { w: 1275, h: 1650, buf: c.toBuffer('image/jpeg', 92) }, stream: 'q\n612 0 0 792 0 0 cm\n/Im0 Do\nQ\n' }]));
}

const srv = http.createServer((q, r) => {
  if (q.url === '/cut.pdf') { r.writeHead(200, { 'content-type': 'application/pdf', 'content-length': 5000 }); r.write('%PDF-1.4'); setTimeout(() => r.destroy(), 100); return; }
  r.setHeader('content-type', 'text/html'); r.end(`<!doctype html><title>Test page</title><article><h1>Hello</h1><p>${'Some text. '.repeat(80)}</p></article>`); });
await new Promise((r) => srv.listen(0, r));
const port = srv.address().port;
const dbgPort = 9300 + Math.floor(Math.random() * 400);
const ch = spawn(chrome, ['--headless=new', `--remote-debugging-port=${dbgPort}`, `--user-data-dir=${path.join(work, 'profile')}`,
  `--load-extension=${ext}`, `--disable-extensions-except=${ext}`, '--no-first-run', '--no-default-browser-check',
  // Ubuntu runners block the user-namespace sandbox Chromium needs
  ...(process.platform === 'linux' ? ['--no-sandbox'] : []), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
let chromeErr = '';
ch.stderr.on('data', (d) => { chromeErr = (chromeErr + d).slice(-4000); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = false;
// Chrome may still be writing its profile after kill(): wait for it to exit, and never fail on cleanup
const finish = async () => {
  ch.kill();
  srv.close();
  await Promise.race([new Promise((r) => ch.once('exit', r)), sleep(3000)]);
  try { fs.rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* temp dir */ }
  process.exit(failed ? 1 : 0);
};
setTimeout(() => { console.log('✗ timed out'); failed = true; finish(); }, 240000);

let ver;
for (let i = 0; i < 100 && !ver; i++) { try { ver = await (await fetch(`http://127.0.0.1:${dbgPort}/json/version`)).json(); } catch { await sleep(200); } }
if (!ver) { console.log('✗ browser did not start:', chrome, '\n' + chromeErr); failed = true; await finish(); }
const ws = new WebSocket(ver.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const pend = {};
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; } };
const call = (method, params = {}, sessionId) => new Promise((r) => { pend[++id] = r; ws.send(JSON.stringify({ id, method, params, sessionId })); });
const attach = async (targetId) => (await call('Target.attachToTarget', { targetId, flatten: true })).result.sessionId;
const evalIn = async (sid, expression) => {
  const r = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sid);
  return r.result.exceptionDetails ? 'EXC ' + JSON.stringify(r.result.exceptionDetails).slice(0, 300) : r.result.result.value;
};
const targets = async () => (await call('Target.getTargets')).result.targetInfos;

let swS = null;
for (let i = 0; i < 40 && !swS; i++) {
  for (const t of (await targets()).filter((t) => t.type === 'service_worker')) {
    const s = await attach(t.targetId);
    if ((await evalIn(s, 'chrome.runtime.getManifest().name')) === 'Wikify') { swS = s; break; }
  }
  if (!swS) await sleep(250);
}
if (!swS) { console.log('✗ extension service worker not found'); failed = true; await finish(); }

const extId = await evalIn(swS, 'chrome.runtime.id');

// via 'panel': the on-page panel; via 'popup': the toolbar popup used on pages the panel can't reach
// "Download as PDF": the tab calls window.print(); stub it, then render the print layout the way
// Save as PDF does and read the text back
async function printCheck(vS, expectTitle) {
  const clicked = await evalIn(vS, `(() => { window.print = () => { window.__printed = true; }; const r = document.querySelector('#view > div').shadowRoot;
    const b = [...r.querySelectorAll('.tab')].find((t) => t.textContent === 'Download as PDF'); if (!b) return 'no button'; b.click(); return String(window.__printed); })()`);
  if (clicked !== 'true') throw new Error('Download as PDF did not open the print dialog: ' + clicked);
  const pdf = await call('Page.printToPDF', { printBackground: true }, vS);
  await evalIn(vS, `window.dispatchEvent(new Event('afterprint')), 'ok'`);
  if (!pdf.result) throw new Error('printToPDF failed: ' + JSON.stringify(pdf.error));
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: new Uint8Array(Buffer.from(pdf.result.data, 'base64')) }).promise;
  let text = '';
  for (let i = 1; i <= doc.numPages; i++) text += (await (await doc.getPage(i)).getTextContent()).items.map((x) => x.str).join(' ') + ' ';
  if (!text.includes(expectTitle) || !text.includes('line 11')) throw new Error('printed PDF is missing the article text');
  if (/Search this article|Appearance/.test(text)) throw new Error('printed PDF includes the page chrome');
  console.log(`✓ Download as PDF: ${doc.numPages}-page PDF with the whole article and no menus`);
}

async function uploadThroughPanel(pdf, expectTitle, label, via = 'panel', checkPrint = false) {
  const { targetId } = (await call('Target.createTarget', { url: via === 'popup' ? `chrome-extension://${extId}/popup.html` : `http://localhost:${port}/` })).result;
  await sleep(1200);
  if (via === 'panel') {
    const inj = await evalIn(swS, `chrome.tabs.query({url:'http://localhost:${port}/*'}).then((t) => chrome.scripting.executeScript({ target: { tabId: t[t.length - 1].id }, files: ['launcher.js'] })).then(() => 'ok', (e) => String(e))`);
    if (inj !== 'ok') throw new Error('panel injection: ' + inj);
  }
  const pS = await attach(targetId);
  await sleep(400);
  const doc = (await call('DOM.getDocument', { depth: -1, pierce: true }, pS)).result.root;
  const find = (n) => { if (n.nodeName === 'INPUT' && (n.attributes || []).includes('file')) return n; for (const c of [...(n.children || []), ...(n.shadowRoots || [])]) { const f = find(c); if (f) return f; } return null; };
  const input = find(doc);
  if (!input) throw new Error('no file input in the panel');
  if (via === 'panel' && (await evalIn(pS, `String(!!document.getElementById('__wikify_launcher__')?.shadowRoot)`)) !== 'false') throw new Error('page can reach the panel shadow root');
  const before = new Set((await targets()).map((t) => t.targetId));
  await call('DOM.setFileInputFiles', { files: [pdf], backendNodeId: input.backendNodeId }, pS);
  let viewer = null;
  for (let i = 0; i < 80 && !viewer; i++) { viewer = (await targets()).find((t) => t.type === 'page' && t.url.includes('viewer.html') && !before.has(t.targetId)); if (!viewer) await sleep(250); }
  if (!viewer) throw new Error('viewer tab never opened');
  if (via === 'panel' && (await evalIn(pS, `String(!document.getElementById('__wikify_launcher__'))`)) !== 'true') throw new Error('panel stayed open');
  if (via === 'popup' && (await targets()).some((t) => t.targetId === targetId)) throw new Error('popup stayed open');
  const vS = await attach(viewer.targetId);
  for (let i = 0; i < 400; i++) {
    const raw = await evalIn(vS, `JSON.stringify({ reading: document.body.classList.contains('reading'), title: document.title, status: document.getElementById('statusText')?.textContent || '' })`);
    if (raw.startsWith('EXC')) { await sleep(250); continue; } // the viewer page is still loading
    const o = JSON.parse(raw);
    if (o.reading) {
      if (!o.title.includes(expectTitle)) throw new Error(`viewer title "${o.title}", expected "${expectTitle}"`);
      console.log(`✓ ${label}: viewer opened after the upload and rendered "${o.title}"`);
      if (checkPrint) await printCheck(vS, expectTitle);
      return;
    }
    if (/couldn|no longer|isn't/i.test(o.status)) throw new Error('viewer error: ' + o.status);
    await sleep(250);
  }
  throw new Error('viewer never rendered');
}

// the menu parked at the bottom stays on screen when About makes it taller
async function bottomMenuCheck() {
  await evalIn(swS, `chrome.storage.local.set({ menuPos: { side: 'right', v: 'bottom' } })`);
  const { targetId } = (await call('Target.createTarget', { url: `http://localhost:${port}/menu` })).result;
  await sleep(1200);
  await evalIn(swS, `chrome.tabs.query({url:'http://localhost:${port}/menu'}).then((t) => chrome.scripting.executeScript({ target: { tabId: t[0].id }, files: ['launcher.js'] })).then(() => 'ok')`);
  const pS = await attach(targetId);
  await sleep(500);
  const walk = (n, f) => (f(n) ? n : [...(n.children || []), ...(n.shadowRoots || [])].reduce((hit, c) => hit || walk(c, f), null));
  const root = (await call('DOM.getDocument', { depth: -1, pierce: true }, pS)).result.root;
  const has = (cls) => (n) => (n.attributes || []).join(' ').split(' ').includes(cls);
  const on = async (cls, fn) => {
    const { object } = (await call('DOM.resolveNode', { backendNodeId: walk(root, has(cls)).backendNodeId }, pS)).result;
    return (await call('Runtime.callFunctionOn', { objectId: object.objectId, functionDeclaration: fn, returnByValue: true }, pS)).result.result.value;
  };
  await on('ab', 'function () { this.click(); }');
  await sleep(500);
  const over = await on('p', 'function () { return Math.round(this.getBoundingClientRect().bottom - innerHeight); }');
  if (!(over <= 0)) throw new Error(`menu runs ${over}px off the bottom of the screen`);
  await evalIn(swS, `chrome.storage.local.remove('menuPos')`);
  console.log('✓ menu at a bottom spot stays on screen after About');
}

// viewer: the same file can be chosen twice, and bad addresses and cut-off downloads say something
async function viewerChecks() {
  const open = async (query) => {
    const { targetId } = (await call('Target.createTarget', { url: `chrome-extension://${extId}/viewer.html${query}` })).result;
    const s = await attach(targetId);
    await sleep(1500);
    return s;
  };
  const statusOf = (s) => evalIn(s, `document.getElementById('statusText').textContent`);
  const cut = await open('?src=' + encodeURIComponent(`http://localhost:${port}/cut.pdf`));
  if (!/Couldn.t download/.test(await statusOf(cut))) throw new Error('cut-off download shows: ' + await statusOf(cut));
  const odd = await open('?src=' + encodeURIComponent(`http://localhost:${port}/100%.pdf`));
  if (!(await statusOf(odd))) throw new Error('a URL with a stray % shows nothing');
  const dash = await open('');
  const { nodeId } = (await call('DOM.querySelector', { nodeId: (await call('DOM.getDocument', {}, dash)).result.root.nodeId, selector: '#file' }, dash)).result;
  const tabs = async () => (await targets()).filter((t) => t.type === 'page').length;
  for (let n = 1; n <= 2; n++) {
    const before = await tabs();
    await call('DOM.setFileInputFiles', { files: [textPdf], nodeId }, dash);
    await sleep(1500);
    if ((await tabs()) !== before + 1) throw new Error(`choosing the file, time ${n}, opened no tab`);
  }
  console.log('✓ viewer: same file opens twice; cut-off download and stray % are handled');
}

try {
  await bottomMenuCheck();
  await viewerChecks();
  await uploadThroughPanel(textPdf, 'End To End Report', 'text PDF', 'panel', true);
  await uploadThroughPanel(scanPdf, 'Scanned Field Memo', 'scanned PDF (OCR in the extension)');
  await uploadThroughPanel(textPdf, 'End To End Report', 'text PDF from the toolbar popup', 'popup');
} catch (e) {
  console.log('✗', e.message);
  failed = true;
}
finish();
