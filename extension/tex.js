// Minimal TeX -> MathML Core converter for the formulas sites ship as raw TeX
// (Springer, Nature, arXiv HTML, MathJax/KaTeX sources that never rendered).
// Covers the common subset: scripts, fractions, roots, accents, fonts, greek,
// operators, \left/\right, spacing, matrices/cases/aligned. Returns null when it
// meets something it can't read, so the caller can keep the source text.
(() => {
  if (globalThis.WikifyTeX) return;

  const GREEK = { alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ϵ', varepsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'ϑ',
    iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', varpi: 'ϖ', rho: 'ρ', varrho: 'ϱ', sigma: 'σ', varsigma: 'ς',
    tau: 'τ', upsilon: 'υ', phi: 'ϕ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
    varkappa: 'ϰ', digamma: 'ϝ', varGamma: '𝛤', Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Upsilon: 'Υ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω' };
  const OPS = { sum: '∑', prod: '∏', coprod: '∐', int: '∫', iint: '∬', oint: '∮', bigcup: '⋃', bigcap: '⋂', bigoplus: '⨁', bigotimes: '⨂' };
  const SYM = { infty: '∞', cdot: '⋅', cdots: '⋯', ldots: '…', dots: '…', vdots: '⋮', ddots: '⋱', times: '×', div: '÷', pm: '±', mp: '∓',
    leq: '≤', le: '≤', geq: '≥', ge: '≥', neq: '≠', ne: '≠', approx: '≈', sim: '∼', simeq: '≃', equiv: '≡', cong: '≅', propto: '∝', ll: '≪', gg: '≫',
    in: '∈', notin: '∉', ni: '∋', subset: '⊂', subseteq: '⊆', supset: '⊃', supseteq: '⊇', cup: '∪', cap: '∩', setminus: '∖', emptyset: '∅', varnothing: '∅',
    to: '→', rightarrow: '→', leftarrow: '←', gets: '←', leftrightarrow: '↔', Rightarrow: '⇒', Leftarrow: '⇐', Leftrightarrow: '⇔', iff: '⟺', implies: '⟹',
    mapsto: '↦', longrightarrow: '⟶', uparrow: '↑', downarrow: '↓',
    forall: '∀', exists: '∃', neg: '¬', lnot: '¬', land: '∧', wedge: '∧', lor: '∨', vee: '∨', oplus: '⊕', otimes: '⊗', odot: '⊙', circ: '∘', bullet: '∙', star: '⋆', ast: '∗',
    partial: '∂', nabla: '∇', prime: '′', angle: '∠', perp: '⊥', parallel: '∥', mid: '∣', vert: '|', Vert: '‖', top: '⊤', bot: '⊥', hbar: 'ℏ', ell: 'ℓ', Re: 'ℜ', Im: 'ℑ', aleph: 'ℵ',
    langle: '⟨', rangle: '⟩', lceil: '⌈', rceil: '⌉', lfloor: '⌊', rfloor: '⌋', lbrace: '{', rbrace: '}', backslash: '∖', colon: ':', triangle: '△', square: '□',
    '{': '{', '}': '}', '|': '‖', '#': '#', '%': '%', '&': '&', _: '_', $: '$',
    lbrack: '[', rbrack: ']', lvert: '|', rvert: '|', lVert: '‖', rVert: '‖', lt: '<', gt: '>', leqslant: '⩽', geqslant: '⩾', leqq: '≦', geqq: '≧',
    prec: '≺', succ: '≻', preceq: '⪯', succeq: '⪰', asymp: '≍', models: '⊨', vdash: '⊢', dashv: '⊣', hookrightarrow: '↪', twoheadrightarrow: '↠',
    nearrow: '↗', searrow: '↘', nwarrow: '↖', swarrow: '↙', Longrightarrow: '⟹', Longleftarrow: '⟸', longleftarrow: '⟵', longmapsto: '⟼', Longleftrightarrow: '⟺',
    rightleftharpoons: '⇌', leftrightarrows: '⇆', updownarrow: '↕', Uparrow: '⇑', Downarrow: '⇓', rightharpoonup: '⇀', leadsto: '↝',
    subsetneq: '⊊', supsetneq: '⊋', nsubseteq: '⊈', sqsubseteq: '⊑', sqsupseteq: '⊒', sqcup: '⊔', sqcap: '⊓', uplus: '⊎', amalg: '⨿', wr: '≀', diamond: '⋄',
    triangleleft: '◁', triangleright: '▷', lhd: '⊲', rhd: '⊳', unlhd: '⊴', unrhd: '⊵', bigtriangleup: '△', bigtriangledown: '▽', ominus: '⊖', oslash: '⊘', boxplus: '⊞', boxtimes: '⊠',
    sharp: '♯', flat: '♭', natural: '♮', checkmark: '✓', surd: '√', Box: '□', blacksquare: '■', lozenge: '◊', complement: '∁', imath: 'ı', jmath: 'ȷ', wp: '℘', mho: '℧',
    beth: 'ℶ', gimel: 'ℷ', daleth: 'ℸ', eth: 'ð', therefore: '∴', because: '∵', doteq: '≐', triangleq: '≜', coloneqq: '≔', eqqcolon: '≕', approxeq: '≊', lesssim: '≲', gtrsim: '≳',
    nless: '≮', ngtr: '≯', nleq: '≰', ngeq: '≱', nsim: '≁', ncong: '≇', nmid: '∤', nparallel: '∦', notin: '∉', ni: '∋', owns: '∋', dagger: '†', ddagger: '‡', S: '§', P: '¶',
    dag: '†', ddag: '‡', copyright: '©', pounds: '£', degree: '°', bigstar: '★', varnothing: '∅', infin: '∞', iiint: '∭', smallsetminus: '∖', divideontimes: '⋇',
    ltimes: '⋉', rtimes: '⋊', bowtie: '⋈', Join: '⨝', cdotp: '⋅', ldotp: '.', centerdot: '⋅', intercal: '⊺', barwedge: '⊼', veebar: '⊻', curlyvee: '⋎', curlywedge: '⋏',
    land: '∧', lor: '∨', bigvee: '⋁', bigwedge: '⋀', bigsqcup: '⨆', biguplus: '⨄', bigodot: '⨀', hslash: 'ℏ', partialup: '∂', varDelta: '𝛥', thicksim: '∼', thickapprox: '≈',
    upharpoonright: '↾', restriction: '↾', mapsfrom: '↤', circlearrowleft: '↺', circlearrowright: '↻', curvearrowright: '↷', perp: '⊥', between: '≬', pitchfork: '⋔',
    backsim: '∽', eqsim: '≂', propto: '∝', varpropto: '∝', blacktriangle: '▴', blacktriangledown: '▾', vartriangle: '△', nexists: '∄', Finv: 'Ⅎ', Game: '⅁', ell: 'ℓ' };
  const FUNCS = /^(arcsec|arccsc|arccot|sech|csch|erf|erfc|cos|tan|cot|sec|csc|arcsin|arccos|arctan|sinh|cosh|tanh|coth|log|ln|lg|exp|det|dim|ker|deg|gcd|hom|arg|Pr|min|max|sup|inf|lim|liminf|limsup|argmax|argmin|softmax|tr|diag|rank|sgn|var|cov|Var|Cov|mod)$/;
  const LIMITS = /^(min|max|sup|inf|lim|liminf|limsup|argmax|argmin|Pr|det|gcd)$/;
  const ACCENT = { hat: '^', widehat: '^', bar: '¯', overline: '¯', tilde: '~', widetilde: '~', vec: '→', dot: '˙', ddot: '¨', check: 'ˇ', breve: '˘', acute: '´', grave: '`', overrightarrow: '→' };
  const SPACE = { ',': '0.167em', ':': '0.222em', '>': '0.222em', ';': '0.278em', ' ': '0.25em', quad: '1em', qquad: '2em', enspace: '0.5em', thinspace: '0.167em', '!': '0' };

  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const offset = (ch, upper, lower, digit, holes) => {
    if (holes && holes[ch]) return holes[ch];
    const c = ch.codePointAt(0);
    if (c >= 65 && c <= 90 && upper) return String.fromCodePoint(upper + c - 65);
    if (c >= 97 && c <= 122 && lower) return String.fromCodePoint(lower + c - 97);
    if (c >= 48 && c <= 57 && digit) return String.fromCodePoint(digit + c - 48);
    return ch;
  };
  const FONTS = {
    bf: (ch) => offset(ch, 0x1D400, 0x1D41A, 0x1D7CE),
    bb: (ch) => offset(ch, 0x1D538, 0x1D552, 0x1D7D8, { C: 'ℂ', H: 'ℍ', N: 'ℕ', P: 'ℙ', Q: 'ℚ', R: 'ℝ', Z: 'ℤ' }),
    cal: (ch) => offset(ch, 0x1D49C, 0x1D4B6, 0, { B: 'ℬ', E: 'ℰ', F: 'ℱ', H: 'ℋ', I: 'ℐ', L: 'ℒ', M: 'ℳ', R: 'ℛ', e: 'ℯ', g: 'ℊ', o: 'ℴ' }),
    frak: (ch) => offset(ch, 0x1D504, 0x1D51E, 0, { C: 'ℭ', H: 'ℌ', I: 'ℑ', R: 'ℜ', Z: 'ℨ' }),
    sf: (ch) => offset(ch, 0x1D5A0, 0x1D5BA, 0x1D7E2),
    tt: (ch) => offset(ch, 0x1D670, 0x1D68A, 0x1D7F6),
    bfit: (ch) => offset(ch, 0x1D468, 0x1D482, 0x1D7CE),
  };

  function tokenize(src) {
    const out = [];
    let sp = false; // whitespace before the next token: only \text{..} cares
    for (let i = 0; i < src.length;) {
      const n = out.length;
      const c = src[i];
      if (c === '\\') {
        const m = /^\\([A-Za-z]+)\*?|^\\(.)/.exec(src.slice(i));
        if (!m) { i++; continue; }
        out.push({ t: 'cmd', v: m[1] || m[2] });
        i += m[0].length;
      } else if (/\s/.test(c)) { sp = true; i++; } else if (/\d/.test(c)) {
        const m = /^\d+(\.\d+)?/.exec(src.slice(i));
        out.push({ t: 'num', v: m[0] }); i += m[0].length;
      } else if (c === '%') { while (i < src.length && src[i] !== '\n') i++; } else { out.push({ t: 'ch', v: c }); i++; }
      if (out.length > n) { out[n].sp = sp; sp = false; }
    }
    return out;
  }

  function convert(tex, display, lenient) {
    const toks = tokenize(tex);
    let pos = 0;
    let font = null;
    const peek = () => toks[pos];
    const fail = () => { throw new Error('tex'); };
    const isCmd = (tk, v) => tk && tk.t === 'cmd' && (v === undefined || tk.v === v);
    const isCh = (tk, v) => tk && tk.t === 'ch' && tk.v === v;
    const mi = (s, normal) => {
      if (font) s = [...s].map(FONTS[font] || ((x) => x)).join('');
      return (normal || [...s].length > 1) && !font ? `<mi mathvariant="normal">${esc(s)}</mi>` : `<mi>${esc(s)}</mi>`;
    };
    const mo = (s, attrs = '') => `<mo${attrs}>${esc(s)}</mo>`;
    const row = (xs) => (xs.length === 1 ? xs[0] : `<mrow>${xs.join('')}</mrow>`);

    // read a brace group's raw text (for \text, \operatorname, \begin{..})
    function rawGroup(spaces) {
      const tk = toks[pos];
      if (!isCh(tk, '{')) { pos++; return tk ? tk.v : ''; }
      let depth = 0, s = '';
      for (pos++; pos < toks.length; pos++) {
        const k = toks[pos];
        // TeX swallows the space after a command word
        if (spaces && k.sp && !(toks[pos - 1].t === 'cmd' && /^[A-Za-z]/.test(toks[pos - 1].v))) s += ' ';
        if (isCh(k, '{')) depth++;
        if (isCh(k, '}')) { if (!depth) { pos++; return s; } depth--; }
        s += k.t === 'cmd' ? (SYM[k.v] || GREEK[k.v] || (k.v === ' ' || k.v === ',' ? ' ' : '')) : k.v;
      }
      return s;
    }
    function arg() { // one argument: group or single token
      const tk = peek();
      if (!tk) { if (lenient) return '<mrow></mrow>'; fail(); }
      if (isCh(tk, '{')) { pos++; return group(); }
      // an unbraced argument is one digit: \frac12 is a half, x^10 is x¹ then 0
      if (tk.t === 'num' && tk.v.length > 1) toks.splice(pos, 1, { t: 'num', v: tk.v[0] }, { t: 'num', v: tk.v.slice(1) });
      return atom();
    }
    function rawGroupTokens() { // tokens of a brace group, consumed
      if (!isCh(peek(), '{')) return [toks[pos++]].filter(Boolean);
      let depth = 0; const out = [];
      for (pos++; pos < toks.length; pos++) {
        const k = toks[pos];
        if (isCh(k, '{')) depth++;
        if (isCh(k, '}')) { if (!depth) { pos++; return out; } depth--; }
        out.push(k);
      }
      return out;
    }
    function envFrom(inner, name) { // parse a token list as an environment body
      toks.splice(pos, 0, ...inner, { t: 'cmd', v: 'end' }, { t: 'ch', v: '{' }, { t: 'ch', v: 'x' }, { t: 'ch', v: '}' });
      return env(name);
    }
    // a {..} group after its brace; font switches made inside end with it
    function group() { const old = font; const xs = list('}'); pos++; font = old; return row(xs); }
    function withFont(f, fn) { const old = font; font = f; try { return fn(); } finally { font = old; } }
    function delim() {
      const tk = toks[pos++];
      if (!tk) return '';
      if (isCh(tk, '.')) return '';
      return tk.t === 'cmd' ? (SYM[tk.v] || '') : tk.v;
    }

    function atom() {
      const tk = toks[pos++];
      if (!tk) { if (lenient) return ''; fail(); }
      if (tk.t === 'num') return font ? mi(tk.v) : `<mn>${tk.v}</mn>`;
      if (tk.t === 'ch') {
        const c = tk.v;
        if (c === '{') return group();
        if (/\p{L}/u.test(c)) return mi(c);
        if (c === "'") return mo('′');
        if (c === '-') return mo('−');
        if (c === '*') return mo('∗');
        if (c === '~') return '<mspace width="0.25em"/>';
        if (c === '}' || c === '&') { if (lenient) return ''; fail(); }
        return mo(c, /[([]/.test(c) || /[)\]]/.test(c) ? ' stretchy="false"' : '');
      }
      const v = tk.v;
      if (GREEK[v]) return mi(GREEK[v], /^[A-Z]/.test(v));
      if (OPS[v]) return mo(OPS[v], ' largeop="true" movablelimits="true"');
      if (SYM[v]) return mo(SYM[v]);
      if (v in SPACE) return `<mspace width="${SPACE[v]}"/>`;
      if (FUNCS.test(v)) return `<mi mathvariant="normal">${v}</mi>${LIMITS.test(v) ? '' : ''}`;
      if (/^(frac|dfrac|tfrac|cfrac)$/.test(v)) { const a = arg(); const b = arg(); return `<mfrac>${a}${b}</mfrac>`; }
      if (v === 'binom') { const a = arg(); const b = arg(); return `<mrow>${mo('(')}<mfrac linethickness="0">${a}${b}</mfrac>${mo(')')}</mrow>`; }
      if (v === 'sqrt') {
        if (isCh(peek(), '[')) { pos++; const n = list(']'); pos++; const x = arg(); return `<mroot>${x}${row(n)}</mroot>`; }
        return `<msqrt>${arg()}</msqrt>`;
      }
      if (ACCENT[v]) return `<mover accent="true">${arg()}${mo(ACCENT[v], ' stretchy="true"')}</mover>`;
      if (v === 'underline') return `<munder>${arg()}${mo('_', ' stretchy="true"')}</munder>`;
      if (v === 'overbrace' || v === 'underbrace') { const x = arg(); return v === 'overbrace' ? `<mover>${x}${mo('⏞')}</mover>` : `<munder>${x}${mo('⏟')}</munder>`; }
      if (v === 'overset' || v === 'stackrel') { const top = arg(); const base = arg(); return `<mover>${base}${top}</mover>`; }
      if (v === 'underset') { const bot = arg(); const base = arg(); return `<munder>${base}${bot}</munder>`; }
      if (/^(mathbf|bf|textbf|boldsymbol|bm|pmb)$/.test(v)) {
        if (v === 'bf') { font = 'bf'; return ''; } // old-style switch: {\bf x}
        return withFont(v === 'boldsymbol' || v === 'bm' ? 'bfit' : 'bf', arg);
      }
      if (/^(mathbb|Bbb)$/.test(v)) return withFont('bb', arg);
      if (v === 'cal') { font = 'cal'; return ''; }
      if (/^(mathcal|mathscr)$/.test(v)) return withFont('cal', arg);
      if (v === 'mathfrak') return withFont('frak', arg);
      if (v === 'mathsf') return withFont('sf', arg);
      if (v === 'mathtt') return withFont('tt', arg);
      if (/^(mathrm|rm|mathit|it|mathnormal)$/.test(v)) {
        if (v === 'rm' || v === 'it') return '';
        const s = rawGroup();
        return /^[A-Za-z]+$/.test(s) ? `<mi${v === 'mathrm' && s.length === 1 ? ' mathvariant="normal"' : ''}>${esc(s)}</mi>` : `<mtext>${esc(s)}</mtext>`;
      }
      if (/^(text|textrm|textit|mbox|hbox|textnormal|textsf|texttt)$/.test(v)) return `<mtext>${esc(rawGroup(true).replace(/\s+/g, ' '))}</mtext>`;
      if (v === 'operatorname' || v === 'mathop') return `<mi mathvariant="normal">${esc(rawGroup())}</mi>`;
      if (/^(hspace|vspace|label|tag|phantom|hphantom|vphantom)$/.test(v)) { rawGroup(); return ''; }
      if (/^(displaystyle|textstyle|scriptstyle|limits|nolimits|nonumber|notag|mathstrut|strut|middle|hfill|hfil|hss|allowbreak|nobreak|relax)$/.test(v)) return '';
      if (/^(big|Big|bigg|Bigg)[lrm]?$/.test(v)) { const d = delim(); return d ? mo(d, ' stretchy="false"') : ''; }
      if (v === 'left') {
        const open = delim();
        const old = font;
        const xs = list('right');
        font = old;
        pos++; // \right
        const close = delim();
        return `<mrow>${open ? mo(open, ' fence="true"') : ''}${xs.join('')}${close ? mo(close, ' fence="true"') : ''}</mrow>`;
      }
      if (v === 'begin') return env(rawGroup());
      if (v === '\\') return '';
      if (v === 'not') { const nx = atom(); return nx.replace(/>([^<]+)</, (m, c) => `>${c}\u0338<`); }
      if (/^(boxed|fbox|framebox)$/.test(v)) return `<menclose notation="box">${arg()}</menclose>`;
      if (/^(cancel|bcancel|xcancel|sout)$/.test(v)) return `<menclose notation="${v === 'bcancel' ? 'downdiagonalstrike' : v === 'xcancel' ? 'updiagonalstrike downdiagonalstrike' : v === 'sout' ? 'horizontalstrike' : 'updiagonalstrike'}">${arg()}</menclose>`;
      if (/^(color|textcolor|colorbox)$/.test(v)) { rawGroup(); return v === 'color' ? '' : arg(); }
      if (v === 'pmod') return `<mrow><mspace width="0.5em"/>${mo('(')}<mi mathvariant="normal">mod</mi><mspace width="0.25em"/>${arg()}${mo(')')}</mrow>`;
      if (v === 'bmod' || v === 'mod') return `<mo lspace="0.25em" rspace="0.25em">mod</mo>`;
      if (/^(xrightarrow|xleftarrow|xRightarrow|xLeftarrow|xmapsto)$/.test(v)) {
        if (isCh(peek(), '[')) { pos++; list(']'); pos++; }
        const sym = { xrightarrow: '→', xleftarrow: '←', xRightarrow: '⇒', xLeftarrow: '⇐', xmapsto: '↦' }[v];
        return `<mover>${mo(sym, ' stretchy="true"')}${arg()}</mover>`;
      }
      if (/^(overleftarrow|overleftrightarrow|mathring|widecheck|utilde|underrightarrow|underleftarrow)$/.test(v)) {
        const a = { overleftarrow: '←', overleftrightarrow: '↔', mathring: '˚', widecheck: 'ˇ', utilde: '~', underrightarrow: '→', underleftarrow: '←' }[v];
        return /^under|utilde/.test(v) ? `<munder accentunder="true">${arg()}${mo(a, ' stretchy="true"')}</munder>` : `<mover accent="true">${arg()}${mo(a, ' stretchy="true"')}</mover>`;
      }
      if (v === 'substack' || v === 'atop') { if (v === 'substack') { const inner = rawGroupTokens(); return envFrom(inner, 'substack'); } return ''; }
      if (/^(smash|llap|rlap|clap|mathllap|mathrlap|mathclap|ensuremath|mathord|mathbin|mathrel|mathpunct|mathinner|mathopen|mathclose|hbox|vbox|text)$/.test(v)) return arg();
      if (/^(genfrac)$/.test(v)) { rawGroup(); rawGroup(); rawGroup(); rawGroup(); const a = arg(); const b = arg(); return `<mfrac>${a}${b}</mfrac>`; }
      if (/^(quad|qquad|enspace|enskip|thinspace|negthinspace|medspace|thickspace|hfill)$/.test(v)) return '<mspace width="1em"/>';
      if (lenient) return /^[A-Za-z]+$/.test(v) ? `<mi mathvariant="normal">${esc(v)}</mi>` : mo(v);
      fail();
    }

    function env(name) {
      const rows = [[[]]];
      const old = font; // each cell is its own group
      for (;;) {
        const tk = peek();
        if (!tk) { if (lenient) break; fail(); }
        if (isCmd(tk, 'end')) { pos++; rawGroup(); break; }
        if (/^(alignedat|alignat\*?|array|subarray|tabular|darray)$/.test(name) && rows.length === 1 && rows[0].length === 1 && !rows[0][0].length && isCh(tk, '{')) { rawGroup(); continue; }
        if (isCh(tk, '&')) { pos++; font = old; rows[rows.length - 1].push([]); continue; }
        if (isCmd(tk, '\\') || isCmd(tk, 'cr')) { pos++; font = old; if (isCh(peek(), '[')) { while (peek() && !isCh(peek(), ']')) pos++; pos++; } rows.push([[]]); continue; }
        if (isCmd(tk, 'hline')) { pos++; continue; }
        const cell = rows[rows.length - 1];
        cell[cell.length - 1].push(...script());
      }
      font = old;
      while (rows.length && rows[rows.length - 1].every((c) => !c.length)) rows.pop();
      const align = /align|aligned|split|eqnarray/.test(name);
      const table = `<mtable${align ? ' columnalign="right left"' : name === 'cases' ? ' columnalign="left left"' : ''}>` +
        rows.map((r) => `<mtr>${r.map((c) => `<mtd>${row(c.length ? c : [''])}</mtd>`).join('')}</mtr>`).join('') + '</mtable>';
      const fence = { pmatrix: ['(', ')'], bmatrix: ['[', ']'], Bmatrix: ['{', '}'], vmatrix: ['|', '|'], Vmatrix: ['‖', '‖'], cases: ['{', ''] }[name];
      return fence ? `<mrow>${mo(fence[0], ' fence="true"')}${table}${fence[1] ? mo(fence[1], ' fence="true"') : ''}</mrow>` : table;
    }

    // atom followed by optional ^ and _ (and primes)
    function script() {
      const startTok = peek();
      let base = atom();
      if (base === '') return [];
      let limits = display && startTok && startTok.t === 'cmd' && (OPS[startTok.v] || LIMITS.test(startTok.v));
      if (isCmd(peek(), 'limits')) { pos++; limits = true; }
      if (isCmd(peek(), 'nolimits')) { pos++; limits = false; }
      let sub = null, sup = null, prime = false;
      for (;;) {
        const tk = peek();
        if (isCh(tk, '_') && sub === null) { pos++; sub = arg(); continue; }
        if (isCh(tk, '^') && (sup === null || prime)) { pos++; sup = sup ? `<mrow>${sup}${arg()}</mrow>` : arg(); prime = false; continue; }
        if (isCh(tk, "'") && sup === null) { let p = ''; while (isCh(peek(), "'")) { pos++; p += '′'; } sup = mo(p); prime = true; continue; }
        break;
      }
      if (sub && sup) base = limits ? `<munderover>${base}${sub}${sup}</munderover>` : `<msubsup>${base}${sub}${sup}</msubsup>`;
      else if (sub) base = limits ? `<munder>${base}${sub}</munder>` : `<msub>${base}${sub}</msub>`;
      else if (sup) base = limits ? `<mover>${base}${sup}</mover>` : `<msup>${base}${sup}</msup>`;
      return [base];
    }

    function list(end) {
      const xs = [];
      for (;;) {
        const tk = peek();
        if (!tk) { if (end && !lenient) fail(); return xs; }
        if (isCmd(tk, 'over') || isCmd(tk, 'choose') || isCmd(tk, 'atop') || isCmd(tk, 'above')) {
          pos++;
          if (tk.v === 'above') rawGroup();
          const den = list(end);
          const fr = `<mfrac${tk.v === 'over' || tk.v === 'above' ? '' : ' linethickness="0"'}>${row(xs.length ? xs : ['<mrow></mrow>'])}${row(den.length ? den : ['<mrow></mrow>'])}</mfrac>`;
          return [tk.v === 'choose' ? `<mrow>${mo('(')}${fr}${mo(')')}</mrow>` : fr];
        }
        if (lenient && !end && isCh(tk, '}')) { pos++; continue; }
        if (lenient && !end && isCh(tk, '&')) { pos++; xs.push('<mspace width="1em"/>'); continue; }
        if (end === '}' && isCh(tk, '}')) return xs;
        if (end === ']' && isCh(tk, ']')) return xs;
        if (end === 'right' && isCmd(tk, 'right')) return xs;
        if (isCmd(tk, 'end') || isCh(tk, '&')) {
          if (lenient && !end) { pos++; if (isCmd(tk, 'end')) rawGroup(); continue; } // stray \end at top level
          if (end && !lenient) fail();
          return xs;
        }
        if (isCh(tk, '^') || isCh(tk, '_')) { xs.push(...(() => { const save = pos; pos++; const a = arg(); return [isCh(toks[save], '^') ? `<msup><mrow></mrow>${a}</msup>` : `<msub><mrow></mrow>${a}</msub>`]; })()); continue; }
        if (isCmd(tk, '\\')) { pos++; continue; } // line break outside an environment
        xs.push(...script());
      }
    }

    try {
      const body = list(null);
      if (pos < toks.length) return lenient ? null : convert(tex, display, true);
      return `<math xmlns="http://www.w3.org/1998/Math/MathML"${display ? ' display="block"' : ''}><mrow>${body.join('')}</mrow></math>`;
    } catch (_) { return lenient ? null : convert(tex, display, true); }
  }

  // "$$..$$", "\[..\]", "\(..\)", "$..$" -> { tex, display } or null
  function unwrap(text) {
    const t = String(text || '').trim();
    let m;
    if ((m = /^\$\$([\s\S]+)\$\$$/.exec(t)) || (m = /^\\\[([\s\S]+)\\\]$/.exec(t))) return { tex: m[1], display: true };
    if ((m = /^\\\(([\s\S]+)\\\)$/.exec(t)) || (m = /^\$([^$]+)\$$/.exec(t))) return { tex: m[1], display: false };
    return null;
  }

  // \tag{3} -> "3" (the converter itself drops the command)
  const tag = (tex) => { const m = /\\tag\*?\s*\{([^{}]*)\}/.exec(String(tex || '')); return m ? m[1].trim() : null; };

  globalThis.WikifyTeX = { convert: (t, d) => convert(t, d, false), unwrap, tag };
})();
