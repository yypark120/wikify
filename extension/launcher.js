// Toolbar menu as an on-page glass panel, the same component as Formerly's
// launcher: translucent with backdrop blur, theme follows the page on Auto.
// It opens under the toolbar icon or in whichever of six spots it was dragged to.
// Injected by background.js on each click; a second click (or Esc, or a click outside) closes it.
(() => {
  if (window.__wikifyLauncher) { window.__wikifyLauncher.toggle(); return; }

  const CSS = `
:host{all:initial}
.wrap{--glass:rgba(250,250,247,.88);--glass2:rgba(32,33,34,.06);--glass3:rgba(32,33,34,.11);--edge:rgba(255,255,255,.8);--sheen:rgba(255,255,255,.5);--ink:#202122;--ink2:#404244;--ink3:#54595d;--rule:rgba(32,33,34,.12);--bad:#bf3c2c;--btn:#3366cc;--btnfg:#fff;--link:#3366cc;--sticker:#3366cc;--sticker-ink:#fff;
  --shadow:0 0 0 .5px rgba(32,33,34,.16),0 1px 0 rgba(255,255,255,.85) inset,0 20px 46px -12px rgba(32,33,34,.35);
  --blur:blur(28px) saturate(1.5);
  --sans:-apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;--serif:"Linux Libertine","Georgia","Times",serif;--mono:ui-monospace,"SF Mono",Menlo,monospace;--ease:cubic-bezier(.2,.8,.2,1)}
.wrap.dark{--glass:rgba(27,31,36,.88);--glass2:rgba(234,236,240,.07);--glass3:rgba(234,236,240,.13);--edge:rgba(255,255,255,.1);--sheen:rgba(255,255,255,.05);--ink:#eaecf0;--ink2:#c8ccd1;--ink3:#a2a9b1;--rule:rgba(234,236,240,.12);--bad:#fd7865;--btn:#88a3e8;--btnfg:#101418;--link:#88a3e8;--sticker:#88a3e8;--sticker-ink:#101418;
  --shadow:0 0 0 .5px rgba(0,0,0,.5),0 1px 0 rgba(255,255,255,.06) inset,0 20px 46px -12px rgba(0,0,0,.7)}
.p{position:fixed;right:16px;top:12px;z-index:2147483647;font:400 13px/1.45 var(--sans);color:var(--ink);-webkit-font-smoothing:antialiased;
  background:linear-gradient(160deg,var(--sheen),transparent 40%),var(--glass);-webkit-backdrop-filter:var(--blur);backdrop-filter:var(--blur);border:1px solid var(--edge);box-shadow:var(--shadow);
  width:340px;max-height:min(72vh,640px);display:flex;flex-direction:column;border-radius:22px;overflow:hidden;padding-bottom:4px;animation:in .25s var(--ease)}
@keyframes in{from{opacity:0;transform:translateY(6px)}}
.hd{display:flex;align-items:center;gap:8px;padding:13px 12px 9px 16px;cursor:grab;touch-action:none;user-select:none}.hd:focus-visible{outline:3px solid rgba(10,100,214,.45);outline-offset:-3px;border-radius:22px 22px 0 0}.hd b{flex:1;font:400 19px/1 var(--serif);letter-spacing:.01em}
.ib{border:0;background:none;color:var(--ink3);font:500 17px/1 var(--sans);cursor:pointer;padding:4px 7px;border-radius:8px;transition:background .2s var(--ease)}.ib:hover{background:var(--glass2);color:var(--ink)}
.lb{padding:2px 14px 10px;overflow:auto}
.ver{font:500 11px var(--sans);color:var(--ink3)}
.seg{display:flex;padding:2px;border-radius:7px;background:var(--glass2);box-shadow:0 0 0 1px var(--rule)}
.seg button{border:0;background:none;padding:4px 8px;font:600 11px/1 var(--sans);color:var(--ink3);border-radius:7px;cursor:pointer}
.seg button:hover{color:var(--ink)}.seg button[aria-pressed=true]{background:var(--glass3);color:var(--ink);box-shadow:0 0 0 1px var(--rule)}
.card{position:relative;background:var(--glass2);border-radius:16px;box-shadow:0 0 0 1px var(--rule);padding:12px 14px;margin:2px 0 4px}.card.has-st{padding-right:74px}
.card .t{font:400 17px/1.25 var(--serif);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.card .m{margin-top:4px}.card .m{color:var(--ink3);font-size:12.5px}.card .m b{color:var(--ink2)}
.lab{display:block;font:600 12px/1.2 var(--sans);color:var(--ink2);margin:12px 0 6px}
.row{display:flex;gap:6px}
.btn{font:600 13px/1 var(--sans);cursor:pointer;border-radius:999px;border:0;box-shadow:0 0 0 1px var(--rule);background:var(--glass2);color:var(--ink);padding:8px 12px;transition:background .2s var(--ease)}.btn:hover{background:var(--glass3)}
.row .btn.wide{flex:1;text-align:left;padding:9px 14px}
.dash{display:flex;align-items:center;gap:10px;width:100%;margin-top:8px;padding:10px 12px;border:0;border-radius:14px;background:var(--glass2);box-shadow:0 0 0 1px var(--rule);color:var(--ink);cursor:pointer;text-align:left;font:400 13px/1.3 var(--sans);transition:background .2s var(--ease)}
.dash:hover{background:var(--glass3)}.dash svg{flex:none;width:30px;height:30px;padding:6px;border-radius:9px;background:var(--btn);color:var(--btnfg)}
.dash b{display:block;font:400 16px/1.2 var(--serif)}.dash small{color:var(--ink3);font-size:12px}.dash i{margin-left:auto;font-style:normal;color:var(--ink3)}
.go{display:flex;width:100%;margin-top:8px;padding:0;border:0;border-radius:999px;background:var(--btn);color:var(--btnfg);cursor:pointer;overflow:hidden;font:600 13.5px/1 var(--sans);letter-spacing:-.01em}
.go span{flex:1;padding:12px 16px;text-align:left}.go kbd{padding:12px;border-left:1px solid color-mix(in srgb,var(--btnfg) 20%,transparent);font:500 12px/1 var(--mono);opacity:.65}
.go:disabled{opacity:.6;cursor:default}
.out{margin-top:10px}.out[hidden]{display:none}.out .il{font:inherit;font-weight:600;color:var(--ink);background:none;border:0;padding:0;cursor:pointer;text-decoration:underline;text-underline-offset:2px}
.lf{margin-top:10px;padding-top:9px;border-top:1px solid var(--rule);font-size:11.5px;color:var(--ink3)}.lf kbd{font:500 11px var(--mono);border-radius:5px;box-shadow:0 0 0 1px var(--rule);padding:1px 5px}
.lf.menus{display:flex;align-items:center;justify-content:flex-start;gap:9px;white-space:nowrap}
.lnk{font:inherit;font-weight:500;color:var(--link);background:none;border:0;border-radius:999px;padding:2px 4px;margin:-2px 0;text-decoration:none;cursor:pointer;transition:color .15s var(--ease),background .15s var(--ease)}
.lnk:hover{color:var(--ink);background:var(--glass2)}
button:focus-visible{outline:3px solid rgba(10,100,214,.45);outline-offset:1px}
.sticker{position:absolute;right:-8px;top:-12px;width:74px;height:74px;display:grid;place-items:center;transform:rotate(9deg);filter:drop-shadow(0 2px 0 rgba(32,33,34,.18));pointer-events:none}
.sticker svg{position:absolute;inset:0;width:100%;height:100%;fill:var(--sticker)}
.sticker span{position:relative;font:700 11.5px/1.08 var(--sans);color:var(--sticker-ink);text-align:center;max-width:52px;letter-spacing:-.01em}
.upd{margin:10px 0 0;font-size:12px;color:var(--ink2)}.upd a{color:var(--link);font-weight:600;text-decoration:none}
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

  // Where the menu sits: one of six spots (top, middle or bottom, on the left or right), saved for next time.
  // Drag it by the title bar (the six spots show while dragging), or focus the title bar and use the arrow keys.
  const M = 16, SPOTS = ['top', 'middle', 'bottom'].flatMap((v) => ['left', 'right'].map((side) => ({ side, v })));
  let pos = { side: 'right', v: 'top' };
  const corner = (p, w, h) => ({ x: p.side === 'left' ? M : innerWidth - M - w, y: p.v === 'top' ? 12 : p.v === 'bottom' ? innerHeight - M - h : Math.max(M, (innerHeight - h) / 2) });
  const place = (el) => { const c = corner(pos, el.offsetWidth, el.offsetHeight); Object.assign(el.style, { left: c.x + 'px', top: c.y + 'px', right: 'auto', bottom: 'auto' }); };
  const save = () => chrome.storage.local.set({ menuPos: pos }).catch(() => {});
  function placeable(el, handle, root) {
    place(el);
    let start = null, dragging = false, slots = null, best = null, off = null;
    handle.addEventListener('pointerdown', (e) => { if (e.button || e.target.closest('button')) return; start = { x: e.clientX, y: e.clientY }; dragging = false; handle.setPointerCapture(e.pointerId); });
    handle.addEventListener('pointermove', (e) => {
      if (!start) return;
      if (!dragging) {
        if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < 5) return;
        dragging = true; handle.style.cursor = 'grabbing';
        const r = el.getBoundingClientRect(); off = { x: start.x - r.left, y: start.y - r.top, w: r.width, h: r.height };
        el.style.transition = 'none'; el.style.animation = 'none';
        slots = document.createElement('div');
        slots.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483646';
        slots.innerHTML = SPOTS.map((p) => { const c = corner(p, off.w, off.h); return `<i style="position:fixed;left:${c.x}px;top:${c.y}px;width:${off.w}px;height:${off.h}px;border-radius:22px;border:2px dashed rgba(51,102,204,.7);background:rgba(51,102,204,.07);box-sizing:border-box"></i>`; }).join('');
        root.insertBefore(slots, root.firstChild);
      }
      const x = e.clientX - off.x, y = e.clientY - off.y;
      el.style.left = x + 'px'; el.style.top = y + 'px';
      let d = Infinity;
      SPOTS.forEach((p, i) => { const c = corner(p, off.w, off.h), k = Math.hypot(c.x - x, c.y - y); if (k < d) { d = k; best = p; } slots.children[i].style.background = 'rgba(51,102,204,.07)'; });
      slots.children[SPOTS.indexOf(best)].style.background = 'rgba(51,102,204,.25)';
    });
    const end = () => { if (!start) return; start = null; handle.style.cursor = ''; if (!dragging) return; dragging = false; if (slots) slots.remove(); slots = null; el.style.transition = 'left .25s cubic-bezier(.2,.8,.2,1),top .25s cubic-bezier(.2,.8,.2,1)'; pos = best || pos; save(); place(el); };
    handle.addEventListener('pointerup', end); handle.addEventListener('pointercancel', end);
    handle.addEventListener('keydown', (e) => {
      if (e.target !== handle) return;
      const V = ['top', 'middle', 'bottom'], vi = V.indexOf(pos.v);
      const next = e.key === 'ArrowUp' ? { ...pos, v: V[Math.max(0, vi - 1)] } : e.key === 'ArrowDown' ? { ...pos, v: V[Math.min(2, vi + 1)] } : e.key === 'ArrowLeft' ? { ...pos, side: 'left' } : e.key === 'ArrowRight' ? { ...pos, side: 'right' } : null;
      if (!next) return;
      e.preventDefault(); e.stopPropagation();
      el.style.transition = 'left .25s cubic-bezier(.2,.8,.2,1),top .25s cubic-bezier(.2,.8,.2,1)';
      pos = next; save(); place(el);
    });
    addEventListener('resize', () => L && place(el));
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
    const st = await chrome.storage.local.get({ theme: 'auto', menuPos: null }).catch(() => ({ theme: 'auto', menuPos: null }));
    theme = st.theme;
    if (st.menuPos && ['left', 'right'].includes(st.menuPos.side) && ['top', 'middle', 'bottom'].includes(st.menuPos.v)) pos = st.menuPos;
    const version = chrome.runtime.getManifest().version;
    const host = document.createElement('div');
    host.id = '__wikify_launcher__';
    const sh = host.attachShadow({ mode: 'closed' });
    const hostName = location.hostname.replace(/^www\./, '');
    const viewing = !!document.getElementById('__wikify_host__');
    // Reading time, as the converted page's infobox counts it (230 words a minute).
    const words = viewing || !document.body ? 0 : document.body.innerText.split(/\s+/).filter(Boolean).length;
    const minutes = words >= 150 ? Math.max(1, Math.round(words / 230)) : 0;
    sh.innerHTML = `<style>${CSS}</style><div class="wrap${isDark() ? ' dark' : ''}"><div class="p" role="dialog" aria-label="Wikify">
      <div class="hd" tabindex="0" title="Drag to move, or use the arrow keys"><b>Wikify</b><span class="ver">${esc(version)}</span><button class="ib x" title="Close" aria-label="Close">×</button></div>
      <div class="lb">
        <div class="card${minutes ? ' has-st' : ''}"><div class="t" title="${esc(document.title)}">${esc(document.title || hostName)}</div><div class="m">${esc(hostName || 'Local file')} · <b>Web page</b></div>${minutes ? `<div class="sticker" aria-hidden="true"><svg viewBox="0 0 100 100"><polygon points="50.0,1.0 57.1,9.6 66.8,4.0 70.5,14.5 81.5,12.5 81.4,23.6 92.4,25.5 88.5,36.0 98.3,41.5 91.0,50.0 98.3,58.5 88.5,64.0 92.4,74.5 81.4,76.4 81.5,87.5 70.5,85.5 66.8,96.0 57.1,90.4 50.0,99.0 42.9,90.4 33.2,96.0 29.5,85.5 18.5,87.5 18.6,76.4 7.6,74.5 11.5,64.0 1.7,58.5 9.0,50.0 1.7,41.5 11.5,36.0 7.6,25.5 18.6,23.6 18.5,12.5 29.5,14.5 33.2,4.0 42.9,9.6"/></svg><span>${minutes} min read</span></div>` : ''}</div>
        <div class="row"><button class="btn wide up" title="Open a PDF from your computer">Upload a PDF…</button></div>
        <button class="dash pv"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="6" height="8" rx="1.5"/><rect x="11" y="3" width="6" height="5" rx="1.5"/><rect x="11" y="10" width="6" height="7" rx="1.5"/><rect x="3" y="13" width="6" height="4" rx="1.5"/></svg><span><b>Dashboard</b><small>Recently read, your reading and PDFs</small></span><i>→</i></button>
        <input type="file" class="file" accept="application/pdf,.pdf" hidden>
        <button class="go"><span>${viewing ? 'Back to the page' : 'Convert this page'}</span><kbd>⌥⇧W</kbd></button>
        <div class="card out" hidden></div>
        <p class="upd" hidden></p>
        <div class="lf menus"><button class="lnk sc">Shortcuts</button><span>·</span><button class="lnk ab">About</button></div>
      </div></div></div>`;
    const $ = (q) => sh.querySelector(q);
    const wrap = $('.wrap');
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
      if (f.size > MAX_UPLOAD) return msg(`<b>${esc(f.name)}</b> is over ${MAX_UPLOAD / 2 ** 20} MB. <button class="il pv2">Open the dashboard</button> and drop it there.`, () => ($('.pv2').onclick = $('.pv').onclick));
      const up = $('.up');
      up.disabled = true;
      try {
        const r = await uploadPdf(f, (pct) => { up.textContent = `Reading ${f.name}… ${Math.round(pct * 100)}%`; });
        if (r && r.ok) return close();
        throw new Error((r && r.error) || 'no reply');
      } catch (err) {
        up.disabled = false;
        up.textContent = 'Upload a PDF…';
        msg(`Couldn't hand the file to Wikify (${esc(String(err.message || err))}). <button class="il pv2">Open the dashboard</button> and drop it there.`, () => ($('.pv2').onclick = $('.pv').onclick));
      }
    };
    send({ type: 'check-updates' }).then((u) => {
      if (!u || u.status !== 'available' || !L) return;
      const p = $('.upd'); p.hidden = false;
      p.innerHTML = `Version ${esc(u.latest)} is out · <a href="https://github.com/yypark120/wikify#update" target="_blank" rel="noopener">How to update</a>`;
    });
    $('.pv').onclick = () => { send({ type: 'open-viewer' }); close(); };
    $('.sc').onclick = () => { send({ type: 'open-shortcuts' }); close(); };
    $('.ab').onclick = () => msg('Wikify pulls the article out of the page (Mozilla Readability), drops the ads and page furniture, and rebuilds it with an infobox, a contents list and numbered references. PDFs are read on this computer and never uploaded.');
    const out = (e) => { if (!e.composedPath().includes(host)) close(); };
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    document.addEventListener('mousedown', out, true);
    document.addEventListener('keydown', key, true);
    L = { host, sh, out, key };
    document.documentElement.appendChild(host);
    placeable($('.p'), $('.hd'), sh);
    $('.go').focus({ preventScroll: true });
  }

  window.__wikifyLauncher = { toggle: () => (L ? close() : open().catch((e) => console.warn('[wikify]', e))) };
  chrome.storage.onChanged.addListener((c, area) => {
    if (area !== 'local' || !c.theme || !L) return;
    theme = c.theme.newValue || 'auto';
    const w = L.sh.querySelector('.wrap');
    if (w) w.classList.toggle('dark', isDark());
  });
  window.__wikifyLauncher.toggle();
})();
