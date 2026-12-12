// Toolbar menu as an on-page glass panel, the same component as Formerly's
// launcher: pinned under the toolbar icon, translucent with backdrop blur,
// theme follows the page on Auto. Injected by background.js on each click;
// a second click (or Esc, or a click outside) closes it.
(() => {
  if (window.__wikifyLauncher) { window.__wikifyLauncher.toggle(); return; }

  const CSS = `
:host{all:initial}
.wrap{--glass:rgba(250,250,252,.74);--glass2:rgba(118,118,128,.1);--glass3:rgba(118,118,128,.18);--edge:rgba(255,255,255,.7);--sheen:rgba(255,255,255,.55);--ink:#1d1d1f;--ink2:#424245;--ink3:#6e6e73;--rule:rgba(0,0,0,.09);--bad:#c0392b;--btn:#1d1d1f;--btnfg:#fff;
  --shadow:0 0 0 .5px rgba(0,0,0,.1),0 1px 0 rgba(255,255,255,.8) inset,0 18px 44px -10px rgba(20,20,50,.3);
  --blur:blur(28px) saturate(1.9);
  --sans:-apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",system-ui,sans-serif;--mono:ui-monospace,"SF Mono",Menlo,monospace;--ease:cubic-bezier(.2,.8,.2,1)}
.wrap.dark{--glass:rgba(38,38,44,.74);--glass2:rgba(118,118,128,.24);--glass3:rgba(118,118,128,.36);--edge:rgba(255,255,255,.12);--sheen:rgba(255,255,255,.07);--ink:#f5f5f7;--ink2:#d1d1d6;--ink3:#aeaeb2;--rule:rgba(255,255,255,.1);--bad:#ff8a80;--btn:#f5f5f7;--btnfg:#1c1c1e;
  --shadow:0 0 0 .5px rgba(0,0,0,.5),0 1px 0 rgba(255,255,255,.08) inset,0 18px 44px -10px rgba(0,0,0,.65)}
.p{position:fixed;right:16px;top:12px;z-index:2147483647;font:400 13px/1.45 var(--sans);color:var(--ink);-webkit-font-smoothing:antialiased;
  background:linear-gradient(160deg,var(--sheen),transparent 40%),var(--glass);-webkit-backdrop-filter:var(--blur);backdrop-filter:var(--blur);border:1px solid var(--edge);box-shadow:var(--shadow);
  width:340px;max-height:min(72vh,640px);display:flex;flex-direction:column;border-radius:16px;overflow:hidden;padding-bottom:4px;animation:in .25s var(--ease)}
@keyframes in{from{opacity:0;transform:translateY(6px)}}
.hd{display:flex;align-items:center;gap:8px;padding:13px 12px 9px 16px}.hd b{flex:1;font-size:14px;font-weight:600;letter-spacing:-.01em}
.ib{border:0;background:none;color:var(--ink3);font:500 17px/1 var(--sans);cursor:pointer;padding:4px 7px;border-radius:8px;transition:background .2s var(--ease)}.ib:hover{background:var(--glass2);color:var(--ink)}
.lb{padding:2px 14px 10px;overflow:auto}
.ver{font:500 11px var(--mono);color:var(--ink3)}
.seg{display:flex;padding:2px;border-radius:7px;background:var(--glass2);box-shadow:0 0 0 1px var(--rule)}
.seg button{border:0;background:none;padding:4px 8px;font:600 11px/1 var(--sans);color:var(--ink3);border-radius:7px;cursor:pointer}
.seg button:hover{color:var(--ink)}.seg button[aria-pressed=true]{background:var(--glass3);color:var(--ink);box-shadow:0 0 0 1px var(--rule)}
.card{background:var(--glass2);border-radius:12px;box-shadow:0 0 0 1px var(--rule);padding:10px 12px;margin:2px 0 4px}
.card .t{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.card .m{color:var(--ink3);font-size:12.5px}.card .m b{color:var(--ink2)}
.lab{display:block;font:600 12px/1.2 var(--sans);color:var(--ink2);margin:12px 0 6px}
.row{display:flex;gap:6px}
.btn{font:600 13px/1 var(--sans);cursor:pointer;border-radius:7px;border:0;box-shadow:0 0 0 1px var(--rule);background:var(--glass2);color:var(--ink);padding:8px 12px;transition:background .2s var(--ease)}.btn:hover{background:var(--glass3)}
.row .btn.wide{flex:1;text-align:left;padding:9px 10px}
.go{display:flex;width:100%;margin-top:10px;padding:0;border:0;border-radius:7px;background:var(--btn);color:var(--btnfg);cursor:pointer;overflow:hidden;font:600 13.5px/1 var(--sans);letter-spacing:-.01em}
.go span{flex:1;padding:12px 14px;text-align:left}.go kbd{padding:12px;border-left:1px solid color-mix(in srgb,var(--btnfg) 20%,transparent);font:500 12px/1 var(--mono);opacity:.65}
.go:disabled{opacity:.6;cursor:default}
.out{margin-top:10px}.out[hidden]{display:none}.out .il{font:inherit;font-weight:600;color:var(--ink);background:none;border:0;padding:0;cursor:pointer;text-decoration:underline;text-underline-offset:2px}
.lf{margin-top:10px;padding-top:9px;border-top:1px solid var(--rule);font-size:11.5px;color:var(--ink3)}.lf kbd{font:500 11px var(--mono);border-radius:5px;box-shadow:0 0 0 1px var(--rule);padding:1px 5px}
.lf.menus{display:flex;align-items:center;justify-content:flex-start;gap:9px;white-space:nowrap}
.lnk{font:inherit;font-weight:500;color:var(--ink2);background:none;border:0;border-radius:5px;padding:2px 4px;margin:-2px 0;text-decoration:none;cursor:pointer;transition:color .15s var(--ease),background .15s var(--ease)}
.lnk:hover{color:var(--ink);background:var(--glass2)}
button:focus-visible{outline:3px solid rgba(10,100,214,.45);outline-offset:1px}
@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
@media (prefers-reduced-transparency:reduce){.p{background:var(--glass3);-webkit-backdrop-filter:none;backdrop-filter:none}}`;

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // Auto follows the page background: dark glass over a white page reads as a black slab.
  const pageIsDark = () => {
    for (const el of [document.body, document.documentElement]) {
      if (!el) continue;
      const m = getComputedStyle(el).backgroundColor.match(/[\d.]+/g);
      if (m && (m[3] === undefined || +m[3] > 0.5)) return 0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2] < 128;
    }
    return false;
  };
  const send = (msg) => chrome.runtime.sendMessage(msg).catch((e) => ({ error: String(e) }));

  // Extension messages are JSON, so the file goes to the background in base64 chunks.
  const MAX_UPLOAD = 200 * 2 ** 20;
  const CHUNK = 4 * 2 ** 20;
  const b64 = (blob) => new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).slice(String(r.result).indexOf(',') + 1));
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });
  async function uploadPdf(file, progress) {
    const id = Math.random().toString(36).slice(2) + Date.now().toString(36);
    const n = Math.max(1, Math.ceil(file.size / CHUNK));
    for (let i = 0; i < n; i++) {
      const r = await send({ type: 'upload-chunk', id, i, data: await b64(file.slice(i * CHUNK, (i + 1) * CHUNK)) });
      if (!r || !r.ok) return r;
      progress((i + 1) / n);
    }
    return send({ type: 'upload-open', id, n, name: file.name, size: file.size });
  }

  let L = null;
  let theme = 'auto';
  const isDark = () => theme === 'dark' || (theme === 'auto' && pageIsDark());

  function close() {
    if (!L) return;
    document.removeEventListener('mousedown', L.out, true);
    document.removeEventListener('keydown', L.key, true);
    L.host.remove();
    L = null;
  }

  async function open() {
    theme = (await chrome.storage.local.get({ theme: 'auto' }).catch(() => ({ theme: 'auto' }))).theme;
    const version = chrome.runtime.getManifest().version;
    const host = document.createElement('div');
    host.id = '__wikify_launcher__';
    const sh = host.attachShadow({ mode: 'closed' });
    const hostName = location.hostname.replace(/^www\./, '');
    const viewing = !!document.getElementById('__wikify_host__');
    sh.innerHTML = `<style>${CSS}</style><div class="wrap${isDark() ? ' dark' : ''}"><div class="p" role="dialog" aria-label="Wikify">
      <div class="hd"><b>Wikify</b><div class="seg" role="group" aria-label="Theme"><button data-t="auto">Auto</button><button data-t="light">Light</button><button data-t="dark">Dark</button></div><span class="ver">v${esc(version)}</span><button class="ib x" title="Close" aria-label="Close">×</button></div>
      <div class="lb">
        <div class="card"><div class="t" title="${esc(document.title)}">${esc(document.title || hostName)}</div><div class="m">${esc(hostName || 'Local file')} · <b>Web page</b></div></div>
        <span class="lab">PDF</span>
        <div class="row"><button class="btn wide up" title="Open a PDF from your computer">Upload PDF…</button></div>
        <input type="file" class="file" accept="application/pdf,.pdf" hidden>
        <button class="go"><span>${viewing ? 'Back to the page' : 'Convert this page'}</span><kbd>⌥⇧W</kbd></button>
        <div class="card out" hidden></div>
        <div class="lf"><kbd>⌥⇧W</kbd> convert · <kbd>Esc</kbd> back · PDFs stay local</div>
        <div class="lf menus"><button class="lnk sc">Shortcuts</button><span>·</span><button class="lnk pv">PDF viewer</button><span>·</span><button class="lnk ab">About</button></div>
      </div></div></div>`;
    const $ = (q) => sh.querySelector(q);
    const wrap = $('.wrap');
    const syncSeg = () => sh.querySelectorAll('.seg button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.t === theme)));
    sh.querySelectorAll('.seg button').forEach((b) => (b.onclick = () => {
      theme = b.dataset.t;
      chrome.storage.local.set({ theme }).catch(() => {});
      wrap.classList.toggle('dark', isDark());
      syncSeg();
    }));
    syncSeg();
    const msg = (html, wire) => { const o = $('.out'); o.hidden = false; o.innerHTML = html; if (wire) wire(); };
    $('.x').onclick = close;
    $('.go').onclick = async () => {
      const go = $('.go');
      go.disabled = true;
      go.firstChild.textContent = viewing ? 'Closing…' : 'Converting…';
      const r = await send({ type: 'convert-here' });
      if (r && r.ok) return close();
      go.disabled = false;
      go.firstChild.textContent = 'Convert this page';
      msg(`Couldn't read this page. <button class="il asPdf">Open it as a PDF</button>`);
      $('.asPdf').onclick = () => { send({ type: 'open-viewer', src: location.href }); close(); };
    };
    // Upload PDF: pick the file here, hand it to the extension, then open the viewer tab.
    $('.up').onclick = () => $('.file').click();
    $('.file').onchange = async (e) => {
      const f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!f) return;
      if (!/pdf$/i.test(f.type) && !/\.pdf$/i.test(f.name)) return msg(`<b>${esc(f.name)}</b> isn't a PDF.`);
      if (f.size > MAX_UPLOAD) return msg(`<b>${esc(f.name)}</b> is over ${MAX_UPLOAD / 2 ** 20} MB. <button class="il pv2">Open the PDF viewer</button> and drop it there.`, () => ($('.pv2').onclick = $('.pv').onclick));
      const up = $('.up');
      up.disabled = true;
      try {
        const r = await uploadPdf(f, (pct) => { up.textContent = `Reading ${f.name}… ${Math.round(pct * 100)}%`; });
        if (r && r.ok) return close();
        throw new Error((r && r.error) || 'no reply');
      } catch (err) {
        up.disabled = false;
        up.textContent = 'Upload PDF…';
        msg(`Couldn't hand the file to Wikify (${esc(String(err.message || err))}). <button class="il pv2">Open the PDF viewer</button> and drop it there.`, () => ($('.pv2').onclick = $('.pv').onclick));
      }
    };
    $('.pv').onclick = () => { send({ type: 'open-viewer' }); close(); };
    $('.sc').onclick = () => { send({ type: 'open-shortcuts' }); close(); };
    $('.ab').onclick = () => msg('Wikify extracts the article (Mozilla Readability), strips page furniture, and rebuilds it with an infobox, contents and numbered references. PDFs never leave your computer.');
    const out = (e) => { if (!e.composedPath().includes(host)) close(); };
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    document.addEventListener('mousedown', out, true);
    document.addEventListener('keydown', key, true);
    L = { host, sh, out, key };
    document.documentElement.appendChild(host);
    $('.go').focus({ preventScroll: true });
  }

  window.__wikifyLauncher = { toggle: () => (L ? close() : open().catch((e) => console.warn('[wikify]', e))) };
  chrome.storage.onChanged.addListener((c, area) => {
    if (area !== 'local' || !c.theme || !L) return;
    theme = c.theme.newValue || 'auto';
    const w = L.sh.querySelector('.wrap');
    if (w) w.classList.toggle('dark', isDark());
    L.sh.querySelectorAll('.seg button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.t === theme)));
  });
  window.__wikifyLauncher.toggle();
})();
