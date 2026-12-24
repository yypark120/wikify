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
const viewPrefs = { textSize: 'standard', pageWidth: 'standard' };
chrome.storage.local.get({ theme: 'auto', textSize: 'standard', pageWidth: 'standard' }).then((o) => { setTheme(o.theme); viewPrefs.textSize = o.textSize; viewPrefs.pageWidth = o.pageWidth; });
document.querySelectorAll('#theme button').forEach((b) => (b.onclick = () => {
  setTheme(b.dataset.t);
  chrome.storage.local.set({ theme: b.dataset.t });
}));

// ---------- status card ----------
const status = (text, { sub = '', pct = null, bad = false, action = null, steps = null } = {}) => {
  $('status').hidden = false;
  $('status').classList.toggle('bad', bad);
  $('statusText').textContent = text;
  $('statusSub').textContent = sub;
  $('statusBar').hidden = pct == null;
  if (pct != null) $('statusBar').firstElementChild.style.width = Math.round(pct * 100) + '%';
  $('status').querySelectorAll('button, ol, .acts').forEach((n) => n.remove());
  if (steps) {
    const ol = document.createElement('ol');
    for (const s of steps) { const li = document.createElement('li'); li.textContent = s; ol.append(li); }
    $('status').append(ol);
  }
  const acts = [].concat(action || []);
  if (acts.length) {
    const row = document.createElement('div'); row.className = 'acts';
    for (const a of acts) { const b = document.createElement('button'); b.textContent = a.label; b.onclick = a.run; if (a.quiet) b.className = 'quiet'; row.append(b); }
    $('status').append(row);
  }
};
// Wikify's own page in the browser's extension settings, where site access and file access are set.
const openSettings = { label: 'Open Wikify settings', run: () => chrome.tabs.create({ url: `chrome://extensions/?id=${chrome.runtime.id}` }) };

// ---------- render ----------
function showUpload() {
  document.body.classList.remove('reading');
  $('view').replaceChildren();
  document.title = 'Wikify – PDF';
  history.replaceState(null, '', location.pathname);
}

// ---------- OCR languages ----------
// English ships with the extension. Other languages are fetched once from the jsDelivr CDN
// (Tesseract's language data) and cached in IndexedDB; the PDF itself never leaves the computer.
const OCR_LANGS = { eng: 'English', fra: 'French', deu: 'German', spa: 'Spanish', ita: 'Italian', por: 'Portuguese', nld: 'Dutch',
  pol: 'Polish', ces: 'Czech', swe: 'Swedish', dan: 'Danish', nor: 'Norwegian', fin: 'Finnish', tur: 'Turkish', ell: 'Greek',
  rus: 'Russian', ukr: 'Ukrainian', ara: 'Arabic', heb: 'Hebrew', hin: 'Hindi', vie: 'Vietnamese', ind: 'Indonesian',
  jpn: 'Japanese', kor: 'Korean', chi_sim: 'Chinese (simplified)', chi_tra: 'Chinese (traditional)' };
const BCP_TO_TESS = { en: 'eng', fr: 'fra', de: 'deu', es: 'spa', it: 'ita', pt: 'por', nl: 'nld', pl: 'pol', cs: 'ces', sv: 'swe',
  da: 'dan', nb: 'nor', nn: 'nor', no: 'nor', fi: 'fin', tr: 'tur', el: 'ell', ru: 'rus', uk: 'ukr', ar: 'ara', he: 'heb',
  hi: 'hin', vi: 'vie', id: 'ind', ja: 'jpn', ko: 'kor' };
const tessCode = (tag) => {
  const t = String(tag || '').toLowerCase();
  if (t.startsWith('zh')) return /tw|hk|mo|hant/.test(t) ? 'chi_tra' : 'chi_sim';
  return BCP_TO_TESS[t.split('-')[0]] || null;
};
async function ocrLangs() {
  const { ocrLang } = await chrome.storage.local.get({ ocrLang: 'auto' }).catch(() => ({ ocrLang: 'auto' }));
  if (ocrLang && ocrLang !== 'auto' && OCR_LANGS[ocrLang]) return [ocrLang];
  return [...new Set(['eng', ...(navigator.languages || []).map(tessCode).filter(Boolean)])].slice(0, 3);
}
{
  const sel = $('ocrLang');
  for (const [code, name] of Object.entries(OCR_LANGS)) sel.add(new Option(name, code));
  chrome.storage.local.get({ ocrLang: 'auto' }).then((o) => { sel.value = OCR_LANGS[o.ocrLang] ? o.ocrLang : 'auto'; });
  sel.onchange = () => chrome.storage.local.set({ ocrLang: sel.value });
}

// Scanned pages are read by several Tesseract workers at once, fewer on machines with few cores or
// little memory (deviceMemory is in GB).
const OCR_WORKERS = Math.max(1, Math.min(4, Math.floor((navigator.hardwareConcurrency || 2) / 2), Math.floor((navigator.deviceMemory || 8) / 2)));

async function render(bytes, { fileName, sourceHref }) {
  status('Reading PDF…', { pct: 0, sub: fileName });
  const workers = [];
  const idle = [];
  const waiting = [];
  const release = (w) => { const next = waiting.shift(); if (next) next(w); else idle.push(w); };
  const acquire = () => (idle.length ? Promise.resolve(idle.pop()) : new Promise((resolve) => waiting.push(resolve)));
  let started = null;
  let closed = false;
  let done = 0;
  let langNames = '';
  const startWorkers = async (n) => {
    const codes = await ocrLangs();
    const mod = await import('./vendor/tesseract/tesseract.esm.min.js');
    const create = mod.createWorker || (mod.default && mod.default.createWorker);
    // createWorker never settles when a language fails to load and gives no handle to stop its thread
    // then, so take the thread as it is spawned (synchronously, inside create) and reject from the
    // error handler
    const createWorker = (lang, oem, options) => {
      const NativeWorker = window.Worker;
      let thread = null;
      window.Worker = class extends NativeWorker { constructor(...args) { super(...args); thread = this; } };
      return new Promise((resolve, reject) => {
        try { create(lang, oem, { ...options, errorHandler: reject }).then(resolve, reject); } finally { window.Worker = NativeWorker; }
      }).catch((e) => { if (thread) thread.terminate(); throw e; });
    };
    // corePath is a folder, so the library picks the relaxed-SIMD, SIMD or plain core this browser supports
    const base = { workerBlobURL: false, workerPath: chrome.runtime.getURL('vendor/tesseract/worker.min.js'), corePath: chrome.runtime.getURL('vendor/tesseract') };
    const local = { ...base, langPath: chrome.runtime.getURL('vendor/tesseract'), cacheMethod: 'none' };
    let first;
    let lang = 'eng';
    let options = local;
    if (codes.length === 1 && codes[0] === 'eng') first = await createWorker(lang, 1, options);
    else {
      // Tesseract fetches each language from jsDelivr once and keeps it in IndexedDB
      const logger = (m) => { if (m && m.status === 'loading language traineddata' && m.progress < 1) status('Loading text recognition data…', { pct: m.progress, sub: `${codes.map((c) => OCR_LANGS[c] || c).join(', ')} · downloaded once, then kept on this computer. The PDF stays here.` }); };
      try {
        lang = codes.join('+');
        options = { ...base, cacheMethod: 'write' };
        first = await createWorker(lang, 1, { ...options, logger });
      } catch (e) {
        console.warn('[wikify] OCR languages unavailable, using English:', e);
        codes.splice(0, codes.length, 'eng');
        lang = 'eng';
        options = local;
        first = await createWorker(lang, 1, options);
      }
    }
    langNames = codes.map((c) => OCR_LANGS[c] || c).join(', ');
    workers.push(first);
    release(first);
    // The others join as they become ready (the language is cached by now). One that fails to
    // start is left out, and the pages are read by the rest.
    for (let i = 1; i < Math.min(OCR_WORKERS, n); i++) {
      createWorker(lang, 1, options).then((w) => {
        if (closed) return w.terminate();
        workers.push(w);
        return release(w);
      }).catch((e) => console.warn('[wikify] extra OCR worker unavailable:', e));
    }
  };
  const progress = (n) => status('Running local OCR…', { pct: done / n, sub: `${fileName} · page ${Math.min(n, done + 1)} of ${n} (on-device${langNames ? ', ' + langNames : ''})` });
  const ocr = async (canvas, p, n) => {
    // while the first worker is still loading, leave its download message on screen
    if (!started || workers.length) progress(n);
    await (started || (started = startWorkers(n)));
    const worker = await acquire();
    let data;
    try {
      ({ data } = await worker.recognize(canvas, {}, { blocks: true }));
    } finally {
      release(worker);
    }
    done++;
    status('Running local OCR…', { pct: done / n, sub: `${fileName} · page ${done} of ${n} (on-device)` });
    const out = [];
    for (const blk of data.blocks || []) {
      for (const par of blk.paragraphs || []) {
        for (const ln of par.lines || []) {
          const text = String(ln.text || '').replace(/\s+/g, ' ').trim();
          if (!text || !ln.bbox) continue;
          const ws = ln.words || [];
          const bold = ws.length > 0 && ws.filter((w) => w.is_bold).length >= ws.length * 0.6;
          const italic = ws.length > 0 && ws.filter((w) => w.is_italic).length >= ws.length * 0.6;
          out.push({ text, x0: ln.bbox.x0, y0: ln.bbox.y0, x1: ln.bbox.x1, y1: ln.bbox.y1, bold, italic, words: (ln.words || []).filter((w) => w.bbox).map((w) => ({ text: w.text, x0: w.bbox.x0, y0: w.bbox.y0, x1: w.bbox.x1, y1: w.bbox.y1 })) });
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
      ocrParallel: OCR_WORKERS,
      onProgress: (p, n) => status('Reading PDF…', { pct: p / n, sub: `${fileName} · page ${p} of ${n}` }),
    });
  } catch (e) {
    const pw = /password/i.test(String(e && e.name)) || /password/i.test(String(e && e.message));
    status(pw ? 'This PDF is password protected.' : 'Couldn\'t read this PDF.', { bad: true, sub: pw ? 'Remove the password and try again.' : String((e && e.message) || e) });
    return;
  } finally {
    closed = true;
    await Promise.all(workers.map((w) => w.terminate().catch(() => {})));
  }
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;inset:0';
  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = self.__WIKIFY_CSS;
  const root = self.WikifyCore.build(input, {
    doc: document,
    prefs: { theme, size: viewPrefs.textSize, width: viewPrefs.pageWidth },
    closeLabel: 'Open another PDF',
    closeTitle: 'Back to the upload screen',
    onClose: showUpload,
    onHome: () => { history.replaceState(null, '', location.pathname); showUpload(); },
    onViewOriginal: sourceHref ? () => window.open(sourceHref, '_blank', 'noopener') : null,
    onPrint: () => {
      host.style.position = 'static';
      const done = () => { window.removeEventListener('afterprint', done); host.style.position = 'fixed'; };
      window.addEventListener('afterprint', done);
      window.print();
    },
    onPrefs: (p) => { setTheme(p.theme); Object.assign(viewPrefs, { textSize: p.size, pageWidth: p.width }); chrome.storage.local.set({ theme: p.theme, textSize: p.size, pageWidth: p.width }); },
  });
  shadow.append(style, root);
  $('view').replaceChildren(host);
  document.body.classList.add('reading');
  $('status').hidden = true;
  document.title = `${input.title} – Wikify`;
  // A file from this computer only has a temporary blob: address, which is gone once the tab closes.
  self.WikifyCore.remember({ title: input.title || fileName, url: /^https?:/i.test(sourceHref || '') ? sourceHref : '', kind: 'pdf', words: root.__wikifyWords });
  root.focus({ preventScroll: true });
  if (root.__wikifySpy) root.__wikifySpy();
}

async function openFile(file, href) {
  if (!file) return;
  if (!/pdf$/i.test(file.type) && !/\.pdf$/i.test(file.name)) {
    status('That isn\'t a PDF.', { bad: true, sub: file.name });
    return;
  }
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  objectUrl = URL.createObjectURL(file);
  const bytes = new Uint8Array(await file.arrayBuffer());
  await render(bytes, { fileName: file.name, sourceHref: href || objectUrl });
}

async function openUrl(src) {
  let url;
  try { url = new URL(src); } catch (_) { status('Not a valid address.', { bad: true, sub: src }); return; }
  const fileName = decodeURIComponent(url.pathname.split('/').pop() || 'document.pdf');
  status('Downloading PDF…', { sub: url.href });
  const retry = { label: 'Try again', quiet: true, run: () => openUrl(src) };
  const fail = async (e) => {
    if (url.protocol === 'file:') {
      status('Wikify can\'t read files on this computer yet.', {
        bad: true,
        sub: 'Or drag the PDF onto this page, which works without any setting.',
        steps: ['Click Open Wikify settings below.', 'Turn on "Allow access to file URLs".', 'Come back to this tab and click Try again.'],
        action: [openSettings, retry],
      });
      return;
    }
    if (!/^https?:$/.test(url.protocol)) {
      status('This PDF came from your computer and wasn\'t kept.', { bad: true, sub: 'Drop it on this page or choose it again.' });
      return;
    }
    const origins = [url.origin + '/*'];
    const has = await chrome.permissions.contains({ origins }).catch(() => false);
    if (!has) {
      status(`Wikify needs permission to read ${url.hostname}.`, {
        sub: 'Chrome asks once per site. The PDF is read on this computer.',
        action: { label: 'Allow and convert', run: async () => {
          const ok = await chrome.permissions.request({ origins }).catch(() => false);
          if (ok) return openUrl(src);
          // Some Chromium browsers never show the prompt; say so instead of doing nothing.
          status(`Wikify can't read ${url.hostname} yet.`, {
            bad: true,
            sub: 'This browser didn\'t show the permission prompt, so turn access on in settings. Or download the PDF and drop it on this page.',
            steps: ['Click Open Wikify settings below.', `Under "Site access", choose "On all sites", or add ${url.hostname}.`, 'Come back to this tab and click Try again.'],
            action: [openSettings, retry],
          });
        } },
      });
    } else {
      status('Couldn\'t download this PDF.', { bad: true, sub: String((e && e.message) || e) + ' — download it and drop it here instead.' });
    }
  };
  let res;
  // Cookies first, for PDFs behind a sign-in. Without site access that request is subject to CORS, and
  // hosts like arxiv.org answer "Access-Control-Allow-Origin: *", which browsers refuse for requests
  // with cookies; the same request without cookies goes through.
  try { res = await fetch(url.href, { credentials: 'include' }); } catch (_) {
    try { res = await fetch(url.href, { credentials: 'omit' }); } catch (e) { return fail(e); }
  }
  if (!res.ok) return fail(new Error(`HTTP ${res.status}`));
  const bytes = new Uint8Array(await res.arrayBuffer());
  await render(bytes, { fileName, sourceHref: url.href });
}

// ---------- inputs ----------
// On the dashboard, a chosen or dropped PDF opens in its own tab, so the dashboard stays where it was.
const onDashboard = () => !document.body.classList.contains('reading');
async function openInNewTab(f) {
  if (!f) return;
  if (!/\.pdf$/i.test(f.name) && f.type !== 'application/pdf') return openFile(f);
  const id = 'dash-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  try {
    const db = await new Promise((res, rej) => { const r = indexedDB.open('wikify', 1); r.onupgradeneeded = () => r.result.createObjectStore('uploads'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    await new Promise((res, rej) => { const tx = db.transaction('uploads', 'readwrite'); tx.objectStore('uploads').put({ blob: f.slice(0, f.size, 'application/pdf'), name: f.name, at: Date.now() }, id); tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
    db.close();
    await chrome.tabs.create({ url: chrome.runtime.getURL('viewer.html') + '?upload=' + encodeURIComponent(id) });
    $('file').value = '';
  } catch (_) { openFile(f); }
}
$('file').addEventListener('change', (e) => (onDashboard() ? openInNewTab(e.target.files[0]) : openFile(e.target.files[0])));
const drop = $('drop');
['dragenter', 'dragover'].forEach((t) => window.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach((t) => window.addEventListener(t, (e) => { e.preventDefault(); if (t === 'drop' || e.target === document.documentElement) drop.classList.remove('over'); }));
window.addEventListener('drop', (e) => {
  const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
  if (f) { if (onDashboard()) openInNewTab(f); else { showUpload(); openFile(f); } }
});
window.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'o') { e.preventDefault(); $('file').click(); }
});

// A PDF picked in the toolbar panel: background.js left it in IndexedDB.
async function takeUpload(id) {
  status('Opening PDF…', { pct: 0 });
  let rec = null;
  try {
    const db = await new Promise((res, rej) => {
      const r = indexedDB.open('wikify', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('uploads');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    rec = await new Promise((res, rej) => {
      const tx = db.transaction('uploads', 'readwrite');
      const st = tx.objectStore('uploads');
      const g = st.get(id);
      g.onsuccess = () => { res(g.result || null); st.delete(id); };
      g.onerror = () => rej(g.error);
    });
    db.close();
  } catch (_) { rec = null; }
  if (!rec || !rec.blob) {
    showUpload();
    status('This upload is no longer available.', { bad: true, sub: 'Reloading the tab clears it. Drop the PDF here or choose it again.' });
    return;
  }
  history.replaceState(null, '', location.pathname);
  await openFile(new File([rec.blob], rec.name, { type: 'application/pdf' }), rec.src);
}

const params = new URLSearchParams(location.search);
const src = params.get('src');
if (params.get('upload')) takeUpload(params.get('upload'));
else if (src) openUrl(src);
