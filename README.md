# Wikify

Chrome extension that turns the article you're reading, or a PDF you upload, into a Wikipedia-style page laid out like Wikipedia's current Vector 2022 skin: infobox, contents sidebar, numbered references, an Appearance menu (text size, width, light or dark), search within the article, and Wikipedia's typography.

<img src="docs/screenshots/web.png" alt="NASA's Black Holes article converted by Wikify: a contents sidebar, an infobox with the article's image, authors and publication date, and the Appearance menu">

<table><tr>
<td><img src="docs/screenshots/pdf.png" alt="The paper Attention Is All You Need, read from its PDF, with numbered sections in the contents sidebar and an infobox with its authors, arXiv ID and length"></td>
<td><img src="docs/screenshots/math.png" alt="Section 3.2.1 of the same paper, with the attention equation rendered as math and Figure 2 cropped from the PDF with its caption"></td>
</tr></table>

## Install

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select the `extension/` folder (not the project root).
3. Pin Wikify. Clicking the icon opens a menu panel (on browser pages and PDFs, Chrome's own popup). Drag its header to move it: six spots appear, top, middle and bottom on either side, and it drops into the nearest; with the header focused, the arrow keys move it too. The menu has:
   - **Convert this page** (`⌥⇧W`): the overlay on the current tab. `Esc` returns to the page.
   - **Upload PDF**: opens a file picker in the menu. It works the same in Chrome's popup on browser pages and PDF tabs. Once you pick a PDF, the viewer opens in a new tab with it. Files are read locally and never uploaded.
   - On a PDF tab, the menu converts that PDF instead. Wikify reads the file from the tab itself, so no extra permission is needed; if that fails, it asks for access to the site once. Some Chromium browsers never show that prompt. The viewer then lists the steps to turn access on in Wikify's settings: **Site access** → **On all sites** (or add the site), or **Allow access to file URLs** for PDFs on your computer. It has a button that opens those settings and a **Try again** button.
   - **Dashboard**: a page laid out like Wikipedia's Main Page with an upload box for PDFs, the pages and PDFs you read recently, your reading totals (articles, words, hours) and the keyboard shortcuts. The history stays in Chrome's local storage, keeps the last 60 entries and is never uploaded. Hover an entry in **Recently read** and click × to remove it, or use **Clear all**. A PDF from your computer is listed as a local PDF; to read it again, drop it on the dashboard. A PDF opened from the dashboard gets its own tab. To get back to the dashboard from a converted page, click the Wikify wordmark at the top or **Main page** in the bottom right corner.
4. On a converted page, **Download as PDF** (next to Read) opens Chrome's print dialog on a print layout without the menus. Choose **Save as PDF**; the file name defaults to the article title, and the text stays selectable.

## Update

From the clone, run `git pull`. Wikify notices the newer files and reloads itself the next time Chrome starts; to apply them right away, click the reload arrow on Wikify's card in `chrome://extensions`. Wikify checks GitHub twice a day, and the toolbar menu says "Version X is out" when there's a newer one.

## How it works

| Stage | File | What it does |
|---|---|---|
| Live-page hints | `extension/annotate.js` | Clones the page and records what only the rendered page knows: hidden elements, block tags drawn inline, font sizes and weights (for headings styled as bold text), and real image sizes. |
| Extraction | `extension/extract.js` | Mozilla Readability plus metadata from Open Graph, JSON-LD and scholarly `citation_*` tags. |
| Cleanup and render | `extension/core.js` | Removes page furniture by class/id (ads, share bars, newsletters, related links), by text (ad labels, promos, bylines, datelines, wire credits, print-edition footers), and by section ("Related", "Most popular", "Comments"). Then it rebuilds the page: headings, thumbnails with captions, citations, infobox, contents. `wiki-css.js` styles it after Vector 2022: body text in the browser's `sans-serif`, headings in Linux Libertine (Georgia where it isn't installed), blue-link contents column on the left and the Appearance menu on the right. Text size, width and color are saved. |
| PDFs | `extension/pdf-parse.mjs` | pdf.js text runs → lines → title, authors, abstract (lead), numbered headings, paragraphs, footnotes (Notes), references. Drops running headers and page numbers. Figures and tables come from the page's drawing operations (images and vector paths), merged across panels and grown over their axis labels. Each one is cropped from a page render and placed with its caption. Text tables (ruled, or aligned in columns under a "Table n", "Table A" or "Exhibit n" caption) are rebuilt as HTML tables, including column headers printed sideways and caption titles set apart from "Exhibit n" on the same line. A drawn diagram whose labels hold no figures, such as an org chart, stays a picture, with its notes down to the "Source:" line. ALL-CAPS titles, headings and captions are set in sentence case, keeping the capitals the document itself uses for names ("LinkedIn", "Zoom Video Communications"). Where unnumbered headings come in two sizes, the larger ones become sections. Words that a font with wrong glyph widths splits ("Adve rtising") are rejoined using the words in the document's own text. Display equations are rebuilt as numbered MathML from glyph positions and fraction rules, with a cropped image as the fallback. Inline math (runs in math fonts, with their scripts, fractions and roots) becomes MathML. Shaded or boxed sidebars become block quotes after the paragraph they interrupt. Pages with no text layer are read with on-device OCR (Tesseract), up to four at a time depending on cores and memory. On a scanned page, any inked area that no recognised text covers is cropped as a picture, and ruled or column-aligned text under a "Table n" caption becomes an HTML table, as in text PDFs. OCR runs in English plus your browser's languages, or a language picked on the viewer page; English ships with the extension, and other languages download once from jsDelivr and are cached. |
| Math | `extension/tex.js` | MathML is kept as is. For Wikipedia, MathJax and KaTeX that means the hidden accessibility copy. Raw TeX that a site never rendered (`$$…$$`, `\(…\)`) is converted to MathML: scripts, fractions, roots, accents, fonts, arrows and environments such as matrices, cases and align. Unknown commands render as their names, never as raw source. `\tag{n}` becomes an equation number; `\boxed` and `\cancel` are drawn. |
| UI | `launcher.js`, `popup.*`, `viewer.*`, `ui.css` | Toolbar menu (a panel on the page; `popup.html` is the fallback where pages can't be scripted) and the dashboard (`viewer.html` with `home.js`), which also hosts the PDF viewer. They follow Wikipedia's Vector 2022 skin like the converted page: white sheets with gray borders and square corners, Linux Libertine (Georgia where it isn't installed) for titles, sans-serif text, Codex-style buttons, and blue only for links and the main action. |

## Tests

```sh
npm install
npm test                         # every captured site, one line each
node test/run.js nyt-opinion     # detailed report for one site
node test/run.js --suspects      # short blocks that may be leftover furniture
node test/run.js --html bbc      # writes test/out/bbc.html
npm run test:pdf                 # PDFs in test/pdfs
npm run test:ci                  # self-contained checks, also run by GitHub Actions
npm run test:e2e                 # the extension in Chromium: upload from the menu and the popup, OCR a scan, Download as PDF
node test/contact-sheet.mjs test/out/resnet.html sheet.png   # every figure crop on one image
```

Test inputs are not in the repo because they are full copies of third-party articles, some paywalled or licensed. To rebuild them:

- Web fixtures: run `test/capture-all.sh`. It captures each site in `test/sites.json` with Ardia after `annotate.js` has run in the live tab, and writes `test/fixtures/`.
- PDFs: download the files listed in `test/pdfs/SOURCES.md`.

`npm run test:ci` needs none of these. It builds its own small HTML pages and PDFs (tables, boxed and unboxed sidebars, scanned pages with a picture and a table) and checks math, multi-language cleanup and the OCR bundle. `npm run test:e2e` loads the extension in Chrome for Testing or Chromium (branded Chrome ignores `--load-extension`; `npx playwright install chromium` provides one) and uploads a text PDF and a scan through the menu, and a text PDF through the popup, and checks that Download as PDF prints the whole article without the menus. GitHub Actions runs both on every push.

## Known gaps

PDFs:
- Text a PDF maps to the wrong letter is fixed only where its width gives it away. In `fed-report.pdf`, a few capitals inside merged text runs still read as lowercase ("Federal reserve bank of New york").
- Display equations in fonts whose codes Wikify can't decode fall back to a cropped image.
- An unboxed sidebar is recognised only to the right of the body text. A side column on the left is read as part of the text, because journals such as PLOS run their margin notes there.
- OCR finds no math, and its tables need a "Table n" caption above them.

Web:
- Boilerplate patterns cover English, French, Spanish, German, Italian, Portuguese, Dutch, Russian, Japanese, Korean and Chinese, and only their common phrasings.

## Limits

- Paywalled or scroll-loaded pages convert only what the page has loaded.
- PDF inline math is rebuilt from font and position. It works for TeX and math-font papers; math set in a plain text font with no scripts stays as text.
- `chrome://` pages and the Web Store can't be scripted.

## License

MIT. pdf.js and Tesseract.js, with its English language data, are under the Apache License 2.0 (`extension/vendor`).
