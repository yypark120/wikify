// Injected into the active tab (after readability.js, annotate.js, extract.js,
// core.js and wiki-css.js). Toggles the Wikipedia-style overlay.
(async () => {
  'use strict';
  const HOST_ID = '__wikify_host__';
  const existing = document.getElementById(HOST_ID);
  if (existing) {
    if (typeof self.__wikifyClose === 'function') self.__wikifyClose();
    else existing.remove();
    return;
  }

  const toast = (msg) => {
    const t = document.createElement('div');
    t.style.cssText = 'all:initial;display:block;position:fixed;z-index:2147483647;top:16px;right:16px;' +
      'background:#1d1d1f;color:#fff;font:500 13px/1.4 -apple-system,BlinkMacSystemFont,system-ui,sans-serif;' +
      'padding:10px 14px;border-radius:10px;box-shadow:0 10px 30px -8px rgba(0,0,0,.45)';
    t.textContent = msg;
    document.documentElement.append(t);
    setTimeout(() => t.remove(), 3500);
  };

  let input = null;
  try {
    input = self.WikifyExtract(self.WikifyAnnotate(document), location.href);
  } catch (e) {
    console.warn('[wikify]', e);
  }
  if (!input) {
    toast('Wikify: no article found on this page.');
    return;
  }

  let prefs = { theme: 'auto', size: 'standard', width: 'standard' };
  try { const o = await chrome.storage.local.get({ theme: 'auto', textSize: 'standard', pageWidth: 'standard' }); prefs = { theme: o.theme, size: o.textSize, width: o.pageWidth }; } catch (_) { /* default */ }

  const html = document.documentElement;
  const prevOverflow = html.style.getPropertyValue('overflow');
  const prevPriority = html.style.getPropertyPriority('overflow');
  const host = document.createElement('div');
  host.id = HOST_ID;
  ['all:initial', 'display:block', 'position:fixed', 'inset:0', 'z-index:2147483647']
    .forEach((d) => { const [k, v] = d.split(':'); host.style.setProperty(k, v, 'important'); });
  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = self.__WIKIFY_CSS || '';

  // With the toolbar menu open, Esc belongs to the menu (launcher.js).
  const onKey = (e) => { if (e.key === 'Escape' && !document.getElementById('__wikify_launcher__')) { e.stopPropagation(); close(); } };
  function close() {
    window.removeEventListener('keydown', onKey, true);
    host.remove();
    html.style.setProperty('overflow', prevOverflow, prevPriority);
    delete self.__wikifyClose;
  }

  const root = self.WikifyCore.build(input, {
    doc: document,
    prefs,
    onClose: close,
    onViewOriginal: close,
    onPrint: (title) => {
      // print only the overlay: hide the page under it and let the overlay flow as a document
      const st = document.createElement('style');
      st.textContent = '@media print { html > body { display: none !important; } }';
      document.documentElement.append(st);
      const saved = ['position', 'inset', 'overflow'].map((k) => [k, host.style.getPropertyValue(k), host.style.getPropertyPriority(k)]);
      const htmlOverflow = [html.style.getPropertyValue('overflow'), html.style.getPropertyPriority('overflow')];
      host.style.setProperty('position', 'static', 'important');
      host.style.setProperty('inset', 'auto', 'important');
      html.style.setProperty('overflow', 'visible', 'important');
      const prevTitle = document.title;
      document.title = title; // Save as PDF suggests this as the file name
      const done = () => {
        window.removeEventListener('afterprint', done);
        st.remove();
        saved.forEach(([k, v, pr]) => (v ? host.style.setProperty(k, v, pr) : host.style.removeProperty(k)));
        html.style.setProperty('overflow', htmlOverflow[0], htmlOverflow[1]);
        document.title = prevTitle;
      };
      window.addEventListener('afterprint', done);
      window.print();
    },
    onPrefs: (p) => { try { chrome.storage.local.set({ theme: p.theme, textSize: p.size, pageWidth: p.width }); } catch (_) { /* ignore */ } },
  });
  self.WikifyCore.remember({ title: input.title || document.title, url: location.href, kind: 'page', words: root.__wikifyWords });
  shadow.append(style, root);
  self.__wikifyClose = close;
  window.addEventListener('keydown', onKey, true);
  html.style.setProperty('overflow', 'hidden', 'important');
  document.documentElement.append(host);
  root.focus({ preventScroll: true });
  if (root.__wikifySpy) root.__wikifySpy();
})();
