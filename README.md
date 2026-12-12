# Wikify

Chrome extension that turns the article you're reading, or a PDF you upload, into a Wikipedia-style page: infobox, numbered contents sidebar, numbered references, and Wikipedia typography.

## Install

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select the `extension/` folder (not the project root).
3. Pin Wikify. Clicking the icon opens a menu panel under the icon (on browser pages and PDFs, Chrome's own popup):
   - **Convert this page** (`⌥⇧W`): the overlay on the current tab. `Esc` returns to the page.
   - **Upload PDF**: opens the PDF viewer. Drop a file or choose one. Files are read locally and never uploaded.
   - On a PDF tab, the menu converts that PDF instead (Chrome asks once per site for permission to read it).

## How it works

| Stage | File | What it does |
|---|---|---|
| Live-page hints | `extension/annotate.js` | Clones the page and records what only the rendered page knows: hidden elements, block tags drawn inline, font sizes and weights (for headings styled as bold text), and real image sizes. |
| Extraction | `extension/extract.js` | Mozilla Readability plus metadata from Open Graph, JSON-LD and scholarly `citation_*` tags. |
| Cleanup and render | `extension/core.js` | Removes page furniture by class/id (ads, share bars, newsletters, related links), by text (ad labels, promos, bylines, datelines, wire credits, print-edition footers), and by section ("Related", "Most popular", "Comments"). Then it rebuilds the page: headings, thumbnails with captions, citations, infobox, contents. |
| PDFs | `extension/pdf-parse.mjs` | pdf.js text runs → lines → title, authors, abstract (lead), numbered headings, paragraphs, footnotes (Notes), references. Drops running headers and page numbers. Figures and tables come from the page's drawing operations (images and vector paths), merged across panels and grown over their axis labels. Each one is cropped from a page render and placed with its caption. Display equations are cropped the same way and set inline, centered. Inline math (runs in math fonts, with their scripts, fractions and roots) becomes MathML. |
| Math | `extension/tex.js` | MathML is kept as is. For Wikipedia, MathJax and KaTeX that means the hidden accessibility copy. Raw TeX that a site never rendered (`$$…$$`, `\(…\)`) is converted to MathML: scripts, fractions, roots, accents, fonts, arrows and environments such as matrices, cases and align. Unknown commands render as their names, never as raw source. |
| UI | `launcher.js`, `popup.*`, `viewer.*`, `ui.css` | Toolbar menu (an on-page glass panel, Formerly's component; `popup.html` is the fallback where pages can't be scripted) and the PDF viewer. |

## Tests

```sh
npm install
npm test                         # every captured site, one line each
node test/run.js nyt-opinion     # detailed report for one site
node test/run.js --suspects      # short blocks that may be leftover furniture
node test/run.js --html bbc      # writes test/out/bbc.html
npm run test:pdf                 # PDFs in test/pdfs
node test/contact-sheet.mjs test/out/resnet.html sheet.png   # every figure crop on one image
```

Test inputs are not in the repo because they are full copies of third-party articles, some paywalled or licensed. To rebuild them:

- Web fixtures: run `test/capture-all.sh`. It captures each site in `test/sites.json` with Ardia after `annotate.js` has run in the live tab, and writes `test/fixtures/`.
- PDFs: download the files listed in `test/pdfs/SOURCES.md`.

## Known gaps

PDFs:
- Display equations are cropped images, so their text can't be selected or searched. The inline-math builder could be extended to handle multi-line equations.
- Equation numbers such as "(1)" are dropped, in PDFs and on Springer pages.
- Tables are cropped images. Text-only tables, like the exhibits in `test/pdfs/case1.pdf`, could be rebuilt as HTML tables.
- Symbols from fonts without a Unicode map can come out as the wrong letter. In `plos.pdf`, the variance symbol reads as "s".
- Boxed sidebars, such as the boxes in `fed-report.pdf`, sometimes interleave with body text.

Web:
- Chart titles that read like sentences, such as CNBC's "Yen moves so far this year", are kept.
- Heading levels follow the source. On WHO, "HIV" sits at the same level as its parent topic.
- `\boxed` and `\cancel` show their contents, but Chrome draws no box or strike line. `\tag` numbers are dropped.
- Boilerplate and caption patterns are English only.

Tests:
- Fixtures are local only, so there is no CI. A small set of openly licensed fixtures would make CI possible.

## Limits

- Paywalled or scroll-loaded pages convert only what the page has loaded.
- Scanned PDFs have no text layer, so there is nothing to read. Supporting them would need OCR.
- PDF inline math is rebuilt from font and position. It works for TeX and math-font papers; math set in a plain text font with no scripts stays as text.
- `chrome://` pages and the Web Store can't be scripted.
