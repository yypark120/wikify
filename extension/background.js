// Toolbar icon: on ordinary web pages it injects the glass launcher
// (launcher.js); on pages Chrome won't let us script (chrome://, the Web Store,
// its PDF viewer, file://) it falls back to popup.html. The keyboard shortcut
// converts directly; on a PDF tab it hands the file to the viewer.
const FILES = ['readability.js', 'annotate.js', 'extract.js', 'tex.js', 'core.js', 'wiki-css.js', 'content.js'];
const looksLikePdf = (url) => /^(https?|file):/i.test(url || '') && /\.pdf($|[?#])/i.test(url || '');

async function convertTab(tab) {
  if (!tab || tab.id == null) return { error: 'No active tab.' };
  if (looksLikePdf(tab.url)) {
    await chrome.tabs.create({ url: chrome.runtime.getURL('viewer.html') + '?src=' + encodeURIComponent(tab.url), index: tab.index + 1 });
    return { ok: true, pdf: true };
  }
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: FILES });
    return { ok: true };
  } catch (e) {
    return { error: String((e && e.message) || e) };
  }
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

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!msg) return false;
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
