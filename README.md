# स्वप्रमाणित घोषणा - पत्र जनरेटर (UP e-District AutoFill)

100% client-side web application for filling and generating UP e-District Self-Declaration (`स्वप्रमाणित घोषणा - पत्र` — `आय / जाति / निवास प्रमाण - पत्र हेतु`) directly from saved UP e-District `.html`, `.mhtml`, or `.pdf` application files.

## Features

- **Auto-Fill from Saved e-District HTML & PDF:** Drag and drop saved UP e-District Domicile (`निवास`), Income (`आय`), or Caste (`जाति`) `.html` / `.mhtml` / `.pdf` files.
- **Offline Browser PDF + Hindi OCR:** Extracts text locally via `PDF.js` and automatically runs bundled offline `Tesseract.js` (`hin`) OCR on scanned PDFs or Chrome-printed Devanagari PDFs while preserving exact PDF birth dates (`DD/MM/YYYY`).
- **Live Side-by-Side Preview:** Edit any field, use 1-click Hindi quick-fill chips (`व्यवसाय`, `जाति`), switch ink color (`Blue` / `Black`), and toggle `स्थान` (`ग्राम` / `जिला`).
- **Sign & Export:** Draw signature smoothly (`signature_pad`) or upload a signature image, then download as **Standard JPG**, **Compact JPG (≤ 100 KB / ≤ 200 KB)**, or **Print / Save PDF**.
- **Privacy First:** Runs completely in your browser; applicant files and personal details never leave your device.

## Live URL (GitHub Pages)

Once GitHub Pages is enabled on `main` (`/` root), the app is served at:
`https://balajiai555.github.io/edist/`
