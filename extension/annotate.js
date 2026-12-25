// Clone the live document and annotate the clone with facts that only the
// rendered page knows. Readability works on markup alone, so without this it
// can't tell a hidden "Skip advertisement" link from text, or an inline <div>
// from a paragraph.
//
//   data-wk-d="i"      block tag that renders inline (keep it in the same line)
//   data-wk-fs / -fw   font size (px) / weight of short text blocks (heading hints)
//   data-wk-w          rendered width of images (drop icons and avatars)
//   removed            display:none / visibility:hidden / short aria-hidden nodes
//
// Self-contained on purpose: the test capture script serializes this function
// and runs it inside real pages.
self.WikifyAnnotate = function WikifyAnnotate(doc) {
  const win = doc.defaultView || window;
  const clone = doc.cloneNode(true);
  const SKIP = /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|SVG|svg|IFRAME|LINK|META|HEAD|TITLE|OBJECT|EMBED|CANVAS|VIDEO|AUDIO|PICTURE|SOURCE)$/;
  const BLOCKISH = /^(DIV|SECTION|ARTICLE|HEADER|MAIN|P|FIGURE|ASIDE|FOOTER)$/;
  const TEXTY = /^(P|DIV|H[1-6]|SPAN|STRONG|B)$/;
  const drop = [];
  let budget = 40000; // computed-style calls; huge pages get partial hints

  const walk = (a, b) => {
    const ac = a.children;
    const bc = b.children;
    if (ac.length !== bc.length) return; // trees diverged (shouldn't happen); stop hinting here
    for (let i = 0; i < ac.length; i++) {
      const x = ac[i];
      const y = bc[i];
      if (x.tagName !== y.tagName) continue;
      const tag = x.tagName;
      if (SKIP.test(tag)) {
        if (tag === 'PICTURE') walk(x, y);
        continue;
      }
      if (budget-- <= 0) return;
      let cs;
      try { cs = win.getComputedStyle(x); } catch (_) { continue; }
      if ((cs.display === 'none' || cs.visibility === 'hidden') && !(tag === 'math' || x.querySelector('math'))) {
        // Collapsed "read more" bodies are long; menus, modals and labels are short.
        if ((x.textContent || '').length < 400 || !x.querySelector('p')) { drop.push(y); continue; }
      }
      if (x.getAttribute('aria-hidden') === 'true' && (x.textContent || '').trim().length < 200 && !x.querySelector('img, math')) {
        drop.push(y);
        continue;
      }
      if (BLOCKISH.test(tag) && /^inline/.test(cs.display)) y.setAttribute('data-wk-d', 'i');
      else if (/^(SPAN|A|EM|STRONG|B|I|SMALL|CITE|TIME|LABEL)$/.test(tag) && /^(block|flex|grid|list-item|table)$/.test(cs.display)) y.setAttribute('data-wk-d', 'b');
      if (TEXTY.test(tag) && x.childElementCount <= 4) {
        const len = (x.textContent || '').trim().length;
        if (len > 0 && (len <= 160 || tag === 'P')) {
          y.setAttribute('data-wk-fs', String(Math.round(parseFloat(cs.fontSize) || 0)));
          y.setAttribute('data-wk-fw', String(parseInt(cs.fontWeight, 10) || 400));
        }
      }
      if (tag === 'IMG') {
        const w = Math.round(x.getBoundingClientRect().width || x.width || 0);
        y.setAttribute('data-wk-w', String(w));
        const cur = x.currentSrc || '';
        if (/^https?:/i.test(cur)) y.setAttribute('src', cur);
        continue;
      }
      walk(x, y);
    }
  };
  if (doc.body && clone.body) walk(doc.body, clone.body);
  drop.forEach((n) => n.remove());

  // Dead weight: never part of an article, and keeps captured fixtures small.
  // Chart embeds stay as empty stubs: extract.js needs them to find the title and source lines around a chart.
  const CHART = /datawrapper|dwcdn\.net|flourish|infogram|public\.tableau|plotly|vega|highcharts/i;
  clone.querySelectorAll('script:not([type="application/ld+json"]),style,link[rel~="stylesheet"],template,iframe,svg')
    .forEach((n) => {
      const hint = n.tagName === 'IFRAME' ? `${n.getAttribute('src') || n.getAttribute('data-src')} ${n.getAttribute('class')}` : n.tagName === 'svg' ? n.getAttribute('class') : '';
      if (CHART.test(hint || '')) n.replaceChildren();
      else n.remove();
    });
  return clone;
};
