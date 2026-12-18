---
name: verify
description: How to check a Wikify change by really running it. Use before saying a change is done or committing it.
---

# Verify a Wikify change

1. `bash scripts/check.sh` runs `npm run test:ci`: it builds its own HTML pages and PDFs and checks the conversion.
2. For changes to the menu, popup, upload or viewer, also run `npm run test:e2e` (loads the extension in Chromium with Playwright, uploads a PDF, OCRs a scan, downloads as PDF). It's slow, so run it once at the end. CI runs it on every PR too.
3. For conversion changes, run `npm run test:pdf` on the PDFs in `test/pdfs/` and compare `test/out/` before and after; `node test/contact-sheet.mjs <html> sheet.png` puts every figure crop on one image to check.
4. To try it by hand, load `extension/` (not the repo root) unpacked in Ardia, open a Wikipedia-style article or a PDF, and use Convert this page (⌥⇧W). Try one page it should refuse or handle gracefully.
5. Report the test output, and attach a screenshot for visual changes.
