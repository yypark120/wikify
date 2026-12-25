// Toolbar icon: on ordinary web pages it injects the glass launcher
// (launcher.js); on pages Chrome won't let us script (chrome://, the Web Store,
// its PDF viewer, file://) it falls back to popup.html. The keyboard shortcut
// converts directly; on a PDF tab it hands the file to the viewer.
const FILES = ['readability.js', 'annotate.js', 'extract.js', 'tex.js', 'core.js', 'wiki-css.js', 'content.js'];
const looksLikePdf = (url) => /^(https?|file):/i.test(url || '') && /\.pdf($|[?#])/i.test(url || '');

async function convertTab(tab) {
  if (!tab || tab.id == null) return { error: 'No active tab.' };
  if (looksLikePdf(tab.url) || await isPdfTab(tab)) {
    // Read the PDF from inside its own tab while the toolbar click or shortcut gives access to it.
    // That request is same-origin with the site's cookies, so no per-site permission prompt is needed.
    const id = await grabPdf(tab).catch(() => null);
    const q = id ? '?upload=' + encodeURIComponent(id) : '?src=' + encodeURIComponent(tab.url);
    await chrome.tabs.create({ url: chrome.runtime.getURL('viewer.html') + q, index: tab.index + 1 });
    return { ok: true, pdf: true };
  }
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: FILES });
    return { ok: true };
  } catch (e) {
    return { error: String((e && e.message) || e) };
  }
}

// Chrome's PDF viewer reports the document's content type; arxiv.org/pdf/... has no .pdf suffix.
async function isPdfTab(tab) {
  if (!/^https?:/i.test(tab.url || '')) return false;
  try {
    const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => document.contentType });
    return r && r.result === 'application/pdf';
  } catch (_) { return false; }
}
async function grabPdf(tab) {
  const [r] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: async () => {
      const res = await fetch(location.href, { credentials: 'include' });
      if (!res.ok) return null;
      const buf = new Uint8Array(await res.arrayBuffer());
      if (buf.length > 60e6) return null;
      let bin = '';
      for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
      return btoa(bin);
    },
  });
  if (!r || !r.result) return null;
  const id = 'tab-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  let name = new URL(tab.url).pathname.split('/').pop() || 'document';
  try { name = decodeURIComponent(name); } catch (_) { /* a stray % in the path: keep it as written */ }
  name = name.replace(/(\.pdf)?$/i, '.pdf');
  await storeUpload(id, { blob: new Blob([fromB64(r.result)], { type: 'application/pdf' }), name, src: tab.url, at: Date.now() });
  return id;
}

chrome.commands.onCommand.addListener(async (cmd) => {
  if (cmd !== 'convert') return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const r = await convertTab(tab);
  if (r.error && tab) {
    chrome.action.setBadgeBackgroundColor({ tabId: tab.id, color: '#c0392b' });
    chrome.action.setBadgeText({ tabId: tab.id, text: '!' });
    setTimeout(() => chrome.action.setBadgeText({ tabId: tab.id, text: '' }), 2500);
  }
});

const viewerUrl = (src) => chrome.runtime.getURL('viewer.html') + (src ? '?src=' + encodeURIComponent(src) : '');
const canLaunch = (u) => /^https?:\/\//i.test(u || '') && !looksLikePdf(u) &&
  !/^https:\/\/(chromewebstore\.google\.com|chrome\.google\.com\/webstore)\//i.test(u || '');

// Without the "tabs" permission tab.url is hidden here, so every tab starts with
// no popup (the click reaches onClicked, which does see the URL via activeTab).
// A tab that can't take the panel falls back to popup.html until it navigates.
const resetPopup = (tabId) => chrome.action.setPopup({ tabId, popup: '' }).catch(() => {});
chrome.tabs.onUpdated.addListener((tabId, info) => { if (info.status === 'loading') resetPopup(tabId); });
chrome.runtime.onInstalled.addListener(() => { chrome.tabs.query({}).then((ts) => ts.forEach((t) => resetPopup(t.id)), () => {}); });
chrome.runtime.onStartup.addListener(() => { chrome.tabs.query({}).then((ts) => ts.forEach((t) => resetPopup(t.id)), () => {}); });

async function nativePopup(tab) {
  await chrome.action.setPopup({ tabId: tab.id, popup: 'popup.html' }).catch(() => {});
  chrome.action.openPopup({ windowId: tab.windowId }).catch(() => chrome.action.openPopup().catch(() => {}));
}
chrome.action.onClicked.addListener(async (tab) => {
  if (!canLaunch(tab.url)) return nativePopup(tab);
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['launcher.js'] });
  } catch (e) {
    nativePopup(tab);
  }
});

// Uploads from the launcher arrive as base64 chunks; once complete the file is
// stored in the extension's IndexedDB (shared with viewer.html) and the viewer
// opens with ?upload=<id>. Keeping it out of memory survives a worker restart.
const pending = new Map();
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
    const st = tx.objectStore('uploads');
    // drop leftovers older than a day (a viewer tab that never opened)
    const cut = Date.now() - 864e5;
    st.openCursor().onsuccess = (e) => { const c = e.target.result; if (!c) return; if ((c.value.at || 0) < cut) c.delete(); c.continue(); };
    st.put(rec, id);
    tx.oncomplete = res;
    tx.onerror = () => rej(tx.error);
  });
  db.close();
}
const fromB64 = (s) => { const bin = atob(s); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!msg) return false;
  if (msg.type === 'check-updates') { checkUpdates({ force: !!msg.force }).then(reply, () => reply(null)); return true; }
  if (msg.type === 'upload-chunk' && typeof msg.id === 'string' && typeof msg.data === 'string') {
    if (!pending.has(msg.id)) pending.set(msg.id, []);
    pending.get(msg.id)[msg.i] = fromB64(msg.data);
    reply({ ok: true });
    return false;
  }
  if (msg.type === 'upload-open' && typeof msg.id === 'string') {
    const parts = pending.get(msg.id);
    pending.delete(msg.id);
    if (!parts || parts.length !== msg.n || parts.some((p) => !p)) { reply({ error: 'the file arrived incomplete' }); return false; }
    const blob = new Blob(parts, { type: 'application/pdf' });
    storeUpload(msg.id, { blob, name: String(msg.name || 'document.pdf'), at: Date.now() })
      .then(() => chrome.tabs.create({ url: chrome.runtime.getURL('viewer.html') + '?upload=' + encodeURIComponent(msg.id), index: sender.tab ? sender.tab.index + 1 : undefined }))
      .then(() => reply({ ok: true }), (e) => reply({ error: String((e && e.message) || e) }));
    return true;
  }
  if (msg.type === 'convert') {
    chrome.tabs.get(msg.tabId).then(convertTab).then(reply, (e) => reply({ error: String(e) }));
    return true;
  }
  if (msg.type === 'convert-here' && sender.tab) {
    convertTab(sender.tab).then(reply, (e) => reply({ error: String(e) }));
    return true;
  }
  if (msg.type === 'open-viewer') {
    chrome.tabs.create({ url: viewerUrl(msg.src), index: sender.tab ? sender.tab.index + 1 : undefined });
    return false;
  }
  if (msg.type === 'open-shortcuts') {
    chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
    return false;
  }
  return false;
});

// ---------- updates ----------
// Wikify is installed from a Git clone. Two checks: newer files in the extension's folder (after `git pull`)
// mean it should reload itself; and a newer version on GitHub's main branch means the menu should say so.
const REPO = 'yypark120/wikify';
const cmpVersion = (a = '', b = '') => {
  const p = (v) => String(v).replace(/^v/i, '').split(/[.+-]/).slice(0, 3).map((n) => parseInt(n, 10) || 0);
  const x = p(a), y = p(b);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0) ? 1 : -1;
  return 0;
};
async function checkUpdates({ force = false } = {}) {
  if (chrome.runtime.getManifest().update_url) return { status: 'store' };
  const running = chrome.runtime.getManifest().version;
  try {
    const onDisk = await (await fetch(chrome.runtime.getURL('manifest.json'), { cache: 'no-store' })).json();
    if (cmpVersion(onDisk.version, running) !== 0) { chrome.runtime.reload(); return { status: 'reloading', latest: onDisk.version }; }
  } catch (_) { /* keep going */ }
  const { update } = await chrome.storage.local.get({ update: null });
  // Once GitHub has answered, it is asked at most twice a day.
  if (!force && update && update.checkedAt && Date.now() - update.checkedAt < 12 * 36e5) return update;
  let latest = '';
  try {
    const r = await fetch(`https://raw.githubusercontent.com/${REPO}/main/extension/manifest.json`, { cache: 'no-store' });
    if (r.ok) latest = String((await r.json()).version || '');
  } catch (_) { /* offline */ }
  // A failed check isn't saved, so it is retried next time and doesn't hide a known update.
  if (!latest) return update && update.running === running ? update : { running, latest, status: 'unknown' };
  const next = { checkedAt: Date.now(), running, latest, status: cmpVersion(latest, running) > 0 ? 'available' : 'current' };
  await chrome.storage.local.set({ update: next });
  return next;
}
chrome.runtime.onStartup.addListener(() => { checkUpdates(); });
chrome.runtime.onInstalled.addListener(() => { checkUpdates({ force: true }); });
