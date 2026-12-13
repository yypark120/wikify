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

// Wait for the tab to open before closing: closing the popup first can drop the request,
// which is why these buttons sometimes needed a second click.
async function openTab(url) {
  try { await chrome.tabs.create({ url }); } finally { window.close(); }
}

(async () => {
  $('ver').textContent = chrome.runtime.getManifest().version;
  // Bind the buttons that don't depend on the tab before any await, so an early click isn't lost.
  $('dash').onclick = () => openTab(viewerUrl());
  $('shortcuts').onclick = () => openTab('chrome://extensions/shortcuts');

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const url = (tab && tab.url) || '';
  let host = '';
  try { host = new URL(url).hostname.replace(/^www\./, ''); } catch (_) { /* not a web page */ }
  const isPdf = looksLikePdf(url);
  const canRun = tab && tab.id != null && (scriptable(url) || isPdf);

  $('tab').innerHTML = canRun
    ? `<div class="t" title="${esc(tab.title)}">${esc(tab.title || host)}</div><div class="m">${esc(host || 'Local file')} · <b>${isPdf ? 'PDF' : 'Web page'}</b></div>`
    : `<span class="mut">Browser pages and the Web Store can't be converted. Upload a PDF instead.</span>`;
  // Reading time, as the converted page's infobox counts it (230 words a minute), after the source line.
  if (canRun && !isPdf) {
    chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => (document.body ? document.body.innerText.split(/\s+/).filter(Boolean).length : 0) })
      .then(([r]) => {
        const words = (r && r.result) || 0;
        if (words < 150) return;
        $('tab').querySelector('.m')?.insertAdjacentText('beforeend', ` · ${Math.max(1, Math.round(words / 230))} min read`);
      }, () => {});
  }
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
    $('asPdf').onclick = () => openTab(viewerUrl(url));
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
      $('upload').textContent = 'Upload a PDF…';
      msg(`Couldn't read ${esc(f.name)}: ${esc((e && e.message) || e)}. <button class="inl" id="pv2">Open the PDF viewer</button> and drop it there.`);
      $('pv2').onclick = () => openTab(viewerUrl());
    }
  };
  // A newer version on GitHub.
  chrome.runtime.sendMessage({ type: 'check-updates' }).then((u) => {
    if (!u || u.status !== 'available') return;
    $('upd').hidden = false;
    $('upd').innerHTML = `Version ${esc(u.latest)} is out · <a href="https://github.com/yypark120/wikify#update" target="_blank" rel="noopener">How to update</a>`;
  }, () => {});
  $('about').onclick = () => {
    msg('Wikify pulls the article out of the page (Mozilla Readability), drops the ads and page furniture, and rebuilds it with an infobox, a contents list and numbered references. PDFs are read on this computer and never uploaded.');
  };
})();
