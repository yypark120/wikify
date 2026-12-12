import * as pdfjs from './vendor/pdfjs/pdf.min.mjs';
import { pdfToInput } from './pdf-parse.mjs';

pdfjs.GlobalWorkerOptions.workerSrc = chrome.runtime.getURL('vendor/pdfjs/pdf.worker.min.mjs');

const $ = (id) => document.getElementById(id);
let theme = 'auto';
let objectUrl = null;

// ---------- theme (shared with popup and page view) ----------
const setTheme = (t) => {
  theme = t;
  if (t === 'auto') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.dataset.theme = t;
  document.querySelectorAll('#theme button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.t === t)));
};
chrome.storage.local.get({ theme: 'auto' }).then((o) => setTheme(o.theme));
document.querySelectorAll('#theme button').forEach((b) => (b.onclick = () => {
  setTheme(b.dataset.t);
  chrome.storage.local.set({ theme: b.dataset.t });
}));

// ---------- status card ----------
const status = (text, { sub = '', pct = null, bad = false, action = null } = {}) => {
  $('status').hidden = false;
  $('status').classList.toggle('bad', bad);
  $('statusText').textContent = text;
  $('statusSub').textContent = sub;
  $('statusBar').hidden = pct == null;
  if (pct != null) $('statusBar').firstElementChild.style.width = Math.round(pct * 100) + '%';
  const old = $('status').querySelector('button');
  if (old) old.remove();
  if (action) {
    const b = document.createElement('button');
    b.textContent = action.label;
    b.onclick = action.run;
    $('status').append(b);
  }
};

// ---------- render ----------
function showUpload() {
  document.body.classList.remove('reading');
  $('view').replaceChildren();
  document.title = 'Wikify – PDF';
  history.replaceState(null, '', location.pathname);
}

async function render(bytes, { fileName, sourceHref }) {
  status('Reading PDF…', { pct: 0, sub: fileName });
  let ocrWorker = null;
  const ocr = async (canvas, p, n) => {
    status('Running local OCR…', { pct: (p - 1) / n, sub: `${fileName} · page ${p} of ${n} (on-device)` });
    if (!ocrWorker) {
      const mod = await import('./vendor/tesseract/tesseract.esm.min.js');
      const createWorker = mod.createWorker || (mod.default && mod.default.createWorker);
      ocrWorker = await createWorker('eng', 1, {
        workerBlobURL: false,
        workerPath: chrome.runtime.getURL('vendor/tesseract/worker.min.js'),
        corePath: chrome.runtime.getURL('vendor/tesseract/tesseract-core-lstm.wasm.js'),
        langPath: chrome.runtime.getURL('vendor/tesseract'),
        cacheMethod: 'none',
      });
    }
    const { data } = await ocrWorker.recognize(canvas, {}, { blocks: true });
    status('Running local OCR…', { pct: p / n, sub: `${fileName} · page ${p} of ${n} (on-device)` });
    const out = [];
    for (const blk of data.blocks || []) {
      for (const par of blk.paragraphs || []) {
        for (const ln of par.lines || []) {
          const text = String(ln.text || '').replace(/\s+/g, ' ').trim();
          if (!text || !ln.bbox) continue;
          const ws = ln.words || [];
          const bold = ws.length > 0 && ws.filter((w) => w.is_bold).length >= ws.length * 0.6;
          const italic = ws.length > 0 && ws.filter((w) => w.is_italic).length >= ws.length * 0.6;
          out.push({ text, x0: ln.bbox.x0, y0: ln.bbox.y0, x1: ln.bbox.x1, y1: ln.bbox.y1, bold, italic });
        }
      }
    }
    return out;
  };
  let input;
  try {
    input = await pdfToInput(pdfjs, bytes, {
      standardFontDataUrl: new URL('vendor/pdfjs/standard_fonts/', location.href).href,
      makeCanvas: (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }),
      fileName,
      sourceHref,
      ocr,
      onProgress: (p, n) => status('Reading PDF…', { pct: p / n, sub: `${fileName} · page ${p} of ${n}` }),
    });
  } catch (e) {
    const pw = /password/i.test(String(e && e.name)) || /password/i.test(String(e && e.message));
    status(pw ? 'This PDF is password protected.' : 'Couldn\'t read this PDF.', { bad: true, sub: pw ? 'Remove the password and try again.' : String((e && e.message) || e) });
    return;
  } finally {
    if (ocrWorker) await ocrWorker.terminate().catch(() => {});
  }
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;inset:0';
  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = self.__WIKIFY_CSS;
  const root = self.WikifyCore.build(input, {
    doc: document,
    theme,
    closeLabel: 'Open another PDF',
    closeTitle: 'Back to the upload screen',
    onClose: showUpload,
    onViewOriginal: sourceHref ? () => window.open(sourceHref, '_blank', 'noopener') : null,
    onTheme: (t) => { setTheme(t); chrome.storage.local.set({ theme: t }); },
  });
  shadow.append(style, root);
  $('view').replaceChildren(host);
  document.body.classList.add('reading');
  $('status').hidden = true;
  document.title = `${input.title} – Wikify`;
  root.focus({ preventScroll: true });
  if (root.__wikifySpy) root.__wikifySpy();
}

async function openFile(file) {
  if (!file) return;
  if (!/pdf$/i.test(file.type) && !/\.pdf$/i.test(file.name)) {
    status('That isn\'t a PDF.', { bad: true, sub: file.name });
    return;
  }
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  objectUrl = URL.createObjectURL(file);
  const bytes = new Uint8Array(await file.arrayBuffer());
  await render(bytes, { fileName: file.name, sourceHref: objectUrl });
}

async function openUrl(src) {
  let url;
  try { url = new URL(src); } catch (_) { status('Not a valid address.', { bad: true, sub: src }); return; }
  const fileName = decodeURIComponent(url.pathname.split('/').pop() || 'document.pdf');
  status('Downloading PDF…', { sub: url.href });
  const fail = async (e) => {
    if (url.protocol === 'file:') {
      status('Chrome blocks reading local files from here.', {
        bad: true,
        sub: 'Drag the PDF onto this page instead, or turn on "Allow access to file URLs" for Wikify in chrome://extensions.',
      });
      return;
    }
    const origins = [url.origin + '/*'];
    const has = await chrome.permissions.contains({ origins }).catch(() => false);
    if (!has) {
      status(`Wikify needs permission to read ${url.hostname}.`, {
        sub: 'Chrome asks once per site. The PDF is read on this computer.',
        action: { label: 'Allow and convert', run: async () => { if (await chrome.permissions.request({ origins }).catch(() => false)) openUrl(src); } },
      });
    } else {
      status('Couldn\'t download this PDF.', { bad: true, sub: String((e && e.message) || e) + ' — download it and drop it here instead.' });
    }
  };
  let res;
  try { res = await fetch(url.href, { credentials: 'include' }); } catch (e) { return fail(e); }
  if (!res.ok) return fail(new Error(`HTTP ${res.status}`));
  const bytes = new Uint8Array(await res.arrayBuffer());
  await render(bytes, { fileName, sourceHref: url.href });
}

// ---------- inputs ----------
$('file').addEventListener('change', (e) => openFile(e.target.files[0]));
const drop = $('drop');
['dragenter', 'dragover'].forEach((t) => window.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach((t) => window.addEventListener(t, (e) => { e.preventDefault(); if (t === 'drop' || e.target === document.documentElement) drop.classList.remove('over'); }));
window.addEventListener('drop', (e) => {
  const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
  if (f) { showUpload(); openFile(f); }
});
window.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'o') { e.preventDefault(); $('file').click(); }
});

const src = new URLSearchParams(location.search).get('src');
if (src) openUrl(src);
