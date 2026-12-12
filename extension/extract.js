// Turn a (cloned, annotated) document into the article input WikifyCore renders.
// Pure: no page mutations, no chrome.* calls. Also used by the Node test harness.
self.WikifyExtract = function WikifyExtract(doc, pageUrl) {
  const squash = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const meta = (...names) => {
    for (const n of names) {
      const m = doc.querySelector(`meta[property="${n}"],meta[name="${n}"],meta[itemprop="${n}"]`);
      const v = m && squash(m.getAttribute('content'));
      if (v) return v;
    }
    return '';
  };
  const metaAll = (name) =>
    [...doc.querySelectorAll(`meta[property="${name}"],meta[name="${name}"]`)]
      .map((m) => squash(m.getAttribute('content'))).filter(Boolean);

  const url = new URL(pageUrl);
  const host = url.hostname.replace(/^www\./, '');

  // JSON-LD often has the cleanest author/date/section. Read it before
  // Readability strips scripts.
  const ld = {};
  doc.querySelectorAll('script[type="application/ld+json"]').forEach((s) => {
    let data;
    try { data = JSON.parse(s.textContent); } catch (_) { return; }
    const items = [].concat(data, (data && data['@graph']) || []).flat();
    for (const it of items) {
      if (!it || typeof it !== 'object') continue;
      const type = [].concat(it['@type'] || []).join(' ');
      if (!/Article|Posting|Report|ScholarlyArticle|NewsArticle|BlogPosting|WebPage/i.test(type)) continue;
      const locked = (x) => x && (x.isAccessibleForFree === false || /^false$/i.test(String(x.isAccessibleForFree)));
      if (locked(it) || [].concat(it.hasPart || []).some(locked)) ld.locked = true;
      if (!ld.wordCount && +it.wordCount > 0) ld.wordCount = +it.wordCount;
      if (!ld.wordCount && typeof it.articleBody === 'string' && it.articleBody.length > 400) ld.wordCount = (it.articleBody.match(/\S+/g) || []).length;
      if (!ld.headline && it.headline) ld.headline = squash(it.headline);
      if (!ld.name && it.name && typeof it.name === 'string') ld.name = squash(it.name);
      if (!ld.section && it.articleSection) ld.section = squash([].concat(it.articleSection)[0]);
      if (!ld.date && it.datePublished) ld.date = squash(it.datePublished);
      if (!ld.authors && it.author) {
        const names = [].concat(it.author).map((a) => squash(typeof a === 'string' ? a : a && a.name)).filter(Boolean);
        if (names.length) ld.authors = names;
      }
      if (!ld.keywords && it.keywords) {
        ld.keywords = (Array.isArray(it.keywords) ? it.keywords : String(it.keywords).split(','))
          .map(squash).filter(Boolean);
      }
    }
  });

  const liveH1s = [...doc.querySelectorAll('h1')].map((h) => squash(h.textContent)).filter(Boolean);
  const ogImage = meta('og:image', 'og:image:url', 'twitter:image', 'twitter:image:src');
  const citationAuthors = metaAll('citation_author');
  const input = {
    kind: 'web',
    url: url.href,
    host,
    lang: squash(doc.documentElement.getAttribute('lang')),
    liveH1s,
    section: meta('article:section', 'og:article:section') || ld.section || '',
    categories: [...metaAll('article:tag'), ...(ld.keywords || []), ...metaAll('keywords').flatMap((k) => k.split(','))],
    leadImage: null,
    rows: [],
  };
  try {
    if (ogImage) {
      const u = new URL(ogImage, url.href);
      if (/^https?:$/.test(u.protocol)) input.leadImage = { src: u.href, caption: '' };
    }
  } catch (_) { /* ignore */ }

  // Scholarly pages (Highwire/Google Scholar tags): journal, DOI, authors.
  const journal = meta('citation_journal_title', 'citation_conference_title', 'prism.publicationName');
  const doi = meta('citation_doi', 'dc.identifier', 'prism.doi').replace(/^(doi:|https?:\/\/(dx\.)?doi\.org\/)/i, '');
  if (journal) input.rows.push(['Journal', journal]);
  if (/^10\.\d{4,9}\//.test(doi)) input.rows.push(['DOI', { text: doi, href: 'https://doi.org/' + doi }]);

  // Paywall / sign-in wall still on screen (annotate.js already dropped hidden nodes)
  const WALL = /(continue reading (your|this) (article|story) with|subscribe (now )?to (continue|keep) reading|to (continue|keep) reading,? (please )?(subscribe|log ?in|sign ?in|create|register)|(this|the rest of this) (article|story|content) is (only )?(available|for|reserved for|exclusive to) (to )?(subscribers|members|paying|premium)|create a (free )?account to (continue|keep) reading|you('ve| have) (reached|hit) (your|the) (free )?(article |monthly )?limit|you('ve| have) (read|used) (all )?(of )?your free (articles|stories)|subscribe (now )?to (read|unlock)|unlock (this|the full) (article|story)|become a (member|subscriber) to (read|continue)|sign in to (read|continue reading)|cet article est réservé aux abonnés|pour lire la suite.{0,40}abonnez|contenido exclusivo para suscriptores|para seguir leyendo.{0,40}suscríb|dieser artikel ist nur für abonnenten|um weiterzulesen.{0,40}abonn|questo articolo è riservato agli abbonati|記事の続きを読むには|기사 전문을 보려면)/i;
  let wall = false;
  for (const n of doc.body ? doc.body.querySelectorAll('p, div, span, h2, h3, h4, section, aside, a, button') : []) {
    if (n.childElementCount > 6) continue;
    const t = squash(n.textContent);
    if (t.length > 8 && t.length < 300 && WALL.test(t)) { wall = t.slice(0, 90); break; }
  }
  const tier = /^(locked|metered|premium|subscriber)/i.test(meta('article:content_tier', 'article:access'));

  // Heading wrappers ("History [edit]", "Setup #") look like link-heavy junk
  // to Readability, which then drops the heading with them: unwrap them.
  doc.querySelectorAll('.mw-editsection').forEach((n) => n.remove());
  // Math: renderers (MathJax, KaTeX, Wikipedia's SVG fallback) hide the MathML for screen
  // readers and paint their own markup. Keep the MathML, visible, and drop the painting.
  doc.querySelectorAll('math').forEach((m) => {
    const a11y = m.closest('.mwe-math-mathml-a11y, mjx-assistive-mml, .MJX_Assistive_MathML, .katex-mathml');
    let host = a11y && (a11y.parentElement && a11y.parentElement.closest('mjx-container, .katex, .MathJax, .MathJax_Display, .mwe-math-element:not(math)')) || a11y || m;
    if (host.closest && host.closest('.katex-display')) host = host.closest('.katex-display');
    const sib = host.nextElementSibling;
    if (sib && (sib.matches('mjx-container, img[class*="mwe-math-fallback"], .MathJax_Preview') || /^MJX-/.test(sib.tagName))) sib.remove();
    const prv = host.previousElementSibling;
    if (prv && prv.matches('.MathJax_Preview')) prv.remove();
    const block = m.getAttribute('display') === 'block' || /\bmwe-math-element-block\b/.test(m.getAttribute('class') || '') ||
      (host.matches && host.matches('.katex-display, .MathJax_Display, mjx-container[display="true"]'));
    m.removeAttribute('style');
    if (block) m.setAttribute('display', 'block');
    if (host !== m) host.replaceWith(m);
  });
  // LaTeXML (arXiv HTML) lays display equations out as tables, which Readability may
  // score as layout junk: turn each row into a paragraph holding the math and its number.
  doc.querySelectorAll('table.ltx_equation, table.ltx_equationgroup, table.ltx_eqn_table').forEach((t) => {
    const rows = [...t.querySelectorAll('tr')].filter((r) => r.querySelector('math'));
    if (!rows.length) return;
    const frag = doc.createDocumentFragment();
    for (const r of rows) {
      const p = doc.createElement('p');
      p.className = 'ltx_equation';
      const tag = r.querySelector('.ltx_tag_equation, .ltx_tag');
      const no = tag ? squash(tag.textContent) : '';
      r.querySelectorAll('math').forEach((m) => { m.setAttribute('display', 'block'); p.append(m); });
      if (no) { const s = doc.createElement('span'); s.className = 'ltx_tag ltx_tag_equation'; s.textContent = no; p.append(s); }
      frag.append(p);
    }
    t.replaceWith(frag);
  });
  // MathJax 2 keeps the TeX in <script type="math/tex">: keep it as text unless MathML was rendered
  doc.querySelectorAll('script[type^="math/tex"]').forEach((sc) => {
    const prev = sc.previousElementSibling;
    if (prev && prev.querySelector && prev.querySelector('math')) { sc.replaceWith(); return; }
    if (prev && prev.matches && prev.matches('.MathJax, .MathJax_Display, .MathJax_SVG, .MathJax_CHTML, .MathJax_Preview, mjx-container')) prev.replaceWith();
    const block = /mode=display/.test(sc.getAttribute('type'));
    const span = doc.createElement(block ? 'p' : 'span');
    span.className = 'wk-tex';
    span.textContent = block ? `$$${sc.textContent}$$` : `\\(${sc.textContent}\\)`;
    sc.replaceWith(span);
  });
  doc.querySelectorAll('img[class*="mwe-math-fallback"]').forEach((img) => { if (!img.closest('math')) img.remove(); });
  // Interactive JS chart widgets and their captions (the SVG/canvas chart itself is stripped,
  // leaving a bare widget caption like "Yen moves so far this year" without its class).
  doc.querySelectorAll('[class*="InteractiveChart-"], [class*="stock-chart"], [class*="quote-widget"], [class*="chart-caption" i], [class*="chartTitle" i]').forEach((n) => {
    if (n.closest('figure') || n.querySelector('table')) return;
    if ([...n.querySelectorAll('p')].some((p) => squash(p.textContent).length >= 160)) return;
    if (squash(n.textContent).length < 400) n.remove();
  });
  // Script-drawn chart embeds (Datawrapper, Flourish, Highcharts…) don't survive conversion, so the
  // title line set above one and the "Source:" line under it would be left as stray text.
  const CHART_SRC = /datawrapper|dwcdn\.net|flourish|infogram|public\.tableau|plotly|vega|highcharts|chartbeat|e\.infogram/i;
  const CHART_CLS = /(^|[\s_-])(datawrapper\w*|dataWrapperEmbed\w*|flourish\w*|highcharts\w*|infogram\w*|chart-embed|graphic-embed|vega-embed|plotly\w*|tableau\w*)/i;
  const chartNodes = new Set();
  doc.querySelectorAll('iframe, div, figure, section, svg').forEach((n) => {
    if (n.closest('[data-wk-chart]')) return;
    const src = n.tagName === 'IFRAME' ? (n.getAttribute('src') || n.getAttribute('data-src') || '') : '';
    if ((src && CHART_SRC.test(src)) || CHART_CLS.test(n.getAttribute('class') || '') || (n.tagName === 'svg' && /highcharts-root/.test(n.getAttribute('class') || ''))) {
      if (n.querySelector('img') && !n.querySelector('iframe, svg, canvas')) return; // a chart saved as an image stays a figure
      let top = n;
      while (top.parentElement && top.parentElement !== doc.body && squash(top.parentElement.textContent) === squash(top.textContent) && !top.parentElement.matches('article, main')) top = top.parentElement;
      top.setAttribute('data-wk-chart', '1');
      chartNodes.add(top);
    }
  });
  const sentenceEnd = /[.!?…]["”’)\]]?$/;
  for (const c of chartNodes) {
    const prev = c.previousElementSibling, next = c.nextElementSibling;
    if (prev && /^(P|H3|H4|H5|H6|DIV|SPAN|STRONG)$/.test(prev.tagName) && !prev.querySelector('a, img, iframe')) {
      const t = squash(prev.textContent);
      if (t && t.length <= 100 && !sentenceEnd.test(t) && !/:$/.test(t)) prev.remove();
    }
    if (next && /^(P|DIV|SPAN|SMALL)$/.test(next.tagName)) {
      const t = squash(next.textContent);
      if (t.length <= 200 && /^(sources?|data|chart|graphic|graph)\s*(:|by\b)/i.test(t)) next.remove();
    }
    c.remove();
  }
  // Inline stock-ticker links ("the Amplify ETF (HACK)") and their watchlist buttons: the
  // ticker links push a paragraph's link density past Readability's cutoff, so keep them as text.
  doc.querySelectorAll('[class*="QuoteInBody-inlineButton"], [class*="AddToWatchlist"]').forEach((n) => n.remove());
  doc.querySelectorAll('a[href*="/quotes/"]').forEach((a) => {
    if (squash(a.textContent).length <= 40 && !a.querySelector('img')) a.replaceWith(...a.childNodes);
  });
  doc.querySelectorAll('a.anchor, a.heading-anchor, a.anchor-link, a.headerlink, a.hash-link').forEach((a) => {
    const t = squash(a.textContent);
    if (t.length <= 2 || /^(edit|link|permalink|anchor)$/i.test(t)) a.remove();
    else a.replaceWith(...a.childNodes);
  });
  doc.querySelectorAll('h1, h2, h3, h4, h5, h6').forEach((h) => {
    const w = h.parentElement;
    if (!w || w.tagName !== 'DIV' || w.children.length > 3) return;
    if (squash(w.textContent).length - squash(h.textContent).length > 12) return;
    if ([...w.children].some((c) => c !== h && c.querySelector('img, p'))) return;
    w.replaceWith(h);
  });

  let article = null;
  try {
    article = new Readability(doc, { keepClasses: true, charThreshold: 400 }).parse();
  } catch (_) { /* fall through */ }
  if (!article || !article.content || squash(article.textContent).length < 140) return null;

  input.html = article.content;
  const nWords = (squash(article.textContent).match(/\S+/g) || []).length;
  // The publisher's own word count is the best evidence; otherwise a visible
  // wall message or a "not free" flag on a very short extract.
  const declared = ld.wordCount > 150 ? ld.wordCount : 0;
  input.truncated = declared ? nWords < declared * 0.6 :
    !!((wall && (nWords < 400 || ((ld.locked || tier) && nWords < 1500))) || ((ld.locked || tier) && nWords < 350));
  input.siteName = squash(article.siteName) || meta('og:site_name', 'application-name') || journal || host;
  const decode = (t) => { if (!t || !/&#?\w+;/.test(t)) return t; const x = doc.createElement('textarea'); x.innerHTML = t; return x.value; };
  // A visible H1 that the page's own titles start with beats a JSON-LD
  // headline that says something else (Wikipedia puts the short description there).
  const titles = [ld.name, meta('og:title'), doc.title, article.title].map((t) => squash(decode(t)).toLowerCase()).filter(Boolean);
  const h1 = liveH1s.find((h) => h.length >= 4 && h.length <= 200 && titles.some((t) => t.startsWith(h.toLowerCase())));
  const ldOk = ld.headline && (!h1 || squash(decode(ld.headline)).toLowerCase().includes(h1.toLowerCase().slice(0, 20)));
  input.title = squash(decode((ldOk && ld.headline) || h1 || ld.headline || article.title || meta('og:title') || doc.title));
  input.rawTitles = [article.title, meta('og:title'), doc.title].map(squash).filter(Boolean);
  input.byline = squash(
    (citationAuthors.length ? citationAuthors.slice(0, 6).join(', ') + (citationAuthors.length > 6 ? ' et al.' : '') : '') ||
    article.byline || (ld.authors || []).join(', ') ||
    meta('byl', 'author', 'article:author', 'parsely-author', 'sailthru.author'));
  input.published = squash(
    meta('citation_publication_date', 'citation_date') ||
    article.publishedTime || ld.date ||
    meta('article:published_time', 'og:article:published_time', 'datePublished', 'date', 'pubdate', 'dc.date') ||
    (doc.querySelector('time[datetime]') || { getAttribute: () => '' }).getAttribute('datetime'));
  if (!input.lang) input.lang = squash(article.lang);
  return input;
};
