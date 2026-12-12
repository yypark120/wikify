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
| PDFs | `extension/pdf-parse.mjs` | pdf.js text runs → lines → title, authors, abstract (lead), numbered headings, paragraphs, footnotes (Notes), references. Drops running headers and page numbers. Figures and tables come from the page's drawing operations (images and vector paths), merged across panels and grown over their axis labels. Each one is cropped from a page render and placed with its caption. Text tables (ruled, or aligned in columns under a "Table n" or "Exhibit n" caption) are rebuilt as HTML tables. Display equations are rebuilt as numbered MathML from glyph positions and fraction rules, with a cropped image as the fallback. Inline math (runs in math fonts, with their scripts, fractions and roots) becomes MathML. Shaded or boxed sidebars become block quotes after the paragraph they interrupt. Pages with no text layer are read with on-device OCR (Tesseract, English). |
| Math | `extension/tex.js` | MathML is kept as is. For Wikipedia, MathJax and KaTeX that means the hidden accessibility copy. Raw TeX that a site never rendered (`$$…$$`, `\(…\)`) is converted to MathML: scripts, fractions, roots, accents, fonts, arrows and environments such as matrices, cases and align. Unknown commands render as their names, never as raw source. `\tag{n}` becomes an equation number; `\boxed` and `\cancel` are drawn. |
| UI | `launcher.js`, `popup.*`, `viewer.*`, `ui.css` | Toolbar menu (an on-page glass panel, Formerly's component; `popup.html` is the fallback where pages can't be scripted) and the PDF viewer. |

## Tests

```sh
npm install
npm test                         # every captured site, one line each
node test/run.js nyt-opinion     # detailed report for one site
node test/run.js --suspects      # short blocks that may be leftover furniture
node test/run.js --html bbc      # writes test/out/bbc.html
npm run test:pdf                 # PDFs in test/pdfs
npm run test:ci                  # self-contained checks, also run by GitHub Actions
node test/contact-sheet.mjs test/out/resnet.html sheet.png   # every figure crop on one image
```

Test inputs are not in the repo because they are full copies of third-party articles, some paywalled or licensed. To rebuild them:

- Web fixtures: run `test/capture-all.sh`. It captures each site in `test/sites.json` with Ardia after `annotate.js` has run in the live tab, and writes `test/fixtures/`.
- PDFs: download the files listed in `test/pdfs/SOURCES.md`.

`npm run test:ci` needs none of these. It builds its own small HTML pages and PDFs (a table, a sidebar, a scanned page for OCR) and checks math, multi-language cleanup and the OCR bundle. GitHub Actions runs it on every push.

## Known gaps

PDFs:
- Tables with merged or multi-level header cells, such as ResNet's Table 1, stay as cropped images. In rebuilt tables, a header that wraps onto two lines can split into two header rows, and a wrapped body cell can spill into an extra row (Exhibit 5 in `case1.pdf`).
- Display equations whose glyphs have no reliable Unicode fall back to a cropped image.
- Sidebars are found only when the PDF draws a shaded or outlined box. Unboxed side notes still interleave with body text.
- OCR reads English only and takes a few seconds per page. Scanned pages yield text and headings, not tables, figures or math.

Web:
- Chart titles are removed only inside known chart widgets (CNBC-style classes). A chart title in plain markup reads as a sentence and is kept.
- Boilerplate patterns cover English, French, Spanish, German, Italian, Portuguese, Dutch, Russian, Japanese, Korean and Chinese, and only their common phrasings.

Tests:
- The OCR bundle is tested in Node and in a plain Chrome page, not inside the loaded extension.

## Limits

- Paywalled or scroll-loaded pages convert only what the page has loaded.
- PDF inline math is rebuilt from font and position. It works for TeX and math-font papers; math set in a plain text font with no scripts stays as text.
- `chrome://` pages and the Web Store can't be scripted.
