# स्वप्रमाणित घोषणा - पत्र जनरेटर (UP e-District AutoFill)

100% client-side web application for auto-filling and generating UP e-District Self-Declaration (`स्वप्रमाणित घोषणा - पत्र` — `आय/जाति/निवास प्रमाण - पत्र हेतु`) directly from saved UP e-District `.html`, `.mhtml`, or `.pdf` application files.

Co-branded by **Balaji Cyber World, Bodarwar, Kushinagar** and **Balaji AI Lab (`balajiailab.com`)**.

## Live URLs

- **AutoFill Generator:** https://balajiai555.github.io/edist/
- **How-to-Save & Upload Guide (चित्र सहित गाइड):** https://balajiai555.github.io/edist/guide.html

## Features

- **Supports All Three UP e-District Forms:** Auto-extracts Hindi applicant details from saved **Domicile (`निवास`)**, **Caste (`जाति`)**, and **Income (`आय`)** `.html`, `.mhtml`, or `.pdf` files.
- **Offline Browser PDF + Hindi OCR:** Reads clean Unicode PDFs via bundled `PDF.js` (`lib/pdf.min.mjs`), and automatically runs bundled offline `Tesseract.js` (`hin.traineddata`) with table-border cleanup for scanned PDFs or Chrome-printed Devanagari PDFs while preserving exact PDF birth dates (`DD/MM/YYYY`).
- **60/40 Side-by-Side Workspace:** Left form inputs start empty on page load (with today's `दिनांक`) while the right live preview shows a Balaji sample until you type, click a chip, or upload a file.
- **Quick Hindi Helpers:** 1-click Hindi pills for `व्यवसाय` (`गृहणी`, `मजदूरी`, `कृषि`, `छात्र`, `छात्रा`, `व्यापार`, `नौकरी`) and `जाति` (`सामान्य`, `पिछड़ी`, `अनुसूचित जाति`, `अनुसूचित जनजाति`), Blue/Black ink selector, `पुत्र/पुत्री/पत्नी` relation selector, and `ग्राम` / `जिला` toggle for `स्थान`.
- **Sign & Export (≤ 100 KB JPG Only):** Draw signature on the canvas (`signature_pad`) or upload a signature image (with optional browser persistence in `localStorage`), then click **⬇️ Download JPG (≤ 100 KB)** to export a crisp declaration image compressed under `100 KB`.
- **Step-by-Step Guide Page (`guide.html`):** Visual anonymized guide explaining how to save the e-District Preview page using `Ctrl + S` / `Right Click → Save as...` (`.html` / `.mhtml`) or `Ctrl + P → Save as PDF` (`.pdf`).
- **100% Client-Side Privacy:** All parsing, OCR, rendering, and JPG generation run locally in the browser — applicant files never leave your device.

## Project Structure

- `index.html` — Main AutoFill workspace (`60%` editor / `40%` live preview) + co-branded center map embed (`#visit-center`)
- `guide.html` — Anonymized visual step-by-step save & upload guide
- `app.js` — Form binding, signature pad/upload, demo preview, and `≤ 100 KB` JPG export
- `styles.css` — Responsive 60/40 styling and full-resolution `.export-render` layout
- `lib/parser.js` — HTML/MHTML DOM + label parser for UP e-District Domicile, Caste, and Income forms
- `lib/pdf-reader.js` — `PDF.js` text extractor + border-cleaned `Tesseract.js` Hindi OCR fallback
- `lib/vendor/` — Local `html2canvas` and `signature_pad` bundles
- `lib/tesseract/` — Local `Tesseract.js` worker, WASM LSTM core, and `hin.traineddata`
- `.nojekyll` — Static GitHub Pages marker

## Run Locally

Because `app.js` and `lib/pdf-reader.js` use ES modules and workers, serve the folder over HTTP:

```bash
python -m http.server 8085 --bind 127.0.0.1
```

Then open `http://127.0.0.1:8085/` in your browser.

---

Developed & Designed at **[balajiailab.com](https://www.balajiailab.com/)** • Co-branded with **[Balaji Cyber World, Bodarwar, Kushinagar](https://share.google/zdb3SmfbT8tPZesbT)**
