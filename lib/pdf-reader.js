import * as pdfjsLib from "./pdf.min.mjs";
import Tesseract from "./tesseract/tesseract.esm.min.js";

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL("./pdf.worker.min.mjs", import.meta.url).href;

let cachedWorker = null;

function reconstructLinesFromItems(items) {
  const tokens = [];
  for (const item of items) {
    if (!item || typeof item.str !== "string") continue;
    const str = item.str.replace(/\u00a0/g, " ");
    if (!str.trim()) continue;
    const x = item.transform?.[4] ?? 0;
    const y = item.transform?.[5] ?? 0;
    const width = item.width ?? 0;
    const height = Math.abs(item.transform?.[3] ?? item.height ?? 10) || 10;
    tokens.push({ str, x, y, width, height });
  }

  tokens.sort((a, b) => {
    if (Math.abs(b.y - a.y) > 3.5) return b.y - a.y;
    return a.x - b.x;
  });

  const rows = [];
  for (const tok of tokens) {
    const lastRow = rows[rows.length - 1];
    if (lastRow && Math.abs(lastRow.y - tok.y) <= Math.max(3.5, tok.height * 0.45)) {
      lastRow.items.push(tok);
    } else {
      rows.push({ y: tok.y, items: [tok] });
    }
  }

  const lines = [];
  for (const row of rows) {
    row.items.sort((a, b) => a.x - b.x);
    let line = "";
    let prevEnd = null;
    for (const tok of row.items) {
      const text = tok.str.trim();
      if (!text) continue;
      if (prevEnd === null) {
        line = text;
      } else {
        const gap = tok.x - prevEnd;
        const spaceWidth = Math.max(2.0, tok.height * 0.22);
        if (gap > Math.max(16, tok.height * 1.4)) {
          line += "\t" + text;
        } else if (gap > spaceWidth) {
          line += " " + text;
        } else {
          const prevChar = line[line.length - 1];
          const currChar = text[0];
          const isJoiningBoundary =
            (prevChar && /[\u0900-\u097F]/.test(prevChar) && /[\u0900-\u097F]/.test(currChar)) ||
            gap < 0.8;
          line += isJoiningBoundary ? text : " " + text;
        }
      }
      prevEnd = tok.x + (tok.width || text.length * tok.height * 0.45);
    }
    if (line.trim()) {
      lines.push(line.trim());
    }
  }
  return lines;
}

function needsOcrFallback(rawText) {
  const compact = String(rawText || "").replace(/\s+/g, "");
  if (compact.length < 20) return true;
  if (/[\u0000\uFFFD]/.test(rawText)) return true;
  if (/(?:^|[\s\t(\[])\u093F[\u0915-\u0939]/.test(rawText)) return true;
  return false;
}

function extractExactDobFromTextLines(lines) {
  for (const line of lines) {
    const m = line.match(/जन्म[^\d\t]*(\d{1,2}\s*[-/.]\s*\d{1,2}\s*[-/.]\s*\d{4})/);
    if (m) {
      const parts = m[1].match(/(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{4})/);
      if (parts) {
        return `${parts[1].padStart(2, "0")}/${parts[2].padStart(2, "0")}/${parts[3]}`;
      }
    }
  }
  return "";
}

async function getOcrWorker(onProgress) {
  if (cachedWorker) return cachedWorker;
  const worker = await Tesseract.createWorker("hin", 1, {
    workerPath: new URL("./tesseract/worker.min.js", import.meta.url).href,
    corePath: new URL("./tesseract/tesseract-core-simd-lstm.wasm.js", import.meta.url).href,
    langPath: new URL("./tesseract/lang", import.meta.url).href,
    workerBlobURL: false,
    gzip: false,
    logger: (m) => {
      if (onProgress && m?.status) {
        onProgress(m);
      }
    },
  });
  await worker.setParameters({
    tessedit_pageseg_mode: Tesseract.PSM.SINGLE_COLUMN,
  });
  cachedWorker = worker;
  return worker;
}

function preprocessCanvasForOcr(canvas) {
  const ctx = canvas.getContext("2d", { alpha: false, willReadFrequently: true });
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const { data, width, height } = imgData;

  // 1. Whiten light/medium gray table headers and page backgrounds
  for (let i = 0; i < data.length; i += 4) {
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    if (lum > 155) {
      data[i] = 255;
      data[i + 1] = 255;
      data[i + 2] = 255;
    }
  }

  const isBorderDark = (idx) => {
    const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
    return lum <= 155;
  };

  // 2. Erase long horizontal table borders (safe threshold well above any Hindi word shirorekha)
  const minHorizRun = Math.max(150, Math.round(width * 0.10));
  for (let y = 0; y < height; y++) {
    let runStart = -1;
    for (let x = 0; x <= width; x++) {
      const dark = x < width && isBorderDark((y * width + x) * 4);
      if (dark && runStart === -1) runStart = x;
      if (!dark && runStart !== -1) {
        if (x - runStart >= minHorizRun) {
          for (let k = runStart; k < x; k++) {
            const p = (y * width + k) * 4;
            data[p] = 255;
            data[p + 1] = 255;
            data[p + 2] = 255;
          }
        }
        runStart = -1;
      }
    }
  }

  // 3. Erase long vertical outer table/photo borders while preserving short column dividers
  const minVertRun = Math.max(70, Math.round(height * 0.032));
  for (let x = 0; x < width; x++) {
    let runStart = -1;
    for (let y = 0; y <= height; y++) {
      const dark = y < height && isBorderDark((y * width + x) * 4);
      if (dark && runStart === -1) runStart = y;
      if (!dark && runStart !== -1) {
        if (y - runStart >= minVertRun) {
          for (let k = runStart; k < y; k++) {
            const p = (k * width + x) * 4;
            data[p] = 255;
            data[p + 1] = 255;
            data[p + 2] = 255;
          }
        }
        runStart = -1;
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
}

async function runOcrOnPdfPages(pdfDoc, onStatus) {
  if (onStatus) onStatus("Initializing offline Hindi OCR (first load caches ~5.5 MB)...");
  const worker = await getOcrWorker((m) => {
    if (m.status === "recognizing text" && onStatus) {
      onStatus(`Running Hindi OCR (${Math.round((m.progress || 0) * 100)}%)...`);
    }
  });

  const maxPages = Math.min(pdfDoc.numPages, 3);
  const ocrLines = [];
  for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
    if (onStatus) onStatus(`Scanning PDF page ${pageNum} of ${maxPages}...`);
    const page = await pdfDoc.getPage(pageNum);
    const baseVp = page.getViewport({ scale: 1 });
    const targetScale = Math.min(3.0, Math.max(2.2, 2000 / Math.max(baseVp.width, 400)));
    const viewport = page.getViewport({ scale: targetScale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const ctx = canvas.getContext("2d", { alpha: false, willReadFrequently: true });
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    preprocessCanvasForOcr(canvas);

    const { data } = await worker.recognize(canvas);
    const pageLines = String(data?.text || "")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    ocrLines.push(...pageLines);
  }
  return ocrLines;
}

export async function extractPdfAndParse(arrayBuffer, onStatus) {
  const bytes = new Uint8Array(arrayBuffer);
  const loadingTask = pdfjsLib.getDocument({
    data: bytes,
    useWorkerFetch: false,
    isEvalSupported: false,
  });

  let pdfDoc = null;
  try {
    pdfDoc = await loadingTask.promise;
    const textLines = [];
    for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);
      const content = await page.getTextContent();
      textLines.push(...reconstructLinesFromItems(content.items || []));
    }

    const rawText = textLines.join("\n");
    if (!needsOcrFallback(rawText)) {
      const parsed = window.EDistParser.parseLines(textLines);
      return { parsed, usedOcr: false };
    }

    const exactDob = extractExactDobFromTextLines(textLines);
    const ocrLines = await runOcrOnPdfPages(pdfDoc, onStatus);
    const parsed = window.EDistParser.parseLines(ocrLines);
    if (exactDob) {
      parsed.fields.dob = exactDob;
      const keys = Object.keys(parsed.fields);
      parsed.meta.missingKeys = keys.filter((k) => !parsed.fields[k]);
      parsed.meta.filledCount = keys.length - parsed.meta.missingKeys.length;
    }
    return { parsed, usedOcr: true };
  } finally {
    if (pdfDoc) {
      await pdfDoc.destroy();
    }
  }
}
