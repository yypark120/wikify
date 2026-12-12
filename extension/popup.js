const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const viewerUrl = (src) => chrome.runtime.getURL('viewer.html') + (src ? '?src=' + encodeURIComponent(src) : '');
const looksLikePdf = (url) => /^(https?|file):/i.test(url || '') && /\.pdf($|[?#])/i.test(url || '');
const scriptable = (url) => /^(https?|file):/i.test(url || '') &&
  !/^https:\/\/(chromewebstore\.google\.com|chrome\.google\.com\/webstore)\//i.test(url || '');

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
  $('upload').onclick = () => { chrome.tabs.create({ url: viewerUrl() }); window.close(); };
  $('openViewer').onclick = $('upload').onclick;
  $('shortcuts').onclick = () => { chrome.tabs.create({ url: 'chrome://extensions/shortcuts' }); window.close(); };
  $('about').onclick = () => {
    msg('Wikify extracts the article (Mozilla Readability), strips page furniture, and rebuilds it with an infobox, contents and numbered references. PDFs never leave your computer.');
  };
})();
