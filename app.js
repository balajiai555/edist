import { extractPdfAndParse } from "./lib/pdf-reader.js?v=20261213f";

const STORAGE_KEYS = {
  rememberSig: "edist_remember_sig_v1",
  sigDataUrl: "edist_saved_sig_dataurl_v1",
  inkColor: "edist_ink_color_v1",
};

const FIELD_KEYS = [
  "name",
  "fname",
  "mname",
  "dob",
  "placeofbirth",
  "business",
  "cast",
  "subcast",
  "niwas",
  "thana",
  "tehsil",
  "district",
  "address",
];

const FIELD_LABELS = {
  name: "नाम",
  fname: "पिता/पति का नाम",
  mname: "माता का नाम",
  dob: "जन्म तिथि",
  placeofbirth: "जन्म स्थान",
  business: "व्यवसाय",
  cast: "जाति",
  subcast: "उप-जाति",
  niwas: "निवास स्थान",
  thana: "थाना",
  tehsil: "तहसील",
  district: "जिला",
  address: "स्थान",
};

const DEMO_DATA = {
  name: "Balaji Cyber World",
  relation: "पुत्र/पुत्री पति",
  fname: "Balaji AI Lab",
  mname: "डेमो केंद्र",
  dob: "01/01/2000",
  business: "वेब व ऑटोमेशन सेवा",
  placeofbirth: "बोदरवार",
  cast: "सामान्य",
  subcast: "डेमो",
  niwas: "बोदरवार",
  thana: "कप्तानगंज",
  tehsil: "कप्तानगंज",
  district: "कुशीनगर",
  address: "बोदरवार, कप्तानगंज, कुशीनगर",
};

// Elements
const dropzone = document.getElementById("dropzone");
const pickFormBtn = document.getElementById("pickFormBtn");
const formFileInput = document.getElementById("formFileInput");
const uploadStatus = document.getElementById("uploadStatus");
const exportStatus = document.getElementById("exportStatus");
const demoBtn = document.getElementById("demoBtn");
const clearAllBtn = document.getElementById("clearAllBtn");
const inkSelect = document.getElementById("inkSelect");
const relationSelect = document.getElementById("f_relation");
const dateInput = document.getElementById("f_date");

const placeSwapWrap = document.getElementById("placeSwapWrap");
const useGramBtn = document.getElementById("useGramBtn");
const useDistBtn = document.getElementById("useDistBtn");

const tabDraw = document.getElementById("tabDraw");
const tabUpload = document.getElementById("tabUpload");
const drawSection = document.getElementById("drawSection");
const uploadSection = document.getElementById("uploadSection");
const sigCanvas = document.getElementById("sigCanvas");
const sigPlaceholder = document.getElementById("sigPlaceholder");
const undoSigBtn = document.getElementById("undoSigBtn");
const clearSigBtn = document.getElementById("clearSigBtn");
const sigFileInput = document.getElementById("sigFileInput");
const rememberSigChk = document.getElementById("rememberSigChk");
const clearUploadedSigBtn = document.getElementById("clearUploadedSigBtn");
const previewSignImg = document.getElementById("previewSignImg");

const downloadJpgBtn = document.getElementById("downloadJpgBtn");
const declarationSheet = document.getElementById("declarationSheet");

let lastParsedMeta = null;
let previewDemoOnly = true;
let sigMode = "draw";
let uploadedSigDataUrl = "";
let signaturePad = null;

function formatTodayDdMmYyyy() {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, "0");
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const yyyy = now.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function setStatus(el, msg, tone = "info") {
  if (!msg) {
    el.className = "status-banner";
    el.textContent = "";
    return;
  }
  el.textContent = msg;
  el.className = `status-banner show ${tone}`;
}

function getInputByKey(key) {
  return document.getElementById(`f_${key}`);
}

function getPreviewByKey(key) {
  return document.getElementById(`p_${key}`);
}

function syncFieldToPreview(key) {
  const input = getInputByKey(key);
  const preview = getPreviewByKey(key);
  if (!input || !preview) return;
  if (previewDemoOnly && key !== "date") {
    preview.textContent = DEMO_DATA[key] || "";
    return;
  }
  preview.textContent = input.value.trim();
}

function syncAllToPreview() {
  for (const key of FIELD_KEYS) {
    syncFieldToPreview(key);
  }
  syncFieldToPreview("date");
  document.getElementById("p_relation").textContent = previewDemoOnly
    ? DEMO_DATA.relation
    : relationSelect.value;
}

function setFieldHighlight(input, missing) {
  if (!input) return;
  input.classList.toggle("missing-highlight", Boolean(missing));
}

function setInkColor(color) {
  document.documentElement.style.setProperty("--ink-color", color);
  if (signaturePad) {
    signaturePad.penColor = color;
    const data = signaturePad.toData();
    if (data.length > 0) {
      for (const stroke of data) {
        stroke.penColor = color;
      }
      signaturePad.fromData(data);
      updatePreviewSignature();
    }
  }
  try {
    localStorage.setItem(STORAGE_KEYS.inkColor, color);
  } catch (_e) {
    // ignore storage restriction
  }
}

// Signature Pad Initialization & HiDPI Resize
function resizeSigCanvas() {
  if (!sigCanvas || !signaturePad) return;
  const ratio = Math.max(window.devicePixelRatio || 1, 1);
  const rect = sigCanvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;

  const existingData = signaturePad.toData();
  sigCanvas.width = Math.round(rect.width * ratio);
  sigCanvas.height = Math.round(rect.height * ratio);
  const ctx = sigCanvas.getContext("2d");
  ctx.scale(ratio, ratio);
  signaturePad.clear();
  if (existingData.length > 0) {
    signaturePad.fromData(existingData);
  }
}

function updatePreviewSignature() {
  if (sigMode === "upload") {
    if (uploadedSigDataUrl) {
      previewSignImg.src = uploadedSigDataUrl;
      previewSignImg.hidden = false;
    } else {
      previewSignImg.removeAttribute("src");
      previewSignImg.hidden = true;
    }
    return;
  }

  if (signaturePad && !signaturePad.isEmpty()) {
    sigPlaceholder.hidden = true;
    previewSignImg.src = signaturePad.toDataURL("image/png");
    previewSignImg.hidden = false;
  } else {
    sigPlaceholder.hidden = false;
    previewSignImg.removeAttribute("src");
    previewSignImg.hidden = true;
  }
}

function initSignaturePad() {
  if (typeof window.SignaturePad !== "function") return;
  signaturePad = new window.SignaturePad(sigCanvas, {
    minWidth: 1.1,
    maxWidth: 2.6,
    penColor: inkSelect.value || "#1434a4",
  });

  signaturePad.addEventListener("beginStroke", () => {
    sigPlaceholder.hidden = true;
  });
  signaturePad.addEventListener("endStroke", () => {
    updatePreviewSignature();
  });

  resizeSigCanvas();
  window.addEventListener("resize", resizeSigCanvas);
}

function switchSigTab(mode) {
  sigMode = mode;
  const isDraw = mode === "draw";
  tabDraw.classList.toggle("active", isDraw);
  tabDraw.setAttribute("aria-selected", String(isDraw));
  tabUpload.classList.toggle("active", !isDraw);
  tabUpload.setAttribute("aria-selected", String(!isDraw));
  drawSection.hidden = !isDraw;
  uploadSection.hidden = isDraw;
  if (isDraw) {
    requestAnimationFrame(resizeSigCanvas);
  }
  updatePreviewSignature();
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error || new Error("Could not read image."));
    reader.readAsDataURL(file);
  });
}

function applyParsedResult(result, usedOcr = false) {
  previewDemoOnly = false;
  lastParsedMeta = result.meta || null;

  // Clear all applicant fields first so previous applicant values never linger
  const missingLabels = [];
  let firstMissingEl = null;

  for (const key of FIELD_KEYS) {
    const input = getInputByKey(key);
    if (!input) continue;
    const val = (result.fields && result.fields[key]) || "";
    input.value = val;
    if (!val) {
      setFieldHighlight(input, true);
      missingLabels.push(FIELD_LABELS[key] || key);
      if (!firstMissingEl) firstMissingEl = input;
    } else {
      setFieldHighlight(input, false);
    }
  }

  // Auto-select relation if e-District specified "पति"
  if (result.meta?.relationLabel === "पति") {
    relationSelect.value = "पत्नी";
  } else {
    relationSelect.value = "पुत्र/पुत्री पति";
  }

  // Toggle "ग्राम / जिला" helper for स्थान
  const hasPlaceAlt = Boolean(
    result.meta?.gram &&
      result.fields?.district &&
      result.meta.gram !== result.fields.district
  );
  placeSwapWrap.hidden = !hasPlaceAlt;

  syncAllToPreview();

  const certName = usedOcr ? `${result.certificateLabel} (OCR)` : result.certificateLabel;
  const summary =
    `✅ ${certName}: ${result.meta.filledCount}/${result.meta.totalFields} फ़ील्ड भर गए` +
    (missingLabels.length > 0 ? ` • बाकी: ${missingLabels.join(", ")}` : " • सभी विवरण भर गए!");

  setStatus(uploadStatus, summary, missingLabels.length > 0 ? "warn" : "ok");

  if (firstMissingEl) {
    firstMissingEl.focus();
  }
}

async function handleUploadedFile(file) {
  if (!file) return;
  const name = (file.name || "").toLowerCase();
  const isPdf = name.endsWith(".pdf") || file.type === "application/pdf";
  const isHtml =
    name.endsWith(".html") ||
    name.endsWith(".htm") ||
    name.endsWith(".mhtml") ||
    name.endsWith(".mht") ||
    file.type.includes("html");

  if (!isPdf && !isHtml) {
    setStatus(uploadStatus, "⚠️ कृपया e-District से सेव की गई .html / .mhtml या .pdf फ़ाइल चुनें।", "err");
    return;
  }

  setStatus(uploadStatus, `⏳ ${file.name} पढ़ा जा रहा है...`, "info");

  try {
    let result;
    let usedOcr = false;

    if (isHtml) {
      const text = await file.text();
      result = window.EDistParser.parseHtml(text);
    } else {
      const buf = await file.arrayBuffer();
      const out = await extractPdfAndParse(buf, (msg) => {
        setStatus(uploadStatus, `⏳ ${msg}`, "info");
      });
      result = out.parsed;
      usedOcr = out.usedOcr;
    }

    if (!result || result.meta.filledCount === 0) {
      throw new Error(
        "इस फ़ाइल में e-District आवेदन के फ़ील्ड नहीं मिले। कृपया सही आवेदन फॉर्म (.html या .pdf) अपलोड करें।"
      );
    }

    applyParsedResult(result, usedOcr);
  } catch (err) {
    setStatus(uploadStatus, `❌ ${err?.message || "फ़ाइल पढ़ने में त्रुटि हुई।"}`, "err");
  }
}

function applyDemoData({ showStatusBanner = false } = {}) {
  previewDemoOnly = false;
  for (const key of FIELD_KEYS) {
    const input = getInputByKey(key);
    if (input) {
      input.value = DEMO_DATA[key] || "";
      setFieldHighlight(input, false);
    }
  }
  relationSelect.value = DEMO_DATA.relation;
  dateInput.value = formatTodayDdMmYyyy();
  placeSwapWrap.hidden = true;
  syncAllToPreview();
  if (showStatusBanner) {
    setStatus(uploadStatus, "ℹ️ Demo डेटा भरा गया है — अपना असली फॉर्म अपलोड करने पर यह अपने-आप बदल जाएगा।", "info");
  }
}
// Export JPG with optional size budget (<= 100 KB / <= 200 KB)
function canvasToJpegBlob(canvas, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/jpeg", quality);
  });
}

async function downscaleCanvas(srcCanvas, factor) {
  const dst = document.createElement("canvas");
  dst.width = Math.max(400, Math.round(srcCanvas.width * factor));
  dst.height = Math.max(300, Math.round(srcCanvas.height * factor));
  const ctx = dst.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, dst.width, dst.height);
  ctx.drawImage(srcCanvas, 0, 0, dst.width, dst.height);
  return dst;
}

async function generateAndDownloadJpg() {
  if (typeof window.html2canvas !== "function") {
    setStatus(exportStatus, "❌ html2canvas लोड नहीं हो पाया।", "err");
    return;
  }

  const hasSig =
    (sigMode === "upload" && Boolean(uploadedSigDataUrl)) ||
    (sigMode === "draw" && signaturePad && !signaturePad.isEmpty());

  downloadJpgBtn.disabled = true;
  setStatus(
    exportStatus,
    hasSig
      ? "⏳ घोषणा-पत्र इमेज तैयार हो रही है..."
      : "⏳ इमेज तैयार हो रही है (ध्यान दें: अभी हस्ताक्षर खाली है)...",
    hasSig ? "info" : "warn"
  );

  try {
    const rawCanvas = await window.html2canvas(declarationSheet, {
      scale: 2.0,
      useCORS: true,
      backgroundColor: "#ffffff",
      windowWidth: 1200,
      onclone: (clonedDoc) => {
        const clonedSheet = clonedDoc.getElementById("declarationSheet");
        if (clonedSheet) {
          clonedSheet.classList.add("export-render");
        }
      },
    });

    // Always produce <= 100 KB (98,000 bytes safe margin for both decimal & binary KB checks)
    const limitBytes = 98000;

    let workingCanvas = rawCanvas;
    let blob = await canvasToJpegBlob(workingCanvas, 0.90);

    if (blob && blob.size > limitBytes) {
      const qualities = [0.84, 0.78, 0.72, 0.65, 0.58, 0.50, 0.42, 0.34];
      for (const q of qualities) {
        blob = await canvasToJpegBlob(workingCanvas, q);
        if (blob && blob.size <= limitBytes) break;
      }
      let scaleStep = 0;
      while (blob && blob.size > limitBytes && scaleStep < 3) {
        scaleStep += 1;
        workingCanvas = await downscaleCanvas(workingCanvas, 0.82);
        blob = await canvasToJpegBlob(workingCanvas, 0.68);
        if (blob && blob.size > limitBytes) {
          blob = await canvasToJpegBlob(workingCanvas, 0.48);
        }
      }
    }

    if (!blob) {
      throw new Error("JPG निर्माण विफल रहा।");
    }

    const applicantName = (getInputByKey("name")?.value || "ghosnapatr")
      .trim()
      .replace(/[\\/:*?"<>|]+/g, "_");
    const filename = `${applicantName || "ghosnapatr"}_ghosnapatr.jpg`;

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);

    const kb = Math.max(1, Math.round(blob.size / 1024));
    setStatus(
      exportStatus,
      `✅ डाउनलोड हो गया: ${filename} (${kb} KB)` + (hasSig ? "" : " — हस्ताक्षर जोड़ना न भूलें"),
      hasSig ? "ok" : "warn"
    );
  } catch (err) {
    setStatus(exportStatus, `❌ ${err?.message || "JPG डाउनलोड नहीं हो सका।"}`, "err");
  } finally {
    downloadJpgBtn.disabled = false;
  }
}

function wireEvents() {
  // Date default
  if (!dateInput.value.trim()) {
    dateInput.value = formatTodayDdMmYyyy();
  }

  // Restore saved ink color & saved signature if opted-in
  try {
    const savedInk = localStorage.getItem(STORAGE_KEYS.inkColor);
    if (savedInk) {
      inkSelect.value = savedInk;
      document.documentElement.style.setProperty("--ink-color", savedInk);
    }
    const remember = localStorage.getItem(STORAGE_KEYS.rememberSig) === "1";
    const savedSig = localStorage.getItem(STORAGE_KEYS.sigDataUrl);
    rememberSigChk.checked = remember;
    if (remember && savedSig) {
      uploadedSigDataUrl = savedSig;
      clearUploadedSigBtn.hidden = false;
      switchSigTab("upload");
    }
  } catch (_e) {
    // ignore storage errors
  }

  // Input listeners -> live preview
  for (const key of [...FIELD_KEYS, "date"]) {
    const input = getInputByKey(key);
    if (!input) continue;
    input.addEventListener("input", () => {
      if (previewDemoOnly && key !== "date") {
        previewDemoOnly = false;
        syncAllToPreview();
      }
      if (input.value.trim()) {
        setFieldHighlight(input, false);
      }
      syncFieldToPreview(key);
    });
  }

  relationSelect.addEventListener("change", () => {
    if (previewDemoOnly) {
      previewDemoOnly = false;
    }
    syncAllToPreview();
  });
  inkSelect.addEventListener("change", () => setInkColor(inkSelect.value));

  // Quick-fill chips
  document.querySelectorAll("button.chip[data-fill-key]").forEach((chip) => {
    chip.addEventListener("click", () => {
      const key = chip.dataset.fillKey;
      const val = chip.dataset.val;
      const input = getInputByKey(key);
      if (input) {
        if (previewDemoOnly) {
          previewDemoOnly = false;
          syncAllToPreview();
        }
        input.value = val;
        setFieldHighlight(input, false);
        syncFieldToPreview(key);
      }
    });
  });

  // Place swap buttons (ग्राम / जिला)
  useGramBtn.addEventListener("click", () => {
    const addr = getInputByKey("address");
    const val = lastParsedMeta?.gram || lastParsedMeta?.mohalla || "";
    if (addr && val) {
      addr.value = val;
      setFieldHighlight(addr, false);
      syncFieldToPreview("address");
    }
  });

  useDistBtn.addEventListener("click", () => {
    const addr = getInputByKey("address");
    const dist = getInputByKey("district")?.value.trim();
    if (addr && dist) {
      addr.value = dist;
      setFieldHighlight(addr, false);
      syncFieldToPreview("address");
    }
  });

  // Dropzone & file picker
  pickFormBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    formFileInput.value = "";
    formFileInput.click();
  });

  dropzone.addEventListener("click", () => {
    formFileInput.value = "";
    formFileInput.click();
  });

  dropzone.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      formFileInput.value = "";
      formFileInput.click();
    }
  });

  formFileInput.addEventListener("change", () => {
    const file = formFileInput.files?.[0];
    if (file) handleUploadedFile(file);
  });

  dropzone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropzone.classList.add("dragover");
  });

  dropzone.addEventListener("dragleave", () => {
    dropzone.classList.remove("dragover");
  });

  dropzone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropzone.classList.remove("dragover");
    const file = e.dataTransfer?.files?.[0];
    if (file) handleUploadedFile(file);
  });

  // Demo & Reset
  demoBtn.addEventListener("click", () => {
    applyDemoData({ showStatusBanner: true });
  });

  clearAllBtn.addEventListener("click", () => {
    previewDemoOnly = false;
    lastParsedMeta = null;
    for (const key of FIELD_KEYS) {
      const input = getInputByKey(key);
      if (input) {
        input.value = "";
        setFieldHighlight(input, false);
      }
    }
    relationSelect.value = "पुत्र/पुत्री पति";
    dateInput.value = formatTodayDdMmYyyy();
    placeSwapWrap.hidden = true;
    if (signaturePad) signaturePad.clear();
    updatePreviewSignature();
    syncAllToPreview();
    setStatus(uploadStatus, "");
    setStatus(exportStatus, "");
  });

  // Signature controls
  tabDraw.addEventListener("click", () => switchSigTab("draw"));
  tabUpload.addEventListener("click", () => switchSigTab("upload"));

  clearSigBtn.addEventListener("click", () => {
    if (signaturePad) signaturePad.clear();
    updatePreviewSignature();
  });

  undoSigBtn.addEventListener("click", () => {
    if (!signaturePad) return;
    const data = signaturePad.toData();
    if (data.length > 0) {
      data.pop();
      signaturePad.fromData(data);
      updatePreviewSignature();
    }
  });

  sigFileInput.addEventListener("change", async () => {
    const file = sigFileInput.files?.[0];
    if (!file) return;
    uploadedSigDataUrl = await readFileAsDataUrl(file);
    clearUploadedSigBtn.hidden = false;
    updatePreviewSignature();
    if (rememberSigChk.checked) {
      try {
        localStorage.setItem(STORAGE_KEYS.sigDataUrl, uploadedSigDataUrl);
      } catch (_e) {
        // ignore quota errors
      }
    }
  });

  rememberSigChk.addEventListener("change", () => {
    try {
      localStorage.setItem(STORAGE_KEYS.rememberSig, rememberSigChk.checked ? "1" : "0");
      if (rememberSigChk.checked && uploadedSigDataUrl) {
        localStorage.setItem(STORAGE_KEYS.sigDataUrl, uploadedSigDataUrl);
      } else if (!rememberSigChk.checked) {
        localStorage.removeItem(STORAGE_KEYS.sigDataUrl);
      }
    } catch (_e) {
      // ignore storage errors
    }
  });

  clearUploadedSigBtn.addEventListener("click", () => {
    uploadedSigDataUrl = "";
    sigFileInput.value = "";
    clearUploadedSigBtn.hidden = true;
    try {
      localStorage.removeItem(STORAGE_KEYS.sigDataUrl);
    } catch (_e) {
      // ignore
    }
    updatePreviewSignature();
  });

  // Exports
  downloadJpgBtn.addEventListener("click", generateAndDownloadJpg);
}

initSignaturePad();
wireEvents();
syncAllToPreview();
