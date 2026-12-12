const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const viewerUrl = (src) => chrome.runtime.getURL('viewer.html') + (src ? '?src=' + encodeURIComponent(src) : '');
const looksLikePdf = (url) => /^(https?|file):/i.test(url || '') && /\.pdf($|[?#])/i.test(url || '');
const scriptable = (url) => /^(https?|file):/i.test(url || '') &&
  !/^https:\/\/(chromewebstore\.google\.com|chrome\.google\.com\/webstore)\//i.test(url || '');

const idb = () => new Promise((res, rej) => {
  const r = indexedDB.open('wikify', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('uploads');
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
async function storeUpload(id, rec) {
  const db = await idb();
  await new Promise((res, rej) => {
    const tx = db.transaction('uploads', 'readwrite');
    tx.objectStore('uploads').put(rec, id);
    tx.oncomplete = res;
    tx.onerror = () => rej(tx.error);
  });
  db.close();
}

(async () => {
  // Theme: shared with the Wikipedia view (Auto follows the system).
  const setTheme = (t) => {
    if (t === 'auto') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.dataset.theme = t;
    document.querySelectorAll('#theme button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.t === t)));
  };
  setTheme((await chrome.storage.local.get({ theme: 'auto' })).theme);
  document.querySelectorAll('#theme button').forEach((b) => (b.onclick = () => {
    setTheme(b.dataset.t);
    chrome.storage.local.set({ theme: b.dataset.t });
  }));
  $('ver').textContent = 'v' + chrome.runtime.getManifest().version;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const url = (tab && tab.url) || '';
  let host = '';
  try { host = new URL(url).hostname.replace(/^www\./, ''); } catch (_) { /* not a web page */ }
  const isPdf = looksLikePdf(url);
  const canRun = tab && tab.id != null && (scriptable(url) || isPdf);

  $('tab').innerHTML = canRun
    ? `<div class="t" title="${esc(tab.title)}">${esc(tab.title || host)}</div><div class="mut">${esc(host || 'Local file')} · <b>${isPdf ? 'PDF' : 'Web page'}</b></div>`
    : `<span class="mut">Browser pages and the Web Store can't be converted. Upload a PDF instead.</span>`;
  if (isPdf) $('convertLabel').textContent = 'Convert this PDF';
  $('convert').disabled = !canRun;

  const msg = (html) => { $('out').hidden = false; $('out').innerHTML = html; };

  $('convert').onclick = async () => {
    $('convert').disabled = true;
    $('convertLabel').textContent = 'Converting…';
    const r = await chrome.runtime.sendMessage({ type: 'convert', tabId: tab.id }).catch((e) => ({ error: String(e) }));
    if (r && r.ok) return window.close();
    $('convert').disabled = false;
    $('convertLabel').textContent = isPdf ? 'Convert this PDF' : 'Convert this page';
    // Chrome's built-in PDF viewer can't be scripted; offer the PDF route.
    msg(`Couldn't read this page. <button class="inl" id="asPdf">Open it as a PDF</button>`);
    $('asPdf').onclick = () => { chrome.tabs.create({ url: viewerUrl(url) }); window.close(); };
  };
  // Pick the file here, store it in the extension's IndexedDB (shared with viewer.html),
  // then open the viewer on it: no empty viewer tab first.
  const file = $('file');
  $('upload').onclick = () => file.click();
  file.onchange = async () => {
    const f = file.files && file.files[0];
    file.value = '';
    if (!f) return;
    $('upload').disabled = true;
    $('upload').textContent = `Reading ${f.name}…`;
    try {
      const id = Math.random().toString(36).slice(2) + Date.now().toString(36);
      await storeUpload(id, { blob: f.slice(0, f.size, 'application/pdf'), name: f.name, at: Date.now() });
      await chrome.tabs.create({ url: chrome.runtime.getURL('viewer.html') + '?upload=' + encodeURIComponent(id) });
      window.close();
    } catch (e) {
      $('upload').disabled = false;
      $('upload').textContent = 'Upload PDF…';
      msg(`Couldn't read ${esc(f.name)}: ${esc((e && e.message) || e)}. <button class="inl" id="pv2">Open the PDF viewer</button> and drop it there.`);
      $('pv2').onclick = () => { chrome.tabs.create({ url: viewerUrl() }); window.close(); };
    }
  };
  $('openViewer').onclick = () => { chrome.tabs.create({ url: viewerUrl() }); window.close(); };
  $('shortcuts').onclick = () => { chrome.tabs.create({ url: 'chrome://extensions/shortcuts' }); window.close(); };
  $('about').onclick = () => {
    msg('Wikify extracts the article (Mozilla Readability), strips page furniture, and rebuilds it with an infobox, contents and numbered references. PDFs never leave your computer.');
  };
})();
