// The dashboard around the PDF drop zone: reading counts, recently read, a rotating tip.
// Everything comes from chrome.storage.local (history is written by core.js after each conversion).
(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = (n) => n.toLocaleString('en-US');
  const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (_) { return ''; } };
  const viewerFor = (u) => chrome.runtime.getURL('viewer.html') + '?src=' + encodeURIComponent(u);

  const TIPS = [
    '…that <b>⌥⇧W</b> converts the page you are on, and pressing it again brings the original back?',
    '…that scanned PDFs are read with OCR on this computer, so the file never leaves it?',
    '…that every converted page gets an infobox, a contents list and numbered references?',
    '…that you can drop a PDF anywhere on this page, not only on the box?',
    '…that Print on a converted page saves a clean copy without ads or menus?',
    '…that the toolbar menu can move to any of six spots on the page? Drag it by its title.',
  ];
  let tip = Math.floor(Date.now() / 864e5) % TIPS.length;
  const showTip = () => { $('dyk').innerHTML = TIPS[tip % TIPS.length]; };
  $('dykNext').onclick = () => { tip++; showTip(); };
  showTip();

  $('shortcutsLink').onclick = () => chrome.runtime.sendMessage({ type: 'open-shortcuts' }).catch(() => {});

  const sinceText = $('since').textContent;
  function render(history) {
    const words = history.reduce((s, h) => s + (h.words || 0), 0);
    const minutes = Math.round(words / 230);
    $('cRead').textContent = num(history.length);
    $('cWords').textContent = words >= 10000 ? Math.round(words / 1000) + 'k' : num(words);
    $('cHours').textContent = minutes >= 120 ? (minutes / 60).toFixed(1).replace(/\.0$/, '') : num(minutes);
    $('cHoursLab').textContent = minutes >= 120 ? 'hours of reading' : 'minutes of reading';
    // core.js keeps the last 60 reads, so once the list is full the counts are not all-time totals.
    const first = history.length && new Date(Math.min(...history.map((h) => h.ts))).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });
    const lead = history.length >= 60 ? `Counts cover your last 60 reads, back to ${first}` : `Reading since ${first}`;
    $('since').textContent = history.length ? `${lead}. Open a PDF below, or press ⌥⇧W on any web page.` : sinceText;

    $('recentEmpty').hidden = history.length > 0;
    $('recentCount').textContent = history.length ? `Last ${Math.min(history.length, 8)}` : '';
    $('recent').innerHTML = history.slice(0, 8).map((h) => {
      // PDFs opened from this computer were once saved with a temporary blob: address; treat them as local.
      const web = /^https?:/i.test(h.url || '');
      const href = h.kind === 'pdf' ? (web ? viewerFor(h.url) : '') : h.url;
      const title = href ? `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(h.title || 'Untitled')}</a>` : `<span class="na" title="A local file. Drop it here again to reread it.">${esc(h.title || 'Untitled')}</span>`;
      const where = h.kind === 'pdf' && !web ? 'Local PDF' : hostOf(h.url);
      return `<li data-ts="${h.ts}">${title}<span class="m">${esc(where)}${h.words ? ' · ' + num(h.words) + ' words' : ''}</span><button class="rm" type="button" title="Remove from this list" aria-label="Remove ${esc(h.title || 'Untitled')} from recently read">×</button></li>`;
    }).join('');

    $('recentClear').hidden = !history.length;
    $('recent').querySelectorAll('.rm').forEach((b) => (b.onclick = () => forget(Number(b.closest('li').dataset.ts))));

    const week = Date.now() - 7 * 864e5;
    const thisWeek = history.filter((h) => h.ts >= week);
    const sites = {};
    history.forEach((h) => { const k = h.kind === 'pdf' ? null : hostOf(h.url); if (k) sites[k] = (sites[k] || 0) + 1; });
    const topSite = Object.entries(sites).sort((a, b) => b[1] - a[1])[0];
    const longest = history.reduce((m, h) => ((h.words || 0) > ((m && m.words) || 0) ? h : m), null);
    const rows = [
      ['This week', `${thisWeek.length} read · ${num(Math.round(thisWeek.reduce((s, h) => s + (h.words || 0), 0) / 230))} min`],
      ['Web pages', num(history.filter((h) => h.kind !== 'pdf').length)],
      ['PDFs', num(history.filter((h) => h.kind === 'pdf').length)],
      ['Most read site', topSite ? `${esc(topSite[0])} (${topSite[1]})` : '—'],
      ['Longest read', longest && longest.words ? `${esc(longest.title.slice(0, 40))}${longest.title.length > 40 ? '…' : ''} · ${num(Math.round(longest.words / 230))} min` : '—'],
    ];
    $('info').innerHTML = rows.map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('');
  }

  // Removing an item only drops it from this list; nothing else is stored about it.
  async function forget(ts) {
    const { history = [] } = await chrome.storage.local.get({ history: [] });
    await chrome.storage.local.set({ history: history.filter((h) => h.ts !== ts) });
  }
  $('recentClear').onclick = async () => {
    if (confirm('Clear everything in Recently read? Your reading counts start over too.')) await chrome.storage.local.set({ history: [] });
  };

  chrome.storage.local.get({ history: [] }).then((o) => render(o.history || []));
  chrome.storage.onChanged.addListener((c, area) => { if (area === 'local' && c.history) render(c.history.newValue || []); });
})();
