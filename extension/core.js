// WikifyCore: clean an extracted article and render it as a Wikipedia-style page.
// Shared by the in-page overlay (content.js) and the PDF viewer (viewer.js), and
// run under jsdom by the test harness. Input shape: see extract.js / pdf-parse.js.
self.WikifyCore = (() => {
  'use strict';

  const squash = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const words = (s) => (String(s).trim().match(/\S+/g) || []).length;
  const fmtDate = (d, utc) => {
    try {
      return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', ...(utc ? { timeZone: 'UTC' } : {}) });
    } catch (_) { return d.toDateString(); }
  };
  const parseDate = (s) => {
    if (!s) return null;
    if (s instanceof Date) return isNaN(s) ? null : s;
    const d = new Date(s);
    return isNaN(d) || d.getFullYear() < 1800 ? null : d;
  };

  // ---------- patterns (tuned against captured pages; see test/) ----------
  // class/id tokens of page furniture. Matched as whole tokens split on space, - and _.
  const JUNK_CLS = /(?:^|[\s_-])(ad|ads|adv|advert|adverts|advertisement|advertisements|adslot|adunit|adwrapper|dfp|sponsor|sponsored|promo|promos|promotion|newsletter|newsletters|signup|subscribe|subscription|related|recirc|recirculation|recommended|recommendations|outbrain|taboola|disqus|share|sharing|sharebar|social|socials|comments|comment-count|trending|mostpopular|most-popular|most-read|breadcrumb|breadcrumbs|reprints|print-info|author-bio|authorbio|bio-box|tag-list|taglist|topic-list|topics|tags|inline-cta|cta|live-updates-count|interactivechart|stock-?chart|quote-?widget)(?=$|[\s_-])/i;
  const META_CLS = /(?:^|[\s_-])(byline|bylines|dateline|timestamp|timestamps|publish-date|pubdate|published-date|article-meta|meta|kicker|eyebrow|reading-time|read-time|readtime|updated|share-buttons)(?=$|[\s_-])/i;
  // whole-block labels (ad slots, skip links, widget titles — English + major non-English equivalents)
  const LABEL = /^(advertisement|advertisements|advertising|skip advertisement|ad|ads|sponsored( content)?|paid content|partner content|supported by|story continues( below)?( advertisement)?|article continues below( this ad)?|continue reading( the main story| below)?|scroll to continue( with content)?|recommended( stories| for you)?|related( content| articles?| coverage| stories| reading| topics)?|listen to (this|the) (article|story).*|listen( now)?|share( this| full)?( article| story)?.*|share on .*|copy link|link copied|gift (this )?article|save( article)?|print|comments?( \(\d+\))?|follow( us)?.*|read more:?|more:?|see more|show more|load more|view comments|photo|image|video|audio|play video|watch:?|getty images|close|menu|search|loading\.*|sign in|log in|enlarge this image|toggle caption|hide caption|caption|\d+ min(ute)? read|\d+ comments?|[_\-–—*=•·~\s]{3,}|\d+ (updates?|posts?|entries)|rating ?: ?[\d.]+ ?\/ ?\d+|(in|tags?|topics?|filed under|related topics|more on|categories):?|rt quote.*|after hours:.*|pre-?market:.*|quote|summary|companies|key points|highlights|what to know|show (key points|summary)|publicité|contenu sponsorisé|lire la suite|lire plus|partager|commentaires?|suivez-nous|s’abonner|se connecter|imprimer|publicidad|anuncio|contenido patrocinado|seguir leyendo|leer más|compartir|comentarios?|síguenos|suscribirse|iniciar sesión|anzeige|werbung|gesponsert|weiterlesen|mehr lesen|teilen|kommentare?|folgen|abonnieren|anmelden|drucken|pubblicità|contenuto sponsorizzato|continua a leggere|leggi di più|condividi|commenti|accedi|publicidade|patrocinado|continuar lendo|leia mais|compartilhar|comentários?|assinar|advertentie|lees verder|lees meer|delen|reacties|реклама|читать далее|поделиться|комментарии|подписаться|войти|広告|続きを読む|もっと見る|シェア|共有|コメント|ログイン|광고|더 보기|공유하기|댓글|로그인|구독|广告|继续阅读|阅读全文|分享|评论|订阅|登录)$/i;
  const PROMO = /^(continue reading (your|this|the) (article|story)|to continue reading|already a subscriber|copyright ©?\s*\d{4}|© ?\d{4} .{0,60}all rights reserved|sign up for|sign up to|subscribe to|subscribe now|subscribe for|subscribers? (only|can)|get the .{0,60}newsletter|get our .{0,60}newsletter|our .{0,30}newsletter|join (our|the) .{0,30}(newsletter|list|community)|already (a subscriber|have an account)|create (an|your free) account|log in or|you have \d+ free articles?|this (article|content) is (for|available to) (subscribers|members)|read (more|the full|our|next):|also read:|see also:|related:|recommended:|watch:|listen:|more on this (story|topic)|more from|download (our|the) app|follow (us|the .{0,40}) on |follow .{0,40} on (facebook|instagram|x|twitter|threads|tiktok|linkedin|youtube)|©|copyright \d|all rights reserved|this (article|story) (was )?(originally|first) (appeared|published)|have a tip\?|send us a tip|contact (the|our) (author|newsroom|reporter)|we (want|would like|'d like) to hear (from you|what you think)|tell us what you think|thank you for (reading|your support)|support (our|independent) journalism|become a (member|subscriber|supporter)|you can (help|support) .{0,40} by|if you (enjoyed|value|liked) this|click here to|tap here to|update(d)? on|updated:|published:|posted:|filed under|see (ap|our|more|the full|all)\b.{0,40}(coverage|here|stories)|already a (member|subscriber)\??|learn more about .{0,40}(membership|subscription|premium)|select an option|vote in (our|the) poll|contact .{0,40}(editor|reporter|author)s? (on|about) this|.{0,30}subscribers can (read|access|get)|our standards:|these highlights were written|unlock (this|more|unlimited)|start your (free )?trial|this content is (not available|unavailable)|for the latest (news|updates).{0,40}(follow|sign up|download)|pour lire la suite|déjà abonné|abonnez-vous|recevez notre newsletter|tous droits réservés|cet article est réservé aux abonnés|téléchargez l’application|suivez-nous sur|mis à jour\s*:|publié le\b|para seguir leyendo|ya eres suscriptor|suscríbete|recibe nuestro boletín|todos los derechos reservados|contenido exclusivo para suscriptores|descarga nuestra app|síguenos en|actualizado\s*:|publicado el\b|um weiterzulesen|bereits abonnent|jetzt abonnieren|alle rechte vorbehalten|dieser artikel ist nur für abonnenten|folgen sie uns auf|aktualisiert\s*:|veröffentlicht am\b|per continuare a leggere|già abbonato|abbonati|tutti i diritti riservati|seguici su|aggiornato\s*:|pubblicato il\b|para continuar lendo|já é assinante|todos os direitos reservados|siga-nos no|atualizado em|publicado em|om verder te lezen|alle rechten voorbehouden|volg ons op|bijgewerkt\s*:|gepubliceerd op\b|все права защищены|читайте также\s*:|опубликовано\s*:|обновлено\s*:|記事の続きを読むには|無断転載を禁じます|あわせて読みたい|기사 전문을 보려면|무단 전재|함께 보면 좋은|版权所有|延伸阅读\s*[:：]|相关阅读\s*[:：]|更新于|发布于)/i;
  // whole trailing sections
  const JUNK_HEAD = /^(related( content| articles?| coverage| stories| reading| links| topics| posts)?|recommended( for you| stories| reading| articles)?|more (from|in|on|stories|news|like this|to read|to explore)\b.*|you (may|might) (also|) ?(like|enjoy|be interested in)|read (more|next|this next)( on .*)?|what to read next|up next|trending( now| stories)?|most (popular|read|viewed|shared|emailed)|popular( now| stories)?|newsletters?|sign up.*|subscribe.*|comments?|join the conversation|conversation|about the authors?|about this (author|story)|share this.*|follow us.*|latest( news| stories)?|top stories|editors.? picks|further reading on .*|from our (archive|partners)|sponsored( content| links?| posts?| stories| by .*)?|partner content|explore more|keep reading|in case you missed it|tags|topics|articles? similaires?|à lire aussi|sur le même sujet|pour aller plus loin|les plus lus|artículos relacionados|noticias relacionadas|leer también|te puede interesar|lo más leído|sobre el autor|mehr zum thema|das könnte sie auch interessieren|verwandte artikel|meistgelesen|über den autor|articoli correlati|leggi anche|potrebbe interessarti|più letti|artigos relacionados|leia também|mais lidos|sobre o autor|lees ook|gerelateerde artikelen|meest gelezen|читайте также|по теме|популярное|об авторе|関連記事|おすすめ記事|あわせて読みたい|著者について|관련 기사|많이 본 기사|추천 기사|저자 소개|相关文章|相关新闻|延伸阅读|热门文章|关于作者)$/i;
  // footers that run from the first marker to the end of the article
  const FOOTER = /^(a version of this (article|story) (appears|appeared)|this (article|story) (appears|appeared) in (the )?print|published in the print edition|order reprints|today.s paper|the times is committed to publishing|we.d like to hear what you think about this|follow the .{0,50}(opinion|section) on|correction:|an earlier version of this (article|story)|editor.?s note:? this (article|story)|clarification:|une version de cet article|publié dans l’édition imprimée|una versión de este artículo|eine version dieses artikels|erschienen in der printausgabe|un’altra versione di questo articolo)/i;
  const REF_HEAD = /^(\d+(\.\d+)*\.?\s+)?(references?( and notes)?|bibliography|works cited|notes|footnotes|endnotes|citations|sources|literature cited|notes and references|références?|bibliographie|notes? et références?|referencias?|bibliografía|fuentes?|quellen|literatur|literaturverzeichnis|einzelnachweise|anmerkungen|bibliografia|fonti|referências?|fontes?|bronnen|literatuur|источники|примечания|литература|参考文献|出典|脚注|注釈|참고\s*문헌|출처|각주|参考资料|来源|注释)$/i;
  const LINK_NOISE = /^(google scholar|pubmed|pubmed central|pmc free article|crossref|cas|ads|article|mathscinet|scopus|web of science|isi|full text|view article|pdf|abstract|free full text|ref list|medline|search google scholar|link|doi|europe pmc|semantic scholar|view in article|open in new tab|view all references|show all references|texte intégral|voir l’article|texto completo|ver artículo|volltext|artikel ansehen|testo completo|全文|本文|원문 보기)$/i;

  const BLOCK = new Set(['FIGCAPTION', 'P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'DL', 'BLOCKQUOTE', 'PRE',
    'TABLE', 'HR', 'FIGURE', 'DIV', 'SECTION', 'ARTICLE', 'MAIN', 'HEADER', 'DETAILS', 'FIELDSET',
    'CENTER', 'ADDRESS', 'ASIDE', 'FOOTER', 'NAV', 'FORM']);
  const NOT_INLINE = /^(LI|TR|TD|TH|THEAD|TBODY|TFOOT|CAPTION|DT|DD|SUMMARY)$/;
  const isHead = (n) => /^H[1-6]$/.test(n.tagName);
  const MATHML = 'http://www.w3.org/1998/Math/MathML';

  function clean(input, doc) {
    const el = (tag, cls, text) => {
      const n = doc.createElement(tag);
      if (cls) n.className = cls;
      if (text != null) n.textContent = text;
      return n;
    };
    const retag = (node, tag) => {
      const n = doc.createElement(tag);
      for (const a of [...node.attributes]) if (/^(data-wk-|class$|id$)/.test(a.name)) n.setAttribute(a.name, a.value);
      while (node.firstChild) n.append(node.firstChild);
      node.replaceWith(n);
      return n;
    };
    const unwrap = (node) => node.replaceWith(...node.childNodes);

    const siteName = squash(input.siteName) || input.host || 'Document';
    let section = squash(input.section);
    const cleanTitle = (raw) => {
      let t = squash(raw);
      let parts = t.split(/\s+\|\s+/);
      if (parts.length > 1) {
        parts = parts.filter((p) => p.toLowerCase() !== siteName.toLowerCase());
        if (parts.length > 1 && parts[0].length <= 25) {
          if (!section) section = parts[0];
          parts.shift();
        }
        if (parts.length > 1 && parts[parts.length - 1].length <= 30) parts.pop(); // "Headline | Section"
        t = parts.join(' | ');
      }
      t = t.replace(new RegExp('\\s*[-–—·:|]\\s*' + escapeRe(siteName) + '\\s*$', 'i'), '');
      return t || squash(raw);
    };
    let title = cleanTitle(input.title) || siteName;
    // "A|B|C" or "A; B; C" (PDF metadata) -> "A, B and C"
    let byline = squash(input.byline).replace(/^by\s+/i, '');
    if (/\||;\s/.test(byline)) {
      const names = byline.split(/\s*\|\s*|;\s+/).filter(Boolean);
      byline = names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names.join('');
    }
    if (byline.length > 200 || /^https?:/i.test(byline)) byline = '';
    let published = parseDate(input.published);
    const publishedDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(squash(input.published));

    // ---------- parse ----------
    const parsed = new DOMParser().parseFromString(input.html || '', 'text/html');
    const content = el('div', 'content');
    while (parsed.body.firstChild) content.append(parsed.body.firstChild);
    const inContent = (n) => content.contains(n);

    // ---------- math: keep MathML, drop renderer markup ----------
    content.querySelectorAll('mjx-container, .MathJax, .MathJax_Display, .MathJax_SVG, .MathJax_CHTML, .katex, .katex-display')
      .forEach((m) => {
        if (!inContent(m)) return;
        const mm = m.querySelector('math');
        if (mm) m.replaceWith(mm);
      });
    // raw TeX that never got rendered: convert it ourselves
    if (globalThis.WikifyTeX) {
      content.querySelectorAll('.wk-tex, .mathjax-tex, .math-tex, span.math, div.math').forEach((n) => {
        if (n.querySelector('*:not(br)')) return;
        const u = WikifyTeX.unwrap(n.textContent);
        const mm = u && WikifyTeX.convert(u.tex, u.display);
        if (!mm) return;
        const holder = doc.createElement('div');
        holder.innerHTML = mm;
        if (!holder.firstChild) return;
        const tag = WikifyTeX.tag(u.tex);
        if (tag && u.display) {
          const wrap = doc.createElement('div');
          wrap.setAttribute('data-wk-eq', '');
          const no = doc.createElement('span');
          no.setAttribute('data-wk-eqno', '');
          no.textContent = `(${tag})`;
          wrap.append(holder.firstChild, no);
          n.replaceWith(wrap);
        } else n.replaceWith(holder.firstChild);
      });
    }
    // equation containers with a separate number element (Springer, Nature, JATS, arXiv/LaTeXML)
    content.querySelectorAll('[class*="equation"], .disp-formula, .ltx_equation, .ltx_equationgroup').forEach((eq) => {
      if (!inContent(eq) || eq.closest('[data-wk-eq]')) return;
      const m = eq.querySelector('math');
      if (!m || eq.querySelectorAll('math').length > 1) return;
      const num = [...eq.querySelectorAll('[class*="number"], [class*="label"], .ltx_tag, .ltx_tag_equation')].find((x) => /^\(?\s*[A-Z]?[\d.]+[a-z]?\s*\)?$/.test(squash(x.textContent)) && !x.contains(m));
      if (!num) return;
      const t = squash(num.textContent).replace(/^\(?\s*|\s*\)?$/g, '');
      const wrap = doc.createElement('div');
      wrap.setAttribute('data-wk-eq', '');
      const no = doc.createElement('span');
      no.setAttribute('data-wk-eqno', '');
      no.textContent = `(${t})`;
      m.setAttribute('display', 'block');
      wrap.append(m, no);
      eq.replaceWith(wrap);
    });
    content.querySelectorAll('.MathJax_Preview, .katex-html, mjx-assistive-mml').forEach((m) => {
      if (m.tagName === 'MJX-ASSISTIVE-MML') unwrap(m); else m.remove();
    });

    const DROP = 'script,style,iframe,object,embed,form,input,button,select,textarea,noscript,link,meta,' +
      'svg,canvas,audio,video,source,dialog,template,base,nav,aside,footer';
    content.querySelectorAll(DROP).forEach((n) => n.remove());

    // ---------- page furniture by class / id ----------
    const total = squash(content.textContent).length || 1;
    const all = [...content.querySelectorAll('*')];
    all.forEach((n, i) => {
      if (!inContent(n) || n.namespaceURI === MATHML) return;
      const sig = `${n.getAttribute('class') || ''} ${n.getAttribute('id') || ''}`;
      if (!sig.trim()) return;
      const len = squash(n.textContent).length;
      // never drop real prose: page furniture doesn't contain long paragraphs
      const prose = [...n.querySelectorAll('p')].some((p) => squash(p.textContent).length >= 160) || (n.tagName === 'P' && len >= 160);
      if (JUNK_CLS.test(sig) && !prose && len <= Math.min(1500, total * 0.3) && !n.querySelector('h1,h2,h3')) {
        if (!(n.tagName === 'FIGURE' || n.closest('figure')) || /(^|[\s_-])(ad|ads|advert|advertisement|promo)([\s_-]|$)/i.test(sig)) {
          n.remove();
          return;
        }
      }
      if (META_CLS.test(sig) && len <= 200 && i < all.length * 0.3 && !n.closest('figure, table')) n.remove();
    });

    // icons, avatars, tracking pixels (width measured on the live page)
    content.querySelectorAll('img').forEach((img) => {
      const w = parseInt(img.getAttribute('data-wk-w') || '', 10);
      const src = img.getAttribute('src') || '';
      if ((w > 0 && w < 90) || !/^(https?:|data:image\/(png|jpe?g|webp|gif);base64,.{200,})/i.test(src) ||
        /[\/_-]logos?([\/_.-]|$)|\/(sprite|icons?)\//i.test(src.split('?')[0]) || /^(\S+ )?logo$/i.test(squash(img.getAttribute('alt')))) img.remove();
    });

    // captions and credits outside <figure>: mark them so they attach to their image
    const CAP_CLS = /(?:^|[\s_-])(caption|captions|credit|credits|figcaption|image-credit|photo-credit|img-caption|wp-caption-text|media-caption|image-caption)(?=$|[\s_-])/i;
    [...content.querySelectorAll('[class]')].reverse().forEach((n) => {
      if (!inContent(n) || n.closest('figure') || /^(FIGCAPTION|IMG|A|H[1-6]|UL|OL|LI|TABLE)$/.test(n.tagName)) return;
      if (CAP_CLS.test(n.getAttribute('class') || '') && squash(n.textContent).length < 400 && !n.querySelector('p p, img')) retag(n, 'figcaption');
    });
    content.querySelectorAll('[data-wk-d="b"]').forEach((n) => { n.before(' '); n.after(' '); });

    // block tags that render inline on the page stay inline here
    [...content.querySelectorAll('[data-wk-d="i"]')].reverse().forEach((n) => {
      if (![...n.querySelectorAll('*')].some((c) => BLOCK.has(c.tagName) && c.getAttribute('data-wk-d') !== 'i')) retag(n, 'span');
    });

    // ---------- flatten into a block sequence ----------
    [...content.querySelectorAll('div,section,article,main,header,details,center,address,fieldset')]
      .reverse()
      .forEach((w) => {
        if (w.closest('li,td,th,blockquote,figure,figcaption,pre')) { unwrap(w); return; }
        if ([...w.children].some((c) => BLOCK.has(c.tagName))) unwrap(w);
        else retag(w, 'p');
      });
    (() => {
      let run = [];
      const flush = () => {
        if (!run.length) return;
        const hasText = run.some((n) => n.textContent.trim());
        const hasImg = run.some((n) => n.nodeType === 1 && (n.tagName === 'IMG' || n.querySelector('img')));
        if (hasText || hasImg) {
          const p = doc.createElement('p');
          run[0].before(p);
          run.forEach((n) => p.append(n));
        } else run.forEach((n) => n.remove());
        run = [];
      };
      [...content.childNodes].forEach((n) => {
        const inline = n.nodeType === 3 || (n.nodeType === 1 && !BLOCK.has(n.tagName) && !NOT_INLINE.test(n.tagName));
        if (inline) run.push(n); else flush();
      });
      flush();
    })();
    content.querySelectorAll('p').forEach((p) => {
      if (!p.textContent.trim() && !p.querySelector('img, math')) p.remove();
    });

    // ---------- ad labels, skip links, promos ----------
    const tw0 = doc.createTreeWalker(content, 4);
    for (let n = tw0.nextNode(); n; n = tw0.nextNode()) {
      if (/opens? (in )?(a )?new (tab|window)/i.test(n.textContent)) n.textContent = n.textContent.replace(/,?\s*\(?opens? (in )?(a )?new (tab|window)\)?/gi, '');
    }
    const kids0 = [...content.children];
    kids0.forEach((b, i) => {
      if (!inContent(b)) return;
      const t = squash(b.textContent);
      if (/^(in|tags?|topics?|filed under|related topics|more on|categories):?$/i.test(t)) {
        const next = kids0[i + 1];
        if (next && squash(next.textContent).length < 200 && /^(UL|OL|P)$/.test(next.tagName)) next.remove();
        b.remove();
        return;
      }
      if (/^(UL|OL)$/.test(b.tagName) && i < 6) {
        const items = [...b.children].map((li) => squash(li.textContent));
        if (items.length <= 3 && items.every((x) => x.length <= 14 && !/\s/.test(x))) { b.remove(); return; }
      }
      if (/^(UL|OL)$/.test(b.tagName) && i >= kids0.length - 2) {
        const lis = [...b.children];
        if (lis.length <= 8 && lis.every((li) => li.querySelector('a') && squash(li.textContent).length <= 30 &&
            squash(li.textContent).split(' ').length <= 4)) { b.remove(); return; }
      }
      if (b.tagName === 'P' && t.length < 40 && !b.querySelector('img, math')) {
        const letters = (t.match(/\p{L}/gu) || []).length;
        if (letters / Math.max(1, t.replace(/\s/g, '').length) < 0.35) b.remove();
      }
    });
    [...content.children].forEach((b) => {
      if (!/^(P|UL|OL|BLOCKQUOTE|H[1-6]|DL)$/.test(b.tagName)) return;
      const t = squash(b.textContent);
      if (!t && !b.querySelector('img, math')) return b.remove();
      if (isHead(b)) { // section headings are judged later, with their sections
        if (/^(advertisements?|ads?|skip advertisement|sponsored( content)?|supported by)$/i.test(t)) b.remove();
        return;
      }
      if (t.length <= 60 && LABEL.test(t)) return b.remove();
      if (t.length <= 300 && PROMO.test(t) && !isHead(b)) b.remove();
    });

    // ---------- visual headings: short bold / large lines styled as headings ----------
    (() => {
      const sizes = [...content.querySelectorAll('p[data-wk-fs]')]
        .filter((p) => squash(p.textContent).length >= 80)
        .map((p) => +p.getAttribute('data-wk-fs')).filter((n) => n > 0).sort((a, b) => a - b);
      const bodyFs = sizes.length ? sizes[Math.floor(sizes.length / 2)] : 0;
      const allBold = (n) => {
        const t = squash(n.textContent);
        const b = [...n.querySelectorAll('strong, b')].map((x) => squash(x.textContent)).join(' ');
        return t && squash(b) === t;
      };
      [...content.children].forEach((b) => {
        if (b.tagName !== 'P') return;
        const t = squash(b.textContent);
        if (t.length < 3 || t.length > 100 || words(t) > 16) return;
        if (/[.,;:…!]$/.test(t) || /^[“"‘']/.test(t)) return;
        if (b.querySelector('img, math')) return;
        const links = [...b.querySelectorAll('a')].map((a) => squash(a.textContent)).join(' ');
        if (links && squash(links).length >= t.length * 0.8) return; // a lone link, not a heading
        const next = b.nextElementSibling;
        if (!next || next.tagName !== 'P' || squash(next.textContent).length < 60) return;
        const fs = +b.getAttribute('data-wk-fs') || 0;
        const fw = +b.getAttribute('data-wk-fw') || 400;
        let lvl = 0;
        if (bodyFs && fs >= bodyFs * 1.4) lvl = 2;
        else if (bodyFs && fs >= bodyFs * 1.15 && (fw >= 500 || allBold(b))) lvl = 3;
        else if ((fw >= 600 || allBold(b)) && (!bodyFs || !fs || fs >= bodyFs * 0.95)) lvl = 3;
        if (lvl) {
          const h = retag(b, 'h' + lvl);
          h.querySelectorAll('strong, b').forEach(unwrap);
        }
      });
    })();

    // ---------- sanitize attributes ----------
    const ALLOWED = { A: ['href'], IMG: ['src', 'alt', 'data-wk-wide', 'data-wk-math'], P: ['data-wk-eq'], DIV: ['data-wk-eq'], SPAN: ['data-wk-eqno', 'data-wk-blk'], TD: ['colspan', 'rowspan', 'data-wk-center'], TH: ['colspan', 'rowspan'],
      OL: ['start', 'reversed', 'type'], LI: ['value'] };
    content.querySelectorAll('*').forEach((n) => {
      if (n.namespaceURI === MATHML) {
        for (const a of [...n.attributes]) if (/^(on.*|href|style|class|id|data-.*|typeof|about|alttext)$/i.test(a.name)) n.removeAttribute(a.name);
        return;
      }
      const keep = ALLOWED[n.tagName] || [];
      for (const a of [...n.attributes]) if (!keep.includes(a.name.toLowerCase())) n.removeAttribute(a.name);
    });
    content.querySelectorAll('img').forEach((img) => img.setAttribute('loading', 'lazy'));

    // a list whose items are topic titles with their paragraphs spilled out between them
    // (broken <ul><li><b>Title</b></li><p>…</p>…) -> subsections (before heading normalization!)
    const titled = (li) => { const f = li.firstElementChild; return f && /^(STRONG|B)$/.test(f.tagName) && squash(f.textContent).length < 80 && squash(li.textContent).startsWith(squash(f.textContent)); };
    content.querySelectorAll('ul, ol').forEach((list) => {
      if (!list.isConnected) return;
      const kids = [...list.children];
      const spilled = kids.some((c) => /^(P|DIV|H\d)$/.test(c.tagName));
      const sections = kids.filter((c) => c.tagName === 'LI' && titled(c) && c.querySelector('p')).length >= 2;
      if (!spilled && !sections) return;
      const before = [...content.querySelectorAll('h2, h3, h4')].filter((h) => h.compareDocumentPosition(list) & 4).pop();
      const lvl = before ? `h${Math.min(4, +before.tagName[1] + 1)}` : 'h2';
      kids.forEach((c) => {
        if (c.tagName !== 'LI') return;
        if (titled(c)) {
          const h = doc.createElement(lvl);
          h.textContent = squash(c.firstElementChild.textContent);
          c.firstElementChild.remove();
          const out = [h];
          let loose = null;
          [...c.childNodes].forEach((n) => {
            if (n.nodeType === 1 && /^(P|DIV|UL|OL|TABLE|BLOCKQUOTE|FIGURE)$/.test(n.tagName)) { loose = null; out.push(n); }
            else if (n.textContent.trim() || n.nodeType === 1) { if (!loose) { loose = doc.createElement('p'); out.push(loose); } loose.append(n); }
          });
          c.replaceWith(...out);
        } else { const p = doc.createElement('p'); while (c.firstChild) p.append(c.firstChild); c.replaceWith(p); }
      });
      list.replaceWith(...list.childNodes);
    });
    // orphan list items left at the top level by an unwrapped list
    content.querySelectorAll(':scope > li').forEach((c) => {
      const heads = [...content.querySelectorAll('h2, h3, h4')].filter((h) => h.compareDocumentPosition(c) & 4);
      const sib = heads.filter((h) => h.hasAttribute('data-wk-li')).pop(), before = heads.pop();
      const hl = sib ? sib.tagName.toLowerCase() : before ? `h${Math.min(4, +before.tagName[1] + 1)}` : 'h2';
      const t = squash(c.textContent);
      const b = c.querySelector('strong, b');
      let n;
      if (t && t.length < 80 && b && squash(b.textContent) === t) { n = doc.createElement(hl); n.setAttribute('data-wk-li', ''); n.textContent = t; }
      else if (titled(c)) {
        n = doc.createElement(hl); n.setAttribute('data-wk-li', ''); n.textContent = squash(c.firstElementChild.textContent); c.firstElementChild.remove();
        const rest = doc.createElement('p'); while (c.firstChild) rest.append(c.firstChild);
        c.replaceWith(n, rest); return;
      } else { n = doc.createElement('p'); while (c.firstChild) n.append(c.firstChild); }
      c.replaceWith(n);
    });
    content.querySelectorAll('[data-wk-li]').forEach((h) => h.removeAttribute('data-wk-li'));

    // ---------- headings ----------
    [...content.querySelectorAll('h1,h2,h3,h4,h5,h6')].forEach((h) => {
      h.querySelectorAll('a').forEach(unwrap);
      if (!squash(h.textContent)) h.remove();
    });
    const liveH1 = new Set((input.liveH1s || []).map((t) => squash(t).toLowerCase()));
    const lead = [...content.children].slice(0, 6).find((n) => isHead(n) && (
      liveH1.has(squash(n.textContent).toLowerCase()) || squash(n.textContent).toLowerCase() === title.toLowerCase()));
    if (lead) {
      const t = squash(lead.textContent);
      if (liveH1.has(t.toLowerCase()) && t.length >= 8) title = cleanTitle(t);
      lead.remove();
    }
    const heads0 = [...content.querySelectorAll('h1,h2,h3,h4,h5,h6')];
    if (heads0.length) {
      const minLvl = Math.min(...heads0.map((h) => +h.tagName[1]));
      let prev = 1;
      heads0.forEach((h) => {
        const lvl = Math.min(+h.tagName[1] - minLvl + 2, prev + 1, 4);
        prev = lvl;
        if ('H' + lvl !== h.tagName) retag(h, 'h' + lvl);
      });
    }

    // ---------- byline / dateline repeated at the top ----------
    const MONTH = '(?:jan(?:vier|uari|uar)?|feb(?:rero|ruar|ruari)?|mar(?:s|zo|z|ch|ço)?|apr(?:il|ile)?|ma[iy]|mayo|maggio|maart|märz|jun[ieo]?|juin|jul[ieo]?|juillet|giugno|luglio|julho|aug(?:ust|usto|ustus)?|août|sep(?:t(?:ember|embre|iembre))?|settembre|oct(?:ober|obre|ubre)?|oktober|ottobre|outubro|nov(?:ember|embre|iembre)?|dec(?:ember|embre)?|décembre|diciembre|dezember|dicembre|dezembro|février|fevrier|gennaio|janeiro|fevereiro|avril|abril)[a-z]*\\.?';
    const DATELINE = new RegExp(`^(?:(?:updated|published|posted|last updated|first published|last modified|publié le|mis à jour|actualizado|publicado|veröffentlicht|aktualisiert|aggiornato|pubblicato|gepubliceerd|bijgewerkt|опубликовано)\\s*:?\\s*)?(?:${MONTH}\\s+\\d{1,2},?\\s+\\d{4}|\\d{1,2}\\s+(?:de\\s+)?${MONTH},?\\s+(?:de\\s+)?\\d{4}|\\d{4}-\\d{2}-\\d{2}|\\d{4}年\\d{1,2}月\\d{1,2}日|\\d{4}년\\s*\\d{1,2}월\\s*\\d{1,2}일)`, 'i');
    const bl = byline.toLowerCase();
    const firstNames = bl.split(/,|\band\b/).map(squash).filter((s) => s.length >= 4);
    [...content.children].slice(0, 8).forEach((b) => {
      if (b.tagName !== 'P') return;
      const t = squash(b.textContent);
      const tl = t.toLowerCase();
      if (firstNames.length && t.length <= bl.length + 40 && firstNames.some((n) => tl.includes(n))) return b.remove();
      // author bio card: "Jane Doe is a senior reporter at X ..."
      if (firstNames.some((n) => tl.startsWith(n)) && t.length < 400 &&
        /^[^.]{0,80}\bis (a|an|the)\b[^.]{0,80}\b(correspondent|reporter|writer|editor|columnist|journalist|contributor|producer|host|critic|author)\b/i.test(t)) return b.remove();
      if (/^(by|words by|written by|story by|écrit par|par|escrito por|por|geschrieben von|von|scritto da)\s+\S/i.test(t) && t.length < 120 && !/[.!?]$/.test(t)) {
        if (!byline) byline = t.replace(/^(by|words by|written by|story by|écrit par|par|escrito por|por|geschrieben von|von|scritto da)\s+/i, '');
        return b.remove();
      }
      if (t.length <= 80 && DATELINE.test(t)) {
        if (!published) published = parseDate(t.match(DATELINE)[0].replace(/^[a-z ]+:\s*/i, ''));
        b.remove();
      }
    });

    // ---------- junk sections, print/reprint footers, empty headings ----------
    (() => {
      let skip = null;
      [...content.children].forEach((b) => {
        if (isHead(b)) {
          const lvl = +b.tagName[1];
          if (skip !== null && lvl <= skip) skip = null;
          // a PDF's own sections are never page furniture ("Comments", "Related Work" in a paper)
          if (skip === null && input.kind !== 'pdf' && JUNK_HEAD.test(squash(b.textContent))) skip = lvl;
        }
        if (skip !== null) b.remove();
      });
      const kids = [...content.children];
      const i = kids.findIndex((b) => FOOTER.test(squash(b.textContent)));
      if (i !== -1 && i >= kids.length * 0.5) kids.slice(i).forEach((b) => b.remove());
    })();
    for (let again = true; again;) {
      again = false;
      [...content.children].forEach((b) => {
        if (!isHead(b) || !inContent(b)) return;
        const next = b.nextElementSibling;
        if (!next || (isHead(next) && +next.tagName[1] <= +b.tagName[1])) { b.remove(); again = true; }
      });
    }

    // ---------- figures -> thumbnails ----------
    const makeThumb = (img, captionNodes) => {
      const thumb = el('div', img.hasAttribute('data-wk-wide') ? 'thumb wide' : 'thumb');
      img.removeAttribute('data-wk-wide');
      const inner = el('div', 'thumbinner');
      inner.append(img);
      const text = captionNodes ? squash(captionNodes.textContent) : '';
      if (text) {
        const cap = el('div', 'thumbcaption');
        while (captionNodes.firstChild) cap.append(captionNodes.firstChild);
        // caption and credit often sit in sibling spans with no space between them
        cap.querySelectorAll('span, small, cite, em, div').forEach((s) => {
          const p = s.previousSibling;
          if (p && p.nodeType === 1 && /[\p{L}\p{N}.)]$/u.test(p.textContent) && /^[\p{L}\p{N}(©]/u.test(s.textContent)) s.before(' ');
        });
        const tw = doc.createTreeWalker(cap, 4 /* SHOW_TEXT */);
        for (let n = tw.nextNode(); n; n = tw.nextNode()) {
          if (!n.textContent.trim()) continue;
          n.textContent = n.textContent.replace(/^\s*(?:(?:image|photo|illustration|crédito|bild|foto|fuente|fonte|quelle|写真|사진)\s+)?(?:crédit(?:\s+(?:photo|image))?|credit|crédito|quelle|fuente|fonte)\s*(?:\.{2,}|…|:)\s*/i, 'Credit: ');
          break;
        }
        inner.append(cap);
      }
      thumb.append(inner);
      return thumb;
    };
    content.querySelectorAll('figure').forEach((fig) => {
      const img = fig.querySelector('img');
      if (!img) {
        if (!fig.querySelector('table, math, pre') && squash(fig.textContent).length < 300) fig.remove();
        else unwrap(fig);
        return;
      }
      fig.replaceWith(makeThumb(img, fig.querySelector('figcaption')));
    });
    // PDF display equations: inline, centred, at print size (like Wikipedia's math images)
    content.querySelectorAll('img[data-wk-math]').forEach((img) => {
      const w = parseInt(img.getAttribute('data-wk-math'), 10);
      img.removeAttribute('data-wk-math');
      img.className = 'mwe-math-fallback-image-display';
      if (w > 0) img.style.width = Math.min(w, 700) + 'px';
      img.alt = '';
      if (img.parentElement && img.parentElement.tagName === 'P') img.parentElement.setAttribute('data-wk-eq', '');
    });
    // numbered display equations: formula centred, number at the right margin
    content.querySelectorAll('[data-wk-eq]').forEach((p) => { p.removeAttribute('data-wk-eq'); p.className = 'wk-eq'; });
    content.querySelectorAll('span[data-wk-eqno]').forEach((sp) => { sp.removeAttribute('data-wk-eqno'); sp.className = 'wk-eqno'; });
    content.querySelectorAll('img').forEach((img) => {
      if (img.closest('.thumb') || img.classList.contains('mwe-math-fallback-image-display')) return;
      let target = img;
      while (target.parentElement && target.parentElement !== content &&
        !squash(target.parentElement.textContent) && target.parentElement.querySelectorAll('img').length === 1) {
        target = target.parentElement;
      }
      const lonely = target !== img || !squash((img.parentElement || content).textContent);
      if (!lonely) return;
      const alt = squash(img.getAttribute('alt'));
      target.replaceWith(makeThumb(img, alt.length >= 12 ? el('div', null, alt) : null));
    });
    // a bare caption paragraph right after a thumbnail belongs to it
    content.querySelectorAll('.thumb').forEach((th) => {
      const next = th.nextElementSibling;
      if (!next || next.tagName !== 'P') return;
      const t = squash(next.textContent);
      const old = th.querySelector('.thumbcaption');
      // an existing caption is only replaced when it came from alt text and the paragraph ends in a photo credit
      if (old && !(th.querySelector('img') && squash(th.querySelector('img').getAttribute('alt')) === squash(old.textContent) &&
        /\((?:[^()]*\b(getty|ap photo|reuters|afp|images|photo|courtesy|via)\b[^()]*)\)$/i.test(t) && t.length < 400)) return;
      if (old) old.remove();
      if (t.length < (old ? 400 : 200) && /(credit|photograph|photo|illustration|getty|reuters|ap photo|afp|courtesy|via)\b/i.test(t)) {
        const cap = el('div', 'thumbcaption');
        while (next.firstChild) cap.append(next.firstChild);
        th.querySelector('.thumbinner').append(cap);
        next.remove();
      }
    });

    // figcaptions that follow a thumbnail join it; orphans and credit lines go
    const NAME_OUTLET = /^[\p{Lu}][\p{L} .'’-]{2,40}\s[|/]\s[\p{L}0-9 .&'’-]{2,40}$/u;
    const CREDIT = /(getty images|ap photo|\bafp\b|reuters|shutterstock|for npr|\/\s?getty|via getty|courtesy of|photo(graph)? by|illustration by|image:|photo:|credit:|crédit\s*:|foto:|bild:|quelle:|fuente:|fonte:|crédito:|写真:|撮影:|사진[:=]|출처:|\bimagn\b|alamy|\bepa\b|pool photo|\bdpa\b|\befe\b|\bansa\b|\bkyodo\b)/i;
    [...content.children].forEach((b) => {
      if (!inContent(b)) return;
      const t = squash(b.textContent);
      const isCap = b.tagName === 'FIGCAPTION' || (b.tagName === 'P' && NAME_OUTLET.test(t)) || (b.tagName === 'P' && t.length < 140 && CREDIT.test(t) && !/[.!?]["”]?$/.test(t.replace(/(images|photo|reuters|afp|epa)$/i, '')));
      if (!isCap) return;
      let prev = b.previousElementSibling;
      while (prev && prev.tagName === 'FIGCAPTION') prev = prev.previousElementSibling;
      if (prev && prev.classList.contains('thumb') && t) {
        let cap = prev.querySelector('.thumbcaption');
        if (!cap) { cap = el('div', 'thumbcaption'); prev.querySelector('.thumbinner').append(cap); } else cap.append(' ');
        if (!squash(cap.textContent).includes(t)) while (b.firstChild) cap.append(b.firstChild);
      }
      b.remove();
    });
    content.querySelectorAll('figcaption').forEach((f) => { if (!f.closest('.thumb')) f.remove(); });

    // wire-service credits at the very end
    [...content.children].slice(-4).forEach((b) => {
      const t = squash(b.textContent);
      if (b.tagName === 'P' && t.length < 300 && /^(reporting by|additional reporting|writing by|editing by|contributing:|compiled by|with reporting (from|by)|the associated press contributed|associated press writers? .{0,80}contributed|this (story|article) (was|has been) (updated|corrected)|.{0,80}contributed to this (report|story|article)\.?$)/i.test(t)) b.remove();
    });

    // site furniture that reads like prose
    const FURNITURE = /^(how would you rate this|was this (page|article|information) helpful|content source:?$|about this page$|(page last )?reviewed:? .{0,40}\d{4}$|sources and page info|follow this (preprint|article|author)|new results follow this|multiple requests from the same ip|\d+ pages?$|.{0,40} thank the following for their generous|cet article vous a-t-il été utile|ce contenu vous a-t-il été utile|war dieser artikel hilfreich|¿te resultó útil este artículo|questo articolo ti è stato utile|este artigo foi útil)/i;
    // boilerplate lines at any depth (journal widgets, newsletter pitches, audience tabs)
    const BOILER = /^(read article|read more|read and download the article|request a detailed protocol|download (references|citation|pdf)|reprints and permissions|author notes|copyright|the copyright holder for this (pre)?print.*|the authors? (have|has) declared no competing interests?\.?|competing interests?:? the authors declare no .*|author to whom correspondence should be addressed\.?|correspondence to .{3,120}\.|commenting on this article is (now )?closed\.?|click to view this article collection in pdf format|join medium for free.*|remember me for faster sign in|unlock the editor.s digest for free|follow topics and authors from this story.*|(.{0,40} )?(our|this|the) (weekly|daily) .{0,40}(roundup|newsletter|briefing) makes it easier\.?|for everyone|for (health ?care|public health) (providers|professionals)|archive|(\d{4} \(\d+\)\s*){3,}|\d+ min read( \w{3,9} \d{1,2}, \d{4})?|working paper \d+|(issue|revision) date \w+ \d{4}|baseline (widely|newly) available.*|see full compatibility( learn more)?|read the full (story|article|report|post) here\.?|check out .{0,60}(live blog|coverage|live updates) here\b.*|(mon|tue|wed|thu|fri|sat|sun)[a-z]*,? \w{3,9}\.? \d{1,2},? \d{4} ?\d{1,2}:\d{2} ?(am|pm)( [a-z]{2,4})?|[\d,.]+k? views?( [\d,.]+k? downloads?)?( [\d,.]+k? citations?)?|lire l’article|télécharger (le pdf|les références|la citation)|aucun conflit d’intérêts?|les commentaires sont fermés|leer el artículo|descargar (pdf|referencias|cita)|los autores declaran no tener conflictos de interés|artikel lesen|pdf herunterladen|literatur herunterladen|keine interessenkonflikte|leggi l’articolo|scarica (il )?pdf|ler o artigo|baixar pdf|\d+ min(?:utes?)? de lecture|\d+ minutos? de lectura|\d+ minuten lesezeit|\d+ 分で読めます|\d+분 분량)$/i;
    content.querySelectorAll('p, div, li, ul, details, summary, span').forEach((b) => {
      if (!inContent(b) || b.closest('.thumb, table, .references, figure')) return;
      if (b.tagName === 'SPAN' && (!b.parentElement || squash(b.parentElement.textContent) !== squash(b.textContent))) return; // never mid-sentence
      const t = squash(b.textContent);
      if (!t || t.length > (/^the copyright holder/i.test(t) ? 400 : 160) || !BOILER.test(t)) return;
      const host = b.tagName === 'SUMMARY' ? b.closest('details') || b : b;
      const li = host.tagName === 'LI' && host.parentElement;
      host.remove();
      if (li && !squash(li.textContent)) li.remove();
    });
    // live-blog furniture: chart widget titles ("HACK, 1-month") and reporter sign-offs ("— Tobias Burns")
    content.querySelectorAll('p').forEach((p) => {
      if (!inContent(p)) return;
      const t = squash(p.textContent);
      if (/^\*?[Dd]ata (is|are) delayed\b|^[Ll]ast \| |^[A-Z][A-Z0-9.^=-]{0,9}(,| –| -| ·)\s*\d+[- ](day|week|month|year|d|m|y)s?$|^(1D|5D|1M|3M|6M|YTD|1Y|5Y|ALL)( (1D|5D|1M|3M|6M|YTD|1Y|5Y|ALL))+$/.test(t)) {
        for (let k = 0, pv = p.previousElementSibling; k < 2 && pv && pv.tagName === 'P' && squash(pv.textContent).length < 60 && !/[.!?:”"]$/.test(squash(pv.textContent)); k++) { const nx = pv.previousElementSibling; pv.remove(); pv = nx; }
        const nx = p.nextElementSibling;
        if (nx && nx.tagName === 'P' && !nx.querySelector('img, math') && squash(nx.textContent).length < 60 && !/[.!?:”"]$/.test(squash(nx.textContent))) nx.remove();
        p.remove();
        return;
      }
      if (!p.closest('blockquote, figure, .thumb') && /^(—|–|--)\s*\p{Lu}[\p{L}.'’-]+(\s+\p{Lu}[\p{L}.'’-]+){0,3}(\s*(,|\band\b|&)\s*\p{Lu}[\p{L}.'’-]+(\s+\p{Lu}[\p{L}.'’-]+){0,3})*$/u.test(t)) p.remove();
    });
    // section names repeated as plain paragraphs (in-page tab bars, jump links)
    const headTexts = new Set([...content.querySelectorAll('h2,h3,h4')].map((h) => squash(h.textContent).toLowerCase()));
    content.querySelectorAll('p').forEach((p) => {
      const t = squash(p.textContent).toLowerCase();
      if (t && t.length < 60 && headTexts.has(t) && !p.querySelector('img, math')) p.remove();
    });
    // a kicker label ("Faith-based") just before the opening paragraph
    {
      const k = [...content.children].slice(0, 3).find((b) => b.tagName === 'P');
      const nx = k && k.nextElementSibling;
      const kt = k ? squash(k.textContent) : '';
      const lone = k && k.querySelector('a') && squash(k.querySelector('a').textContent) === kt;
      if (k && kt && kt.split(' ').length <= 3 && !/[.!?:”"]$/.test(kt) && nx && (lone || (nx.tagName === 'P' && squash(nx.textContent).length > 120))) k.remove();
    }
    // closing author lists ("Tom Warren") and horizontal rules (Wikipedia has neither)
    const authorBits = byline ? byline.toLowerCase().split(/\s*(?:,|\band\b|&)\s*/).filter(Boolean) : [];
    [...content.children].slice(-5).flatMap((b) => [b, ...b.querySelectorAll('ul')]).forEach((b) => {
      if (!/^(UL|P|DIV)$/.test(b.tagName) || b.querySelector(b.tagName === 'UL' ? 'math' : 'img, math')) return;
      const items = (b.tagName === 'UL' ? [...b.children].map((li) => squash(li.textContent).toLowerCase()) : [squash(b.textContent).toLowerCase()]).filter(Boolean);
      if (authorBits.length && items.length && items.every((x) => x && authorBits.includes(x))) b.remove();
    });
    content.querySelectorAll('hr').forEach((h) => h.remove());

    const kidsF = [...content.children];
    kidsF.forEach((b, i) => {
      if (!/^(P|DIV)$/.test(b.tagName)) return;
      const t = squash(b.textContent);
      if (!t || t.length > 300) return;
      if (FURNITURE.test(t)) return b.remove();
      // ALL-CAPS related-story links dropped between paragraphs
      const a = b.querySelector('a');
      if (a && squash(a.textContent) === t && t.length > 20 && t === t.toUpperCase() && /[A-Z]{3}/.test(t)) return b.remove();
      // closing author bio
      if (i >= kidsF.length - 4 && /^\p{Lu}[\p{L}.'’-]+( \p{Lu}[\p{L}.'’-]+){1,3} is (a|an|the) [^.]{0,80}\b(correspondent|reporter|writer|editor|columnist|journalist|contributor|producer|host|critic)\b/u.test(t)) b.remove();
    });

    let leadImg = null;
    let leadCap = '';
    const firstThumb = content.querySelector('.thumb');
    if (firstThumb && [...content.children].indexOf(firstThumb) <= 3) {
      leadImg = firstThumb.querySelector('img');
      leadCap = squash((firstThumb.querySelector('.thumbcaption') || {}).textContent);
      firstThumb.remove();
    } else if (input.leadImage && input.leadImage.src) {
      leadImg = el('img');
      leadImg.src = input.leadImage.src;
      leadImg.alt = '';
      leadCap = squash(input.leadImage.caption);
    }

    content.querySelectorAll('p, li, blockquote').forEach((p) => {
      if (!squash(p.textContent) && !p.querySelector('img, math, br + br')) p.remove();
    });

    content.querySelectorAll('table').forEach((t) => {
      t.classList.add('wikitable');
      const wrap = el('div', 'table-wrap');
      t.replaceWith(wrap);
      wrap.append(t);
    });

    return { content, title, byline, published, publishedDateOnly, section, siteName, leadImg, leadCap };
  }

  // ---------- links -> wiki links + numbered citations ----------
  function cite(content, input, doc) {
    const el = (tag, cls, text) => {
      const n = doc.createElement(tag);
      if (cls) n.className = cls;
      if (text != null) n.textContent = text;
      return n;
    };
    const page = input.url ? new URL(input.url) : null;
    const pageHost = page ? page.hostname.replace(/^www\./, '') : '';
    // blocks inside the article's own reference/notes sections: no [n] markers there
    const inRefs = new Set();
    let refLvl = null;
    [...content.children].forEach((b) => {
      if (isHead(b)) {
        const lvl = +b.tagName[1];
        if (refLvl !== null && lvl <= refLvl) refLvl = null;
        if (REF_HEAD.test(squash(b.textContent))) refLvl = lvl;
      } else if (refLvl !== null) inRefs.add(b);
    });
    const topBlock = (n) => { while (n && n.parentElement !== content) n = n.parentElement; return n; };

    const refs = new Map();
    const list = [];
    content.querySelectorAll('a').forEach((a) => {
      const label = squash(a.textContent);
      if (LINK_NOISE.test(label)) { a.remove(); return; }
      let u;
      try { u = new URL(a.getAttribute('href') || '', input.url || undefined); } catch (_) { u = null; }
      const samePage = u && page && u.hash && u.origin + u.pathname + u.search === page.origin + page.pathname + page.search;
      if (!u || !/^https?:$/.test(u.protocol) || samePage) { a.replaceWith(...a.childNodes); return; }
      a.href = u.href;
      const host = u.hostname.replace(/^www\./, '');
      const internal = pageHost && (host === pageHost || host.endsWith('.' + pageHost) || pageHost.endsWith('.' + host));
      if (internal) { a.classList.add('internal'); return; }
      a.classList.add('external');
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      if (!label || input.kind === 'pdf' || inRefs.has(topBlock(a)) || a.closest('.thumbcaption')) return;
      let r = refs.get(u.href);
      if (!r) {
        r = { n: list.length + 1, url: u.href, host, title: label.length > 110 ? label.slice(0, 107) + '…' : label, backs: [] };
        refs.set(u.href, r);
        list.push(r);
      }
      const id = `cite_ref-${r.n}-${r.backs.length}`;
      r.backs.push(id);
      const sup = el('sup', 'ref');
      sup.id = id;
      const sa = el('a', null, `[${r.n}]`);
      sa.setAttribute('href', `#cite_note-${r.n}`);
      sup.append(sa);
      a.after(sup);
    });
    const hasOwnRefs = [...content.children].some((b) => isHead(b) && REF_HEAD.test(squash(b.textContent)));
    return { list, refTitle: hasOwnRefs ? 'Sources' : 'References' };
  }

  // ---------- render ----------
  function build(input, opts = {}) {
    const doc = opts.doc || document;
    const el = (tag, cls, text) => {
      const n = doc.createElement(tag);
      if (cls) n.className = cls;
      if (text != null) n.textContent = text;
      return n;
    };
    const extLink = (text, href, cls = 'external') => {
      const a = el('a', cls, text);
      a.href = href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      return a;
    };
    const c = clean(input, doc);
    const { content, siteName } = c;
    const today = new Date();
    const wordCount = words(content.textContent);
    const minutes = Math.max(1, Math.round(wordCount / 230));
    // "Tobacco fact sheet"-style lone links between paragraphs -> a See also section
    const lone = [...content.querySelectorAll(':scope > p')].filter((p) => {
      const a = p.querySelector('a');
      const t = squash(p.textContent);
      return a && p.children.length === 1 && squash(a.textContent) === t && t.length >= 3 && t.length < 90 && !/[.!]$/.test(t) && /^https?:/i.test(a.getAttribute('href') || '');
    });
    const seeAlso = [];
    if (lone.length >= 2) {
      lone.forEach((p) => {
        const a = p.querySelector('a');
        if (!seeAlso.some((x) => x.getAttribute('href') === a.getAttribute('href'))) seeAlso.push(a);
        p.remove();
      });
    }
    const { list: refList, refTitle } = cite(content, input, doc);
    if (seeAlso.length) {
      const h = el('h2', null, 'See also');
      h.id = 'See_also';
      const ul = el('ul');
      seeAlso.forEach((a) => { const li = el('li'); li.append(extLink(squash(a.textContent), a.getAttribute('href'))); ul.append(li); });
      content.append(h, ul);
    }

    if (refList.length) {
      const h = el('h2', null, refTitle);
      h.id = 'References';
      const ol = el('ol', 'references');
      refList.forEach((r) => {
        const li = el('li');
        li.id = `cite_note-${r.n}`;
        const back = el('span', 'back');
        if (r.backs.length === 1) {
          const b = el('a', null, '^');
          b.setAttribute('href', `#${r.backs[0]}`);
          back.append(b, ' ');
        } else {
          back.append('^ ');
          r.backs.forEach((bid, i) => {
            const b = el('a', null, i < 26 ? String.fromCharCode(97 + i) : String(i + 1));
            b.setAttribute('href', `#${bid}`);
            back.append(b, ' ');
          });
        }
        const citeEl = el('cite');
        citeEl.append('“', extLink(r.title, r.url), '”. ', r.host, `. Retrieved ${fmtDate(today)}.`);
        li.append(back, citeEl);
        ol.append(li);
      });
      content.append(h, ol);
    }

    const extra = (input.links || []).filter((l) => l && /^https?:/i.test(l.href)).slice(0, 30);
    const isWeb = input.url && /^https?:/i.test(input.url);
    if (isWeb || extra.length || input.sourceHref) {
      const h = el('h2', null, 'External links');
      h.id = 'External_links';
      const ul = el('ul');
      if (isWeb) {
        const li = el('li');
        li.append('Original article: ', extLink(`${c.title} – ${siteName}`, input.url));
        ul.append(li);
      } else if (input.sourceHref) {
        const li = el('li');
        li.append('Original document: ', extLink(input.sourceLabel || 'PDF', input.sourceHref));
        ul.append(li);
      }
      extra.forEach((l) => { const li = el('li'); li.append(extLink(l.text || l.href, l.href)); ul.append(li); });
      content.append(h, ul);
    }

    // ---------- infobox ----------
    const infobox = el('aside', 'infobox');
    infobox.append(el('div', 'ib-title', c.title.length > 60 ? siteName : c.title));
    if (c.leadImg) {
      const wrap = el('div', 'ib-image');
      wrap.append(c.leadImg);
      infobox.append(wrap);
      if (c.leadCap) infobox.append(el('div', 'ib-caption', c.leadCap));
    }
    const rows = el('table');
    const addRow = (label, value) => {
      if (!value) return;
      const tr = el('tr');
      tr.append(el('th', null, label));
      const td = el('td');
      if (typeof value === 'string') td.textContent = value;
      else if (value.href) td.append(extLink(value.text, value.href));
      else td.append(value);
      tr.append(td);
      rows.append(tr);
    };
    addRow(/,|\band\b|et al/.test(c.byline) ? 'Authors' : 'Author', c.byline);
    addRow('Published', c.published && fmtDate(c.published, c.publishedDateOnly));
    addRow('Source', siteName);
    addRow('Section', c.section.length <= 40 ? c.section : '');
    (input.rows || []).forEach(([k, v]) => addRow(k, v));
    addRow('Length', `${wordCount.toLocaleString('en-US')} words (~${minutes} min read)`);
    if (input.lang) {
      let name = input.lang;
      try { name = new Intl.DisplayNames(['en'], { type: 'language' }).of(input.lang) || input.lang; } catch (_) { /* keep code */ }
      addRow('Language', name);
    }
    if (isWeb) addRow('Website', { text: input.host, href: input.url });
    if (rows.children.length) infobox.append(rows);
    content.prepend(infobox);

    // ---------- page chrome (Vector 2022 layout) ----------
    const root = el('div', 'root');
    root.tabIndex = -1;
    const prefersDark = (() => { try { return matchMedia('(prefers-color-scheme: dark)').matches; } catch (_) { return false; } })();
    const prefs = { theme: opts.theme || 'auto', size: 'standard', width: 'standard', ...(opts.prefs || {}) };
    if (opts.theme) prefs.theme = opts.theme;
    const applyPrefs = () => {
      root.classList.toggle('dark', prefs.theme === 'dark' || (prefs.theme === 'auto' && prefersDark));
      root.dataset.size = prefs.size;
      root.dataset.width = prefs.width;
    };
    applyPrefs();
    const svg = (d) => { const s = doc.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 20 20'); s.setAttribute('aria-hidden', 'true'); const p = doc.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); s.append(p); return s; };
    const ICON_MENU = 'M1 3v2h18V3zm0 8h18V9H1zm0 6h18v-2H1z';
    const ICON_SEARCH = 'M12.2 13.6a7 7 0 1 1 1.4-1.4l5.4 5.4-1.4 1.4zM3 8a5 5 0 1 0 10 0A5 5 0 0 0 3 8';
    const ICON_EYE = 'M10 14.5a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9M10 3C3 3 0 10 0 10s3 7 10 7 10-7 10-7-3-7-10-7m0 4.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5';
    const iconBtn = (d, label) => { const b = el('button', 'icon-btn'); b.type = 'button'; b.title = label; b.setAttribute('aria-label', label); b.append(svg(d)); return b; };

    // header: menu, wordmark, search, appearance, exit
    const bar = el('header', 'bar');
    const barStart = el('div', 'bar-start');
    const menuBtn = iconBtn(ICON_MENU, 'Contents');
    const brand = el('a', 'brand');
    brand.setAttribute('href', '#top');
    brand.append(el('span', 'wordmark', 'Wikify'), el('span', 'tagmark', 'The Wikipedia-style reader'));
    // Like Wikipedia's logo, the wordmark leads to the main page: the Wikify dashboard, in a new tab.
    brand.title = 'Wikify dashboard';
    brand.addEventListener('click', (e) => {
      const rt = typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id ? chrome.runtime : null;
      if (!rt) return;
      e.preventDefault();
      rt.sendMessage({ type: 'open-viewer' }).catch(() => {});
    });
    barStart.append(menuBtn, brand);
    const search = el('form', 'search');
    search.setAttribute('role', 'search');
    const sIcon = el('span', 'search-icon');
    sIcon.append(svg(ICON_SEARCH));
    const sInput = el('input');
    sInput.type = 'search';
    sInput.placeholder = 'Search this article';
    sInput.setAttribute('aria-label', 'Search this article');
    const sCount = el('span', 'search-count');
    const sBtn = el('button', 'cdx-btn', 'Search');
    sBtn.type = 'submit';
    const sField = el('div', 'search-field');
    sField.append(sIcon, sInput, sCount);
    search.append(sField, sBtn);
    const barEnd = el('div', 'bar-end');
    const appearBtn = iconBtn(ICON_EYE, 'Appearance');
    barEnd.append(appearBtn);
    if (opts.onClose) {
      const exitBtn = el('button', 'quiet-btn', opts.closeLabel || 'Exit');
      exitBtn.type = 'button';
      exitBtn.title = opts.closeTitle || 'Back to the original page (Esc)';
      exitBtn.addEventListener('click', () => opts.onClose());
      barEnd.append(exitBtn);
    }
    bar.append(barStart, search, barEnd);

    // Back to the dashboard: a small bordered box in the bottom right, labelled the way Wikipedia
    // labels its own home link. Only where the extension is running (not in exported copies).
    const rtHome = typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id ? chrome.runtime : null;
    if (rtHome || opts.onHome) {
      const home = el('button', 'home-link');
      home.type = 'button';
      home.title = 'Back to the Wikify dashboard';
      home.append(svg('M10 1 0 10h3v9h5v-6h4v6h5v-9h3z'), el('span', null, 'Main page'));
      home.addEventListener('click', () => { if (opts.onHome) opts.onHome(); else rtHome.sendMessage({ type: 'open-viewer' }).catch(() => {}); });
      root.append(home);
    }

    const layout = el('div', 'layout');
    const col = el('div', 'col');
    const pageEl = el('main', 'page');

    const h1 = el('h1', 'title', c.title);
    const tabs = el('div', 'tabs');
    const tabsL = el('div');
    const tabsR = el('div');
    tabsL.append(el('span', 'tab active', 'Article'));
    tabsR.append(el('span', 'tab active', 'Read'));
    // Download as PDF: Chrome's print dialog on a print layout (Save as PDF keeps the text selectable)
    const pdfTab = el('button', 'tab', 'Download as PDF');
    pdfTab.type = 'button';
    pdfTab.title = 'Save this page as a PDF (choose “Save as PDF” in the print dialog)';
    pdfTab.addEventListener('click', () => {
      // lazy images would print blank
      root.querySelectorAll('img[loading="lazy"]').forEach((im) => im.removeAttribute('loading'));
      if (opts.onPrint) opts.onPrint(c.title); else window.print();
    });
    tabsR.append(pdfTab);
    if (opts.onViewOriginal) {
      const t = el('button', 'tab', 'View original');
      t.type = 'button';
      t.addEventListener('click', () => opts.onViewOriginal());
      tabsR.append(t);
    }
    tabs.append(tabsL, tabsR);
    const tagline = el('div', 'tagline', `From ${siteName}, the free encyclopedia`);
    const hatnote = el('div', 'hatnote');
    if (isWeb) {
      hatnote.append(`This is a Wikipedia-style view of an article published by ${siteName}. `, extLink('Read the original', input.url), '.');
    } else {
      hatnote.append(`This is a Wikipedia-style view of ${input.sourceLabel ? '“' + input.sourceLabel + '”' : 'a PDF document'}.`);
    }
    const notice = [];
    if (input.truncated) {
      const box = el('div', 'ambox');
      box.append(el('div', 'ambox-icon', '!'));
      const txt = el('div', 'ambox-text');
      txt.append(el('b', null, 'This article may be incomplete.'), ' ',
        `${siteName || 'The publisher'} shows the full text only to subscribers or signed-in readers, so this page has only the part that loaded. `,
        'Sign in on the ', extLink('original page', input.url), ', then convert it again.');
      box.append(txt);
      notice.push(box);
    }
    const titleRow = el('div', 'titlebar');
    const tocToggle = iconBtn(ICON_MENU, 'Show contents');
    tocToggle.classList.add('toc-toggle');
    titleRow.append(tocToggle, h1);
    pageEl.append(titleRow, tabs, tagline, hatnote, ...notice, content);

    const cats = [...new Set((input.categories || []).map(squash).filter((x) => x && x.length < 40))].slice(0, 8);
    if (cats.length) {
      const box = el('div', 'catlinks');
      box.append(el('b', null, 'Categories: '));
      cats.forEach((x) => box.append(el('span', null, x)));
      pageEl.append(box);
    }

    const footer = el('footer', 'footer');
    const f1 = el('p');
    if (isWeb) f1.append('Retrieved from “', extLink(input.url, input.url, ''), '”');
    else f1.append(`Converted from ${input.sourceLabel || 'a PDF document'}`);
    const f2 = el('p', null,
      `This view was generated on ${fmtDate(today)} at ${today.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} by Wikify. ` +
      `Text and images belong to the original ${isWeb ? 'publisher' : 'authors'}.`);
    footer.append(f1, f2);
    col.append(pageEl, footer);

    // ---------- contents sidebar ----------
    const heads = [...content.querySelectorAll('h2,h3,h4')];
    heads.forEach((h, i) => { if (!h.id) h.id = 'sec-' + (i + 1); });
    const tocLinks = [];
    const pinHead = (title, onHide) => {
      const hd = el('div', 'pin-head');
      const hide = el('button', 'pin-btn', 'hide');
      hide.type = 'button';
      hide.addEventListener('click', onHide);
      hd.append(el('h2', null, title), hide);
      return hd;
    };
    if (heads.length >= 2) {
      const toc = el('nav', 'toc');
      toc.setAttribute('aria-label', 'Contents');
      toc.append(pinHead('Contents', () => layout.classList.add('toc-hidden')));
      const ul = el('ul');
      const addItem = (cls, text, id) => {
        const li = el('li', cls);
        const a = el('a');
        a.setAttribute('href', '#' + id);
        a.append(text);
        li.append(a);
        ul.append(li);
        return a;
      };
      tocLinks.push([null, addItem('l0', '(Top)', 'top')]);
      heads.forEach((h) => tocLinks.push([h, addItem('l' + (+h.tagName[1] - 2), squash(h.textContent), h.id)]));
      toc.append(ul);
      layout.append(toc);
      const showToc = () => { layout.classList.toggle('toc-hidden'); };
      tocToggle.addEventListener('click', showToc);
      menuBtn.addEventListener('click', showToc);
    } else { layout.classList.add('no-toc'); menuBtn.hidden = true; }
    layout.append(col);

    // ---------- appearance panel ----------
    const appear = el('nav', 'appearance');
    appear.setAttribute('aria-label', 'Appearance');
    appear.append(pinHead('Appearance', () => layout.classList.add('appearance-hidden')));
    const group = (label, key, choices, note) => {
      const g = el('fieldset', 'ap-group');
      const lg = el('legend', null, label);
      if (note) lg.append(' ', el('span', 'ap-note', note));
      g.append(lg);
      const name = 'wk-' + key + '-' + Math.random().toString(36).slice(2, 7);
      choices.forEach(([v, text]) => {
        const lb = el('label');
        const r = el('input');
        r.type = 'radio'; r.name = name; r.value = v; if (prefs[key] === v) { r.setAttribute('checked', ''); r.checked = true; }
        r.addEventListener('change', () => {
          prefs[key] = v;
          applyPrefs();
          if (key === 'theme' && opts.onTheme) opts.onTheme(v);
          if (opts.onPrefs) opts.onPrefs({ ...prefs });
        });
        lb.append(r, el('span', null, text));
        g.append(lb);
      });
      appear.append(g);
    };
    group('Text', 'size', [['small', 'Small'], ['standard', 'Standard'], ['large', 'Large']]);
    group('Width', 'width', [['standard', 'Standard'], ['wide', 'Wide']]);
    group('Color', 'theme', [['auto', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']], '(beta)');
    layout.append(appear);
    appearBtn.addEventListener('click', () => layout.classList.toggle('appearance-hidden'));
    root.append(bar, layout);

    // ---------- search within the article ----------
    let hits = [], hitAt = -1, lastQ = '';
    const HL = typeof CSS !== 'undefined' && CSS.highlights && typeof Highlight !== 'undefined';
    const findAll = (q) => {
      const out = [];
      const ql = q.toLowerCase();
      const walk = doc.createTreeWalker(pageEl, 4 /* SHOW_TEXT */);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        const t = n.nodeValue.toLowerCase();
        for (let i = t.indexOf(ql); i !== -1; i = t.indexOf(ql, i + ql.length)) {
          const r = doc.createRange();
          r.setStart(n, i); r.setEnd(n, i + ql.length);
          out.push(r);
        }
      }
      return out;
    };
    search.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = sInput.value.trim();
      if (!q) { sCount.textContent = ''; if (HL) CSS.highlights.delete('wk-find'); return; }
      if (q !== lastQ) {
        lastQ = q; hits = findAll(q); hitAt = -1;
        if (HL) CSS.highlights.set('wk-find', new Highlight(...hits));
      }
      if (!hits.length) { sCount.textContent = 'No results'; return; }
      hitAt = (hitAt + 1) % hits.length;
      sCount.textContent = `${hitAt + 1}/${hits.length}`;
      if (HL) CSS.highlights.set('wk-find-current', new Highlight(hits[hitAt]));
      const n = hits[hitAt].startContainer.parentElement;
      if (n) n.scrollIntoView({ block: 'center' });
    });
    sInput.addEventListener('input', () => { if (!sInput.value.trim()) { lastQ = ''; hits = []; sCount.textContent = ''; if (HL) { CSS.highlights.delete('wk-find'); CSS.highlights.delete('wk-find-current'); } } });

    // ---------- behaviour ----------
    root.addEventListener('click', (e) => {
      const a = e.target.closest && e.target.closest('a[href^="#"]');
      if (!a) return;
      e.preventDefault();
      const id = a.getAttribute('href').slice(1);
      if (id === 'top' || !id) { root.scrollTo({ top: 0 }); return; }
      const t = root.querySelector(`[id="${id.replace(/"/g, '\\"')}"]`);
      if (!t) return;
      t.scrollIntoView({ block: 'start' });
      if (t.tagName === 'LI' || t.tagName === 'SUP') { t.classList.remove('flash'); void t.offsetWidth; t.classList.add('flash'); }
    });
    let ticking = false;
    const spy = () => {
      ticking = false;
      if (!tocLinks.length) return;
      const top = root.getBoundingClientRect().top;
      let cur = null;
      for (const [h, a] of tocLinks) { if (!h || h.getBoundingClientRect().top - top <= 90) cur = a; else break; }
      tocLinks.forEach(([, a]) => a.classList.toggle('active', a === cur));
    };
    root.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(spy); } }, { passive: true });
    root.__wikifySpy = spy;
    root.__wikifyWords = wordCount;

    return root;
  }

  // Reading history for the dashboard: the last 60 things converted, newest first. Titles, addresses
  // and word counts only, kept in this browser's extension storage.
  async function remember(entry) {
    try {
      if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) return;
      const { history = [] } = await chrome.storage.local.get({ history: [] });
      const e = { title: String(entry.title || '').slice(0, 200), url: entry.url || '', kind: entry.kind || 'page', words: entry.words || 0, ts: Date.now() };
      const rest = history.filter((h) => !(e.url ? h.url === e.url : h.title === e.title && h.kind === e.kind));
      await chrome.storage.local.set({ history: [e, ...rest].slice(0, 60) });
    } catch (err) {}
  }

  return { build, clean, squash, remember };
})();
