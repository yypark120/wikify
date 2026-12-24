// PDF -> article input for WikifyCore. Pure module: give it a pdf.js namespace
// and the file bytes. Runs in the viewer page and in Node (test/run-pdf.mjs).
//
// PDFs carry positioned glyph runs, not structure, so this rebuilds it:
// lines (from runs) -> drop running headers/footers/page numbers -> title,
// authors, abstract -> headings (numbering, size, weight) -> paragraphs (gaps,
// indents, short last lines) -> captions and reference lists.

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const squash = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const words = (s) => (String(s).match(/\S+/g) || []).length;
const median = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

const BOLD = /bold|black|heavy|semibold|demibold|demi\b|-medi\b|medium|[-,_]bd\b|cmbx|-b$|\.b$/i;
const ITALIC = /italic|oblique|cmti|-it\b|[-,_]i$|slanted/i;

// ---------- inline math ----------
// TeX and Word set math in dedicated fonts (CMMI/CMSY/CMEX, AMS, STIX/Cambria Math, MathPi...).
// Runs in those fonts, plus the scripts and operators around them, are rebuilt as MathML.
const MATHFONT = /(^|\+|tex-)(matha\d|mathb\d|pi_?chars|tex_cm_maths|tex_cm_extra|universal-?pi|cmmi|cmsy|cmex|cmmib|cmbsy|msam|msbm|eufm|eusm|eurm|rsfs|lmmath|latinmodern-math|stix.*math|stixgeneral-italic|stixmath|cambria-?math|xits.*math|asana|texgyre\w*-math|newcm\w*math|mtmi|mtsy|mtex|rmtmi|txmi|txsy|txex|pxmi|pxsy|pxex|ntxmi|ntxsy|euclid|mathematicalpi|mathpi|mt-?extra|lucidanewmath|symbolmt|cmmi\d)/i;
// Greek fonts with no Unicode map deliver the Symbol-font letters ("s" for σ): decode those
const GREEKFONT = /(^|\+)(symbol(?!mt)|pi_?chars|mathpi|universal-?pi|euclid-?symbol|psymbol|greek|grec)/i;
const SYMBOL_ENC = { a: 'α', b: 'β', c: 'χ', d: 'δ', e: 'ε', f: 'φ', g: 'γ', h: 'η', i: 'ι', j: 'ϕ', k: 'κ', l: 'λ', m: 'μ', n: 'ν', o: 'ο', p: 'π', q: 'θ', r: 'ρ', s: 'σ', t: 'τ', u: 'υ', v: 'ϖ', w: 'ω', x: 'ξ', y: 'ψ', z: 'ζ',
  A: 'Α', B: 'Β', C: 'Χ', D: 'Δ', E: 'Ε', F: 'Φ', G: 'Γ', H: 'Η', I: 'Ι', J: 'ϑ', K: 'Κ', L: 'Λ', M: 'Μ', N: 'Ν', O: 'Ο', P: 'Π', Q: 'Θ', R: 'Ρ', S: 'Σ', T: 'Τ', U: 'Υ', V: 'ς', W: 'Ω', X: 'Ξ', Y: 'Ψ', Z: 'Ζ' };
// Some publishers embed CM symbol fonts with a shifted encoding (ð for '(' , ¼ for '=', control codes for ×/·).
const CMSY_SHIFT = { 'ð': '(', 'Þ': ')', '¼': '=', 'þ': '+', 'À': '−', '\u0000': '−', '\u0001': '·', '\u0002': '×', '\u0003': '∗', '\u0004': '÷', '\u0006': '±', '\u0007': '∓', '\u000e': '∘', '\u000f': '•', '\u0014': '≤', '\u0015': '≥', '\u0018': '∼', '\u0019': '≈', 'Ã': '×', 'Á': '·', '½': '[' };
const CMEXFONT = /tex_cm_maths_extension|^(\w+\+)?cmex/i;
const CMEX_ENC = { P: '∑', X: '∑', Q: '∏', Y: '∏', R: '∫', Z: '∫', S: '∮', '[': '⋃', T: '⋃', '\\': '⋂', U: '⋂', '`': '∐', a: '∐', p: '√', q: '√', r: '√', s: '√' };
const CMSYFONT = /tex_cm_maths_symbols|^(\w+\+)?cmsy/i;
// mathabx's matha font (TeX-matha10) comes through with its own code points: '“' is =, '`' is +.
// Only these two are confirmed (NBER's regression equation); anything else still falls back to an image.
const MATHAFONT = /(^|\+|-)matha\d*$/i;
const MATHA_ENC = { '“': '=', '`': '+' };
const symbolDecode = (str, font) => (font && MATHAFONT.test(font) && /[“`]/.test(str) ? str.replace(/[“`]/g, (c) => MATHA_ENC[c]) : font && CMEXFONT.test(font) && /^\s*[PQRSTUXYZ\\[`apqrs]\s*$/.test(str) ? str.replace(/\S/, (c) => CMEX_ENC[c]) : font && CMSYFONT.test(font) && /[ðÞ¼þÀÃÁ½\u0000-\u0019]/.test(str) ? str.replace(/[ðÞ¼þÀÃÁ½\u0000-\u0019]/g, (c) => CMSY_SHIFT[c] || c) : symbolDecodeGreek(str, font));
const symbolDecodeGreek = (str, font) => (font && GREEKFONT.test(font) && /^\s*[A-Za-z]{1,4}\s*$/.test(str) ? str.replace(/[A-Za-z]/g, (c) => SYMBOL_ENC[c] || c) : str);
const BBFONT = /msbm|bbold|dsrom|doublestruck/i;
const MATH_FUNCS = /^(sin|cos|tan|cot|sec|csc|arcsin|arccos|arctan|sinh|cosh|tanh|log|ln|lg|exp|det|dim|ker|deg|gcd|arg|min|max|sup|inf|lim|argmax|argmin|softmax|sigmoid|tr|diag|rank|sgn|var|cov|mod|Pr|Concat|MultiHead|Attention|FFN|LayerNorm|ReLU|relu|head)$/;
const MO_MAP = { '-': '−', '*': '∗', "'": '′' };
const BB = { C: 'ℂ', H: 'ℍ', N: 'ℕ', P: 'ℙ', Q: 'ℚ', R: 'ℝ', Z: 'ℤ' };
const mathEsc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const bbChar = (ch) => BB[ch] || (/[A-Z]/.test(ch) ? String.fromCodePoint(0x1D538 + ch.charCodeAt(0) - 65) : ch);
const CAL = { B: 'ℬ', E: 'ℰ', F: 'ℱ', H: 'ℋ', I: 'ℐ', L: 'ℒ', M: 'ℳ', R: 'ℛ' };
const calChar = (ch) => CAL[ch] || String.fromCodePoint(0x1D49C + ch.charCodeAt(0) - 65);
const boldChar = (ch) => (/[A-Z]/.test(ch) ? String.fromCodePoint(0x1D400 + ch.charCodeAt(0) - 65) : /[a-z]/.test(ch) ? String.fromCodePoint(0x1D41A + ch.charCodeAt(0) - 97) : ch);

const MATH_WORDS = /^(where|for|and|if|otherwise|with|when|all|each|subject|to|is|of|in|on|or|as|such|that|then|else|else|given|s\.t)$/i;
// "0 . 5" and "1 0" set as separate glyphs -> one number
const mergeNumbers = (m) => m.replace(/<mn>(\d+)<\/mn><mo>\.<\/mo><mn>(\d+)<\/mn>/g, '<mn>$1.$2</mn>').replace(/<mn>([\d.]+)<\/mn>(?=<mn>)/g, (x, a) => `<mn>${a}\u0000`).replace(/\u0000<mn>/g, '');
function mathTokens(q) {
  if (q.mml) return [q.mml];
  const out = [];
  const upright = (!MATHFONT.test(q.font || '') && !q.italic && !/italic|-it\b|oblique/i.test(q.font || '')) || /cmsy|cmex|msam/i.test(q.font || '');
  const bb = BBFONT.test(q.font || '');
  const bold = /cmbx|cmmib|bold/i.test(q.font || '');
  for (const m of q.str.matchAll(/\p{L}+|\d+(?:\.\d+)?|:=|\S/gu)) {
    const t = m[0];
    if (/^\d/.test(t)) out.push(`<mn>${t}</mn>`);
    else if (/^\p{L}/u.test(t)) {
      if (bb) { out.push(...[...t].map((c) => `<mi>${bbChar(c)}</mi>`)); continue; }
      if (bold) { out.push(...[...t].map((c) => `<mi>${boldChar(c)}</mi>`)); continue; }
      if (/cmsy|cmbsy/i.test(q.font || '') && /^[A-Z]$/.test(t)) { out.push(`<mi>${calChar(t)}</mi>`); continue; }
      if (upright && MATH_WORDS.test(t)) { out.push(`<mtext>\u00a0${mathEsc(t)}\u00a0</mtext>`); continue; }
      if (t.length > 1 && (upright || MATH_FUNCS.test(t))) out.push(`<mi>${mathEsc(t)}</mi>`); // multi-letter: upright by default
      else if (upright) out.push(...[...t].map((c) => `<mi mathvariant="normal">${mathEsc(c)}</mi>`));
      else out.push(...[...t].map((c) => `<mi>${mathEsc(c)}</mi>`));
    } else if (/^[()[\]{}|‖⟨⟩]$/.test(t) && !/cmex/i.test(q.font || '')) out.push(`<mo stretchy="false">${mathEsc(t)}</mo>`);
    else out.push(`<mo>${mathEsc(MO_MAP[t] || t)}</mo>`);
  }
  return out;
}

// parts (no spaces) -> MathML, using size and baseline to find scripts and stacked fractions
function buildMath(ps, line) {
  if (!ps.length) return '';
  // top level: measure against the text line (a run may be all scripts, e.g. an inline fraction)
  const refSize = line ? line.size : Math.max(...ps.map((q) => q.size));
  const ref = line || ps.find((q) => q.size >= refSize * 0.95 && /[\p{L}\d]/u.test(q.str)) || ps.find((q) => q.size >= refSize * 0.95);
  const lvl0 = (q) => (q.mml || q.size >= refSize * 0.8 ? 0 : q.y > ref.y + refSize * 0.15 ? 1 : q.y < ref.y - refSize * 0.1 ? -1 : 0);
  // radicals and big operators have unreliable baselines: they sit at the level of what follows
  const levels = new Map(ps.map((q) => [q, lvl0(q)]));
  for (let k = ps.length - 2; k >= 0; k--) if (/^[√∑∏∫]$/.test(ps[k].str.trim()) && ps[k].size < refSize * 0.8) levels.set(ps[k], levels.get(ps[k + 1]));
  const lvl = (q) => levels.get(q);
  const out = [];
  let lastX1 = null, lastX0 = null;
  for (let i = 0; i < ps.length;) {
    if (lvl(ps[i]) === 0) {
      out.push(...mathTokens(ps[i]));
      lastX1 = ps[i].x + ps[i].w; lastX0 = ps[i].x;
      i++;
      continue;
    }
    let j = i;
    while (j < ps.length && lvl(ps[j]) !== 0) j++;
    const run = ps.slice(i, j);
    const ups = run.filter((q) => lvl(q) === 1), downs = run.filter((q) => lvl(q) === -1);
    const span = (a) => [Math.min(...a.map((q) => q.x)), Math.max(...a.map((q) => q.x + q.w))];
    let stacked = false;
    if (ups.length && downs.length) { const [a0, a1] = span(ups), [b0, b1] = span(downs); stacked = Math.min(a1, b1) - Math.max(a0, b0) > 0; }
    const attached = lastX1 !== null && span(run)[0] - lastX1 < refSize * 0.25 && out.length;
    if (stacked && !attached) out.push(`<mfrac><mrow>${buildMath(ups)}</mrow><mrow>${buildMath(downs)}</mrow></mfrac>`);
    else {
      const base = out.length ? out.pop() : '<mrow></mrow>';
      const sup = ups.length ? `<mrow>${buildMath(ups)}</mrow>` : '', sub = downs.length ? `<mrow>${buildMath(downs)}</mrow>` : '';
      // display ∑, ∏, lim, max...: limits sit above and below when they are stacked over the operator
      const bigOp = line && line.display && /^<mo>[∑∏∐⋃⋂⨁⨂⨀]<\/mo>$|^<mi>(lim|max|min|sup|inf|argmax|argmin)<\/mi>$/.test(base);
      const over = bigOp && lastX0 !== null && span(run)[0] < lastX1 + refSize * 0.1;
      if (over) out.push(sup && sub ? `<munderover>${base}${sub}${sup}</munderover>` : sup ? `<mover>${base}${sup}</mover>` : `<munder>${base}${sub}</munder>`);
      else out.push(sup && sub ? `<msubsup>${base}${sub}${sup}</msubsup>` : sup ? `<msup>${base}${sup}</msup>` : `<msub>${base}${sub}</msub>`);
    }
    lastX1 = span(run)[1];
    i = j;
  }
  // √ takes the next item
  for (let k = out.length - 2; k >= 0; k--) if (out[k] === '<mo>√</mo>') out.splice(k, 2, `<msqrt>${out[k + 1]}</msqrt>`);
  return out.join('');
}

// ---------- display equations -> MathML ----------
// Fractions and roots come from the drawn bars: what sits above and below a bar is a numerator and
// denominator; a bar with a radical glyph at its left end is a square root. Everything left is laid
// out like inline math. Returns null when a glyph can't be trusted (no Unicode map, private-use
// codes), so the caller keeps the cropped image.
const CMEX_OK = /^[()[\]{}|‖⟨⟩∑∏∐∫∬∮⋃⋂⨁⨂⨀√⌊⌋⌈⌉/\\∣^~ˆ˜]+$/;
function displayMath(parts, bars) {
  const why = (r) => { if (globalThis.WK_EQDBG) console.log('EQ-FALLBACK', r, parts.map((q) => `${q.str}|${(q.font || '').replace(/^\w+\+/, '')}`).join(' ')); return null; };
  if (!parts.length) return null;
  for (const q of parts) {
    if (/[\uE000-\uF8FF\uFFFD\u0000-\u001F]/.test(q.str)) return why('private-use glyph');
    if (/cmex|mt-?extra|maths_extension/i.test(q.font || '') && !CMEX_OK.test(q.str.trim())) return why('unmapped big symbol ' + q.str);
    if (/[ðÞ¼þÀ“”‘’`]/.test(q.str)) return why('unmapped symbol font'); // ð for (, “ for =, ` for +
  }
  const used = new Set();
  const maxSize = Math.max(...parts.map((q) => q.size));
  const layout = (ps, bs) => {
    ps = ps.slice();
    const sorted = bs.slice().sort((a, b) => (b.x1 - b.x0) - (a.x1 - a.x0));
    for (const b of sorted) {
      if (used.has(b)) continue;
      const inSpan = (q) => q.x + q.w / 2 >= b.x0 - 1 && q.x + q.w / 2 <= b.x1 + 1;
      const by = (b.y0 + b.y1) / 2;
      // a radical: √ glyph ending where the bar starts, its top level with the bar
      const rad = ps.find((q) => /√/.test(q.str) && Math.abs(q.x + q.w - b.x0) < q.size * 0.6 && q.y < by && q.y + q.size * 1.2 > by - 1);
      const under = ps.filter((q) => q !== rad && inSpan(q) && (q.y + q.size * 0.75 < by + 1 || /√/.test(q.str) && q.y < by) && q.y > by - maxSize * 2.2);
      const above = ps.filter((q) => q !== rad && inSpan(q) && q.y - q.size * 0.25 > by - 1 && q.y < by + maxSize * 2.2);
      const inner = (side) => bs.filter((o) => o !== b && !used.has(o) && o.x0 >= b.x0 - 1 && o.x1 <= b.x1 + 1 && (side === 'u' ? o.y1 < by : o.y0 > by));
      let mml = null, members = [];
      if (rad && under.length) {
        const innerBars = inner('u');
        used.add(b);
        mml = `<msqrt><mrow>${layout(under, innerBars)}</mrow></msqrt>`;
        members = [rad, ...under];
      } else if (under.length && above.length) {
        const nb = inner('a'), db = inner('u');
        used.add(b);
        const num = layout(above, nb), den = layout(under, db);
        mml = `<mfrac><mrow>${num}</mrow><mrow>${den}</mrow></mfrac>`;
        members = [...above, ...under];
      } else continue;
      ps = ps.filter((q) => !members.includes(q));
      const base = members.filter((q) => q.size >= maxSize * 0.8);
      ps.push({ str: '', mml, x: b.x0 - (rad ? rad.w : 0), w: b.x1 - b.x0 + (rad ? rad.w : 0), y: by - maxSize * 0.25, size: maxSize, font: '' });
      void base;
    }
    ps.sort((a, b) => a.x - b.x);
    // rows: baselines of full-size items more than a line apart
    const main = ps.filter((q) => q.size >= maxSize * 0.85).map((q) => q.y).sort((a, b) => b - a);
    const rows = [];
    for (const y of main) if (!rows.length || rows[rows.length - 1] - y > maxSize * 1.1) rows.push(y);
    if (rows.length <= 1) {
      const ref = { size: maxSize, y: rows.length ? median(ps.filter((q) => q.size >= maxSize * 0.85 && !q.mml).map((q) => q.y)) || rows[0] : 0, display: true };
      return buildMath(ps, ref);
    }
    const byRow = rows.map(() => []);
    for (const q of ps) {
      let k = 0;
      rows.forEach((y, i) => { if (Math.abs(q.y - y) < Math.abs(q.y - rows[k])) k = i; });
      byRow[k].push(q);
    }
    const cells = byRow.map((r, i) => {
      r.sort((a, b) => a.x - b.x);
      const ref = { size: maxSize, y: rows[i], display: true };
      const eq = r.findIndex((q) => /^\s*(=|≤|≥|≈|:=|≡|<|>)/.test(q.str));
      return eq > 0 ? [buildMath(r.slice(0, eq), ref), buildMath(r.slice(eq), ref)] : eq === 0 ? ['', buildMath(r, ref)] : [buildMath(r, ref)];
    });
    const two = cells.every((c) => c.length === 2);
    return `<mtable${two ? ' columnalign="right left"' : ''}>${cells.map((c) => `<mtr>${(two ? c : [c.join('')]).map((x) => `<mtd><mrow>${x}</mrow></mtd>`).join('')}</mtr>`).join('')}</mtable>`;
  };
  try {
    const body = layout(parts, bars);
    // a long bar nobody claimed means a structure we did not understand
    if (bars.some((b) => !used.has(b) && (b.x1 - b.x0) > maxSize * 1.5)) return why('unclaimed bar');
    if (!body || !/<m[ion]/.test(body)) return why('empty');
    return `<math display="block"><mrow>${mergeNumbers(body)}</mrow></math>`;
  } catch (_) { return null; }
}

// line parts -> html with inline math runs as <math>
function partsToMathHtml(parts, plain, line) {
  const opLike = (q) => /^[=+\-−×·∗/<>≤≥≈≠∈∉⊂⊆→↦±∼]+$/.test(q.str.trim());
  const sp = (q) => !q.str.trim();
  // math fonts, plus (for papers set in the text italic) a short italic letter carrying a script
  // and the italic letters glued to it, e.g. f_k(k)
  const seeds = new Set(parts.filter((q) => q.font && MATHFONT.test(q.font) && q.str.trim()));
  // single italic or bold-upright letters only: two-letter words ("is", "of") are prose
  const shortIt = (q) => (q.italic || /cmbx/i.test(q.font || '')) && /^\p{L}$/u.test(q.str.trim()) && !q.sup && !q.sub;
  parts.forEach((q, i) => {
    const n = parts[i + 1];
    if (q.italic && /^\p{L}{1,2}$/u.test(q.str.trim()) && !q.sup && !q.sub && n && (n.sup || n.sub) && n.str.trim().length <= 8) seeds.add(q);
  });
  for (let i = 0; i < parts.length;) {
    let j = i;
    while (j < parts.length && (sp(parts[j]) || seeds.has(parts[j]) || shortIt(parts[j]) || parts[j].sup || parts[j].sub || /^[^\p{L}]{1,6}$/u.test(parts[j].str.trim()))) j++;
    const chain = parts.slice(i, j);
    if (chain.some((q) => seeds.has(q))) chain.filter(shortIt).forEach((q) => seeds.add(q));
    i = Math.max(j, i + 1);
  }
  const isSeed = (q) => seeds.has(q);
  const isJoin = (q) => !sp(q) && !isSeed(q) && (q.sup || q.sub || /^[^\p{L}]{1,6}$/u.test(q.str.trim()) && !/[.,;:!?]\s/.test(q.str) || MATH_FUNCS.test(q.str.trim()));
  if (!parts.some(isSeed)) return null;
  let html = '';
  for (let i = 0; i < parts.length;) {
    if (!isSeed(parts[i])) {
      // a bracket or operator glued to the front of a math run joins it
      let k = i;
      while (k < parts.length && isJoin(parts[k]) && !/^[.,;:!?]$/.test(parts[k].str.trim())) k++;
      const near = k < parts.length && parts[k].x != null && parts[k - 1] && parts[k - 1].x != null && parts[k].x - (parts[k - 1].x + parts[k - 1].w) < parts[k].size * 0.3;
      if (k > i && k < parts.length && isSeed(parts[k]) && near) { /* fall through with run starting at i */ } else { html += plain(parts[i]); i++; continue; }
    }
    let j = i;
    const run = [];
    while (j < parts.length) {
      const q = parts[j];
      if (isSeed(q) || isJoin(q)) { run.push(q); j++; continue; }
      if (sp(q)) { // keep spaces only between math pieces
        let k = j + 1;
        while (k < parts.length && sp(parts[k])) k++;
        const last = run[run.length - 1];
        const nx = parts[k];
        if (k < parts.length && (isSeed(nx) || nx.sup || nx.sub || opLike(nx) || (last && opLike(last) && /^[\d.(−-]/.test(nx.str.trim()) && isJoin(nx)))) { j = k; continue; }
      }
      break;
    }
    // trailing sentence punctuation stays text
    const tail = [];
    while (run.length > 1 && /^[.,;:!?]+$/.test(run[run.length - 1].str.trim()) && !run[run.length - 1].sup && !run[run.length - 1].sub) tail.unshift(run.pop());
    const mm = run.some((q) => /[\p{L}\d]/u.test(q.str)) ? buildMath(run, line) : '';
    html += mm ? `<math><mrow>${mergeNumbers(mm)}</mrow></math>` : run.map(plain).join('');
    html += tail.map(plain).join('');
    if (j < parts.length && sp(parts[j])) html += ' ';
    i = j;
  }
  return html;
}
const KNOWN = /^((\d+(\.\d+)*\.?|[IVX]+\.?)\s+)?(abstract|introduction|background|related work|related literature|literature review|prior work|methods?|methodology|materials and methods|approach|model|experiments?|experimental setup|evaluation|results|results and discussion|discussion|analysis|conclusions?|conclusion and future work|future work|limitations|acknowledg(e)?ments?|references|bibliography|works cited|appendix( [a-z])?|appendices|supplementary (material|information)|summary|overview|preliminaries|data|dataset|study design|findings|implications|recommendations|executive summary|contents|table of contents|résumé|méthodes|résultats|einleitung|zusammenfassung|methoden|ergebnisse|fazit|literatur|resumen|introducción|métodos|resultados|conclusiones?|referencias|riassunto|introduzione|metodi|risultati|conclusioni|resumo|introdução|métodos|conclusão)$/i;
const REFS = /^((\d+(\.\d+)*\.?|[IVX]{1,6}\.?)\s+)?(references|bibliography|works cited|literature cited|references and notes|références|bibliographie|literatur|literaturverzeichnis|quellen|referencias|bibliografía|riferimenti|bibliografia|referências|источники|литература|参考文献)$/i;
const NUMBERED = /^((?:\d+\.)*\d+\.?|[IVX]{1,6}\.|[A-H]\.)\s+(\S.*)$/;
const CAP_STRICT = /^(S\d+\s+)?(fig(ure)?\.?|table|tab\.|algorithm|listing|exhibit|chart|box|abb(?:ildung)?\.?|tabelle|grafik|cuadro|gráfico|figura|tableau|schéma|encadré|diagramme|図|表|그림)\s*((?:[A-Z]\.?)?[\dIVX]+(\.\d+)?[a-z]?|[A-H](?=\s*[.:—–-]\s*[\p{Lu}]))\s*[.:|—–-]\s*/iu;
// "Exhibit 1 Comparison of ..." (no punctuation): only a short line whose title
// starts with a capital, so wrapped prose like "Exhibit 2 for the ..." is not one.
const CAP_LOOSE = /^(S\d+\s+)?([Ff]ig(?:ure)?\.?|FIG(?:URE)?\.?|[Tt]able|TABLE|[Ee]xhibit|EXHIBIT|[Cc]hart|CHART|[Aa]bb(?:ildung)?\.?|[Tt]abelle|[Ff]igura|[Tt]ableau|[Cc]uadro)\s*((?:[A-Z]\.?)?[\dIVX]+(?:\.\d+)?[a-z]?|[A-Z])\s+(?=[\p{Lu}(“"‘'$%\d])/u;
const CAPTION = {
  test: (t) => CAP_STRICT.test(t) || (t.length <= 140 && !/[,;]$/.test(t) && CAP_LOOSE.test(t)),
  label: (h) => { const m = CAP_STRICT.exec(h) || CAP_LOOSE.exec(h); return m ? `<b>${squash(m[0]).replace(/[|—–-]$/, '').replace(/[.:]?$/, ':')}</b> ${h.slice(m[0].length)}` : h; },
};
const SOURCE = /^(sources?|notes?|data|quellen?|fuentes?|fontes?|bron(?:nen)?|источник|出典|출처|来源)\s*[:：]/i;
const SUPP = /^S\d+\s+(fig(ure)?|table|appendix|code|data|file|text|dataset|video|movie)\b\.?\s*/i;
const BULLET = /^[•◦▪▫‣∙●○■□➢►–]\s*/;
const FOOTMARK = /^(\d{1,3}|[∗*†‡§¶#])\s?\S/;
const ABSTRACT = /^(abstract|a\s?b\s?s\s?t\s?r\s?a\s?c\s?t|summary|résumé|zusammenfassung|resumen|riassunto|resumo)\b\s*[.:—–-]?\s*/i;
const KEYWORDS = /^(keywords|key words|index terms|mots[- ]clés|schlüsselwörter|palabras clave|parole chiave|palavras[- ]chave)\b\s*[.:—–-]?\s*/i;
const AFFIL = /(universit|institut|department|dept\.|laborator|\blab\b|college|school of|faculty|centre|center for|hospital|inc\.|ltd|corporation|google|microsoft|meta ai|deepmind|openai|research|@|\.edu|\.com|\.org|correspond|equal contribution|these authors)/i;

// ---------- figures ----------
// Charts and diagrams are vector paths, photos are image XObjects; neither is
// in the text layer. Walk the operator list with a transform stack, collect the
// boxes of everything painted, cluster them on a coarse grid, then grow each
// cluster over the short text lines that sit on it (axis labels, legends).
const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const boxOf = (m, x0, y0, x1, y1) => {
  const xs = [], ys = [];
  for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) { xs.push(m[0] * x + m[2] * y + m[4]); ys.push(m[1] * x + m[3] * y + m[5]); }
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
};
const lineBox = (l) => ({ x0: l.x0, x1: l.x1, y0: l.y - l.size * 0.25, y1: l.y + l.size * 0.85 });
const overlaps = (a, b, px = 0, py = 0) => a.x0 - px < b.x1 && b.x0 < a.x1 + px && a.y0 - py < b.y1 && b.y0 < a.y1 + py;

function paintedBoxes(opList, OPS, pw, ph) {
  const out = [];
  let ctm = [1, 0, 0, 1, 0, 0];
  const stack = [];
  let pending = null;
  const PAINT = new Set([OPS.stroke, OPS.closeStroke, OPS.fill, OPS.eoFill, OPS.fillStroke, OPS.eoFillStroke,
    OPS.closeFillStroke, OPS.closeEOFillStroke]);
  const IMG = new Set([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageMaskXObject,
    OPS.paintImageXObjectRepeat, OPS.paintImageMaskXObjectRepeat, OPS.paintSolidColorImageMask].filter((x) => x != null));
  const { fnArray: fns, argsArray: args } = opList;
  for (let i = 0; i < fns.length && out.length < 20000; i++) {
    const fn = fns[i];
    const a = args[i];
    if (fn === OPS.save) stack.push(ctm);
    else if (fn === OPS.restore) ctm = stack.pop() || ctm;
    else if (fn === OPS.transform) ctm = mul(ctm, a);
    else if (fn === OPS.paintFormXObjectBegin) { stack.push(ctm); if (a && a[0]) ctm = mul(ctm, a[0]); }
    else if (fn === OPS.paintFormXObjectEnd) ctm = stack.pop() || ctm;
    else if (fn === OPS.constructPath) {
      const mm = a && a[2];
      if (mm && mm.every(Number.isFinite)) {
        const b = boxOf(ctm, mm[0], mm[1], mm[2], mm[3]);
        pending = pending ? { x0: Math.min(pending.x0, b.x0), y0: Math.min(pending.y0, b.y0), x1: Math.max(pending.x1, b.x1), y1: Math.max(pending.y1, b.y1) } : b;
      }
    } else if (PAINT.has(fn)) { if (pending) out.push(pending); pending = null; }
    else if (fn === OPS.endPath) pending = null; // clipping path, nothing drawn
    else if (IMG.has(fn)) { const b = boxOf(ctm, 0, 0, 1, 1); b.img = true; out.push(b); }
  }
  // clip to the page; drop page backgrounds and specks
  return out.map((b) => ({ ...b, x0: Math.max(0, b.x0), y0: Math.max(0, b.y0), x1: Math.min(pw, b.x1), y1: Math.min(ph, b.y1) }))
    .filter((b) => b.x1 > b.x0 - 0.5 && b.y1 > b.y0 - 0.5 && (b.x1 - b.x0) * (b.y1 - b.y0) < pw * ph * 0.6 &&
      ((b.x1 - b.x0) > 1.5 || (b.y1 - b.y0) > 1.5));
}

function findFigures(boxes, lines, pw, ph) {
  // running headers/footers (journal banners, page rules) never join a figure
  const band = (b) => (b.y0 > ph * 0.9 || b.y1 < ph * 0.07) && (b.y1 - b.y0) < ph * 0.08;
  boxes = boxes.filter((b) => !band(b));
  lines = lines.filter((l) => !(l.y > ph * 0.92 || l.y < ph * 0.06));
  const sizes0 = lines.filter((l) => l.text.length > 40).map((l) => l.size);
  const bodySize0 = median(sizes0) || 10;
  const longW0 = median(lines.filter((l) => l.text.length > 50).map((l) => l.x1 - l.x0)) || pw * 0.4;
  // large shaded/ruled boxes enclosing running prose (sidebars, callout boxes) are text containers,
  // not figure primitives: pull them out before clustering so charts inside a callout stay separate
  const proseBoxes = [];
  const bgBoxes = new Set();
  for (const b of boxes) {
    if (b.img) continue;
    const w = b.x1 - b.x0, h = b.y1 - b.y0;
    if (w < 120 || h < 60 || w * h < pw * ph * 0.08) continue;
    const inside = lines.filter((l) => {
      const lb = lineBox(l), cx = (lb.x0 + lb.x1) / 2, cy = (lb.y0 + lb.y1) / 2;
      return cx > b.x0 && cx < b.x1 && cy > b.y0 && cy < b.y1;
    });
    const proseIn = inside.filter((l) => l.size >= bodySize0 * 0.85 && words(l.text) >= 6 && /\p{Ll}{3}/u.test(l.text) && !CAPTION.test(l.text) && !SOURCE.test(l.text));
    const innerPrims = boxes.filter((o) => o !== b && o.x0 >= b.x0 - 2 && o.x1 <= b.x1 + 2 && o.y0 >= b.y0 - 2 && o.y1 <= b.y1 + 2).length;
    if (proseIn.length >= 6 && (w * h > pw * ph * 0.4 || innerPrims < 6) && !textTable(inside)) {
      bgBoxes.add(b);
      proseBoxes.push({ x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1 });
    }
  }
  boxes = boxes.filter((b) => !bgBoxes.has(b));
  const C = 4; // grid cell, pt
  const gw = Math.ceil(pw / C) + 1, gh = Math.ceil(ph / C) + 1;
  const grid = new Int32Array(gw * gh).fill(-1);
  const occ = new Uint8Array(gw * gh);
  const cell = (x, y) => Math.min(gh - 1, Math.max(0, Math.floor(y / C))) * gw + Math.min(gw - 1, Math.max(0, Math.floor(x / C)));
  for (const b of boxes) {
    for (let gy = Math.floor(b.y0 / C); gy <= Math.floor(b.y1 / C); gy++) {
      if (gy < 0 || gy >= gh) continue;
      for (let gx = Math.floor(b.x0 / C); gx <= Math.floor(b.x1 / C); gx++) if (gx >= 0 && gx < gw) occ[gy * gw + gx] = 1;
    }
  }
  // connected components, bridging gaps up to 2 cells (~8pt)
  const comps = [];
  const R = 2;
  for (let i = 0; i < occ.length; i++) {
    if (!occ[i] || grid[i] !== -1) continue;
    const id = comps.length;
    const q = [i];
    grid[i] = id;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    while (q.length) {
      const k = q.pop();
      const gx = k % gw, gy = (k - gx) / gw;
      x0 = Math.min(x0, gx); x1 = Math.max(x1, gx); y0 = Math.min(y0, gy); y1 = Math.max(y1, gy);
      for (let dy = -R; dy <= R; dy++) {
        const ny = gy + dy;
        if (ny < 0 || ny >= gh) continue;
        for (let dx = -R; dx <= R; dx++) {
          const nx = gx + dx;
          if (nx < 0 || nx >= gw) continue;
          const n = ny * gw + nx;
          if (occ[n] && grid[n] === -1) { grid[n] = id; q.push(n); }
        }
      }
    }
    comps.push({ x0: x0 * C, y0: y0 * C, x1: (x1 + 1) * C, y1: (y1 + 1) * C, n: 0, img: false });
  }
  for (const b of boxes) {
    const c = comps[grid[cell((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2)]];
    if (c) { c.n++; if (b.img && (b.x1 - b.x0) * (b.y1 - b.y0) > 400) c.img = true; }
  }
  // continuation lines of a caption are caption too, never figure labels
  // (same size, just below, same left edge; a short last line ending a sentence closes the caption)
  let capPrev = null, capFirst = null;
  for (const l of lines) {
    if (CAPTION.test(l.text) || SUPP.test(l.text)) { l.capLine = true; capPrev = capFirst = l; continue; }
    const closed = capPrev && capPrev !== capFirst && /[.!?)]$/.test(capPrev.text) && (capPrev.x1 - capPrev.x0) < (capFirst.x1 - capFirst.x0) * 0.8;
    if (capPrev && !closed && Math.abs(l.size - capPrev.size) < 0.4 && capPrev.y - l.y > 0 && capPrev.y - l.y < l.size * 1.7 &&
      Math.abs(l.x0 - capFirst.x0) < l.size * 1.5) { l.capLine = true; capPrev = l; } else capPrev = capFirst = null;
  }
  const sizes = lines.filter((l) => l.text.length > 40).map((l) => l.size);
  const bodySize = median(sizes) || 10;
  const longW = median(lines.filter((l) => l.text.length > 50).map((l) => l.x1 - l.x0)) || pw * 0.4;
  const figs = [];
  for (const c of comps) {
    const w = c.x1 - c.x0, h = c.y1 - c.y0;
    if (w < 40 || h < 30) continue;
    if (!c.img && c.n < 3 && w * h < pw * ph * 0.04) continue; // a lone rule or box
    // grow over text that sits on the graphic (labels, legends, tick values)
    for (let pass = 0; pass < 2; pass++) {
      for (const l of lines) {
        if (l.inFig || l.capLine) continue;
        const lb = lineBox(l);
        const cx = (lb.x0 + lb.x1) / 2, cy = (lb.y0 + lb.y1) / 2;
        const inside = cx > c.x0 && cx < c.x1 && cy > c.y0 && cy < c.y1;
        const panel = /^(\(?[a-h]\)|[A-H][.)]|panel [a-h]\b)\s*\S/i.test(l.text) && l.text.length < 110 && overlaps(lb, c, l.size, l.size * 2.2);
        const near = panel || (overlaps(lb, c, l.size * 0.8, l.size * 1.3) && (l.x1 - l.x0) < longW * 0.55 && l.text.length < 60 &&
          l.size <= bodySize * 1.1 && !/\p{Ll}{3,}[.!?]["”’)]?$/u.test(l.text));
        if (inside || near) {
          if (!inside) { c.x0 = Math.min(c.x0, lb.x0); c.x1 = Math.max(c.x1, lb.x1); c.y0 = Math.min(c.y0, lb.y0); c.y1 = Math.max(c.y1, lb.y1); }
          (c.lines || (c.lines = new Set())).add(l);
        }
      }
    }
    const inner = c.lines ? [...c.lines] : [];
    // a shaded box around prose (sidebars, callouts) is text, not a figure
    const prose = inner.filter((l) => (l.x1 - l.x0) > longW * 0.6 && Math.abs(l.size - bodySize) < 1 && l.text.length > 45);
    if (prose.length >= 4 && !c.img) { if (w > 100 && h > 60) proseBoxes.push({ x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1 }); continue; }
    if (prose.length >= 8) continue;
    // mostly running text (a ruled box, highlight or underline around prose), not a graphic
    const innerChars = inner.reduce((a, l) => a + l.text.length, 0);
    const wordy = inner.filter((l) => words(l.text) >= 5 && /\p{Ll}{3}/u.test(l.text)).length;
    if (!c.img && innerChars > 300 && wordy > inner.length * 0.5) { if (w > 100 && h > 60 && !textTable(inner)) proseBoxes.push({ x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1 }); continue; } // sidebar / callout box of running text
    if (!c.img && innerChars > 160 && median(inner.map((l) => l.text.length)) > 38) { if (w > 100 && h > 60 && !textTable(inner)) proseBoxes.push({ x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1 }); continue; }
    // display equations: few paths, mostly text inside
    if (!c.img && c.n < 6 && inner.length >= 1 && inner.every((l) => /[=+−∑∫√]/.test(l.text) || l.text.length < 6)) continue;
    inner.forEach((l) => { l.inFig = true; });
    figs.push({ x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1, img: c.img, area: w * h, n: c.n, labels: inner.length });
  }
  // Tables drawn only as positioned text: under a caption, rows with 2+ cells,
  // ending at a "Source:"/"Note:" line, the next caption, prose or a big gap.
  for (const cap of lines) {
    if (!CAPTION.test(cap.text) || !/^(S\d+\s+)?(table|tab\.|exhibit|chart)/i.test(cap.text)) continue;
    // single-column page (typical line over half the page), or a caption spanning/centred on it
    const spanFull = longW > pw * 0.5 || cap.x1 - cap.x0 > pw * 0.5 || Math.abs((cap.x0 + cap.x1) / 2 - pw / 2) < pw * 0.12;
    const colL = spanFull ? 0 : (cap.x0 < pw / 2 ? 0 : pw / 2 - 10);
    const colR = spanFull ? pw : (cap.x0 < pw / 2 ? pw / 2 + 10 : pw);
    const below = lines.filter((l) => l !== cap && !l.inFig && l.y < cap.y - 1 && l.x0 >= colL - 10 && l.x1 <= colR + 10)
      .sort((a, b) => b.y - a.y || a.x0 - b.x0);
    const xo = (f) => f.x0 < cap.x1 && f.x1 > cap.x0;
    if (figs.some((f) => xo(f) && f.y1 <= cap.y + 2 && cap.y - f.y1 < 70)) continue; // a drawn figure is already below it
    if (figs.some((f) => xo(f) && f.y0 >= cap.y - 2 && f.y0 - (cap.y + cap.size) < 40)) continue; // caption sits under its own drawn table
    const got = [];
    let lastY = cap.y;
    for (const l of below) {
      if (l.capLine && cap.y - l.y < l.size * 3 && !got.length) { lastY = l.y; continue; } // wrapped caption title
      if (CAPTION.test(l.text) || SOURCE.test(l.text)) break;
      if (figs.some((f) => overlaps(lineBox(l), f, 2, l.size))) break; // ran into a drawn figure
      const rowTop = Math.max(l.top ?? l.y, ...below.filter((o) => o.top && Math.abs(o.y - l.y) < 2).map((o) => o.top));
      if (lastY - rowTop > Math.max(l.size, bodySize) * (got.length ? 3.2 : 5.5)) break; // more room between caption and header row (upright headers rise from their row)
      if (l.text.length > 90 && /\p{Ll}{2,}[.!?]["”’)]?$/u.test(l.text) && (l.x1 - l.x0) > longW * 0.8) break;
      got.push(l);
      lastY = l.y;
    }
    if (got.length < 4) continue;
    const rows = new Map();
    // cells per row: separate text lines, or (OCR, one line per row) runs split at column gaps
    for (const l of got) { const k = Math.round(l.y / 2); rows.set(k, (rows.get(k) || 0) + Math.max(1, lineSegments([l]).length)); }
    const multi = [...rows.values()].filter((n) => n >= 2).length;
    if (multi < 2 || multi < rows.size * 0.4) continue;
    const box = { x0: Math.min(...got.map((l) => l.x0)) - 3, x1: Math.max(...got.map((l) => l.x1)) + 3,
      y0: Math.min(...got.map((l) => l.y - l.size * 0.3)) - 2, y1: Math.max(...got.map((l) => l.y + l.size * 0.9)) + 2 };
    got.forEach((l) => { l.inFig = true; });
    figs.push({ ...box, img: false, area: (box.x1 - box.x0) * (box.y1 - box.y0), n: 0, labels: got.length, table: true });
  }

  // nested or overlapping regions -> one
  figs.sort((a, b) => b.area - a.area);
  const kept = [];
  for (const f of figs) {
    const k = kept.find((g) => overlaps(f, g, 2, 2));
    if (k) { k.x0 = Math.min(k.x0, f.x0); k.y0 = Math.min(k.y0, f.y0); k.x1 = Math.max(k.x1, f.x1); k.y1 = Math.max(k.y1, f.y1); k.img = k.img || f.img; k.n += f.n; k.labels += f.labels; }
    else kept.push(f);
  }
  // side-by-side or stacked panels of one figure
  for (let again = true; again;) {
    again = false;
    for (let i = 0; i < kept.length && !again; i++) {
      for (let j = i + 1; j < kept.length && !again; j++) {
        const a = kept[i], b = kept[j];
        const vOver = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
        const hOver = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
        const hGap = Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1);
        const vGap = Math.max(a.y0, b.y0) - Math.min(a.y1, b.y1);
        const between = (r) => lines.some((l) => !l.inFig && overlaps(lineBox(l), r));
        const gapBox = { x0: Math.min(a.x0, b.x0), x1: Math.max(a.x1, b.x1), y0: Math.min(a.y0, b.y0), y1: Math.max(a.y1, b.y1) };
        if (((vOver > Math.min(a.y1 - a.y0, b.y1 - b.y0) * 0.5 && hGap < 40) || (hOver > Math.min(a.x1 - a.x0, b.x1 - b.x0) * 0.5 && vGap < 24)) && !between(gapBox)) {
          Object.assign(a, gapBox, { img: a.img || b.img, n: a.n + b.n, labels: a.labels + b.labels, area: (gapBox.x1 - gapBox.x0) * (gapBox.y1 - gapBox.y0) });
          kept.splice(j, 1);
          again = true;
        }
      }
    }
  }
  // a drawn exhibit (org chart, diagram) whose captions and bullet notes sit below the drawing:
  // everything between the drawing and its "Source:" line belongs to it
  for (const f of kept) {
    if (f.img || f.table) continue;
    const xo = (l) => l.x0 < f.x1 + 20 && l.x1 > f.x0 - 20;
    const src = lines.filter((l) => !l.inFig && SOURCE.test(l.text) && l.y < f.y0 && f.y0 - l.y < 140 && l.x0 < f.x1 && l.x0 >= f.x0 - 30).sort((a, b) => b.y - a.y)[0];
    if (!src) continue;
    const gap = lines.filter((l) => !l.inFig && !l.capLine && l !== src && l.y < f.y0 && l.y > src.y + 1 && xo(l));
    if (!gap.length || gap.some((l) => l.size > bodySize * 0.95 || CAPTION.test(l.text) || (l.x1 - l.x0) > longW * 0.8)) continue;
    gap.forEach((l) => { l.inFig = true; const lb = lineBox(l); f.x0 = Math.min(f.x0, lb.x0); f.x1 = Math.max(f.x1, lb.x1); f.y0 = Math.min(f.y0, lb.y0); });
    f.labels += gap.length; f.diagram = true;
  }
  // keep neighbouring text (body lines, captions) out of the crop
  for (const f of kept) {
    const cy = (f.y0 + f.y1) / 2, hh = f.y1 - f.y0;
    for (const l of lines) {
      if (l.inFig) continue;
      const lb = lineBox(l);
      if (!(lb.x0 < f.x1 && lb.x1 > f.x0 && lb.y0 < f.y1 + 4 && lb.y1 > f.y0 - 4)) continue;
      const mid = (lb.y0 + lb.y1) / 2;
      if (mid > cy && mid > f.y1 - hh * 0.35) f.y1 = Math.min(f.y1, lb.y0 - 0.5);
      else if (mid <= cy && mid < f.y0 + hh * 0.35) f.y0 = Math.max(f.y0, lb.y1 + 0.5);
    }
    f.area = (f.x1 - f.x0) * (f.y1 - f.y0);
  }
  // Display equations: a centred (or numbered) line of math set off from the
  // text, plus its sub/superscript fragments. Rendered as an image, inline.
  const eqs = [];
  const longs = lines.filter((l) => !l.inFig && (l.x1 - l.x0) > longW * 0.85);
  const MATHY = /[=≤≥≈≠∼∑∏∫√∂∇±×·→←↦∈∉⊂⊆∪∩∀∃∞]|[α-ωϵϑϕΓΔΘΛΞΠΣΦΨΩ]\w*\s*[“`‘+=−-]|\b(softmax|argmax|argmin|exp|log|max|min|lim|sup|inf)\s*\(/;
  const sorted = lines.filter((l) => !l.inFig && !l.capLine).sort((a, b) => b.y - a.y || a.x0 - b.x0);
  const used = new Set();
  for (const l of sorted) {
    if (used.has(l) || !MATHY.test(l.text) || l.text.length > 160) continue;
    const col = longs.filter((o) => o.x0 <= l.x0 + 2 && o.x1 >= l.x1 - 2);
    if (col.length < 2) continue;
    const cx0 = median(col.map((o) => o.x0)), cx1 = median(col.map((o) => o.x1)), cw = cx1 - cx0;
    const w = l.x1 - l.x0;
    const numbered = /\(\d{1,3}[a-z]?\)\s*$/.test(l.text) && l.x1 > cx1 - cw * 0.06;
    const centred = Math.abs((l.x0 + l.x1) / 2 - (cx0 + cx1) / 2) < cw * 0.12 && l.x0 > cx0 + cw * 0.06;
    if (!(numbered || centred) || (!numbered && w > cw * 0.85)) continue;
    // a formula run inside a sentence shares its baseline with prose: not display math
    if (lines.some((o) => o !== l && Math.abs(o.y - l.y) < l.size * 0.4 && o.x1 > cx0 && o.x0 < cx1 && o.text.length > 12 && !MATHY.test(o.text) && /\p{Ll}{3,}\s+\p{Ll}{3,}/u.test(o.text))) continue;
    const wordsLong = (l.text.match(/\b\p{Ll}{4,}\b/gu) || []).filter((x) => !/^(softmax|argmax|argmin|where|with|for|and|exp|log|max|min)$/.test(x)).length;
    if (wordsLong > 3) continue;
    // gather fragments (indices, limits, stacked lines) that sit on it
    const grp = [l];
    let box = lineBox(l);
    for (let more = true; more;) {
      more = false;
      for (const o of sorted) {
        if (used.has(o) || grp.includes(o)) continue;
        const ob = lineBox(o);
        const short = o.text.length < 40 || MATHY.test(o.text);
        if (short && ob.x0 >= cx0 - 2 && ob.x1 <= cx1 + 2 && overlaps(ob, box, 4, o.size * 0.9) && (o.size < l.size * 0.95 || MATHY.test(o.text) || o.text.length < 8)) {
          grp.push(o); box = { x0: Math.min(box.x0, ob.x0), x1: Math.max(box.x1, ob.x1), y0: Math.min(box.y0, ob.y0), y1: Math.max(box.y1, ob.y1) }; more = true;
        }
      }
    }
    // fraction bars, radicals and big operators drawn as paths
    for (const b of boxes) if (overlaps(b, box, 2, 3) && (b.y1 - b.y0) < 40 && b.x0 >= cx0 - 2 && b.x1 <= cx1 + 2) box = { x0: Math.min(box.x0, b.x0), x1: Math.max(box.x1, b.x1), y0: Math.min(box.y0, b.y0), y1: Math.max(box.y1, b.y1) };
    if (box.x1 - box.x0 < 20 || box.y1 - box.y0 > 120) continue;
    // the equation number: "(3)" at the right of the column, on the equation's baseline
    const EQNO = /^\(\s*([A-Z]?\d{1,3}(?:\.\d+)?[a-z]?)\s*\)$/;
    let eqno = null;
    const nl = lines.find((o) => !o.inFig && !grp.includes(o) && EQNO.test(o.text) && o.x0 > box.x1 && o.y >= box.y0 - 2 && o.y <= box.y1 + 2);
    if (nl) { eqno = nl.text.replace(/\s+/g, ''); nl.inFig = true; used.add(nl); }
    grp.forEach((o) => { o.inFig = true; used.add(o); });
    const bars = boxes.filter((b) => (b.y1 - b.y0) <= 1.6 && (b.x1 - b.x0) >= 2.5 && overlaps(b, box, 1, 2));
    let parts = grp.flatMap((o) => o.parts.filter((q) => q.str.trim() && q.x != null));
    // a trailing "(3)" inside the equation's own line is its number, not part of the formula
    const tail = parts.filter((q) => q.x > box.x0 + (box.x1 - box.x0) * 0.6 && /^[()\d.a-z\s]+$/.test(q.str)).sort((a, b) => a.x - b.x);
    const tailText = tail.map((q) => q.str).join('').replace(/\s+/g, '');
    if (!eqno && tail.length && EQNO.test(tailText)) {
      const gapOk = parts.filter((q) => !tail.includes(q)).every((q) => q.x + q.w < tail[0].x - q.size * 1.5);
      if (gapOk) { eqno = tailText; parts = parts.filter((q) => !tail.includes(q)); box.x1 = Math.max(...parts.map((q) => q.x + q.w), ...bars.map((b) => b.x1)); }
    }
    const mathml = displayMath(parts, bars);
    eqs.push({ ...box, x0: box.x0 - 2, x1: box.x1 + 2, y0: box.y0 - 1.5, y1: box.y1 + 1.5, eq: true, img: false, n: 0, labels: grp.length, area: 0, eqno, mathml });
  }
  // a region of positioned text that forms a grid can be rebuilt as an HTML table
  for (const f of kept) {
    if (f.img) continue;
    const inner = lines.filter((l) => l.inFig && !l.capLine && (l.x0 + l.x1) / 2 > f.x0 - 2 && (l.x0 + l.x1) / 2 < f.x1 + 2 && l.y > f.y0 - 2 && l.y < f.y1 + 2);
    try {
      const rules = boxes.filter((b) => b.y1 - b.y0 <= 1.6 && b.x1 - b.x0 >= (f.x1 - f.x0) * 0.5 && b.x0 >= f.x0 - 4 && b.x1 <= f.x1 + 4 && b.y0 >= f.y0 - 4 && b.y1 <= f.y1 + 4);
      let res = textTable(inner) || (rules.length >= 4 ? ruledTable(inner, rules, f) : null);
      // a text-only grid of a few boxes (an org chart) is a diagram: keep it as a picture
      if (res && !f.table && (f.diagram ? !inner.some((l) => /^[\s$€£(−-]*\d[\d.,]*%?\)?$/.test(l.text)) : !inner.some((l) => /\d/.test(l.text)) && (res.html.match(/<tr/g) || []).length <= 4)) res = null;
      if (res) { f.tableHtml = res.html; f.tableNote = res.note; }
    } catch (_) { f.tableHtml = null; }
  }
  // tag lines belonging to prose boxes (narrow sidebars vs full-width callouts)
  const mergedBoxes = [];
  for (const bx of proseBoxes.sort((a, b) => (b.x1 - b.x0) * (b.y1 - b.y0) - (a.x1 - a.x0) * (a.y1 - a.y0))) {
    const hit = mergedBoxes.find((m) => overlaps(m, bx, 4, 4));
    if (hit) { hit.x0 = Math.min(hit.x0, bx.x0); hit.y0 = Math.min(hit.y0, bx.y0); hit.x1 = Math.max(hit.x1, bx.x1); hit.y1 = Math.max(hit.y1, bx.y1); }
    else mergedBoxes.push({ ...bx });
  }
  mergedBoxes.forEach((bx, bi) => {
    const inside = lines.filter((l) => {
      if (l.inFig) return false;
      const lb = lineBox(l), cx = (lb.x0 + lb.x1) / 2, cy = (lb.y0 + lb.y1) / 2;
      return cx > bx.x0 - 4 && cx < bx.x1 + 4 && cy > bx.y0 - 4 && cy < bx.y1 + 4;
    });
    if (inside.length < 3) return;
    const narrow = (bx.x1 - bx.x0) < pw * 0.55 && lines.some((l) => !inside.includes(l) && !l.inFig &&
      l.y >= bx.y0 - 10 && l.y <= bx.y1 + 10 && (l.x1 < bx.x0 + 4 || l.x0 > bx.x1 - 4));
    const footBox = !narrow && bx.y1 < ph * 0.45 && inside.every((l) => l.size < bodySize * 0.92) &&
      (FOOTMARK.test(inside[0].text) || SOURCE.test(inside[0].text));
    if (footBox) return;
    inside.forEach((l) => {
      if (narrow) l.sidebar = bi + 1;
      else l.inCallout = true;
    });
  });
  // unboxed sidebars: a narrow run of smaller type set beside running body text, which goes on
  // both above and below it (a footnote at the foot of one column has nothing below it)
  {
    const cand = lines.filter((l) => !l.inFig && !l.sidebar && !l.inCallout && l.size < bodySize * 0.92 && l.size > bodySize * 0.6 &&
      words(l.text) >= 2 && !CAPTION.test(l.text) && !SOURCE.test(l.text)).sort((a, b) => b.y - a.y);
    const taken = new Set();
    let sid = mergedBoxes.length;
    for (const seed of cand) {
      if (taken.has(seed)) continue;
      const grp = [seed];
      for (const l of cand) {
        const last = grp[grp.length - 1];
        if (l === seed || taken.has(l) || l.y >= last.y) continue;
        if (Math.abs(l.x0 - seed.x0) < 3 && last.y - l.y <= l.size * 1.8 && Math.abs(l.size - seed.size) < 0.5) grp.push(l);
      }
      if (grp.length < 4) continue;
      // walk up the run: the rest of a caption set beside its figure ("Figure 3. Example ...") is not a sidebar
      let lead = null, capAbove = false;
      for (let cur = seed; ;) {
        const up = lines.find((l) => l !== cur && Math.abs(l.x0 - seed.x0) < 3 && l.y > cur.y && l.y - cur.y <= cur.size * 2);
        if (!up || up.size > seed.size * 1.6) break;
        if (CAPTION.test(up.text) || up.inFig) { capAbove = true; break; }
        lead = up; cur = up;
      }
      if (capAbove) continue;
      const gx0 = Math.min(...grp.map((l) => l.x0)), gx1 = Math.max(...grp.map((l) => l.x1));
      if (gx1 - gx0 > pw * 0.42) continue;
      const top = grp[0].y + grp[0].size, bot = grp[grp.length - 1].y;
      // body text to its left: a run in the left margin column (PLOS) is part of the reading flow
      const beside = lines.filter((l) => !l.inFig && Math.abs(l.size - bodySize) < 0.6 && l.x1 < gx0 - 4 && words(l.text) >= 4);
      const along = beside.filter((l) => l.y <= top && l.y >= bot).length;
      const above = beside.some((l) => l.y > top + bodySize * 0.5);
      const below = beside.some((l) => l.y < bot - bodySize * 1.2);
      if (along < 3 || !above || !below) continue;
      sid++;
      grp.forEach((l) => { l.sidebar = sid; taken.add(l); });
      // lines above the run in the same column (its title, a first line in other type) belong to it
      for (let cur = grp[0]; ;) {
        const up = lines.find((l) => !l.inFig && !l.sidebar && Math.abs(l.x0 - gx0) < 3 && l.y > cur.y && l.y - cur.y < Math.max(l.size, cur.size) * 2.4 && l.text.length < 90);
        if (!up) break;
        up.sidebar = sid; cur = up;
      }
    }
  }
  return kept.filter((f) => f.y1 - f.y0 >= 20 && !eqs.some((e) => overlaps(e, f) && f.area < (e.x1 - e.x0) * (e.y1 - e.y0) * 4)).concat(eqs);
}

function tableCellHtml(parts, line) {
  // math markup only earns its place with scripts; "7×7, 64" stays plain text
  const scripted = parts.some((q) => (q.sup || q.sub) && q.str.trim());
  const plain = (q) => {
    const s = esc(q.str);
    if ((q.sup || q.sub) && q.str.trim() && q.str.trim().length <= 12) return `<${q.sup ? 'sup' : 'sub'}>${esc(q.str.trim())}</${q.sup ? 'sup' : 'sub'}>`;
    if (q.italic && !q.bold && q.str.trim().length > 1) return `<i>${s}</i>`;
    return s;
  };
  return ((scripted ? partsToMathHtml(parts, plain, line) : null) ?? parts.map(plain).join(''))
    .replace(/<\/i><i>/g, '').replace(/<\/(sub|sup)>\s*<\1>/g, '').replace(/\s+/g, ' ').trim();
}

// Bracket pieces drawn as glyphs (⎡ ⎣ ⋃, private-use extension glyphs) around stacked cell blocks.
const BRACKET_GLYPH = /^[\s\[\]⎡⎢⎣⎤⎥⎦⋃\uE000-\uF8FF]*$/;

// Glyph runs of one line split into cells wherever they leave a wide gap.
function lineSegments(ls, dropBrackets = false) {
  const segs = [];
  for (const l of ls) {
    let cur = null;
    for (const q of l.parts) {
      if (dropBrackets && q.str.trim() && BRACKET_GLYPH.test(q.str)) continue;
      if (q.x == null) { if (cur) { cur.str += q.str; cur.parts.push(q); } continue; }
      const tinyScript = (q.sup || q.sub) && q.str.trim().length <= 4 && cur && q.x - cur.x1 < l.size * 1.8;
      if (cur && !tinyScript && q.x - cur.x1 > Math.max(q.size, l.size) * 0.55) { segs.push(cur); cur = null; }
      if (!cur) cur = { x0: q.x, x1: q.x + q.w, y: l.y, size: l.size, str: '', parts: [], bold: true, line: l };
      cur.str += q.str; cur.parts.push(q);
      cur.x1 = Math.max(cur.x1, q.x + q.w); cur.bold = cur.bold && !!q.bold;
    }
    if (cur) segs.push(cur);
  }
  segs.forEach((g) => { g.str = squash(g.str); });
  return segs.filter((g) => g.str);
}


// A ruled table whose cells hold stacked blocks (ResNet's architecture table): rows are
// the bands between full-width rules, a partial rule splits a row into sub-rows (the
// label cells left of it get a rowspan), and columns come from the header row.
function ruledTable(ls, rules, box) {
  const W = box.x1 - box.x0;
  const full = rules.filter((r) => r.x0 <= box.x0 + W * 0.12).map((r) => (r.y0 + r.y1) / 2).sort((a, b) => b - a);
  const partial = rules.filter((r) => r.x0 > box.x0 + W * 0.12).map((r) => ({ y: (r.y0 + r.y1) / 2, x0: r.x0 }));
  if (full.length < 4) return null;
  const segs = lineSegments(ls, true).filter((g) => !BRACKET_GLYPH.test(g.str));
  // header: everything above the first rule under the top of the text
  const top = Math.max(...segs.map((g) => g.y));
  const headRule = full.find((y) => y < top);
  if (headRule == null) return null;
  const head = segs.filter((g) => g.y > headRule).sort((a, b) => a.x0 - b.x0);
  if (head.length < 3) return null;
  const cx = (g) => (g.x0 + g.x1) / 2;
  const centers = head.map(cx);
  const colOf = (x) => { let k = 0; centers.forEach((c, i) => { if (Math.abs(c - x) < Math.abs(centers[k] - x)) k = i; }); return k; };
  // row bands between consecutive full rules below the header
  const ys = full.filter((y) => y <= headRule);
  const bands = [];
  for (let i = 0; i < ys.length; i++) {
    const hi = ys[i], lo = i + 1 < ys.length ? ys[i + 1] : -Infinity;
    const inBand = segs.filter((g) => g.y < hi && g.y > lo);
    if (inBand.length) bands.push({ hi, lo, segs: inBand });
  }
  if (bands.length < 3) return null;
  const nCols = head.length;
  const blockHtml = (gs) => {
    const mult = gs.filter((g) => /^[×x]\s*\d+$/.test(g.str));
    const rest = gs.filter((g) => !mult.includes(g)).sort((a, b) => b.y - a.y || a.x0 - b.x0);
    const lines = [];
    for (const g of rest) {
      const last = lines[lines.length - 1];
      if (last && Math.abs(last.y - g.y) < g.size * 0.45) last.html += ' ' + tableCellHtml(g.parts, g.line);
      else lines.push({ y: g.y, html: tableCellHtml(g.parts, g.line) });
    }
    const body = lines.map((l) => l.html).join('<br>');
    if (!mult.length) return body;
    return `<span data-wk-blk="1">${body}</span> ${mult.map((g) => esc(g.str.replace(/^x/, '×'))).join(' ')}`;
  };
  // label columns: left of any partial rule (they span the row's sub-rows); otherwise the first
  const px = partial.length ? Math.min(...partial.map((p) => p.x0)) : null;
  const labelCols = Math.max(1, px != null ? centers.filter((c) => c < px).length : 1);
  const spanFrom = labelCols, spanW = head[nCols - 1].x1 - head[spanFrom].x0, spanMid = (head[spanFrom].x0 + head[nCols - 1].x1) / 2;
  const rowsHtml = [];
  let cells = 0;
  for (const b of bands) {
    const splits = partial.filter((p) => p.y < b.hi && p.y > b.lo).sort((a, c) => c.y - a.y);
    const subYs = [b.hi, ...splits.map((p) => p.y), b.lo];
    const labels = b.segs.filter((g) => colOf(cx(g)) < labelCols);
    const data = b.segs.filter((g) => colOf(cx(g)) >= labelCols);
    for (let si = 0; si < subYs.length - 1; si++) {
      const sub = data.filter((g) => g.y < subYs[si] && g.y > subYs[si + 1]);
      const byCol = Array.from({ length: nCols }, () => []);
      if (si === 0) labels.forEach((g) => byCol[colOf(cx(g))].push(g));
      sub.forEach((g) => byCol[colOf(cx(g))].push(g));
      let html = '';
      if (si === 0) for (let k = 0; k < labelCols; k++) {
        html += `<td${subYs.length > 2 ? ` rowspan="${subYs.length - 1}"` : ''}>${blockHtml(byCol[k])}</td>`;
        if (byCol[k].length) cells++;
      }
      // one lone entry centred across the data columns spans them all
      const used = byCol.slice(labelCols).filter((gs) => gs.length);
      if (used.length === 1 && nCols - spanFrom >= 2) {
        const g = used[0];
        const mid = (Math.min(...g.map((q) => q.x0)) + Math.max(...g.map((q) => q.x1))) / 2;
        if (Math.abs(mid - spanMid) < spanW * 0.12) {
          html += `<td colspan="${nCols - spanFrom}" data-wk-center="1">${blockHtml(g)}</td>`;
          rowsHtml.push(`<tr>${html}</tr>`); cells++;
          continue;
        }
      }
      for (let k = labelCols; k < nCols; k++) { html += `<td>${blockHtml(byCol[k])}</td>`; if (byCol[k].length) cells++; }
      rowsHtml.push(`<tr>${html}</tr>`);
    }
  }
  if (cells < 6) return null;
  const headHtml = `<tr>${head.map((g) => `<th>${tableCellHtml(g.parts, g.line)}</th>`).join('')}</tr>`;
  return { html: `<thead>${headHtml}</thead><tbody>${rowsHtml.join('')}</tbody>`, note: '' };
}

// Positioned text lines -> { html, note } for <table>, or null when they do not form a clean grid.
function textTable(ls) {
  if (ls.length < 6 && lineSegments(ls).length < 6) return null; // OCR rows come as one line each
  ls = ls.slice().sort((a, b) => b.y - a.y || a.x0 - b.x0);
  // strip trailing Source:/Note: block inside a boxed exhibit so it becomes a table note, not broken rows
  let noteLines = [];
  const srcIdx = ls.findIndex((l, i) => i >= 3 && SOURCE.test(l.text));
  if (srcIdx !== -1) { noteLines = ls.slice(srcIdx); ls = ls.slice(0, srcIdx); }
  if (ls.length < 6 && lineSegments(ls).length < 6) return null;
  if (ls.some((l) => /[⎡⎣⎤⎦]/.test(l.text))) return null; // multi-row bracket diagrams stay images

  const cellHtml = tableCellHtml;

  // cells: split each line where its glyph runs leave a wide gap; tiny scripts stay attached
  const cells = lineSegments(ls);
  if (cells.length < 6) return null;
  // rows by baseline
  cells.sort((a, b) => b.y - a.y || a.x0 - b.x0);
  const rows = [];
  for (const g of cells) {
    const r = rows[rows.length - 1];
    if (r && Math.abs(r.y - g.y) < g.size * 0.45) r.cells.push(g); else rows.push({ y: g.y, size: g.size, cells: [g] });
  }
  if (rows.length < 3) return null;
  rows.forEach((r) => r.cells.sort((a, b) => a.x0 - b.x0));
  const maxN = Math.max(...rows.map((r) => r.cells.length));
  if (maxN < 2 || maxN > 28) return null;
  const multiRows = rows.filter((r) => r.cells.length >= 2);
  if (multiRows.length < Math.max(2, rows.length * 0.4)) return null;

  // columns: discover x-bands starting from the densest rows so spanning headers don't merge columns
  let bands = [];
  const byDensity = rows.filter((r) => r.cells.length >= 2).sort((a, b) => b.cells.length - a.cells.length);
  for (const r of byDensity) {
    for (const g of r.cells) {
      const hits = bands.filter((b) => g.x0 <= b.x1 + 1 && g.x1 >= b.x0 - 1);
      if (hits.length >= 2) continue; // spanning cell across already-found columns
      if (hits.length === 1) {
        // only widen the band if doing so won't swallow another cell in the same row
        const b = hits[0];
        const nx0 = Math.min(b.x0, g.x0), nx1 = Math.max(b.x1, g.x1);
        if (!r.cells.some((o) => o !== g && o.x0 <= nx1 + 1 && o.x1 >= nx0 - 1)) { b.x0 = nx0; b.x1 = nx1; }
      } else bands.push({ x0: g.x0, x1: g.x1 });
    }
    bands.sort((a, b) => a.x0 - b.x0);
  }
  // merge bands only if no single row ever places two distinct cells across them
  const mergedBands = [];
  for (const b of bands) {
    const prev = mergedBands[mergedBands.length - 1];
    const conflict = prev && rows.some((r) => r.cells.some((c) => c.x0 <= prev.x1 + 1 && c.x1 >= prev.x0 - 1) &&
      r.cells.some((c) => c.x0 <= b.x1 + 1 && c.x1 >= b.x0 - 1 && !(c.x0 <= prev.x1 + 1 && c.x1 >= prev.x0 - 1)));
    if (prev && b.x0 <= prev.x1 + 1 && !conflict) prev.x1 = Math.max(prev.x1, b.x1);
    else mergedBands.push({ ...b });
  }
  bands = mergedBands;
  if (bands.length < 2 || bands.length > 28) return null;

  const colOf = (g) => {
    const hit = bands.map((b, i) => [i, Math.min(g.x1, b.x1) - Math.max(g.x0, b.x0)]).filter(([, o]) => o > 0);
    if (hit.length) return [hit[0][0], hit[hit.length - 1][0]];
    const c = (g.x0 + g.x1) / 2;
    let k = 0;
    bands.forEach((b, i) => { if (Math.abs((b.x0 + b.x1) / 2 - c) < Math.abs((bands[k].x0 + bands[k].x1) / 2 - c)) k = i; });
    return [k, k];
  };
  let grid = rows.map((r) => {
    const out = bands.map(() => null);
    for (const g of r.cells) {
      const [a, b] = colOf(g);
      const html = cellHtml(g.parts, g.line);
      if (out[a]) { out[a].str += ' ' + g.str; out[a].html += ' ' + html; out[a].x0 = Math.min(out[a].x0, g.x0); out[a].x1 = Math.max(out[a].x1, g.x1); continue; }
      out[a] = { str: g.str, html, span: b - a + 1, bold: g.bold, x0: g.x0, x1: g.x1 };
      for (let k = a + 1; k <= b; k++) out[k] = out[k] || { skip: true };
    }
    return { y: r.y, size: r.size, cells: out };
  });
  // wrapped cell text: a row with an empty first column right under a row -> continuation
  const merged = [];
  for (const r of grid) {
    const prev = merged[merged.length - 1];
    const filled = r.cells.filter((c) => c && !c.skip).length;
    // measured from the last line folded in, so a cell wrapping onto three or more lines stays whole
    if (prev && !r.cells[0] && (prev.lastY ?? prev.y) - r.y < r.size * 1.45 && filled <= Math.ceil(bands.length * 0.6) &&
        r.cells.every((c, i) => !c || c.skip || prev.cells[i] && !prev.cells[i].skip && !/^[-−–+]?[\d.,%$€£()]+$/.test(c.str))) {
      r.cells.forEach((c, i) => { if (c && !c.skip) { const j = /[A-Za-z]-$/.test(prev.cells[i].str) ? '' : ' '; prev.cells[i].str += j + c.str; prev.cells[i].html += j + c.html; } });
      prev.lastY = r.y;
    } else merged.push(r);
  }
  grid = merged;
  if (grid.length < 3) return null;
  // merge adjacent bands that are disjoint across rows (e.g., right-aligned numbers beside a centered header)
  const maxSz = Math.max(...grid.map((r) => r.size));
  for (let k = 0; k < bands.length - 1;) {
    const gap = bands[k + 1].x0 - bands[k].x1;
    const occA = grid.filter((r) => r.cells[k] && !r.cells[k].skip).length;
    const occB = grid.filter((r) => r.cells[k + 1] && !r.cells[k + 1].skip).length;
    const real = (c) => c && !c.skip;
    // a cell spanning both bands (a two-digit rank under a one-digit column) does not conflict
    const disjoint = grid.every((r) => !(real(r.cells[k]) && real(r.cells[k + 1])) && !(r.cells[k + 1]?.skip && !(real(r.cells[k]) && r.cells[k].span > 1)));
    const bridged = grid.filter((r) => real(r.cells[k]) && r.cells[k].span === 2).length;
    if (gap < maxSz * 1.6 && disjoint && (Math.min(occA, occB) <= Math.max(2, grid.length * 0.25) || bridged >= 2)) {
      bands[k].x1 = Math.max(bands[k].x1, bands[k + 1].x1);
      bands.splice(k + 1, 1);
      grid.forEach((r) => {
        if (!r.cells[k] && r.cells[k + 1]) r.cells[k] = r.cells[k + 1];
        else if (real(r.cells[k]) && r.cells[k].span > 1) r.cells[k].span--;
        r.cells.splice(k + 1, 1);
      });
    } else k++;
  }
  // drop columns that are completely empty in every row
  const keepCols = bands.map((_, k) => k).filter((k) => grid.some((r) => r.cells[k] && !r.cells[k].skip));
  if (keepCols.length < 2) return null;
  if (keepCols.length < bands.length) {
    const keepSet = new Set(keepCols);
    grid.forEach((r) => {
      const next = [];
      for (let k = 0; k < bands.length; k++) {
        if (!keepSet.has(k)) continue;
        const c = r.cells[k];
        if (c && !c.skip && c.span > 1) {
          let s = 0;
          for (let j = k; j < k + c.span && j < bands.length; j++) if (keepSet.has(j)) s++;
          c.span = Math.max(1, s);
        }
        next.push(c);
      }
      r.cells = next;
    });
  }
  const nCols = keepCols.length;
  const nCells = grid.reduce((s, r) => s + r.cells.filter((c) => c && !c.skip).length, 0);
  const minFill = grid.length >= 4 && multiRows.length >= rows.length * 0.6 ? 0.22 : 0.42;
  if (nCells < grid.length * nCols * minFill) return null;
  const allCells = grid.flatMap((r) => r.cells.filter((c) => c && !c.skip));
  if (allCells.reduce((s, c) => s + c.str.length, 0) / allCells.length > 75) return null;
  if (allCells.filter((c) => c.str.length > 220).length) return null;
  // header rows: the rows above the first one that is mostly numeric/values (or the first row)
  const numeric = (c) => c && !c.skip && (/^[-−–+]?[$€£¥]?\(?[\d.,]+(?:\s*[–-]\s*[\d.,]+)?\)?\s*(?:%|gb|mb|tb|kb|ms|s|k|m|b|x|×)?[*†‡a-z,]*$/i.test(c.str) ||
    /^[✔✓✗×—–-]+$|^n\/?a$/i.test(c.str) || /^\$\d[\d.,]*\s*\/\s*\w+$/i.test(c.str) || /^\d[\d.,]*\s*(?:%|gb|mb|tb|kb)\b/i.test(c.str));
  let head = grid.findIndex((r) => r.cells.filter(numeric).length >= Math.max(1, r.cells.filter((c) => c && !c.skip).length * 0.45));
  if (head <= 0) head = 1;
  if (head > 3) head = 1;
  // header rows: text wrapped onto a second line folds into the cell below it; a row further
  // up with fewer cells is a group header ("Storage amount" over Free | First paid tier)
  for (let i = head - 2; i >= 0; i--) {
    const up = grid[i], lo = grid[i + 1];
    const live = (r) => r.cells.map((c, k) => [k, c]).filter(([, c]) => c && !c.skip);
    const upCells = live(up), loCells = live(lo);
    // (two header rows that each carry a row label, like "training data" / "test data", stay apart)
    if (up.y - lo.y <= up.size * 1.6 && !(up.cells[0] && !up.cells[0].skip && lo.cells[0] && !lo.cells[0].skip)) {
      for (const [k, c] of upCells) {
        const d = lo.cells[k];
        if (d && !d.skip && c.span === 1 && d.span === 1) { d.str = c.str + ' ' + d.str; d.html = c.html + ' ' + d.html; d.x0 = Math.min(d.x0 ?? c.x0, c.x0); d.x1 = Math.max(d.x1 ?? c.x1, c.x1); up.cells[k] = null; }
        else if (!d && c.span === 1) { lo.cells[k] = c; up.cells[k] = null; }
      }
      if (live(up).length === 0) { grid.splice(i, 1); head--; }
    } else if (upCells.length < loCells.length) {
      for (const [k, c] of upCells) {
        if (c.span > 1 || c.x0 == null) continue;
        const mid = (c.x0 + c.x1) / 2;
        let best = null;
        for (let a = Math.max(0, k - 2); a <= k; a++) for (let b = k; b <= Math.min(lo.cells.length - 1, k + 2); b++) {
          const xs = lo.cells.slice(a, b + 1).filter((d) => d && !d.skip && d.x0 != null);
          if (xs.length !== b - a + 1) continue;
          const x0 = Math.min(...xs.map((d) => d.x0)), x1 = Math.max(...xs.map((d) => d.x1));
          if (c.x1 < x0 || c.x0 > x1) continue;
          const diff = Math.abs((x0 + x1) / 2 - mid);
          if (!best || diff < best.diff - 0.5) best = { a, b, diff };
        }
        if (!best || best.b === best.a) continue;
        if (upCells.some(([j]) => j !== k && j >= best.a && j <= best.b)) continue;
        up.cells[k] = null;
        up.cells[best.a] = c;
        c.span = best.b - best.a + 1;
        for (let j = best.a + 1; j <= best.b; j++) up.cells[j] = { skip: true };
      }
    }
  }
  const tr = (r, th) => `<tr>${r.cells.map((c) => (c && c.skip ? '' : `<${th ? 'th' : 'td'}${c && c.span > 1 ? ` colspan="${c.span}"` : ''}>${c ? c.html : ''}</${th ? 'th' : 'td'}>`)).join('')}</tr>`;
  const html = `<thead>${grid.slice(0, head).map((r) => tr(r, true)).join('')}</thead><tbody>${grid.slice(head).map((r) => tr(r, false)).join('')}</tbody>`;
  const note = noteLines.length ? noteLines.map((l) => esc(l.text)).join(' ') : '';
  return { html, note };
}

// A scanned page has no drawing operators, so its rules and pictures are found in the image:
// long thin dark runs are rules (for tables), and ink no recognised word covers, grouped into
// regions, is a picture. Returns boxes in PDF points, shaped like paintedBoxes() output.
function scanBoxes(canvas, ocrLines, scale, pw, ph) {
  const W = canvas.width, H = canvas.height;
  const px = canvas.getContext('2d').getImageData(0, 0, W, H).data;
  const lum = (i) => (px[i] * 299 + px[i + 1] * 587 + px[i + 2] * 114) / 1000;
  const out = [];
  // rules: a row with a dark run of a quarter of the page or more
  const ruleRows = new Uint8Array(H);
  const runs = [];
  for (let y = 0; y < H; y++) {
    let start = -1, best = null;
    for (let x = 0; x <= W; x++) {
      const dark = x < W && lum((y * W + x) * 4) < 140;
      if (dark && start < 0) start = x;
      if (!dark && start >= 0) { if (!best || x - start > best[1] - best[0]) best = [start, x]; start = -1; }
    }
    if (best && best[1] - best[0] >= W * 0.25) { ruleRows[y] = 1; runs.push({ y, x0: best[0], x1: best[1] }); }
  }
  for (let i = 0; i < runs.length;) {
    let j = i;
    while (j + 1 < runs.length && runs[j + 1].y === runs[j].y + 1) j++;
    if (j - i < 6) { // thin: a rule, not a filled block
      const x0 = Math.min(...runs.slice(i, j + 1).map((r) => r.x0)), x1 = Math.max(...runs.slice(i, j + 1).map((r) => r.x1));
      out.push({ x0: x0 / scale, x1: x1 / scale, y0: ph - (runs[j].y + 1) / scale, y1: ph - runs[i].y / scale });
    } else for (let k = i; k <= j; k++) ruleRows[runs[k].y] = 0;
    i = j + 1;
  }
  // pictures: ink cells left after masking out words and rules
  const C = 6, gw = Math.ceil(W / C), gh = Math.ceil(H / C);
  const ink = new Uint8Array(gw * gh);
  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
    let dark = 0, mid = 0, n = 0;
    for (let y = gy * C; y < Math.min(H, gy * C + C); y++) {
      if (ruleRows[y]) continue;
      for (let x = gx * C; x < Math.min(W, gx * C + C); x++) { const v = lum((y * W + x) * 4); n++; if (v < 160) dark++; else if (v < 235) mid++; }
    }
    if (n && (dark / n > 0.05 || (dark + mid) / n > 0.3)) ink[gy * gw + gx] = 1;
  }
  for (const l of ocrLines) for (const w of (l.words && l.words.length ? l.words : [l])) {
    const pad = 3;
    for (let gy = Math.max(0, Math.floor((w.y0 - pad) / C)); gy <= Math.min(gh - 1, Math.floor((w.y1 + pad) / C)); gy++)
      for (let gx = Math.max(0, Math.floor((w.x0 - pad) / C)); gx <= Math.min(gw - 1, Math.floor((w.x1 + pad) / C)); gx++) ink[gy * gw + gx] = 0;
  }
  const seen = new Uint8Array(gw * gh);
  for (let s = 0; s < ink.length; s++) {
    if (!ink[s] || seen[s]) continue;
    let x0 = gw, y0 = gh, x1 = 0, y1 = 0, count = 0;
    const stack = [s]; seen[s] = 1;
    while (stack.length) {
      const c = stack.pop(), cx = c % gw, cy = (c - cx) / gw;
      count++; x0 = Math.min(x0, cx); x1 = Math.max(x1, cx); y0 = Math.min(y0, cy); y1 = Math.max(y1, cy);
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { // bridge small gaps (chart bars, axis ticks)
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
        const k = ny * gw + nx;
        if (ink[k] && !seen[k]) { seen[k] = 1; stack.push(k); }
      }
    }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    if (bw * C < W * 0.1 || bh * C < H * 0.05 || count < bw * bh * 0.08) continue;
    out.push({ x0: (x0 * C) / scale, x1: ((x1 + 1) * C) / scale, y0: ph - ((y1 + 1) * C) / scale, y1: ph - (y0 * C) / scale, img: true });
  }
  return out;
}

async function renderFigures(page, figs, makeCanvas) {
  const scale = 2;
  const vp = page.getViewport({ scale });
  const canvas = makeCanvas(Math.ceil(vp.width), Math.ceil(vp.height));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport: vp, annotationMode: 0 }).promise;
  for (const f of figs) {
    if (f.eq && f.mathml) continue;
    const pad = 2;
    const [ax, ay, bx, by] = vp.convertToViewportRectangle([f.x0 - pad, f.y0 - pad, f.x1 + pad, f.y1 + pad]);
    const sx = Math.max(0, Math.floor(Math.min(ax, bx))), sy = Math.max(0, Math.floor(Math.min(ay, by)));
    const sw = Math.min(canvas.width, Math.ceil(Math.max(ax, bx))) - sx, sh = Math.min(canvas.height, Math.ceil(Math.max(ay, by))) - sy;
    if (sw < 20 || sh < 20) continue;
    const out = makeCanvas(sw, sh);
    out.getContext('2d').drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
    f.src = f.img ? out.toDataURL('image/jpeg', 0.88) : out.toDataURL('image/png');
    f.cssW = Math.round((f.x1 - f.x0 + 2 * pad) * 1.33); // pt -> CSS px at 100%
  }
}

// Some PDFs map capital glyphs to lowercase in their ToUnicode table ("Federal reserve", "u.S."),
// which shows up as a lone lowercase letter item that is as wide as a capital. Per letter, the
// cut-off sits between the widest lowercase and the narrowest capital of Helvetica and Times (em).
const CAP_CUT = { a: 0.61, b: 0.61, c: 0.53, d: 0.64, g: 0.64, h: 0.64, k: 0.53, n: 0.64, o: 0.64, q: 0.64, r: 0.5, u: 0.64, v: 0.53, x: 0.53, y: 0.53, z: 0.53, w: 0.83, f: 0.44, t: 0.44, l: 0.42 };
function fixMappedCapitals(items) {
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (!it || it.str.length !== 1 || !(it.str in CAP_CUT)) continue;
    const size = Math.hypot(it.transform[0], it.transform[1]) || it.height;
    if (!size || it.width / size < CAP_CUT[it.str]) continue;
    const next = items[i + 1], prev = items[i - 1];
    const x1 = it.transform[4] + it.width;
    // the word goes on right after it ("r" + "eserve", "u" + ".S.") and starts after a space
    if (!next || !/^[a-z.’']/.test(next.str) || Math.abs(next.transform[4] - x1) > size * 0.15 || Math.abs(next.transform[5] - it.transform[5]) > 0.5) continue;
    if (prev && prev.str && !/\s$/.test(prev.str) && Math.abs(prev.transform[5] - it.transform[5]) < 0.5 && prev.transform[4] + prev.width > it.transform[4] - size * 0.1) continue;
    it.str = it.str.toUpperCase();
  }
}

// A row of column headers set upright (reading bottom to top), as spreadsheets print narrow
// columns: each column's runs, read upwards, become one header cell on a line at the row's foot.
function uprightHeaders(items, page, vp) {
  if (items.length < 3) return [];
  const cols = [];
  for (const it of items.slice().sort((a, b) => a.x - b.x || a.y - b.y)) {
    let c = cols.find((k) => Math.abs(k.x - it.x) < 1);
    if (!c) { c = { x: it.x, size: it.size, runs: [] }; cols.push(c); }
    c.runs.push(it);
  }
  // runs of one column read upwards; a gap between runs is a space
  cols.forEach((c) => {
    c.runs.sort((a, b) => a.y - b.y);
    c.y0 = c.runs[0].y;
    c.top = Math.max(...c.runs.map((r) => r.y + r.w));
    c.text = c.runs.reduce((t, r, i) => (i && r.y - (c.runs[i - 1].y + c.runs[i - 1].w) > r.size * 0.18 ? t + ' ' : t) + r.str, '').replace(/\s+/g, ' ').trim();
  });
  // headers of one row start on a common baseline; neighbouring lines of one header (wrapped) merge
  const byBase = new Map();
  cols.forEach((c) => { const k = Math.round(c.y0 / 3); byBase.set(k, [...(byBase.get(k) || []), c]); });
  const out = [];
  for (const grp of byBase.values()) {
    if (grp.length < 3) continue;
    grp.sort((a, b) => a.x - b.x);
    const cells = [];
    for (const c of grp) {
      const last = cells[cells.length - 1];
      if (last && c.x - last.x1 < c.size * 1.6) { // the next line of a wrapped header
        last.text += (/-$/.test(last.text) ? '' : ' ') + c.text; last.x1 = c.x; last.top = Math.max(last.top, c.top);
      } else cells.push({ x0: c.x - c.size, x1: c.x, text: c.text, size: c.size, y: c.y0, top: c.top });
    }
    if (cells.some((c) => c.text.length > 40)) continue;
    for (const cell of cells) {
      const text = cell.text.replace(/\s*-\s*/g, '-');
      out.push({ page, pw: vp.width, ph: vp.height, x0: cell.x0, x1: cell.x1, y: cell.y, top: cell.top, size: cell.size, text, upright: true,
        parts: [{ str: text, size: cell.size, bold: false, italic: false, sup: false, x: cell.x0, w: cell.x1 - cell.x0, y: cell.y, font: '' }] });
    }
  }
  return out;
}

// "Exhibit 4" set apart from its title on the same baseline ("Exhibit 4     Sponsored Search ...")
function joinCaptionTitles(lines) {
  // "EXHIBIT 2 (CONTINUED)" atop each page of a long exhibit is a running header
  for (let i = lines.length - 1; i >= 0; i--) {
    if (/^(exhibit|table|figure|appendix)\s+[A-Z]?\d*[A-Z]?\s*[(\[]?\s*(continued|cont(?:'d|\.)?)\s*[)\]]?$/i.test(squash(lines[i].text))) lines.splice(i, 1);
  }
  // an ALL-CAPS caption centred over two lines
  for (const l of lines) {
    if (!/^(exhibit|table|figure)\s+\S+?\s*[:.]/i.test(squash(l.text)) || /\p{Ll}/u.test(l.text)) continue;
    const mid = (l.x0 + l.x1) / 2;
    const n = lines.find((o) => o !== l && o.y < l.y && l.y - o.y < l.size * 1.8 && Math.abs(o.size - l.size) < 0.5 &&
      !/\p{Ll}/u.test(o.text) && /\p{Lu}{3}/u.test(o.text) && o.text.length < 90 && Math.abs((o.x0 + o.x1) / 2 - mid) < l.pw * 0.06);
    if (!n) continue;
    l.parts.push({ str: ' ', size: l.size, bold: false, italic: false, sup: false }, ...n.parts);
    l.text = squash(l.text) + ' ' + n.text;
    lines.splice(lines.indexOf(n), 1);
  }
  for (const l of lines) {
    if (!/^(exhibit|table|figure|fig\.|chart)\s+([A-Z]|[A-Z]?\d+(\.\d+)?[a-z]?)$/i.test(squash(l.text))) continue;
    const t = lines.find((o) => o !== l && Math.abs(o.y - l.y) < l.size * 0.3 && o.x0 > l.x1 && o.x0 - l.x1 < 160 && /^[\p{Lu}\d“"$(]/u.test(o.text));
    if (!t) continue;
    l.parts.push({ str: ' ', size: l.size, bold: false, italic: false, sup: false }, ...t.parts);
    l.text = squash(l.text) + ' ' + t.text;
    l.x1 = t.x1;
    lines.splice(lines.indexOf(t), 1);
  }
}

// ALL-CAPS headings and titles in Wikipedia's sentence case. Each word takes the casing the
// document's own text gives it ("LINKEDIN" -> "LinkedIn", "ZOOM" -> "Zoom", "ROI" stays),
// otherwise lower case; the first letter is capitalised.
function caseMap(lines) {
  const m = new Map();
  m.phrases = new Map(); // "zoom video communications" -> "Zoom Video Communications" (names of 2-4 capitalised words)
  for (const l of lines) {
    if (!/\p{Ll}/u.test(l.text)) continue; // a shouted line says nothing about casing
    for (const ph of l.text.match(/\p{Lu}[\p{L}'’]*(?:\s+\p{Lu}[\p{L}'’]*){1,3}/gu) || []) m.phrases.set(ph.toLowerCase(), ph);
    for (const w of l.text.match(/\p{L}[\p{L}'’]*/gu) || []) {
      const k = w.toLowerCase();
      const f = m.get(k) || new Map();
      f.set(w, (f.get(w) || 0) + 1);
      m.set(k, f);
    }
  }
  return m;
}
function unshout(text, cases) {
  if (/\p{Ll}/u.test(text) || !/\p{Lu}{2}/u.test(text)) return text;
  // names the text spells in capitals ("Zoom Video Communications") first, longest first
  const keep = [];
  let t0 = text;
  if (cases.phrases) {
    const ws = text.match(/\p{L}[\p{L}'’]*/gu) || [];
    for (let n = 4; n >= 2; n--) {
      for (let i = 0; i + n <= ws.length; i++) {
        const key = ws.slice(i, i + n).join(' ').toLowerCase();
        const form = cases.phrases.get(key);
        if (!form || /^(the|a|an|this|our|we|it|in|on|at|of)\b/i.test(form)) continue;
        const re = new RegExp(ws.slice(i, i + n).map((w) => w.replace(/[’']/g, "['’]")).join('\\s+'), 'u');
        t0 = t0.replace(re, () => { keep.push(form); return `\u0000${keep.length - 1}\u0000`; });
      }
    }
  }
  text = t0;
  const out = text.replace(/\p{L}[\p{L}'’]*/gu, (w) => {
    const forms = cases.get(w.toLowerCase());
    if (!forms) return w.length <= 3 && !/^(THE|AND|FOR|OF|ON|IN|TO|A|AN|AT|BY|OR|ITS|OUR|NEW|GO|GET|YOU|ALL|BUT|NOT|ONE|TWO|HOW|WHY|WHO|WAS|ARE|HAS|HAD|HIS|HER|NOW|OUT|OFF|UP|SO|IS|IT|BE|AS|IF|NO|DO|WE|MY|ME|BIG|TOP|END|KEY|WAY|DAY|AGE|ERA|LET|USE)$/.test(w) ? w : w.toLowerCase();
    let total = 0, best = null, lower = 0;
    for (const [f, n] of forms) { total += n; if (f === f.toLowerCase()) lower += n; else if (!best || n > forms.get(best)) best = f; }
    return lower >= total * 0.3 || !best ? w.toLowerCase() : best;
  });
  return out.replace(/^(\P{L}*)(\p{Ll})/u, (m, a, b) => a + b.toUpperCase()).replace(/\u0000(\d+)\u0000/g, (m, k) => keep[+k]);
}

// Fonts with wrong glyph widths make pdf.js insert spaces inside words ("Adve rtising", "Re ve nue s").
// Rejoin runs of fragments when the joined word occurs in the document's prose and a fragment does not.
// learned: letters the bad font splits after ("Adve rtising", "Re ve nue s": always after "e"), counted
// from the vocabulary repairs, so a word missing from the prose ("De pre ciation") is still rejoined.
function joinSplitWords(html, vocab, learned) {
  const known = (w) => vocab.has(w.toLowerCase());
  let total = 0, top = null;
  for (const [ch, n] of learned) { total += n; if (!top || n > learned.get(top)) top = ch; }
  const sureCh = total >= 3 && learned.get(top) >= total * 0.9 ? top : null;
  return html.replace(/>([^<]+)</g, (m, text) => {
    const words = text.split(/ +/);
    if (words.length < 2) return m;
    const out = [];
    for (let i = 0; i < words.length;) {
      let best = i;
      for (let j = Math.min(words.length - 1, i + 5); j > i; j--) {
        const run = words.slice(i, j + 1);
        if (!/^\p{L}+$/u.test(run[0]) || !run.slice(1).every((w) => /^\/?\p{L}+$/u.test(w))) continue;
        const parts = run.join('').split('/');
        const someUnknown = run.some((w) => !known(w.replace(/^\//, '')));
        if (parts.every((w) => w && known(w)) && someUnknown) {
          best = j;
          run.slice(0, -1).forEach((w) => { const ch = w.slice(-1).toLowerCase(); learned.set(ch, (learned.get(ch) || 0) + 1); });
          break;
        }
        if (sureCh && someUnknown && run.slice(0, -1).every((w) => w.slice(-1).toLowerCase() === sureCh) && run.slice(1).every((w) => /^\p{Ll}/u.test(w)) &&
          !known(run[run.length - 1]) && !known(run[0])) { best = j; break; }
      }
      out.push(words.slice(i, best + 1).join(''));
      i = best + 1;
    }
    // "Income /Loss": no space before a slash joining two words
    return '>' + out.join(' ').replace(/(\p{L}) \/(?=\p{L})/gu, '$1/') + '<';
  });
}

// LaTeX PDFs often draw "ü" as "u" plus a spacing "¨" (sometimes a separate item). Fold them into one letter.
const SPACING_ACCENT = { '\u00A8': '\u0308', '\u00B4': '\u0301', '\u02C6': '\u0302', '\u02DC': '\u0303', '\u02DA': '\u030A', '\u00B8': '\u0327', '\u02C7': '\u030C' };
function joinSpacingAccents(items) {
  const re = /([A-Za-z\u0131])([\u00A8\u00B4\u02C6\u02DC\u02DA\u00B8\u02C7])/g;
  items.forEach((it, i) => {
    if (typeof it.str !== 'string') return;
    if (re.test(it.str)) it.str = it.str.replace(re, (_, c, a) => (c === '\u0131' ? 'i' : c) + SPACING_ACCENT[a]).normalize('NFC');
    re.lastIndex = 0;
    const prev = items[i - 1];
    const lead = /^([\u00A8\u00B4\u02C6\u02DC\u02DA\u02C7]) ?/.exec(it.str);
    if (lead && prev && /[A-Za-z]$/.test(prev.str || '')) {
      prev.str = (prev.str + SPACING_ACCENT[lead[1]]).normalize('NFC');
      it.str = it.str.slice(lead[0].length);
    }
  });
}

export async function pdfToInput(pdfjs, data, { fileName = '', sourceHref = '', onProgress, makeCanvas, standardFontDataUrl, ocr, ocrParallel = 1 } = {}) {
  const pdf = await pdfjs.getDocument({ data, isEvalSupported: false, disableFontFace: true, useSystemFonts: false, standardFontDataUrl }).promise;
  const meta = await pdf.getMetadata().catch(() => ({}));
  const info = (meta && meta.info) || {};
  const numPages = pdf.numPages;

  // ---------- 1. runs -> lines ----------
  const pages = [];
  const links = new Map();
  let firstPageRaw = '';
  for (let p = 1; p <= numPages; p++) {
    if (onProgress) onProgress(p, numPages);
    const page = await pdf.getPage(p);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    fixMappedCapitals(tc.items);
    joinSpacingAccents(tc.items);
    const fonts = {};
    let opList = null;
    if (p <= 60 || makeCanvas) {
      try {
        opList = await page.getOperatorList();
        for (const it of tc.items) {
          if (!it.fontName || it.fontName in fonts) continue;
          try { const f = page.commonObjs.get(it.fontName); fonts[it.fontName] = (f && (f.name || f.loadedName)) || ''; } catch (_) { fonts[it.fontName] = ''; }
        }
      } catch (_) { /* fonts stay unknown: size-only headings */ }
    }
    for (const a of await page.getAnnotations().catch(() => [])) {
      if (a && a.subtype === 'Link' && a.url && /^https?:/i.test(a.url) && !links.has(a.url)) links.set(a.url, a.url);
    }
    if (p === 1) firstPageRaw = tc.items.map((i) => i.str || '').join(' ');

    const lines = [];
    let line = null;
    const flush = () => { if (line && squash(line.text)) lines.push(line); line = null; };
    const upright = []; // text turned 90° (reading upwards): table column headers, axis labels, margin stamps
    for (const it of tc.items) {
      if (typeof it.str !== 'string') continue;
      const [a, b, c, d, e, f] = it.transform;
      if (Math.abs(b) > Math.abs(a) * 0.5 || Math.abs(c) > Math.abs(d) * 0.5) { // rotated (arXiv stamp, axis labels)
        if (b > 0 && c < 0 && Math.abs(a) < b * 0.1 && it.str.trim()) upright.push({ str: it.str, x: e, y: f, size: b, w: it.width || 0 });
        continue;
      }
      const size = Math.abs(d) || Math.hypot(a, b) || 10;
      if (!it.str.trim()) { // whitespace runs: a space, never geometry (some are 40pt wide)
        if (line && it.str && !/\s$/.test(line.text)) { line.text += ' '; line.parts.push({ str: ' ', size, bold: false, italic: false, sup: false }); }
        if (it.hasEOL && line) line.eol = true;
        continue;
      }
      const x = e;
      const y = f;
      const fname = fonts[it.fontName] || '';
      const style = (tc.styles && tc.styles[it.fontName]) || {};
      const bold = BOLD.test(fname) || /bold/i.test(style.fontFamily || '');
      const italic = ITALIC.test(fname);
      // a radical's origin sits at its top, up to a full line size above the text it belongs to
      const radical = /^√$/.test(it.str.trim()) && y > line?.y && y - line.y < Math.max(size, line.size) * 0.95;
      const same = line && (Math.abs(y - line.y) < Math.max(size, line.size) * 0.6 || radical) &&
        x >= line.x1 - Math.max(size, line.size) * 1.5 && x - line.x1 < Math.max(size, line.size) * 2.5 &&
        (!line.eol || (size < line.size * 0.8 && x > line.x0 + line.size && x >= line.x1 - line.size * 1.2) ||
          (Math.abs(y - line.y) < line.size * 0.3 && x - line.x1 < line.size * 0.3 && x - line.x1 > -line.size * 0.5)); // pdf.js ends a line before a stacked sub/superscript
      if (!same) {
        flush();
        line = { page: p, pw: vp.width, ph: vp.height, x0: x, x1: x, y, size, parts: [], text: '' };
      }
      const gap = x - line.x1;
      if (line.parts.length && gap > size * 0.18 && !/\s$/.test(line.text) && !/^\s/.test(it.str)) line.text += ' ', line.parts.push({ str: ' ', size, bold, italic, sup: false });
      const raised = line.parts.length > 0 && size < line.size * 0.8 && y > line.y + line.size * 0.15;
      const lowered = line.parts.length > 0 && size < line.size * 0.8 && y < line.y - line.size * 0.1;
      const str = symbolDecode(it.str, fname);
      line.parts.push({ str, size, bold, italic, sup: raised, sub: lowered, x, w: it.width || 0, y, font: fname });
      line.text += str;
      line.x1 = Math.max(line.x1, x + (it.width || 0));
      if (!raised && size > line.size) { line.size = size; line.y = y; }
      line.eol = !!it.hasEOL;
    }
    flush();
    // a landscape page (every line turned) is not a header row: only a few short upright runs qualify
    if (upright.length <= Math.max(60, tc.items.length * 0.25)) lines.push(...uprightHeaders(upright, p, vp));
    joinCaptionTitles(lines);
    // a big operator with limits inside a sentence splits its line in three ("… = ∑ … z_t where …"): rejoin
    for (let i = 0; i < lines.length; i++) {
      const b = lines[i];
      if (!/[∑∏∫⋃⋂]/.test(b.text) || b.text.length > 16) continue;
      const near = (l) => l !== b && Math.abs(l.size - b.size) < b.size * 0.25;
      const a = lines.find((l) => near(l) && l.x1 <= b.x0 + 1 && b.x0 - l.x1 < l.size * 2 && Math.abs(l.y - b.y) < l.size);
      if (!a) continue;
      const c = lines.find((l) => near(l) && l !== a && Math.abs(l.y - a.y) < a.size * 0.3 && l.x0 >= b.x0 && l.x0 - b.x1 < a.size * 2);
      if (!c) continue;
      const add = [...b.parts, ...c.parts];
      for (const q of add) {
        q.sup = q.size < a.size * 0.85 && q.y > a.y + a.size * 0.15;
        q.sub = q.size < a.size * 0.85 && q.y < a.y - a.size * 0.1;
      }
      a.parts = [...a.parts, { str: ' ', size: a.size, bold: false, italic: false, sup: false }, ...add];
      a.text = a.text + ' ' + b.text + ' ' + c.text;
      a.x1 = Math.max(a.x1, c.x1);
      lines.splice(lines.indexOf(c), 1);
      lines.splice(lines.indexOf(b), 1);
      i = -1;
    }
    for (const l of lines) {
      if (/ð[^Þ]{0,60}Þ/.test(l.text) && /[¼þ]/.test(l.text)) {
        const fix = (t) => t.replace(/ð/g, '(').replace(/Þ/g, ')').replace(/¼/g, '=').replace(/þ/g, '+').replace(/À/g, '−');
        l.parts.forEach((q) => { q.str = fix(q.str); }); l.text = fix(l.text);
      }
      const chars = l.parts.filter((q) => !q.sup && !q.sub && q.str.trim());
      const n = chars.reduce((s, q) => s + q.str.length, 0) || 1;
      l.size = chars.length ? chars.reduce((s, q) => s + q.size * q.str.length, 0) / n : l.size;
      l.bold = chars.reduce((s, q) => s + (q.bold ? q.str.length : 0), 0) / n > 0.7;
      l.text = squash(l.text);
      l.width = l.x1 - l.x0;
    }
    // fix layer-exported headings whose y sits above earlier lines in the same column
    for (let i = 1; i < lines.length; i++) {
      const l = lines[i];
      if (l.y > lines[i - 1].y + l.size * 2.5 && (l.size > lines[i - 1].size * 1.15 || /^box\s/i.test(l.text))) {
        const pos = lines.findIndex((o, k) => k < i && o.y < l.y - l.size * 0.5 && Math.min(o.x1, l.x1) - Math.max(o.x0, l.x0) > 15);
        if (pos !== -1) { lines.splice(i, 1); lines.splice(pos, 0, l); }
      }
    }
    let figs = [];
    if (makeCanvas && opList && p <= 200) {
      try {
        figs = findFigures(paintedBoxes(opList, pdfjs.OPS, vp.width, vp.height), lines, vp.width, vp.height)
          .map((f) => ({ ...f, page: p, pw: vp.width, ph: vp.height }));
      } catch (_) { figs = []; lines.forEach((l) => { l.inFig = false; }); }
    }
    const sidebars = [];
    const sbMap = new Map();
    for (const l of lines) {
      if (!l.inFig && l.sidebar) {
        if (!sbMap.has(l.sidebar)) { const arr = []; sbMap.set(l.sidebar, arr); sidebars.push(arr); }
        sbMap.get(l.sidebar).push(l);
      }
    }
    sidebars.forEach((arr) => arr.sort((a, b) => b.y - a.y || a.x0 - b.x0));
    pages.push({ w: vp.width, h: vp.height, lines: lines.filter((l) => !l.inFig && !l.sidebar), figs, sidebars });
    if (!figs.length) page.cleanup(); // keep glyph data for the figure render
  }
  let all = pages.flatMap((pg) => pg.lines);
  const vocab = new Set();
  for (const l of all) for (const w of l.text.toLowerCase().match(/\p{L}{2,}/gu) || []) vocab.add(w);
  const cases = caseMap(all);
  const splitAfter = new Map();
  pages.forEach((pg) => (pg.figs || []).forEach((f) => { if (f.tableHtml) joinSplitWords(f.tableHtml, vocab, splitAfter); }));
  let usedOcr = false;
  const totalChars = all.reduce((s, l) => s + l.text.length, 0);
  if (totalChars < 40) {
    if (!ocr || !makeCanvas) throw new Error('This PDF has no text layer (it may be a scan).');
    usedOcr = true;
    const scanned = [];
    pages.forEach((pg, i) => { if (pg.lines.reduce((s, l) => s + l.text.length, 0) < 40) scanned.push(i + 1); });
    let next = 0;
    let failure = null;
    const readPage = async (p) => {
      const pg = pages[p - 1];
      const page = await pdf.getPage(p);
      const scale = 2;
      const vp = page.getViewport({ scale });
      const canvas = makeCanvas(Math.ceil(vp.width), Math.ceil(vp.height));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp, annotationMode: 0 }).promise;
      page.cleanup();
      if (failure) return;
      const ocrLines = (await ocr(canvas, p, numPages)) || [];
      const pw = vp.width / scale, ph = vp.height / scale;
      const lines = ocrLines.map((it) => {
        const text = squash(it.text);
        const x0 = it.x0 / scale, x1 = it.x1 / scale;
        const y = ph - it.y1 / scale;
        const size = Math.min(48, Math.max(6, (it.y1 - it.y0) / scale));
        const bold = !!it.bold, italic = !!it.italic;
        // one part per recognised word, so table cells can be split at column gaps
        const ws = (it.words || []).filter((w) => squash(w.text));
        const parts = ws.length ? ws.map((w, i) => ({ str: squash(w.text) + (i < ws.length - 1 ? ' ' : ''), size, bold, italic, sup: false, sub: false, x: w.x0 / scale, w: (w.x1 - w.x0) / scale, y, font: '' }))
          : [{ str: text, size, bold, italic, sup: false, sub: false, x: x0, w: x1 - x0, y, font: '' }];
        return { page: p, pw, ph, x0, x1, y, size, bold, italic, width: x1 - x0, text, parts };
      }).filter((l) => l.text);
      // the scan itself is not a figure; pictures and tables on it are
      let figs = [];
      try {
        const sb = scanBoxes(canvas, ocrLines, scale, pw, ph);
        figs = findFigures(sb, lines, pw, ph).map((f) => ({ ...f, page: p, pw, ph }));
      } catch (_) { figs = []; lines.forEach((l) => { l.inFig = false; l.sidebar = 0; }); }
      const sbMap = new Map();
      for (const l of lines) if (!l.inFig && l.sidebar) { if (!sbMap.has(l.sidebar)) sbMap.set(l.sidebar, []); sbMap.get(l.sidebar).push(l); }
      pg.figs = figs;
      pg.sidebars = [...sbMap.values()];
      pg.lines = lines.filter((l) => !l.inFig && !l.sidebar);
      canvas.width = canvas.height = 0; // free the page bitmap now, not at the next garbage collection
    };
    // up to ocrParallel pages are in progress at once; each writes to its own slot, so order is kept
    const lane = async () => {
      while (!failure && next < scanned.length) {
        try { await readPage(scanned[next++]); } catch (error) { failure = failure || { error }; }
      }
    };
    await Promise.all(Array.from({ length: Math.max(1, Math.min(ocrParallel, scanned.length)) }, lane));
    if (failure) throw failure.error;
    all = pages.flatMap((pg) => pg.lines);
    if (!all.length) throw new Error('Could not recognize text from this scanned PDF.');
  }

  // ---------- 2. running headers / footers / page numbers ----------
  const marginKey = (l) => l.text.toLowerCase().replace(/\d+/g, '#').replace(/\s+/g, ' ');
  const inMargin = (l) => l.y > l.ph * 0.9 || l.y < l.ph * 0.08;
  const counts = new Map();
  for (const l of all) if (inMargin(l)) counts.set(marginKey(l), (counts.get(marginKey(l)) || 0) + 1);
  const repeat = Math.min(3, Math.max(2, Math.ceil(numPages * 0.3)));
  all = all.filter((l) => !(inMargin(l) && ((counts.get(marginKey(l)) || 0) >= repeat ||
    (l.text.length < 70 && /^(\S.{0,60}\s\d{1,4}|\d{1,4}\s.{1,60}\S)$/.test(l.text) && !/[.!?]$/.test(l.text)) ||
    /^(page\s*)?\d{1,4}(\s*(of|\/)\s*\d{1,4})?$/i.test(l.text) || /^[-–]\s*\d+\s*[-–]$/.test(l.text))));

  // ---------- 2b. figures -> captions -> anchor lines ----------
  // Every (figure, caption) pair on a page is scored by distance, with a
  // penalty when the caption is on the side this document does not use
  // (learned from unambiguous figures: captions above or below, separately
  // for figures and tables). Pairs are then assigned best-first, so one
  // figure can't take a neighbour's caption. Captioned figures go right
  // before their caption; the rest before the first text below them.
  const isCap = (l) => CAPTION.test(l.text) || SUPP.test(l.text);
  const capKind = (l) => (/^(S\d+\s+)?(table|tab\.|exhibit)/i.test(l.text) ? 't' : 'f');
  const capBottom = (l, onPage) => { // last line of a multi-line caption
    let y = l.y, i = onPage.indexOf(l);
    while (onPage[i + 1] && onPage[i + 1].capLine && !isCap(onPage[i + 1]) && y - onPage[i + 1].y < onPage[i + 1].size * 1.8) y = onPage[++i].y;
    return y;
  };
  // repeated page furniture (journal banners, logos at the same spot on many pages)
  const furnKey = (f) => [f.x0, f.y0, f.x1, f.y1].map((v) => Math.round(v / 6)).join(',');
  const furnCount = new Map();
  pages.forEach((pg) => (pg.figs || []).forEach((f) => furnCount.set(furnKey(f), (furnCount.get(furnKey(f)) || 0) + 1)));
  const isFurniture = (f) => furnCount.get(furnKey(f)) >= 3 && (f.y0 > f.ph * 0.84 || f.y1 < f.ph * 0.14); // repeated in the header/footer band
  const pairs = [];
  pages.forEach((pg, i) => {
    const p = i + 1;
    const onPage = all.filter((l) => l.page === p);
    const caps = onPage.filter(isCap);
    for (const f of pg.figs || []) {
      if (isFurniture(f) || f.eq) continue;
      for (const l of caps) {
        if (!(l.x0 < f.x1 - 4 && l.x1 > f.x0 + 4)) continue;
        const kind = capKind(l);
        const bot = capBottom(l, onPage);
        for (const side of ['below', 'above']) {
          // caption below the figure: from figure bottom to caption top; above: caption's last line to figure top
          const d = side === 'below' ? f.y0 - (l.y + l.size) : (bot - l.size * 0.3) - f.y1;
          if (d < -l.size) continue;
          const gap = side === 'below' ? { x0: Math.max(f.x0, l.x0), x1: Math.min(f.x1, l.x1), y0: l.y + l.size, y1: f.y0 }
            : { x0: Math.max(f.x0, l.x0), x1: Math.min(f.x1, l.x1), y0: f.y1, y1: bot - l.size * 0.3 };
          const prose = (o) => o.text.length > 45 || /\p{Ll}{3,}[.!?]["”’)]?$/u.test(o.text);
          const blocked = d > 2 && onPage.some((o) => o !== l && !o.capLine && prose(o) && overlaps(lineBox(o), gap));
          if (blocked || d > 320) continue;
          pairs.push({ f, l, d: Math.max(0, d), side, kind, p });
        }
      }
    }
  });
  // which side this document puts captions on
  const conv = { f: 'below', t: 'above' };
  for (const kind of ['f', 't']) {
    let above = 0, below = 0;
    for (const f of new Set(pairs.filter((x) => x.kind === kind).map((x) => x.f))) {
      const near = pairs.filter((x) => x.f === f && x.kind === kind && x.d < 40);
      const sides = new Set(near.map((x) => x.side));
      if (sides.size === 1) (sides.has('above') ? above++ : below++);
    }
    if (above + below >= 2) conv[kind] = above > below ? 'above' : 'below';
  }
  pairs.forEach((x) => { x.score = x.d + (x.side === conv[x.kind] ? 0 : 30); });
  pairs.sort((a, b) => a.score - b.score);
  // a fragment (axis-label sliver, icon) only gets a caption no full-size figure can reach
  const tiny = (f) => (f.x1 - f.x0) * (f.y1 - f.y0) < f.pw * f.ph * 0.015;
  const claimed = new Set();
  for (const x of pairs) {
    if (x.f.cap || claimed.has(x.l)) continue;
    const bestFor = (f) => Math.min(...pairs.filter((z) => z.f === f && !claimed.has(z.l)).map((z) => z.score));
    if (tiny(x.f) && pairs.some((y) => y.l === x.l && !tiny(y.f) && !y.f.cap && y.score <= bestFor(y.f) + 0.5)) continue;
    claimed.add(x.l);
    x.f.cap = x.l;
    const capTop = x.l.y + x.l.size * 0.85, capBot = capBottom(x.l, all.filter((o) => o.page === x.p)) - x.l.size * 0.3;
    if (x.side === 'below') x.f.y0 = Math.max(x.f.y0, capTop + 0.5); else x.f.y1 = Math.min(x.f.y1, capBot - 0.5);
  }
  pages.forEach((pg, i) => {
    const p = i + 1;
    const onPage = all.filter((l) => l.page === p);
    for (const f of pg.figs || []) {
      if (f.cap) { (f.cap.figBefore || (f.cap.figBefore = [])).push(f); f.placed = true; continue; }
      // no caption: skip logos, icons, rules, banners, sidebars
      if (f.eq) {
        const at = onPage.find((l) => l.y + l.size * 0.85 < f.y0 + 1 && l.x0 < f.x1 + 40 && l.x1 > f.x0 - 40) || all.find((l) => l.page > p);
        if (at) (at.figBefore || (at.figBefore = [])).push(f); else (pg.tail || (pg.tail = [])).push(f);
        f.placed = true;
        continue;
      }
      if ((f.x1 - f.x0) * (f.y1 - f.y0) < f.pw * f.ph * 0.04) continue;
      if (isFurniture(f)) continue;
      if (p === 1 && f.y0 > f.ph * 0.75) continue;
      if (p === 1 && (f.x1 - f.x0) < f.pw * 0.36 && (f.x0 < f.pw * 0.06 || f.x1 > f.pw * 0.94)) continue;
      if (!f.img && !f.labels && f.n < 8) continue; // decorative shapes
      const after = onPage.find((l) => l.y + l.size < f.y0 + 2 && l.x0 < f.x1 && l.x1 > f.x0) ||
        all.find((l) => l.page > p);
      if (after) (after.figBefore || (after.figBefore = [])).push(f);
      else (pg.tail || (pg.tail = [])).push(f);
      f.placed = true;
    }
  });
  for (let i = 0; i < pages.length; i++) {
    const figs = (pages[i].figs || []).filter((f) => f.placed);
    if (!figs.length) continue;
    try {
      const page = await pdf.getPage(i + 1);
      await renderFigures(page, figs, makeCanvas);
      page.cleanup();
    } catch (_) { /* figure stays out */ }
  }
  const tailFigs = pages.flatMap((pg) => pg.tail || []);

  // ---------- 3. body size ----------
  const sizeChars = new Map();
  for (const l of all) { const k = Math.round(l.size * 2) / 2; sizeChars.set(k, (sizeChars.get(k) || 0) + l.text.length); }
  const body = [...sizeChars.entries()].sort((a, b) => b[1] - a[1])[0][0];
  const widthByPage = new Map();
  // typical baseline-to-baseline distance per page (paragraph gaps are measured against it)
  // measured on body-size lines only: small-print notes and labels have tighter leading
  const gapByPage = new Map();
  const pageGaps = pages.map((pg) => {
    const ds = [];
    for (let k = 1; k < pg.lines.length; k++) {
      const a = pg.lines[k - 1];
      const b = pg.lines[k];
      const dy = a.y - b.y;
      if (dy > 0 && dy < a.size * 3 && Math.abs(a.x0 - b.x0) < a.size * 2 && Math.abs(a.size - body) < 1 && Math.abs(b.size - body) < 1) ds.push(dy);
    }
    return ds;
  });
  const docGap = median(pageGaps.flat());
  pageGaps.forEach((ds, i) => gapByPage.set(i + 1, ds.length >= 4 ? median(ds) : docGap || 0));
  pages.forEach((pg, i) => {
    widthByPage.set(i + 1, median(pg.lines.filter((l) => l.text.length > 50 && Math.abs(l.size - body) < 1).map((l) => l.width)) || pg.w * 0.4);
  });

  // ---------- 4. title, authors, abstract ----------
  const p1 = all.filter((l) => l.page === 1);
  let title = '';
  const big = p1.filter((l) => l.size >= body * 1.25 && l.y > l.ph * 0.4 && /[a-z]{2}/i.test(l.text));
  if (big.length) {
    const max = Math.max(...big.map((l) => l.size));
    const start = p1.findIndex((l) => big.includes(l) && l.size >= max - 0.6);
    const tl = [];
    for (let i = start; i < p1.length && tl.length < 6; i++) {
      if (p1[i].size >= max - 0.6 || (tl.length && p1[i].size >= body * 1.25 && Math.abs(p1[i].size - tl[tl.length - 1].size) < 1)) tl.push(p1[i]);
      else if (tl.length) break;
    }
    title = squash(tl.map((l) => l.text).join(' '));
    tl.forEach((l) => { l.drop = true; });
  }
  if (!title) {
    // One-size cover pages (working papers): a centered caps or bold line.
    const cand = p1.find((l) => {
      const centered = Math.abs((l.x0 + l.x1) / 2 - l.pw / 2) < l.pw * 0.08;
      const caps = l.text === l.text.toUpperCase() && /[A-Z]{3}/.test(l.text);
      return centered && (caps || l.bold) && l.text.length >= 8 && l.text.length <= 160 &&
        !/(working paper|paper series|discussion paper|journal|vol\.|issn|preprint|universit|bureau|institute|department|report no)/i.test(l.text);
    });
    if (cand) {
      const twin = all.find((l) => l !== cand && l.page <= 3 && l.text.toLowerCase() === cand.text.toLowerCase() && l.text !== l.text.toUpperCase());
      title = twin ? twin.text : cand.text.toLowerCase().replace(/(^|[\s:-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
      cand.drop = true;
      if (twin) twin.drop = true;
    }
  }
  const infoTitle = squash(info.Title);
  if (!title || title.length < 6) {
    title = infoTitle && infoTitle.length >= 6 && !/^(microsoft word|untitled|\S+\.(docx?|tex|pdf))/i.test(infoTitle) ? infoTitle : '';
  }
  if (!title) title = fileName.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ') || 'Untitled document';
  title = unshout(title, cases);

  let byline = '';
  const absIdx = all.findIndex((l) => l.page <= 2 && ABSTRACT.test(l.text) && l.text.length < 200);
  const firstBody = all.findIndex((l) => !l.drop);
  if (absIdx > firstBody && absIdx - firstBody <= 160) {
    const front = all.slice(firstBody, absIdx).filter((l) => !l.drop);
    const names = front.filter((l) => l.page === all[absIdx].page || l.page === 1)
      .filter((l) => !AFFIL.test(l.text) && /\p{Lu}\p{Ll}+/u.test(l.text) && l.text.length < 220 && !/[.!?:]$/.test(l.text) &&
        !/\d{3,}|working paper|jel|no\.|vol\.|http|www\.|revised|^(january|february|march|april|may|june|july|august|september|october|november|december)\b/i.test(l.text) &&
        l.size <= body * 1.2 && words(l.text) <= 30 && l.text !== l.text.toUpperCase());
    const picked = names.slice(0, 3);
    byline = squash(picked.map((l) => l.text).join(', ') + (names.length > 3 ? ' et al.' : ''))
      .replace(/[*†‡§¶∗♯♮⋆]+/g, '').replace(/(\w)\d+(,\d+)*/g, '$1').replace(/\s+,/g, ',').replace(/,\s*,/g, ',').replace(/\s+and\s*$/i, '');
    front.forEach((l) => { l.drop = true; });
  }
  // Some producers leave XML character references in Info strings, sometimes mangled to '#_#x00FC;'.
  const infoAuthor = squash(String(info.Author || '').replace(/(?:&|#_)#x([0-9a-f]{2,6});/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))));
  if (infoAuthor && infoAuthor.length > 3 && /\s/.test(infoAuthor) && !/^(user|admin|administrator|owner|author|unknown)$/i.test(infoAuthor) && !/\.(docx?|tex)$/i.test(infoAuthor)) byline = infoAuthor;
  if (byline.length > 200) byline = byline.slice(0, 197).replace(/,[^,]*$/, '') + ' et al.';

  // ---------- 5. classify lines into blocks ----------
  const letters = (t) => (t.match(/\p{L}/gu) || []).length / Math.max(1, t.replace(/\s/g, '').length);
  let numberedDoc = false;
  let seenRefs = false;
  const headingLevel = (l, inRefsNow) => {
    const t = l.text;
    const typical = widthByPage.get(l.page) || l.pw * 0.4;
    if (t.length < 2 || t.length > 100 || !/\p{L}/u.test(t)) return 0;
    if (/[,;]$/.test(t) || (/\.$/.test(t) && !NUMBERED.test(t))) return 0;
    if (letters(t) < 0.6) return 0;
    const known = KNOWN.test(t) || /^appendix\b/i.test(t);
    const num = t.match(NUMBERED);
    const large = l.size >= body * 1.12;
    const bold = l.bold && l.size >= body * 0.9;
    const caps = t === t.toUpperCase() && /[A-Z]{3}/.test(t) && t.length <= 60;
    // plain-weight numbered subsections: "1.2 Data Firm Background"
    const plainNum = num && /^\d+(\.\d+)+\.?$/.test(num[1]) && /^\p{Lu}/u.test(num[2]) && t.length < 80 &&
      l.width < typical * 0.75 && l.size >= body * 0.95;
    if (!(large || bold || plainNum || (known && (caps || num || l.size >= body * 0.98)) || (num && caps))) return 0;
    if (!num && /^\p{Ll}/u.test(t) && !/^\p{Ll}\p{Lu}/u.test(t)) return 0; // the rest of a wrapped bold sentence
    if (!large && !num && !known && words(t) > 12) return 0; // a bold lead sentence (risk factors, pull quotes), not a heading
    if (inRefsNow && !(known || l.size >= body * 1.12)) return 0;
    if (numberedDoc && !num && !known && l.size < body * 1.25) return 0;
    if (num && /^[A-H]\.?$/.test(num[1]) && seenRefs) return 2; // appendices after the references
    if (num && /^\d+(\.\d+)*\.?$/.test(num[1])) {
      if (/^\d+\.?$/.test(num[1]) && +num[1].replace('.', '') > 40) return 0; // "2019 was..." numbered list, not a section
      const depth = num[1].replace(/\.$/, '').split('.').length;
      return Math.min(4, depth + 1);
    }
    if (num && /^[IVX]+\.$/.test(num[1])) return 2;
    if (num && /^[A-H]\.$/.test(num[1])) return 3;
    if (/^appendix\b/i.test(t)) return 2;
    if (known || l.size >= body * 1.3 || (topTier && l.size >= topTier - 0.3)) return 2;
    return 3;
  };
  // Unnumbered headings in two sizes and none large enough for a section on size alone (HBS cases:
  // 13pt sections, 12pt subsections): the largest size marks the sections.
  let topTier = 0;
  {
    const plain = all.filter((l) => !l.drop && !NUMBERED.test(l.text) && headingLevel(l, false) === 3).map((l) => Math.round(l.size * 2) / 2);
    const tiers = [...new Set(plain)].sort((a, b) => b - a);
    const backMatter = /^(endnotes|notes|acknowledge?ments?|appendix|exhibits?)\b/i;
    const sized = all.some((l) => !l.drop && !NUMBERED.test(l.text) && headingLevel(l, false) === 2 && !REFS.test(l.text) && !backMatter.test(l.text));
    if (!sized && tiers.length >= 2 && tiers[0] - tiers[1] >= 0.5 && tiers[0] >= body * 1.1) topTier = tiers[0];
  }

  numberedDoc = all.filter((l) => !l.drop && NUMBERED.test(l.text) && /^\d/.test(l.text) && (l.bold || l.size >= body * 1.12)).length >= 3;
  const blocks = [];
  const notes = [];
  let note = null;
  let cur = null;
  let inRefs = false;
  let prev = null;
  // a figure that lands mid-sentence waits for the paragraph to end (Wikipedia floats it beside the text)
  let deferred = [];
  const endBlock = () => {
    if (cur) blocks.push(cur);
    cur = null;
    if (deferred.length) { blocks.push({ type: 'fig', figs: deferred }); deferred = []; }
  };
  const sentenceEnd = (t) => /[.!?:"”’)\]]$/.test(t);
  const plainPart = (q) => {
    const s = esc(q.str);
    if (q.sup && /^[\d,*†‡–-]+$/.test(q.str.trim())) return `<sup>${s}</sup>`;
    if ((q.sup || q.sub) && q.str.trim() && q.str.trim().length <= 16) return `<${q.sup ? 'sup' : 'sub'}>${esc(q.str.trim())}</${q.sup ? 'sup' : 'sub'}>`;
    if (q.italic && !q.bold && q.str.trim().length > 1) return `<i>${s}</i>`;
    return s;
  };
  const lineHtml = (l) => (partsToMathHtml(l.parts, plainPart, l) ?? l.parts.map(plainPart).join('')).replace(/<\/i><i>/g, '').replace(/<\/(sub|sup)>\s*<\1>/g, '').replace(/([\w.,;:)”’])\s+<(sup|sub)>/g, '$1<$2>').replace(/(<\/su[bp]>|<\/math>)\s+([,.;:)])/g, '$1$2').replace(/\s+/g, ' ').trim();

  const sidebarsByPage = new Map(pages.map((pg, i) => [i + 1, pg.sidebars || []]));
  const emittedSidebars = new Set();
  const flushPageSidebars = (upToPage) => {
    for (let pgNum = 1; pgNum <= upToPage; pgNum++) {
      if (emittedSidebars.has(pgNum)) continue;
      emittedSidebars.add(pgNum);
      for (const sb of sidebarsByPage.get(pgNum) || []) {
        if (sb.length >= 2) blocks.push({ type: 'sidebar', lines: sb });
      }
    }
  };

  for (const l of all) {
    if (prev && l.page > prev.page && (!cur || cur.type !== 'p' || sentenceEnd(prev.text))) {
      endBlock();
      flushPageSidebars(l.page - 1);
    }
    if (l.figBefore) {
      const floats = l.figBefore.filter((f) => !f.eq), eqs = l.figBefore.filter((f) => f.eq);
      const midSentence = cur && cur.type === 'p' && prev && !sentenceEnd(prev.text) && !CAPTION.test(l.text) && !l.capLine;
      if (midSentence && !eqs.length) deferred.push(...floats);
      else { endBlock(); if (floats.length) blocks.push({ type: 'fig', figs: floats }); if (eqs.length) blocks.push({ type: 'fig', figs: eqs }); }
    }
    if (l.drop) continue;
    const t = l.text;
    if (/^(box|fig(ure)?\.?|table|exhibit|chart)\s*[\w.]+\s*[:.—–-]?\s*\(?(continued|cont(\.|'d))\)?$/i.test(t)) { prev = l; continue; }
    const small = l.size < body * 0.92;
    // footnotes: small text in the bottom band -> Notes section (skip full-width callout boxes)
    if (small && !l.inCallout && l.y < l.ph * 0.3 && !CAPTION.test(t) && !inRefs) {
      const starts = FOOTMARK.test(t) || (l.parts[0] && l.parts[0].sup);
      if (starts || !note || note.page !== l.page) {
        if (l.page === 1 && !starts && !note) { prev = l; continue; }
        note = { page: l.page, lines: [] };
        notes.push(note);
      }
      note.lines.push({ ...l, html: lineHtml(l) });
      continue; // body paragraphs continue past footnotes
    }
    // page-1 sidebars, affiliations, journal furniture in small type
    if (small && !l.inCallout && l.page === 1 && !CAPTION.test(t)) { prev = l; continue; }
    // keywords line -> categories
    if (KEYWORDS.test(t) && l.page <= 2) {
      cur && endBlock();
      blocks.push({ type: 'keywords', text: t.replace(KEYWORDS, '') });
      prev = l;
      continue;
    }
    // abstract label (inline or standalone)
    const abs = ABSTRACT.exec(t);
    if (abs && l.page <= 2 && blocks.every((b) => b.type !== 'h')) {
      endBlock();
      const rest = t.slice(abs[0].length);
      cur = { type: 'p', lines: [], lead: true };
      if (rest) cur.lines.push({ ...l, text: rest, html: esc(rest) });
      prev = l;
      continue;
    }
    // figures and tables collected after the reference list
    if (inRefs && CAPTION.test(t) && (l.figBefore || l.y > l.ph * 0.8)) inRefs = false;
    const isBoxHead = l.inCallout && /^box\s+[\w.]+/i.test(t) && !l.figBefore;
    const isCaption = !isBoxHead && (CAPTION.test(t) || SUPP.test(t)) && !inRefs;
    const last = cur && cur.type === 'h' ? cur : null;
    // second line of a wrapped heading
    if (last && last.lines.length < 3 && prev && prev.page === l.page && prev.y - l.y < l.size * 2 &&
      Math.abs(last.size - l.size) < 0.6 && !NUMBERED.test(t) && !KNOWN.test(squash(last.lines[0].text)) &&
      (/^\p{Ll}/u.test(t) || (l.bold && last.lines.every((x) => x.bold))) && t.length < 100) {
      last.lines.push({ ...l, html: esc(t) });
      prev = l;
      continue;
    }
    const lvl = isBoxHead ? 2 : isCaption ? 0 : headingLevel(l, inRefs);
    if (lvl) {
      {
        endBlock();
        cur = { type: 'h', level: lvl, size: l.size, lines: [{ ...l, html: esc(t) }] };
      }
      inRefs = REFS.test(t) ? true : (lvl === 2 ? false : inRefs);
      if (inRefs) seenRefs = true;
      prev = l;
      continue;
    }
    // "Source: ..." / "Note: ..." under a figure or table
    if (SOURCE.test(t) && !inRefs && t.length > 8) {
      endBlock();
      cur = { type: 'src', lines: [{ ...l, html: lineHtml(l) }] };
      prev = l;
      continue;
    }
    if (cur && cur.type === 'src' && prev && prev.page === l.page && prev.y - l.y > 0 && prev.y - l.y < l.size * 1.8 && Math.abs(l.size - prev.size) < 0.6 && !isCaption) {
      cur.lines.push({ ...l, html: lineHtml(l) });
      prev = l;
      continue;
    }
    // debris: axis labels, table cells, equation fragments, small floating text
    if (!isCaption && !l.inCallout && letters(t) < 0.45 && t.length < 120 && !inRefs) { prev = l; continue; }
    if (!isCaption && small && !l.inCallout && !inRefs && !(cur && cur.type === 'cap')) {
      if (t.length < 60 || l.size < body * 0.75) { prev = l; continue; }
    }
    if (BULLET.test(t) && !inRefs && !isCaption) {
      endBlock();
      cur = { type: 'li', lines: [{ ...l, text: t.replace(BULLET, ''), html: lineHtml(l).replace(BULLET, '') }] };
      prev = l;
      continue;
    }

    const html = lineHtml(l);
    if (isCaption) {
      endBlock();
      cur = { type: 'cap', size: l.size, lines: [{ ...l, html }] };
      prev = l;
      continue;
    }
    if (inRefs) {
      const startsEntry = /^(\[\d+\]|\d{1,3}\.\s|\d{1,3}\s+[A-Z])/.test(t);
      const outdent = prev && cur && cur.type === 'ref' && prev.page === l.page && l.x0 < prev.x0 - l.size * 0.5;
      if (!cur || cur.type !== 'ref' || startsEntry || outdent ||
        (prev && sentenceEnd(prev.text) && prev.page === l.page && prev.y - l.y > l.size * 1.6)) {
        endBlock();
        cur = { type: 'ref', lines: [] };
      }
      cur.lines.push({ ...l, html });
      prev = l;
      continue;
    }
    // paragraphs
    let brk = !cur || (cur.type !== 'p' && cur.type !== 'li');
    if (!brk && prev) {
      const typical = widthByPage.get(l.page) || l.pw * 0.4;
      const dy = prev.y - l.y;
      // same column: we moved down the page and stayed near the same left edge
      const samePlace = prev.page === l.page && dy > 0 && dy < l.size * 6 && Math.abs(l.x0 - prev.x0) < typical * 0.5;
      if (cur.type === 'cap' && l.size < body * 0.95 && samePlace && dy < l.size * 2) brk = false;
      else if (samePlace) {
        const lead = (Math.abs(l.size - body) < 1 && gapByPage.get(l.page)) || l.size * 1.2;
        if (dy > Math.max(lead * 1.4, Math.max(prev.size, l.size) * 1.3)) brk = true;
        else if (l.x0 > prev.x0 + l.size * 0.8 && sentenceEnd(prev.text)) brk = true;
        else if (prev.width < typical * 0.8 && sentenceEnd(prev.text) && l.x0 <= prev.x0 + l.size) brk = true;
      } else {
        // column or page change: continue the paragraph unless the last one ended
        brk = prev.width < typical * 0.6 || (sentenceEnd(prev.text) && prev.width < typical * 0.9);
        // a first-line indent on the new page or column starts a paragraph
        if (!brk && sentenceEnd(prev.text)) {
          const col = all.filter((o) => o.page === l.page && Math.abs(o.size - body) < 1 && Math.abs(o.x0 - l.x0) < typical * 0.3).map((o) => o.x0);
          if (col.length >= 4 && l.x0 > Math.min(...col) + l.size * 0.8) brk = true;
        }
      }
      if (Math.abs(l.size - prev.size) > body * 0.15 && cur.type !== 'cap') brk = true;
    }
    if (cur && cur.type === 'cap' && !((l.size < body * 0.95 || l.capLine) && prev && prev.page === l.page && prev.y - l.y < l.size * 2)) brk = true;
    else if (cur && cur.type === 'cap') brk = false;
    if (brk) { endBlock(); cur = { type: 'p', lines: [] }; }
    cur.lines.push({ ...l, html });
    prev = l;
  }
  endBlock();
  flushPageSidebars(numPages);
  // p(no full stop) [fig] [cap] [src] p(lowercase start) -> one paragraph, figure after it
  for (let i = 0; i < blocks.length; i++) {
    const a = blocks[i];
    if (a.type !== 'p' || !a.lines.length || sentenceEnd(a.lines[a.lines.length - 1].text)) continue;
    let j = i + 1;
    while (blocks[j] && (blocks[j].type === 'fig' && !blocks[j].figs.some((f) => f.eq) || blocks[j].type === 'cap' || blocks[j].type === 'src')) j++;
    const b = blocks[j];
    if (j === i + 1 || !b || b.type !== 'p' || !/^[\p{Ll}(\d,;]/u.test(b.lines[0].text)) continue;
    a.lines.push(...b.lines);
    blocks.splice(j, 1);
    blocks.splice(i + 1, 0, ...blocks.splice(i + 1, j - i - 1)); // keep figure/caption order, now after the paragraph
    i--;
  }
  if (tailFigs.length) blocks.push({ type: 'fig', figs: tailFigs });

  // ---------- 6. blocks -> HTML ----------
  const linkify = (h) => h
    .replace(/(https?:\/\/[^\s<>"]+[^\s<>".,;:)\]'])/g, '<a href="$1">$1</a>')
    .replace(/(^|[^/\w.])(?:doi:\s*)?(10\.\d{4,9}\/[^\s<>"]+[^\s<>".,;:)\]'])/gi, (m, pre, doi) => `${pre}<a href="https://doi.org/${doi}">${doi}</a>`);
  const joinLines = (ls) => {
    let out = '';
    let lastText = '';
    for (const l of ls) {
      const h = l.html;
      if (!out) out = h;
      else if (/\p{L}-$/u.test(lastText) && /^\p{Ll}+-\p{L}/u.test(l.text)) out += h; // "English-" + "to-German": a compound, keep the hyphen
      else if (/\p{Ll}-$/u.test(lastText) && /^\p{Ll}/u.test(l.text)) out = out.replace(/-$/, '') + h;
      else out += ' ' + h;
      lastText = l.text;
    }
    return out;
  };
  const categories = [];
  let html = '';
  let refsOpen = false;
  let listOpen = false;
  const closeRefs = () => {
    if (refsOpen) { html += '</ol>'; refsOpen = false; }
    if (listOpen) { html += '</ul>'; listOpen = false; }
  };
  const addressy = (b) => {
    if (b.lines.some((l) => l.page > 2)) return false;
    const text = b.lines.map((l) => l.text).join(' ');
    const avg = text.length / b.lines.length;
    return (/[\w.+-]+@[\w-]+\.[\w.]+/.test(text) && avg < 70) || (avg < 45 && b.lines.length >= 2 && AFFIL.test(text));
  };
  let pendingFigs = [];
  const TABLE_CAP = /^\s*(<[^>]+>\s*)*(S\d+\s+)?(table|tab\.|exhibit)\b/i;
  // ALL-CAPS captions in sentence case, tags left alone
  const capCase = (h) => (!h || /\p{Ll}/u.test(h.replace(/^\s*<b>.*?<\/b>/, '').replace(/<[^>]+>/g, '')) ? h : h.replace(/>([^<]+)</g, (m, t) => '>' + unshout(t, cases) + '<').replace(/^([^<]+)/, (m, t) => unshout(t, cases)).replace(/>([^<]+)$/, (m, t) => '>' + unshout(t, cases)));
  const figHtml = (f, cap0) => { const cap = capCase(cap0); return (f.tableHtml && (f.table || TABLE_CAP.test(cap || '')) ? `<table>${cap || f.tableNote ? `<caption>${cap}${f.tableNote ? `${cap ? '<br>' : ''}<small>${f.tableNote}</small>` : ''}</caption>` : ''}${joinSplitWords(f.tableHtml, vocab, splitAfter)}</table>` : `<figure><img src="${f.src}" alt=""${(f.x1 - f.x0) > f.pw * 0.5 ? ' data-wk-wide="1"' : ''}>${cap ? `<figcaption>${cap}</figcaption>` : ''}</figure>`); };
  const eqNo = (f) => (f.eqno ? `<span data-wk-eqno="">${esc(f.eqno)}</span>` : '');
  const eqHtml = (f) => (f.mathml ? `<p data-wk-eq="">${f.mathml}${eqNo(f)}</p>` : `<p data-wk-eq=""><img src="${f.src}" alt="" data-wk-math="${f.cssW}">${eqNo(f)}</p>`);
  const flushFigs = () => { for (const f of pendingFigs) if (f.src || f.mathml) html += f.eq ? eqHtml(f) : figHtml(f, ''); pendingFigs = []; };
  // The same unnumbered heading text three or more times is a figure label or running header, not a section.
  const headText = (b) => squash(b.lines.map((l) => l.text).join(' ')).toLowerCase();
  const headCount = new Map();
  for (const b of blocks) if (b.type === 'h') headCount.set(headText(b), (headCount.get(headText(b)) || 0) + 1);
  for (const b of blocks) if (b.type === 'h' && headCount.get(headText(b)) >= 3 && !/^\d/.test(headText(b))) b.type = 'p';
  for (const b of blocks) {
    if (b.type === 'fig') { flushFigs(); closeRefs(); pendingFigs = b.figs.slice(); continue; }
    if (b.type === 'src') {
      flushFigs();
      closeRefs();
      const note = linkify(joinLines(b.lines)).replace(/^(\s*)(sources?|notes?|data)\s*:/i, (m, sp, w) => `${sp}<i>${w}:</i>`);
      if (html.endsWith('</figcaption></figure>')) html = html.slice(0, -'</figcaption></figure>'.length) + `<br><small>${note}</small></figcaption></figure>`;
      else if (html.endsWith('</figure>')) html = html.slice(0, -'</figure>'.length) + `<figcaption><small>${note}</small></figcaption></figure>`;
      else html += `<p><small>${note}</small></p>`;
      continue;
    }
    if (b.type !== 'cap') flushFigs();
    if (b.type === 'keywords') {
      categories.push(...b.text.split(/[,;·•]|\s{2,}/).map(squash).filter((k) => k && k.length < 40));
      continue;
    }
    if (!b.lines.length) continue;
    if (b.type === 'sidebar') {
      flushFigs();
      closeRefs();
      const sbBody = median(b.lines.map((l) => l.size)) || body;
      const parts = [];
      let pLines = [], liLines = null, bulletX = 0, titleLines = [];
      const flushSb = () => {
        if (pLines.length) { parts.push(`<p>${linkify(joinLines(pLines))}</p>`); pLines = []; }
      };
      const flushLi = () => {
        if (liLines) { parts.push(`<li>${linkify(joinLines(liLines))}</li>`); liLines = null; }
      };
      let ulOpen = false;
      const closeUl = () => { flushLi(); if (ulOpen) { parts.push('</ul>'); ulOpen = false; } };
      for (let i = 0; i < b.lines.length; i++) {
        const sl = b.lines[i], st = sl.text, sh = lineHtml(sl);
        const isTitle = !parts.length && !pLines.length && !ulOpen && (sl.size >= sbBody * 1.15 || sl.bold) && st.length < 80;
        if (isTitle) { titleLines.push({ ...sl, html: sh }); continue; }
        if (titleLines.length) { parts.push(`<p><strong>${linkify(joinLines(titleLines))}</strong></p>`); titleLines = []; }
        if (BULLET.test(st)) {
          flushSb();
          flushLi();
          if (!ulOpen) { parts.push('<ul>'); ulOpen = true; }
          bulletX = sl.x0;
          liLines = [{ ...sl, text: st.replace(BULLET, ''), html: sh.replace(BULLET, '') }];
          continue;
        }
        if (ulOpen) {
          const prv = b.lines[i - 1];
          if (prv && sl.x0 > bulletX + sl.size * 0.3 && prv.y - sl.y < sl.size * 1.8) {
            liLines.push({ ...sl, html: sh });
            continue;
          }
          closeUl();
        }
        const prv = pLines[pLines.length - 1];
        if (prv && prv.y - sl.y > sl.size * 1.7) flushSb();
        pLines.push({ ...sl, html: sh });
      }
      if (titleLines.length) parts.push(`<p><strong>${linkify(joinLines(titleLines))}</strong></p>`);
      flushSb();
      closeUl();
      if (parts.length) html += `<blockquote>${parts.join('')}</blockquote>`;
      continue;
    }
    if (b.type === 'h') {
      closeRefs();
      const text = squash(b.lines.map((l) => l.text).join(' '));
      if (ABSTRACT.test(text) && text.length < 20) continue; // the lead needs no heading
      html += `<h${b.level}>${esc(unshout(text, cases))}</h${b.level}>`;
      continue;
    }
    if (b.type === 'li') {
      if (refsOpen) { html += '</ol>'; refsOpen = false; }
      if (!listOpen) { html += '<ul>'; listOpen = true; }
      html += `<li>${linkify(joinLines(b.lines))}</li>`;
      continue;
    }
    if (b.type === 'ref') {
      if (listOpen) { html += '</ul>'; listOpen = false; }
      if (!refsOpen) { html += '<ol>'; refsOpen = true; }
      let body2 = joinLines(b.lines);
      const m = body2.match(/^\[(\d+)\]\s*/) || body2.match(/^(\d{1,3})\.\s+/);
      if (m) body2 = body2.slice(m[0].length);
      html += `<li${m ? ` value="${m[1]}"` : ''}>${linkify(body2)}</li>`;
      continue;
    }
    closeRefs();
    if (b.type === 'p' && !b.lead && addressy(b)) continue;
    const inner = linkify(joinLines(b.lines));
    if (b.type === 'cap') {
      const cap = CAPTION.label(inner);
      pendingFigs = pendingFigs.filter((f) => f.src || f.mathml);
      for (const e of pendingFigs.filter((f) => f.eq)) html += eqHtml(e);
      pendingFigs = pendingFigs.filter((f) => !f.eq);
      if (pendingFigs.length) {
        const last = pendingFigs.pop();
        flushFigs();
        html += figHtml(last, cap);
      } else html += `<p>${capCase(cap)}</p>`;
    } else {
      const plain = squash(inner.replace(/<[^>]+>/g, ''));
      // lone chart labels, equation numbers, "(PDF)" stubs
      if (plain.length < 15 || (b.lines.length === 1 && plain.length < 32 && !/[.!?:]$/.test(plain))) continue;
      // a short paragraph set wholly in bold (a lead sentence over the text it introduces) stays bold
      const allBold = b.lines.every((l) => l.bold) && plain.length < 320 && !/<b>/.test(inner);
      html += allBold ? `<p><b>${inner}</b></p>` : `<p>${inner}</p>`;
    }
  }
  flushFigs();
  closeRefs();
  if (notes.length) {
    const items = notes.map((n) => {
      let h = joinLines(n.lines).replace(/^<sup>([^<]+)<\/sup>\s*/, '$1 ');
      const m = h.match(/^(\d{1,3})\s+(?=\S)/);
      if (m) h = h.slice(m[0].length);
      return `<li${m ? ` value="${m[1]}"` : ''}>${linkify(h)}</li>`;
    }).join('');
    const notesHtml = `<h2>Notes</h2><ol>${items}</ol>`;
    const at = html.search(/<h2>(\d+(\.\d+)*\.?\s+)?(references|bibliography|works cited|literature cited)/i);
    html = at === -1 ? html + notesHtml : html.slice(0, at) + notesHtml + html.slice(at);
  }

  // ---------- 7. metadata ----------
  const rows = [['Pages', String(numPages)]];
  let siteName = 'PDF document';
  let published = '';
  const arx = firstPageRaw.match(/arXiv:\s*(\d{4}\.\d{4,5})(v\d+)?/i);
  if (arx) {
    siteName = 'arXiv';
    rows.push(['arXiv', { text: arx[1] + (arx[2] || ''), href: `https://arxiv.org/abs/${arx[1]}${arx[2] || ''}` }]);
    const d = firstPageRaw.match(/arXiv:\S+\s+\[[^\]]+\]\s+(\d{1,2}\s+[A-Z][a-z]{2}\s+\d{4})/);
    if (d) published = d[1];
  }
  const doi = firstPageRaw.match(/\b(10\.\d{4,9}\/[^\s"<>,;]+[^\s"<>,;.)\]])/);
  if (doi) rows.push(['DOI', { text: doi[1], href: 'https://doi.org/' + doi[1] }]);
  if (!published && info.CreationDate) {
    const m = String(info.CreationDate).match(/D:(\d{4})(\d{2})?(\d{2})?/);
    if (m) published = `${m[1]}-${m[2] || '01'}-${m[3] || '01'}`;
  }
  const subj = squash(info.Subject);
  if (subj && subj.length < 120) rows.push(['Subject', subj]);
  if (!categories.length && info.Keywords) categories.push(...String(info.Keywords).split(/[,;]/).map(squash).filter((k) => k && k.length < 40));
  if (usedOcr) rows.push(['Text source', 'OCR (local)']);
  if (fileName) rows.push(['File', fileName]);

  return {
    kind: 'pdf',
    html,
    title,
    siteName,
    byline,
    published,
    lang: '',
    liveH1s: [],
    section: '',
    categories,
    leadImage: null,
    rows,
    links: [...links.keys()].filter((u) => !/doi\.org|arxiv\.org\/abs/i.test(u)).slice(0, 25).map((u) => ({ href: u, text: u })),
    sourceLabel: fileName || title,
    sourceHref,
    host: '',
  };
}
