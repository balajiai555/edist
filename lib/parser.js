(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.EDistParser = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const EMPTY_PLACEHOLDERS = new Set(["", "-", "--", "---", "na", "n/a", "nil", "none", "null"]);

  function stripZeroWidth(str, keepZwj = false) {
    if (!str) return "";
    const pattern = keepZwj ? /[\u200B\u200C\uFEFF\u00AD]/g : /[\u200B-\u200D\uFEFF\u00AD]/g;
    return String(str).replace(pattern, "").replace(/\u00a0/g, " ");
  }

  function normalizeWhitespace(str) {
    return stripZeroWidth(str, true)
      .replace(/[ \t]+/g, " ")
      .trim();
  }

  function cleanValue(raw) {
    if (!raw) return "";
    let s = stripZeroWidth(raw, true)
      .replace(/\s+/g, " ")
      .trim();
    s = s
      .replace(/^[:\-–—|.\s]+/, "")
      .replace(/(?:\s+[.]+|[.]{2,}|[\s|।]+)$/, "")
      .trim();
    if (EMPTY_PLACEHOLDERS.has(s.toLowerCase())) return "";
    return s;
  }

  /**
   * When e-District joins Hindi and English with "/" (e.g., "सलिता देवी/Salita Devi"
   * or OCR-mangled right side "सलिता देवी/58॥एव 06५४"), return only the Hindi part.
   */
  function pickHindiPart(raw) {
    const val = cleanValue(raw);
    if (!val || !val.includes("/")) return val;

    const parts = val
      .split("/")
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length <= 1) return val;

    const hasDevanagari = (s) => /[\u0900-\u097F]/.test(s);
    const isPureDevanagariWords = (s) =>
      hasDevanagari(s) && /^[\u0900-\u097F\s.]+$/.test(s) && !/[॥०-९]/.test(s);
    const looksLikeNonHindiHalf = (s) =>
      /[A-Za-z0-9०-९॥§|~`^?#*!;']/.test(s);

    const pureHindi = parts.filter((p) => isPureDevanagariWords(p));
    const otherHalfNoiseOrEnglish = parts.some((p) => looksLikeNonHindiHalf(p));

    if (pureHindi.length > 0 && otherHalfNoiseOrEnglish) {
      return pureHindi.join(" / ");
    }

    const anyHindi = parts.filter((p) => hasDevanagari(p) && !/[A-Za-z]/.test(p));
    if (anyHindi.length > 0 && parts.some((p) => /[A-Za-z]/.test(p))) {
      return anyHindi[0];
    }

    return val;
  }

  function normalizeDob(raw) {
    const v = cleanValue(raw);
    if (!v) return "";
    const m = v.match(/(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{2,4})/);
    if (!m) return v;
    const dd = m[1].padStart(2, "0");
    const mm = m[2].padStart(2, "0");
    const yyyy = m[3].length === 2 ? `19${m[3]}` : m[3];
    return `${dd}/${mm}/${yyyy}`;
  }

  function detectCertificateType(text) {
    const norm = stripZeroWidth(text, false).replace(/\s+/g, " ");
    if (/निवास\s*प्रमाण/i.test(norm) || /domicile/i.test(norm)) {
      return { type: "domicile", label: "निवास प्रमाण-पत्र (Domicile)" };
    }
    if (/आय\s*प्रमाण/i.test(norm) || /income\s*certificate/i.test(norm)) {
      return { type: "income", label: "आय प्रमाण-पत्र (Income)" };
    }
    if (/जाति\s*प्रमाण/i.test(norm) || /caste\s*certificate/i.test(norm)) {
      return { type: "caste", label: "जाति प्रमाण-पत्र (Caste)" };
    }
    return { type: "unknown", label: "e-District Form" };
  }

  /**
   * Known e-District label definitions for line & multi-column scanning.
   * Ordered by specificity so longer/compound labels always match first.
   */
  const LABEL_SPECS = [
    // Stop-only markers (prevent bleeding into neighboring columns or status notices)
    { key: "_stop", regex: /(?:आवेदन\s*संख्या|आव[ेॆ]दन\s*तिथि|आवेदन\s*अभी\s*तक|मोबा[इई]ल\s*नम्बर|मोबा[इई]ल\s*नं\.?|निवास\s*की\s*अवधि|प्रमाण[\s-]*पत्र\s*बनवाने\s*का\s*कारण|क्या\s*इससे\s*पूर्व|राशन\s*कार्ड\s*संख्या|परिवार\s*आई\.?डी|फैमिली\s*आई\.?डी|संलग्नकों?\s*की\s*संख्या|संलग्नकों?\s*का\s*विवरण|परिवार\s*के\s*सदस्य\s*का\s*नाम|परिवार\s*के\s*सदस्यों|परिवार\s*का\s*विवरण|परिवार\s*की\s*(?:समस्त\s*स्रोतों\s*से\s*)?कुल\s*(?:वार्षिक\s*)?आय|कुल\s*वार्षिक\s*आय|वार्षिक\s*आय|आय\s*का\s*स्रोत|आय\s*निर्धारण\s*हेतु|कृषि\s*भूमि\s*का\s*विवरण|क्षेत्रफल\s*\([^)]+\)|व्यवसाय\s*से\s*आय(?:\s*\(\s*वार्षिक\s*\))?|प्रमाण[\s-]*पत्र\s*का\s*प्रकार|निस्तारण\s*की\s*तिथि|अंग्रेजी\s*में\s*नाम|प्रार्थी\s*का\s*नाम\s*\(\s*अंग्रेजी\s*\))/ },

    // Target applicant fields
    { key: "name", regex: /(?:प्रार्थी|आवेदक)\s*का\s*नाम\s*(?:\(\s*हिन्दी\s*\))?/ },
    { key: "name", regex: /(?<=^|\t)\s*नाम(?=\s*(?:\t|$|[:\-–])|\s+[\u0900-\u097F])/ },
    { key: "fname", regex: /(?:पिता\s*\/\s*पति\s*(?:\/\s*संरक्षक)?|पिता|पति|संरक्षक)\s*का\s*नाम/ },
    { key: "mname", regex: /माता\s*का\s*नाम/ },
    { key: "dob", regex: /(?:(?:प्रार्थी|आवेदक)\s*की\s*)?जन्म\s*तिथि/ },
    { key: "birthplace", regex: /(?:(?:प्रार्थी|आवेदक)\s*का\s*)?जन्म\s*(?:का\s*)?स्थान/ },
    { key: "business", regex: /(?:(?:प्रार्थी|आवेदक)\s*का\s*)?व्यवसाय/ },
    { key: "castPair", regex: /(?:(?:\d+\.)?\d+\)\s*)?श्रेणी\s*[\/|।]\s*जाति/ },
    { key: "subcast", regex: /(?:(?:\d+\.)?\d+\)\s*)?उप[\s-]*जाति/ },
    { key: "cast", regex: /(?:(?<=^|\t|\)|\|)\s*जाति(?!\s*प्रमाण)|(?:^|[\s\t|])जाति\s*[:\-–])/ },

    // Address fields (e-District numbered 3.1..3.6 or plain table labels)
    { key: "houseNo", regex: /(?:(?:\d+\.)?\d+\)\s*)?मकान\s*(?:नम्बर|नं\.?|संख्या)/ },
    { key: "mohalla", regex: /(?:(?:\d+\.)?\d+\)\s*)?(?:मौहल्ला|मोहल्ला|मुहल्ला)(?:\s*\/\s*(?:ग्राम|पोस्ट))?/ },
    { key: "mohalla", regex: /(?:(?:\d+\.)?\d+\)\s*)?ग्राम\s*\/\s*(?:मौहल्ला|मोहल्ला|मुहल्ला)/ },
    // Gram: require section prefix ("3.2)ग्राम"), standalone table cell ("ग्राम\t..."), or explicit ":"
    // so "ग्राम मठिया पोस्ट बोदरवार" inside a Mohalla value cell is NOT misread as a separate label.
    { key: "gram", regex: /(?:(?:\d+\.)?\d+\)\s*ग्राम|(?:^|\t)\s*ग्राम(?=\s*(?:\t|$))|(?:^|[\s\t|])ग्राम\s*[:\-–])/ },
    { key: "tehsil", regex: /(?:(?:\d+\.)?\d+\)\s*)?तहसील/ },
    { key: "district", regex: /(?:(?:\d+\.)?\d+\)\s*)?(?:जनपद|जिला)/ },
    { key: "thana", regex: /(?:(?:\d+\.)?\d+\)\s*)?थाना/ },
    { key: "fullAddress", regex: /(?:वर्तमान\s*पता|स्थायी\s*पता|स्थाई\s*पता|निवास\s*स्थान\s*का\s*विवरण|निवास\s*स्थान)/ },
  ];

  function findLabelMatchesInLine(line) {
    const matches = [];
    for (const spec of LABEL_SPECS) {
      const re = new RegExp(spec.regex.source, "gi");
      let m;
      while ((m = re.exec(line)) !== null) {
        let start = m.index;
        let text = m[0];
        // If match began with a leading "\t", advance start past the tab
        if (text.startsWith("\t")) {
          start += 1;
          text = text.slice(1);
        }
        const leadingSpace = text.match(/^\s+/);
        if (leadingSpace) {
          start += leadingSpace[0].length;
          text = text.slice(leadingSpace[0].length);
        }
        const end = start + text.length;
        if (end <= start) continue;

        // Avoid overlapping an already-matched longer/earlier label
        const overlaps = matches.some(
          (prev) => !(end <= prev.start || start >= prev.end)
        );
        if (!overlaps) {
          matches.push({ key: spec.key, start, end, label: text });
        }
      }
    }
    matches.sort((a, b) => a.start - b.start);
    return matches;
  }

  function extractFieldsFromLines(rawLines) {
    const extracted = {
      relationLabel: "",
      name: "",
      rawName: "",
      fname: "",
      mname: "",
      dob: "",
      business: "",
      birthplace: "",
      cast: "",
      subcast: "",
      houseNo: "",
      gram: "",
      mohalla: "",
      tehsil: "",
      district: "",
      thana: "",
      fullAddress: "",
    };

    const lines = rawLines
      .map((l) =>
        stripZeroWidth(l, false)
          .replace(/\s*\|\s*/g, "\t")
          .replace(/[ ]+/g, " ")
          .trim()
      )
      .filter(Boolean);

    // Join lines occasionally when a label ends at line end and value appears alone on the next line
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const matches = findLabelMatchesInLine(line);
      if (matches.length === 0) continue;

      for (let idx = 0; idx < matches.length; idx++) {
        const curr = matches[idx];
        if (curr.key === "_stop") continue;

        const nextStart = idx + 1 < matches.length ? matches[idx + 1].start : line.length;
        let val = line.slice(curr.end, nextStart);
        val = val.replace(/\t+/g, " ");
        val = cleanValue(val);

        // If this was the last label on the line and its value was empty, check next line if it has no label
        if (!val && idx === matches.length - 1 && i + 1 < lines.length) {
          const nextLine = lines[i + 1];
          const nextMatches = findLabelMatchesInLine(nextLine);
          if (nextMatches.length === 0 && !/^\d+\.\d*\)/.test(nextLine)) {
            const candidate = cleanValue(nextLine.replace(/\t+/g, " "));
            // Skip red pending notice or boilerplate paragraphs
            if (candidate && candidate.length <= 80 && !/आवेदन\s+अभी\s+तक|जन\s+सेवा\s+केंद्र/.test(candidate)) {
              val = candidate;
            }
          }
        }

        if (!val) continue;

        if (curr.key === "name") {
          if (!extracted.rawName) extracted.rawName = val;
          if (!extracted.name) extracted.name = pickHindiPart(val);
        } else if (curr.key === "fname") {
          if (!extracted.relationLabel && /^पति(?:\s|$)/.test(curr.label.trim())) {
            extracted.relationLabel = "पति";
          }
          if (!extracted.fname) extracted.fname = pickHindiPart(val);
        } else if (curr.key === "castPair") {
          if (val.includes("/")) {
            const parts = val.split("/").map((p) => cleanValue(p)).filter(Boolean);
            if (parts[0] && !extracted.cast) extracted.cast = pickHindiPart(parts[0]);
            if (parts[1] && !extracted.subcast) extracted.subcast = pickHindiPart(parts.slice(1).join("/"));
          } else if (!extracted.cast) {
            extracted.cast = pickHindiPart(val);
          }
        } else if (curr.key === "dob") {
          if (!extracted.dob) extracted.dob = normalizeDob(val);
        } else if (!extracted[curr.key]) {
          extracted[curr.key] = pickHindiPart(val);
        }
      }
    }

    return extracted;
  }

  /**
   * Convert an HTML Document into column-aware lines without duplicating nested tables.
   */
  function extractLinesFromDoc(doc) {
    const lines = [];
    let current = "";

    function flush() {
      const cleaned = current.replace(/[ ]+/g, " ").replace(/\t+$/g, "").trim();
      if (cleaned) lines.push(cleaned);
      current = "";
    }

    function walk(node) {
      if (!node) return;
      if (node.nodeType === 3) {
        current += node.nodeValue || "";
        return;
      }
      if (node.nodeType !== 1) return;

      const tag = node.tagName ? node.tagName.toUpperCase() : "";
      if (tag === "SCRIPT" || tag === "STYLE" || tag === "NOSCRIPT" || tag === "MARQUEE") {
        return;
      }
      // Skip final submit / edit control bar in e-District preview
      if (node.id && /^UCFinalSubmit/i.test(node.id)) return;
      if (node.classList && node.classList.contains("a")) return;

      if (tag === "BR" || tag === "HR") {
        flush();
        return;
      }

      const isBlock =
        tag === "TR" ||
        tag === "P" ||
        tag === "DIV" ||
        tag === "LI" ||
        tag === "H1" ||
        tag === "H2" ||
        tag === "H3" ||
        tag === "H4";

      if (isBlock) flush();

      for (const child of node.childNodes) {
        walk(child);
      }

      if (tag === "TD" || tag === "TH") {
        if (current && !current.endsWith("\t")) {
          current += "\t";
        }
      } else if (isBlock) {
        flush();
      }
    }

    walk(doc.body || doc.documentElement);
    flush();
    return lines;
  }

  function queryBySuffixes(doc, suffixes, excludeSubstrings = []) {
    const all = doc.querySelectorAll("[id]");
    for (const suffix of suffixes) {
      const lowerSuffix = suffix.toLowerCase();
      for (const el of all) {
        const idLower = (el.id || "").toLowerCase();
        if (!idLower.endsWith(lowerSuffix)) continue;
        if (excludeSubstrings.some((ex) => idLower.includes(ex))) continue;
        const val = cleanValue(el.textContent || "");
        if (val) return val;
      }
    }
    return "";
  }

  function extractFromHtmlIds(doc) {
    const rawName = queryBySuffixes(
      doc,
      ["_lblname_h", "_name_h", "_lblname", "_name"],
      ["mother", "father", "husb", "fname", "mname", "file"]
    );
    const relationLabel = queryBySuffixes(doc, ["_label3", "_label2", "_lblrel", "_rel"]);
    const fname = queryBySuffixes(doc, ["_fat_husb", "_fathername", "_husbandname", "_fname", "_lblfather"]);
    const mname = queryBySuffixes(doc, ["_mothername", "_mname", "_lblmother"]);
    const dob = queryBySuffixes(doc, ["_dob", "_lbldob"]);
    const birthplace = queryBySuffixes(doc, ["_birthplace", "_pob", "_lblbirthplace"]);
    const houseNo = queryBySuffixes(doc, ["_address", "_houseno", "_hno", "_makan"]);
    const gram = queryBySuffixes(doc, ["_pgram", "_gram", "_cgram", "_village"]);
    const mohalla = queryBySuffixes(doc, ["_pmohalla", "_mohalla", "_cmohalla", "_locality"]);
    const tehsil = queryBySuffixes(doc, ["_tehsil", "_ptehsil", "_ctehsil"]);
    const district = queryBySuffixes(doc, ["_district", "_pdistrict", "_cdistrict"]);
    const thana = queryBySuffixes(doc, ["_thana", "_pthana", "_cthana", "_policestation"]);
    const business = queryBySuffixes(
      doc,
      ["_business", "_occupation", "_vyavsay", "_lbloccupation"],
      ["grdmember"]
    );
    const subcast = queryBySuffixes(doc, ["_subcaste", "_subcast", "_subc", "_lblsubcaste", "_upjati"]);
    const cast = queryBySuffixes(doc, ["_caste", "_cast", "_lblcaste"], ["subcast", "castepath"]);

    return {
      relationLabel,
      rawName,
      name: pickHindiPart(rawName),
      fname: pickHindiPart(fname),
      mname: pickHindiPart(mname),
      dob: normalizeDob(dob),
      birthplace: pickHindiPart(birthplace),
      houseNo: pickHindiPart(houseNo),
      gram: pickHindiPart(gram),
      mohalla: pickHindiPart(mohalla),
      tehsil: pickHindiPart(tehsil),
      district: pickHindiPart(district),
      thana: pickHindiPart(thana),
      business: pickHindiPart(business),
      cast: pickHindiPart(cast),
      subcast: pickHindiPart(subcast),
    };
  }

  /**
   * Decode MHTML ("Webpage, Single File") into its inner HTML document string.
   */
  function extractHtmlFromMhtml(mhtmlText) {
    const boundaryMatch = mhtmlText.match(/boundary="?([^"\r\n;]+)"?/i);
    const parts = boundaryMatch
      ? mhtmlText.split("--" + boundaryMatch[1])
      : [mhtmlText];

    for (const part of parts) {
      if (!/content-type:\s*text\/html/i.test(part)) continue;
      const splitIdx = part.search(/\r?\n\r?\n/);
      if (splitIdx === -1) continue;
      const headers = part.slice(0, splitIdx);
      let body = part.slice(splitIdx).replace(/^\r?\n\r?\n/, "");
      if (/content-transfer-encoding:\s*quoted-printable/i.test(headers)) {
        body = decodeQuotedPrintableUtf8(body);
      } else if (/content-transfer-encoding:\s*base64/i.test(headers)) {
        try {
          const bin = atob(body.replace(/\s+/g, ""));
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          body = new TextDecoder("utf-8").decode(bytes);
        } catch (_e) {
          // keep original body
        }
      }
      return body;
    }
    return mhtmlText;
  }

  function decodeQuotedPrintableUtf8(input) {
    const joined = input.replace(/=\r?\n/g, "");
    const bytes = [];
    for (let i = 0; i < joined.length; i++) {
      if (joined[i] === "=" && /^[0-9A-Fa-f]{2}$/.test(joined.slice(i + 1, i + 3))) {
        bytes.push(parseInt(joined.slice(i + 1, i + 3), 16));
        i += 2;
      } else {
        const ch = joined.charCodeAt(i);
        if (ch < 128) {
          bytes.push(ch);
        } else {
          const encoded = new TextEncoder().encode(joined[i]);
          for (const b of encoded) bytes.push(b);
        }
      }
    }
    return new TextDecoder("utf-8", { fatal: false }).decode(new Uint8Array(bytes));
  }

  function buildResult(certInfo, merged) {
    // Compose Residence (niwas) and Vill/Place (address -> स्थान) cleanly
    const house = cleanValue(merged.houseNo);
    const gram = cleanValue(merged.gram);
    const mohalla = cleanValue(merged.mohalla);
    const district = cleanValue(merged.district);
    const fullAddr = cleanValue(merged.fullAddress);

    let niwas = mohalla || gram || fullAddr || house;
    if (house && mohalla && !mohalla.includes(house)) {
      niwas = `${house}, ${mohalla}`;
    } else if (house && gram && !mohalla && !gram.includes(house)) {
      niwas = `${house}, ${gram}`;
    }

    const address = gram || mohalla || district || "";

    const fields = {
      name: cleanValue(merged.name),
      fname: cleanValue(merged.fname),
      mname: cleanValue(merged.mname),
      dob: cleanValue(merged.dob),
      business: cleanValue(merged.business),
      placeofbirth: cleanValue(merged.birthplace),
      cast: cleanValue(merged.cast),
      subcast: cleanValue(merged.subcast),
      niwas: cleanValue(niwas),
      thana: cleanValue(merged.thana),
      tehsil: cleanValue(merged.tehsil),
      district: district,
      address: cleanValue(address),
    };

    const requiredKeys = Object.keys(fields);
    const missingKeys = requiredKeys.filter((k) => !fields[k]);
    const filledCount = requiredKeys.length - missingKeys.length;

    return {
      certificateType: certInfo.type,
      certificateLabel: certInfo.label,
      fields,
      meta: {
        relationLabel: cleanValue(merged.relationLabel),
        houseNo: house,
        gram,
        mohalla,
        rawName: cleanValue(merged.rawName),
        missingKeys,
        filledCount,
        totalFields: requiredKeys.length,
      },
    };
  }

  function parseHtml(htmlOrMhtml, domParserInstance) {
    let html = String(htmlOrMhtml || "");
    if (/MIME-Version:/i.test(html.slice(0, 1000)) && /Content-Type:\s*text\/html/i.test(html)) {
      html = extractHtmlFromMhtml(html);
    }

    const ParserCtor =
      domParserInstance ||
      (typeof DOMParser !== "undefined" ? new DOMParser() : null);
    if (!ParserCtor) {
      throw new Error("DOMParser is not available in this environment.");
    }

    const doc = ParserCtor.parseFromString(html, "text/html");
    const byIds = extractFromHtmlIds(doc);
    const lines = extractLinesFromDoc(doc);
    const byLabels = extractFieldsFromLines(lines);

    const merged = { ...byLabels };
    for (const [k, v] of Object.entries(byIds)) {
      if (v) merged[k] = v;
    }

    const certInfo = detectCertificateType(lines.join(" "));
    return buildResult(certInfo, merged);
  }

  function parseLines(lines) {
    const arr = Array.isArray(lines) ? lines : String(lines || "").split(/\r?\n/);
    const extracted = extractFieldsFromLines(arr);
    const certInfo = detectCertificateType(arr.join(" "));
    return buildResult(certInfo, extracted);
  }

  return {
    parseHtml,
    parseLines,
    pickHindiPart,
    normalizeDob,
    normalizeWhitespace,
    extractLinesFromDoc,
    extractFieldsFromLines,
    detectCertificateType,
  };
});
