// Stylesheet for the Wikipedia-style view. Kept as a JS string so the content
// script can drop it straight into a shadow root (no web_accessible_resources).
self.__WIKIFY_CSS = String.raw`
*, *::before, *::after { box-sizing: border-box; }

.root {
  --serif: 'Linux Libertine', 'Georgia', 'Times', serif;
  --sans: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Lato, Helvetica, Arial, sans-serif;
  --mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  --bg-page: #f6f6f6;
  --bg: #ffffff;
  --text: #202122;
  --muted: #54595d;
  --link: #0645ad;
  --link-visited: #0b0080;
  --border: #a2a9b1;
  --border-soft: #eaecf0;
  --frame: #a7d7f9;
  --box-bg: #f8f9fa;
  --box-head: #cedff2;
  --th: #eaecf0;
  --flash: #eaf3ff;

  position: fixed;
  inset: 0;
  overflow-x: hidden;
  overflow-y: auto;
  background: var(--bg-page);
  color: var(--text);
  font: 14px/1.6 var(--sans);
  scroll-behavior: smooth;
  -webkit-font-smoothing: antialiased;
  outline: none;
}
.root.dark {
  --bg-page: #101418;
  --bg: #101418;
  --text: #eaecf0;
  --muted: #a2a9b1;
  --link: #88a3e8;
  --link-visited: #a98fe0;
  --border: #54595d;
  --border-soft: #27292d;
  --frame: #2b3f5c;
  --box-bg: #1b1f23;
  --box-head: #1c3556;
  --th: #27292d;
  --flash: #1c3556;
}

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

/* ---------- top bar ---------- */
.bar {
  position: sticky; top: 0; z-index: 10;
  height: 50px;
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  padding: 0 16px;
  background: var(--bg);
  border-bottom: 1px solid var(--border-soft);
}
.brand { display: flex; align-items: baseline; gap: 10px; min-width: 0; font-family: var(--serif); }
.brand .name { font-size: 22px; letter-spacing: .3px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.brand small { font: 11px var(--sans); color: var(--muted); white-space: nowrap; }
.actions { display: flex; gap: 8px; flex: none; }
.btn {
  font: 13px/1 var(--sans);
  padding: 7px 12px;
  color: var(--text);
  background: var(--box-bg);
  border: 1px solid var(--border);
  border-radius: 2px;
  cursor: pointer;
}
.btn:hover { background: var(--th); }

/* ---------- layout ---------- */
.layout {
  max-width: 1240px;
  margin: 0 auto;
  padding: 16px 16px 40px;
  display: grid;
  grid-template-columns: 230px minmax(0, 1fr);
  gap: 0 24px;
  align-items: start;
}
.layout.no-toc { grid-template-columns: minmax(0, 1fr); max-width: 1000px; }
.col { min-width: 0; }
.page {
  background: var(--bg);
  border: 1px solid var(--frame);
  padding: 20px 28px 28px;
  min-width: 0;
}

/* ---------- contents sidebar ---------- */
.toc {
  position: sticky; top: 66px;
  max-height: calc(100vh - 82px);
  overflow-y: auto;
  padding-right: 6px;
}
.toc h2 { font: 700 13px/1.4 var(--sans); margin: 0 0 6px; padding: 0; color: var(--muted); text-transform: none; border: 0; }
.toc ul { list-style: none; margin: 0; padding: 0; border-left: 1px solid var(--border-soft); }
.toc li { margin: 0; }
.toc a {
  display: block; margin-left: -1px;
  padding: 3px 8px 3px 12px;
  border-left: 3px solid transparent;
  color: var(--text);
  font-size: 13px; line-height: 1.35;
}
.toc a:visited { color: var(--text); }
.toc a:hover { color: var(--link); text-decoration: none; }
.toc li.l1 a { padding-left: 24px; }
.toc li.l2 a { padding-left: 36px; }
.toc a.active { border-left-color: var(--link); color: var(--link); font-weight: 700; }
.tocnum { color: var(--muted); margin-right: .35em; font-weight: 400; }

/* ---------- tabs ---------- */
.tabs {
  display: flex; justify-content: space-between;
  margin: -20px -28px 14px; padding: 0 28px;
  border-bottom: 1px solid var(--border-soft);
}
.tabs div { display: flex; gap: 18px; }
.tab {
  font: 13px/1.2 var(--sans);
  padding: 11px 0 7px;
  color: var(--link);
  background: none; border: 0; border-bottom: 2px solid transparent;
  cursor: pointer;
}
.tab:hover { text-decoration: underline; }
.tab.active { color: var(--text); border-bottom-color: var(--text); cursor: default; text-decoration: none; }

/* ---------- title block ---------- */
.title {
  margin: 0 0 .25em; padding: 0;
  font: 400 28.8px/1.25 var(--serif);
  color: var(--text);
  border-bottom: 1px solid var(--border);
  overflow-wrap: anywhere;
}
.tagline { margin: .45em 0 .9em; font-size: 12.9px; line-height: 1.2; color: var(--muted); }
.hatnote { margin: .5em 0 1em; padding-left: 1.6em; font-style: italic; }
.ambox { display: flex; align-items: center; gap: .8em; margin: 0 0 1.2em; padding: .45em .8em; border: 1px solid var(--border); border-left: 10px solid #fc3; background: var(--box-bg); font-size: 13.5px; line-height: 1.45; }
.ambox-icon { flex: none; width: 28px; height: 28px; border-radius: 50%; background: #fc3; color: #000; font: bold 18px/28px sans-serif; text-align: center; }
.ambox-text { flex: 1; }

/* ---------- article body ---------- */
.content { overflow-wrap: break-word; }
.content::after { content: ''; display: block; clear: both; }
.content p { margin: .5em 0; }
.content h2 {
  margin: 1em 0 .25em; padding: 0;
  font: 400 21px/1.3 var(--serif);
  border-bottom: 1px solid var(--border);
}
.content h3 { margin: .3em 0 0; padding-top: .5em; font: 700 16.8px/1.6 var(--sans); }
.content h4 { margin: .3em 0 0; padding-top: .5em; font: 700 14px/1.6 var(--sans); }
[id] { scroll-margin-top: 66px; }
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
  font: 13px/1.5 var(--mono);
}
.content code { font: 13px var(--mono); background: var(--box-bg); border: 1px solid var(--border-soft); border-radius: 2px; padding: 1px 4px; }
.content pre code { border: 0; padding: 0; background: none; }
.content hr { border: 0; border-top: 1px solid var(--border); margin: 1.2em 0; clear: both; }
.content picture { display: contents; }

.table-wrap { overflow-x: auto; margin: 1em 0; clear: right; }
.wikitable { border-collapse: collapse; background: var(--box-bg); border: 1px solid var(--border); }
.wikitable caption { text-align: left; font-size: 92%; line-height: 1.45; margin-bottom: .35em; color: var(--text); }
.wikitable th, .wikitable td { border: 1px solid var(--border); padding: .2em .5em; vertical-align: top; }
.wikitable th { background: var(--th); text-align: center; font-weight: 700; }
.wikitable td[data-wk-center] { text-align: center; }
/* stacked block drawn between brackets, as in architecture tables: [3×3, 64 / 3×3, 64] ×2 */
.wikitable [data-wk-blk] { display: inline-block; vertical-align: middle; padding: 0 .35em; border-left: 1px solid currentColor; border-right: 1px solid currentColor; border-radius: 2px; line-height: 1.35; }

/* ---------- infobox & thumbnails ---------- */
.infobox {
  float: right; clear: right;
  width: 22em; max-width: 100%;
  margin: .5em 0 .8em 1.4em; padding: 3px;
  border: 1px solid var(--border); background: var(--box-bg);
  font-size: 12.3px; line-height: 1.5;
}
.infobox .ib-title { padding: 4px 8px; text-align: center; font-size: 15.4px; font-weight: 700; line-height: 1.3; background: var(--box-head); overflow-wrap: anywhere; }
.infobox .ib-image { padding: 8px 4px 2px; text-align: center; }
.infobox .ib-image img { display: block; width: 100%; height: auto; margin: 0 auto; }
.infobox .ib-caption { padding: 3px 6px 6px; text-align: center; }
.infobox table { width: 100%; border-spacing: 0; margin-top: 4px; }
.infobox th { width: 36%; padding: 4px 8px 4px 4px; text-align: left; vertical-align: top; font-weight: 700; }
.infobox td { padding: 4px 4px; vertical-align: top; overflow-wrap: anywhere; }
.infobox tr + tr > * { border-top: 1px solid var(--border-soft); }

.thumb { float: right; clear: right; width: 300px; max-width: 100%; margin: .5em 0 1.3em 1.4em; }
.thumbinner { padding: 3px; border: 1px solid var(--border); background: var(--box-bg); font-size: 12.3px; overflow: hidden; }
.thumbinner img { display: block; width: 100%; height: auto; border: 1px solid var(--border); background: var(--bg); }
.thumbcaption { padding: 3px; line-height: 1.4; text-align: left; }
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
  clear: both; margin-top: 1.2em; padding: 5px 8px;
  border: 1px solid var(--border); background: var(--box-bg);
  font-size: 12.3px;
}
.catlinks b { font-weight: 700; }
.catlinks span + span::before { content: ' | '; color: var(--muted); }
.footer { padding: 14px 4px 0; font-size: 12px; line-height: 1.6; color: var(--muted); }
.footer p { margin: 0 0 .5em; overflow-wrap: anywhere; }

/* ---------- narrow screens ---------- */
@media (max-width: 900px) {
  .layout { grid-template-columns: minmax(0, 1fr); }
  .toc { position: static; max-height: none; margin-bottom: 12px; padding: 8px 10px; border: 1px solid var(--border); background: var(--box-bg); }
}
@media (max-width: 640px) {
  .page { padding: 14px 14px 20px; }
  .tabs { margin: -14px -14px 12px; padding: 0 14px; }
  .infobox, .thumb { float: none; width: auto; max-width: none; margin: .6em 0 1em; }
  .brand small { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .root { scroll-behavior: auto; }
  .flash { animation: none; }
}
`;
