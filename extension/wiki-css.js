// Stylesheet for the Wikipedia-style view. Kept as a JS string so the content
// script can drop it straight into a shadow root (no web_accessible_resources).
self.__WIKIFY_CSS = String.raw`
*, *::before, *::after { box-sizing: border-box; }

.root {
  /* Vector 2022: body text in the browser's sans-serif (Helvetica on macOS, Arial on Windows),
     headings in Linux Libertine with Georgia as the usual fallback */
  --serif: 'Linux Libertine', 'Georgia', 'Times', 'Source Serif Pro', serif;
  --sans: sans-serif;
  --mono: monospace, monospace;
  --bg: #ffffff;
  --text: #202122;
  --muted: #54595d;
  --subtle: #72777d;
  --link: #3366cc;
  --link-visited: #6a60b0;
  --border: #a2a9b1;
  --border-soft: #c8ccd1;
  --border-faint: #eaecf0;
  --box-bg: #f8f9fa;
  --box-head: #eaecf0;
  --th: #eaecf0;
  --flash: #eaf3ff;
  --hl: #fc3;
  --hl-cur: #ff9900;

  position: fixed;
  inset: 0;
  overflow-x: hidden;
  overflow-y: auto;
  background: var(--bg);
  color: var(--text);
  font: 14px/1.6 var(--sans);
  scroll-behavior: smooth;
  outline: none;
}
.root[data-size="standard"] .page { font-size: 16px; }
.root[data-size="large"] .page { font-size: 20px; }
.root.dark {
  --bg: #101418;
  --text: #eaecf0;
  --muted: #a2a9b1;
  --subtle: #a2a9b1;
  --link: #88a3e8;
  --link-visited: #a799cd;
  --border: #72777d;
  --border-soft: #54595d;
  --border-faint: #27292d;
  --box-bg: #202122;
  --box-head: #27292d;
  --th: #27292d;
  --flash: #1c3556;
  --hl: #7a5d00;
  --hl-cur: #a66200;
  color-scheme: dark;
}
::highlight(wk-find) { background: var(--hl); color: inherit; }
::highlight(wk-find-current) { background: var(--hl-cur); color: #000; }

a { color: var(--link); text-decoration: none; background: none; }
a:visited { color: var(--link-visited); }
a:hover { text-decoration: underline; }
a.external::after {
  content: '';
  display: inline-block;
  width: .8em; height: .8em;
  margin: 0 0 0 .25em;
  background: currentColor;
  -webkit-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath fill='none' stroke='%23000' stroke-width='1.3' d='M6 1h5v5M11 1L5 7M9 7v4H1V3h4'/%3E%3C/svg%3E") center / contain no-repeat;
          mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath fill='none' stroke='%23000' stroke-width='1.3' d='M6 1h5v5M11 1L5 7M9 7v4H1V3h4'/%3E%3C/svg%3E") center / contain no-repeat;
}
button { font-family: inherit; }
svg { width: 20px; height: 20px; fill: currentColor; display: block; }

/* ---------- header ---------- */
.bar {
  height: 56px;
  display: flex; align-items: center; gap: 12px;
  max-width: 1596px; margin: 0 auto;
  padding: 8px 24px;
}
.root[data-width="wide"] .bar, .root[data-width="wide"] .layout { max-width: none; }
.bar-start { display: flex; align-items: center; gap: 12px; flex: none; }
.brand { display: flex; flex-direction: column; justify-content: center; color: var(--text); line-height: 1; min-width: 0; }
.brand:visited { color: var(--text); }
.brand:hover { text-decoration: none; }
.wordmark { font: 400 20px/1 var(--serif); font-variant: small-caps; letter-spacing: .06em; }
.tagmark { font: 400 11.5px/1.2 var(--serif); margin-top: 3px; white-space: nowrap; }
.icon-btn {
  display: inline-flex; align-items: center; justify-content: center;
  width: 32px; height: 32px; padding: 0;
  color: var(--text); background: none; border: 1px solid transparent; border-radius: 2px; cursor: pointer;
}
.icon-btn:hover { background: rgba(0, 24, 73, .03); border-color: transparent; }
.root.dark .icon-btn:hover { background: rgba(255, 255, 255, .06); }
.icon-btn:active { background: rgba(0, 24, 73, .08); }
.search { display: flex; flex: 1; max-width: 500px; margin-left: 16px; }
.search-field { position: relative; flex: 1; display: flex; align-items: center; }
.search-icon { position: absolute; left: 7px; color: var(--muted); pointer-events: none; }
.search-icon svg { width: 18px; height: 18px; }
.search input {
  width: 100%; height: 32px; margin: 0; padding: 5px 72px 5px 32px;
  font: 14px var(--sans); color: var(--text); background: var(--bg);
  border: 1px solid var(--border); border-right: 0; border-radius: 2px 0 0 2px;
  outline: none; -webkit-appearance: none; appearance: none;
}
.search input::-webkit-search-cancel-button { display: none; }
.search input:focus { border-color: var(--link); box-shadow: inset 0 0 0 1px var(--link); }
.search-count { position: absolute; right: 8px; font-size: 12px; color: var(--muted); pointer-events: none; }
.cdx-btn {
  height: 32px; padding: 0 12px; flex: none;
  font: 700 14px/1 var(--sans); color: var(--text);
  background: var(--box-bg); border: 1px solid var(--border); border-radius: 0 2px 2px 0; cursor: pointer;
}
.cdx-btn:hover { background: var(--bg); }
.bar-end { display: flex; align-items: center; gap: 6px; margin-left: auto; flex: none; }
.quiet-btn { font: 14px var(--sans); color: var(--link); background: none; border: 0; padding: 6px 8px; border-radius: 2px; cursor: pointer; }
.quiet-btn:hover { text-decoration: underline; }

/* ---------- layout: contents | article | appearance ---------- */
.layout {
  max-width: 1596px;
  margin: 0 auto;
  padding: 0 24px 40px;
  display: grid;
  grid-template-columns: 15.5em minmax(0, 1fr) 11.5em;
  grid-template-areas: "toc main tools";
  gap: 0 28px;
  align-items: start;
}
.toc { grid-area: toc; }
.col { grid-area: main; min-width: 0; }
.appearance { grid-area: tools; }
.layout.no-toc, .layout.toc-hidden { grid-template-columns: minmax(0, 1fr) 11.5em; grid-template-areas: "main tools"; }
.layout.appearance-hidden { grid-template-columns: 15.5em minmax(0, 1fr); grid-template-areas: "toc main"; }
.layout.appearance-hidden.no-toc, .layout.appearance-hidden.toc-hidden { grid-template-columns: minmax(0, 1fr); grid-template-areas: "main"; }
.layout.toc-hidden .toc, .layout.appearance-hidden .appearance { display: none; }
.page { min-width: 0; padding-top: 8px; }
.toc-toggle { display: none; margin-right: 8px; }
.layout.toc-hidden .toc-toggle { display: inline-flex; }
.root:has(.layout.no-toc) .bar-start .icon-btn, .bar-start .icon-btn[hidden] { visibility: hidden; }

/* pinned side menus */
.pin-head { display: flex; align-items: center; justify-content: space-between; padding: 0 0 6px; margin-bottom: 6px; border-bottom: 1px solid var(--border-soft); }
.pin-head h2 { font: 700 14px/1.4 var(--sans); margin: 0; padding: 0; border: 0; color: var(--text); }
.pin-btn { font: 12px/1 var(--sans); color: var(--text); background: var(--box-bg); border: 1px solid var(--border-soft); border-radius: 2px; padding: 4px 8px; cursor: pointer; }
.pin-btn:hover { background: var(--bg); }

/* ---------- contents sidebar ---------- */
.toc {
  position: sticky; top: 12px;
  max-height: calc(100vh - 24px);
  overflow-y: auto;
  padding: 10px 6px 0 0;
  font-size: 14px;
}
.toc ul { list-style: none; margin: 0; padding: 0; }
.toc li { margin: 0; }
.toc a { display: block; padding: 4px 0; color: var(--link); line-height: 1.3; }
.toc a:visited { color: var(--link); }
.toc li.l1 a { padding-left: 1em; }
.toc li.l2 a { padding-left: 2em; }
.toc a.active { color: var(--text); font-weight: 700; }

/* ---------- appearance ---------- */
.appearance { position: sticky; top: 12px; padding-top: 10px; font-size: 14px; }
.ap-group { border: 0; margin: 0 0 14px; padding: 0; }
.ap-group legend { font-weight: 700; padding: 0; margin-bottom: 4px; }
.ap-note { font-weight: 400; color: var(--muted); }
.ap-group label { display: flex; align-items: center; gap: 8px; padding: 3px 0; cursor: pointer; }
.ap-group input { margin: 0; width: 16px; height: 16px; accent-color: var(--link); }

/* ---------- tabs ---------- */
.tabs {
  display: flex; justify-content: space-between;
  margin: 0 0 4px;
  font-size: 14px;
}
.tabs div { display: flex; gap: 16px; }
.tab {
  font: 14px/1.2 var(--sans);
  padding: 10px 0 7px;
  color: var(--link);
  background: none; border: 0; border-bottom: 2px solid transparent;
  cursor: pointer;
}
.tab:hover { text-decoration: underline; }
.tab.active { color: var(--text); border-bottom-color: var(--text); cursor: default; text-decoration: none; }

/* ---------- title block ---------- */
.titlebar { display: flex; align-items: center; border-bottom: 1px solid var(--border); }
.title {
  flex: 1;
  margin: 0; padding: 4px 0 2px;
  font: 400 1.8em/1.375 var(--serif);
  color: var(--text);
  overflow-wrap: anywhere;
}
.tagline { margin: 8px 0 .9em; font-size: 12.8px; line-height: 1.3; color: var(--muted); }
.hatnote { margin: .5em 0 1em; padding-left: 1.6em; font-style: italic; }
.ambox { display: flex; align-items: center; gap: .8em; margin: 0 0 1.2em; padding: .45em .8em; border: 1px solid var(--border); border-left: 10px solid #fc3; background: var(--box-bg); font-size: .9em; line-height: 1.45; }
.ambox-icon { flex: none; width: 28px; height: 28px; border-radius: 50%; background: #fc3; color: #000; font: bold 18px/28px sans-serif; text-align: center; }
.ambox-text { flex: 1; }

/* ---------- article body ---------- */
.content { overflow-wrap: break-word; }
.content::after { content: ''; display: block; clear: both; }
.content p { margin: .5em 0; }
.content sup, .content sub { line-height: 1; }
.content h2 {
  margin: 1em 0 .25em; padding: 0;
  font: 400 1.5em/1.375 var(--serif);
  border-bottom: 1px solid var(--border);
}
.content h3 { margin: .3em 0 0; padding-top: .5em; font: 700 1.2em/1.6 var(--sans); }
.content h4 { margin: .3em 0 0; padding-top: .5em; font: 700 1em/1.6 var(--sans); }
[id] { scroll-margin-top: 16px; }
.content ul, .content ol { margin: .3em 0 0 1.6em; padding: 0; }
.content ul { list-style: disc; }
.content ol { list-style: decimal; }
.content li { margin-bottom: .1em; }
.content img { max-width: 100%; height: auto; }
.content blockquote {
  margin: 1em 0 1em 2em; padding: .1em 1em;
  border-left: 3px solid var(--border);
  color: var(--text);
}
.content pre {
  margin: 1em 0; padding: 1em; overflow: auto;
  background: var(--box-bg); border: 1px solid var(--border-soft);
  font: .875em/1.5 var(--mono);
}
.content code { font: .875em var(--mono); background: var(--box-bg); border: 1px solid var(--border-soft); border-radius: 2px; padding: 1px 4px; }
.content pre code { border: 0; padding: 0; background: none; }
.content hr { border: 0; border-top: 1px solid var(--border); margin: 1.2em 0; clear: both; }
.content picture { display: contents; }

.table-wrap { overflow-x: auto; margin: 1em 0; clear: right; }
.wikitable { border-collapse: collapse; background: var(--box-bg); color: var(--text); border: 1px solid var(--border); }
.wikitable caption { font-weight: 700; text-align: center; padding: .2em .4em; line-height: 1.45; color: var(--text); }
.wikitable caption small { display: block; font-weight: 400; }
.wikitable th, .wikitable td { border: 1px solid var(--border); padding: .2em .4em; vertical-align: top; }
.wikitable th { background: var(--th); text-align: center; font-weight: 700; }
.wikitable td[data-wk-center] { text-align: center; }
/* stacked block drawn between brackets, as in architecture tables: [3×3, 64 / 3×3, 64] ×2 */
.wikitable [data-wk-blk] { display: inline-block; vertical-align: middle; padding: 0 .35em; border-left: 1px solid currentColor; border-right: 1px solid currentColor; border-radius: 2px; line-height: 1.35; }

/* ---------- infobox & thumbnails ---------- */
.infobox {
  float: right; clear: right;
  width: 22em; max-width: 100%;
  margin: .5em 0 .5em 1em; padding: .2em;
  border: 1px solid var(--border); background: var(--box-bg); color: var(--text);
  font-size: 88%; line-height: 1.5em;
}
.infobox .ib-title { padding: .2em; text-align: center; font-size: 125%; font-weight: 700; line-height: 1.3; overflow-wrap: anywhere; }
.infobox .ib-image { padding: .4em .2em .2em; text-align: center; }
.infobox .ib-image img { display: block; width: 100%; height: auto; margin: 0 auto; }
.infobox .ib-caption { padding: .1em .2em .4em; text-align: center; }
.infobox table { width: 100%; border-spacing: 3px; margin-top: 2px; }
.infobox th { width: 36%; padding: .2em .65em .2em 0; text-align: left; vertical-align: top; font-weight: 700; }
.infobox td { padding: .2em 0; vertical-align: top; overflow-wrap: anywhere; }

.thumb { float: right; clear: right; width: 300px; max-width: 100%; margin: .5em 0 1.3em 1.4em; }
.thumbinner { padding: 3px; border: 1px solid var(--border-soft); background: var(--box-bg); font-size: 88%; overflow: hidden; }
.thumbinner img { display: block; width: 100%; height: auto; border: 1px solid var(--border-soft); background: #fff; }
.thumbcaption { padding: 3px; line-height: 1.4em; text-align: left; }
.mwe-math-element { text-align: center; margin: .5em 0 .8em; overflow-x: auto; }
.wk-eq { position: relative; display: flex; align-items: center; justify-content: center; margin: .6em 0 .8em; padding: 0 3.2em; overflow-x: auto; }
.wk-eq > math[display="block"] { margin: 0; }
.wk-eqno { position: absolute; right: 0; top: 50%; transform: translateY(-50%); }
menclose[notation~="box"] { border: 1px solid currentColor; padding: .1em .25em; }
menclose[notation~="updiagonalstrike"] { background: linear-gradient(to top right, transparent calc(50% - .6px), currentColor calc(50% - .6px), currentColor calc(50% + .6px), transparent calc(50% + .6px)); }
menclose[notation~="downdiagonalstrike"] { background: linear-gradient(to bottom right, transparent calc(50% - .6px), currentColor calc(50% - .6px), currentColor calc(50% + .6px), transparent calc(50% + .6px)); }
menclose[notation~="updiagonalstrike"][notation~="downdiagonalstrike"] { background: linear-gradient(to top right, transparent calc(50% - .6px), currentColor calc(50% - .6px), currentColor calc(50% + .6px), transparent calc(50% + .6px)), linear-gradient(to bottom right, transparent calc(50% - .6px), currentColor calc(50% - .6px), currentColor calc(50% + .6px), transparent calc(50% + .6px)); }
menclose[notation~="horizontalstrike"] { background: linear-gradient(transparent calc(50% - .6px), currentColor calc(50% - .6px), currentColor calc(50% + .6px), transparent calc(50% + .6px)); }
math { font-family: "Latin Modern Math", "STIX Two Math", "Cambria Math", math; font-size: 1.05em; }
math[display="block"] { display: block math; margin: .6em 0 .6em 1.6em; overflow-x: auto; overflow-y: hidden; padding: .1em 0; }
.mwe-math-fallback-image-display { display: inline-block; max-width: 100%; height: auto; vertical-align: middle; mix-blend-mode: multiply; }
.root.dark .mwe-math-fallback-image-display { filter: invert(1) hue-rotate(180deg); mix-blend-mode: screen; }
.thumb.wide { float: none; clear: both; width: auto; max-width: 620px; margin: .8em auto 1.4em; }

/* ---------- citations & references ---------- */
sup.ref { font-size: 80%; line-height: 1; white-space: nowrap; }
sup.ref a { color: var(--link); }
.references { margin: .3em 0 0 3.2em; padding: 0; list-style: decimal; font-size: 90%; column-width: 30em; }
.references li { margin: 0 0 .1em; break-inside: avoid-column; }
.references .back { color: var(--muted); }
.references .back a { margin-right: .15em; }
.references cite { font-style: normal; overflow-wrap: anywhere; }
.flash { animation: flash 1.8s ease-out; }
@keyframes flash { from { background: var(--flash); } to { background: transparent; } }

/* ---------- footer ---------- */
.catlinks {
  clear: both; margin-top: 1em; padding: 5px;
  border: 1px solid var(--border); background: var(--box-bg);
  font-size: 14px; line-height: 1.6;
}
.catlinks b { font-weight: 700; }
.catlinks span + span::before { content: ' | '; color: var(--muted); }
.footer { margin-top: 24px; padding: 14px 0 0; border-top: 1px solid var(--border-soft); font-size: 12px; line-height: 1.4; color: var(--text); }
.footer p { margin: 0 0 .5em; overflow-wrap: anywhere; }

/* ---------- narrow screens ---------- */
@media (max-width: 1119px) {
  .layout, .layout.no-toc, .layout.appearance-hidden, .layout.toc-hidden { grid-template-columns: 15.5em minmax(0, 1fr); grid-template-areas: "toc main"; }
  .layout.no-toc, .layout.toc-hidden { grid-template-columns: minmax(0, 1fr); grid-template-areas: "main"; }
  .layout:not(.appearance-hidden) .appearance { display: none; }
  .layout.appearance-hidden .appearance { display: block; position: fixed; top: 56px; right: 16px; z-index: 5; width: 13em; padding: 12px 14px; background: var(--bg); border: 1px solid var(--border-soft); border-radius: 2px; box-shadow: 0 2px 6px rgba(0,0,0,.2); }
  .layout.appearance-hidden .appearance .pin-btn { display: none; }
}
@media (max-width: 999px) {
  .layout, .layout.no-toc, .layout.toc-hidden { grid-template-columns: minmax(0, 1fr); grid-template-areas: "main"; }
  .toc { display: none; }
  .layout.toc-hidden .toc { display: block; position: fixed; top: 56px; left: 16px; z-index: 5; width: 18em; max-height: calc(100vh - 72px); padding: 12px 14px; background: var(--bg); border: 1px solid var(--border-soft); box-shadow: 0 2px 6px rgba(0,0,0,.2); }
  .layout.toc-hidden .toc .pin-btn { display: none; }
  .layout.toc-hidden .toc-toggle { display: none; }
  .tagmark { display: none; }
}
@media (max-width: 640px) {
  .bar { padding: 8px 12px; }
  .layout { padding: 0 12px 24px; }
  .search { margin-left: 4px; }
  .cdx-btn { display: none; }
  .search input { border-right: 1px solid var(--border); border-radius: 2px; }
  .infobox, .thumb { float: none; width: auto; max-width: none; margin: .6em 0 1em; }
}
/* ---------- Main page: back to the dashboard ---------- */
.home-link {
  position: fixed; right: 20px; bottom: 20px; z-index: 5;
  display: inline-flex; align-items: center; gap: 7px; height: 34px; padding: 0 12px 0 10px;
  font: 14px var(--sans); color: var(--link); background: var(--box-bg);
  border: 1px solid var(--border); border-radius: 2px; box-shadow: 0 1px 4px rgba(0, 0, 0, .12); cursor: pointer;
}
.home-link svg { width: 15px; height: 15px; fill: currentColor; }
.home-link:hover { background: var(--bg); }
.home-link:hover span { text-decoration: underline; }
.home-link:focus-visible { outline: 2px solid var(--link); outline-offset: 1px; }
@media (max-width: 640px) { .home-link { right: 12px; bottom: 12px; } }
/* ---------- print / Save as PDF ---------- */
@media print {
  .root, .root.dark {
    position: static; inset: auto; overflow: visible; height: auto;
    --bg: #fff; --text: #000; --muted: #54595d; --link: #000; --link-visited: #000;
    --border: #a2a9b1; --border-soft: #c8ccd1; --box-bg: #f8f9fa; --th: #eaecf0;
    background: #fff; color: #000;
  }
  .bar, .toc, .appearance, .tabs, .toc-toggle, .hatnote, .search, .home-link { display: none !important; }
  .layout, .layout.no-toc, .layout.toc-hidden, .layout.appearance-hidden { display: block; max-width: none; padding: 0; }
  .page { font-size: 11pt !important; padding: 0; }
  .title { font-size: 2em; }
  a { color: #000; }
  a.external::after { display: none; }
  .content h2, .content h3, .content h4 { break-after: avoid; }
  .thumb, .infobox, .wikitable, figure, img, .wk-eq { break-inside: avoid; }
  .table-wrap { overflow: visible; }
  .references { column-width: auto; columns: 2; }
  .footer { border-top: 1px solid #c8ccd1; }
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}
@page { margin: 16mm 14mm; }

@media (prefers-reduced-motion: reduce) {
  .root { scroll-behavior: auto; }
  .flash { animation: none; }
}
`;
