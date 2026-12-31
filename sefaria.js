/* ===================================================
   SEFARIA API CLIENT, CACHE & DIBUR HAMATCHIL MATCHER
   Primary data source: Sefaria public API (CORS-open, works locally).
   Local data/ folder is only used as automatic offline fallback,
   so data/ can be safely removed before deployment without breaking anything.
   =================================================== */

const SefariaService = (() => {
  const API_BASE = "https://www.sefaria.org/api";
  const CACHE_PREFIX = "bm-sef-v1:";
  const CACHE_INDEX_KEY = "bm-sef-v1-index";
  const MAX_STORED_ENTRIES = 45;
  const MAX_STORED_CHARS = 1800000; // ~1.8 MB safe cap so user notes are never affected
  const CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

  const memCache = new Map();
  const inflight = new Map();

  /* ---------- Cache (Memory + safe LRU localStorage) ---------- */
  function readCacheIndex() {
    try {
      const arr = JSON.parse(localStorage.getItem(CACHE_INDEX_KEY) || "[]");
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  function writeCacheIndex(arr) {
    try {
      localStorage.setItem(CACHE_INDEX_KEY, JSON.stringify(arr));
    } catch {}
  }

  function cacheGet(key) {
    if (memCache.has(key)) {
      return { hit: true, value: memCache.get(key) };
    }
    try {
      const raw = localStorage.getItem(CACHE_PREFIX + key);
      if (!raw) return { hit: false, value: null };
      const parsed = JSON.parse(raw);
      if (!parsed || (parsed.t && Date.now() - parsed.t > CACHE_TTL_MS)) {
        localStorage.removeItem(CACHE_PREFIX + key);
        return { hit: false, value: null };
      }
      memCache.set(key, parsed.v);
      return { hit: true, value: parsed.v };
    } catch {
      return { hit: false, value: null };
    }
  }

  function cacheSet(key, value) {
    memCache.set(key, value);
    try {
      const payload = JSON.stringify({ t: Date.now(), v: value });
      if (payload.length > 350000) return; // keep huge blobs in memory only
      let index = readCacheIndex().filter(e => e.k !== key);
      let totalChars = index.reduce((sum, e) => sum + (e.s || 0), 0);
      while (index.length >= MAX_STORED_ENTRIES || totalChars + payload.length > MAX_STORED_CHARS) {
        const oldest = index.shift();
        if (!oldest) break;
        totalChars -= oldest.s || 0;
        try { localStorage.removeItem(CACHE_PREFIX + oldest.k); } catch {}
      }
      localStorage.setItem(CACHE_PREFIX + key, payload);
      index.push({ k: key, s: payload.length, t: Date.now() });
      writeCacheIndex(index);
    } catch {
      // If quota exceeded, evict half of our cache entries quietly
      try {
        const index = readCacheIndex();
        const drop = index.splice(0, Math.max(5, Math.ceil(index.length / 2)));
        for (const d of drop) localStorage.removeItem(CACHE_PREFIX + d.k);
        writeCacheIndex(index);
      } catch {}
    }
  }

  /* ---------- Hebrew Normalization & Gematria ---------- */
  const GEMATRIA = {
    "א": 1, "ב": 2, "ג": 3, "ד": 4, "ה": 5, "ו": 6, "ז": 7, "ח": 8, "ט": 9,
    "י": 10, "כ": 20, "ך": 20, "ל": 30, "מ": 40, "ם": 40, "נ": 50, "ן": 50,
    "ס": 60, "ע": 70, "פ": 80, "ף": 80, "צ": 90, "ץ": 90,
    "ק": 100, "ר": 200, "ש": 300, "ת": 400
  };

  function normHe(str) {
    return String(str || "")
      .replace(/[\u0591-\u05BD\u05BF-\u05C7]/g, "")
      .replace(/[\u05BE\-_/\\.,;:!?()[\]{}׃׀–—]/g, " ")
      .replace(/[׳״'"“”‘’`´]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function parseHebrewDaf(label) {
    // Converts e.g. "דף ב׳ ע״א" -> "2a", "דף כ״ה ע״ב" -> "25b"
    const s = String(label || "").trim();
    const m = s.match(/דף\s+([א-ת׳״'"]+)\s+ע[״"]?([אב])/);
    if (!m) return null;
    let num = 0;
    for (const ch of m[1]) {
      if (GEMATRIA[ch]) num += GEMATRIA[ch];
    }
    if (!num) return null;
    return num + (m[2] === "ב" ? "b" : "a");
  }

  function toSefariaSlug(str) {
    return String(str || "").trim().replace(/\s+/g, "_");
  }

  function chapterRef(part, chapter) {
    const base = toSefariaSlug(part.id);
    if (part.kind === "bavli") {
      const daf = parseHebrewDaf(part.labels?.[chapter - 1]);
      if (daf) return base + "." + daf;
      const num = Math.floor((chapter - 1) / 2) + 2;
      const side = (chapter - 1) % 2 === 0 ? "a" : "b";
      return base + "." + num + side;
    }
    return base + "." + chapter;
  }

  function unitRef(part, chapter, verse, coord) {
    const chRef = chapterRef(part, chapter);
    if (part.kind === "bavli") {
      return chRef + "." + verse;
    }
    if (part.kind === "yerushalmi" && Array.isArray(coord) && coord.length >= 2) {
      return chRef + "." + (coord[0] + 1) + "." + (coord[1] + 1);
    }
    return chRef + "." + verse;
  }

  /* ---------- HTML Cleaning & Leading <b> Extraction ---------- */
  const htmlDecoder = document.createElement("textarea");
  function decodeEntities(str) {
    if (!str || !str.includes("&")) return str || "";
    htmlDecoder.innerHTML = str;
    return htmlDecoder.value;
  }

  function cleanSefariaHtml(raw) {
    if (raw == null) return "";
    let s = String(raw);
    // Remove inline footnote popups & markers
    s = s.replace(/<i\s+class=["']footnote["'][^>]*>[\s\S]*?<\/i>/gi, "");
    s = s.replace(/<sup\s+class=["']footnote-marker["'][^>]*>[\s\S]*?<\/sup>/gi, "");
    s = s.replace(/<br\s*\/?>/gi, "\n");
    s = s.replace(/<\/p>/gi, "\n");
    s = s.replace(/<[^>]+>/g, "");
    s = decodeEntities(s);
    s = s.replace(/\u00A0/g, " ");
    s = s.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").replace(/[ \t]{2,}/g, " ");
    return s.trim();
  }

  function parseRichParagraph(rawHtml) {
    // Preserves explicit leading <b>...</b> dibur hamatchil length if Sefaria provided one
    const raw = String(rawHtml || "").trim();
    const cleaned = cleanSefariaHtml(raw);
    if (!cleaned) return { text: "", explicitDhEnd: 0 };

    // Check if paragraph starts with optional short label (like "גמרא: ") followed by <b>...</b>
    const m = raw.match(/^((?:\s|\[[^\]]+\]|(?:גמרא|גמר['׳]|גמ['׳]|מתני['׳]|במתני['׳]|במשנה|משנה|פרק\s+\S+)\s*[:.]?\s*){0,2})<(?:b|strong)\b[^>]*>([\s\S]*?)<\/(?:b|strong)>/i);
    if (m) {
      const prefixClean = cleanSefariaHtml(m[1] + m[2]);
      if (prefixClean.length >= 2 && prefixClean.length <= 160 && cleaned.startsWith(prefixClean)) {
        return { text: cleaned, explicitDhEnd: prefixClean.length };
      }
    }
    return { text: cleaned, explicitDhEnd: 0 };
  }

  /* ---------- Dibur HaMatchil Detection & Sentence Matching ---------- */
  const LEADING_TAG_RE = /^(?:פרק\s+[א-ת״׳"']+|ב?גמרא|ב?גמר[׳']|ב?גמ[׳']|ב?מתני[׳']|מתניתין|ב?משנה|ב?ד[״"]ה|אמר\s+מר|תנו\s+רבנן|ת[״"]ר|\[[^\]]+\])\s*[:.,–—-]?\s*/;
  const COMMENT_ON_COMMENT_RE = /^(?:ברש[״"]י|בפרש[״"]י|בתוספות|בתוס[׳']|בפירוש\s+רש[״"]י|ברמב[״"]ן|ברשב[״"]א|בהר[״"]ן|בבאור)/;

  function findDiburHaMatchilEnd(text, explicitDhEnd = 0) {
    if (explicitDhEnd > 0 && explicitDhEnd <= text.length) return explicitDhEnd;
    const s = String(text || "").trim();
    if (!s) return 0;
    const limit = Math.min(s.length, 150);
    const head = s.slice(0, limit);

    // Skip optional leading section tag (e.g. "גמרא: " or "במשנה ") before looking for delimiter
    let scanStart = 0;
    const leadMatch = head.match(LEADING_TAG_RE);
    if (leadMatch && leadMatch[0].length < 28) scanStart = leadMatch[0].length;

    const rest = head.slice(scanStart);
    const patterns = [
      /\s+[–—]\s+/,                  // Hebrew en-dash / em-dash (classic Rashi/Tosafot)
      /\s+-\s+/,                     // spaced hyphen
      /\s+וכו[׳']\.?(?=\s|$)/,       // "וכו'"
      /\s+כו[׳']\.?(?=\s|$)/,        // "כו'"
      /\s+וגו[׳']\.?(?=\s|$)/,       // "וגו'"
      /\s+עכ[״"]ל\.?(?=\s|$)/,       // "עכ"ל"
      /\.\s+(?=[א-ת\["'(])/,         // period followed by sentence
      /:\s+(?=[א-ת])/,               // colon followed by explanation
      /\s+(?:פי[׳']|פירוש|פרש[״"]י)\s*[:.]?\s/ // "פי'", "פירוש"
    ];

    let bestEnd = 0;
    for (const re of patterns) {
      const m = re.exec(rest);
      if (!m) continue;
      const isExplanationWord = /פי|פירוש|פרש/.test(m[0]);
      const endPos = scanStart + m.index + (isExplanationWord ? 0 : m[0].trimEnd().length);
      if (endPos >= scanStart + 3 && endPos <= 145) {
        if (!bestEnd || endPos < bestEnd) bestEnd = endPos;
      }
    }
    if (bestEnd) return bestEnd;

    // Fallback: first 5 words if text is long
    const words = s.split(/\s+/);
    if (words.length >= 6) {
      const prefix = words.slice(0, 5).join(" ");
      if (prefix.length <= 60) return prefix.length;
    }
    return 0;
  }

  function stripDhBoilerplate(dhText) {
    let s = String(dhText || "").trim();
    // Strip up to 3 leading section tags for matching against the source sentence
    for (let i = 0; i < 3; i++) {
      const next = s.replace(LEADING_TAG_RE, "").trim();
      if (next === s) break;
      s = next;
    }
    s = s.replace(/\s+(?:וכו[׳']|כו[׳']|וגו[׳']|עכ[״"]ל)\.?\s*$/g, "").trim();
    return normHe(s);
  }

  function scoreDhAgainstSentence(dhNorm, sentenceNorm) {
    if (!dhNorm || !sentenceNorm) return 0;
    const dhWords = dhNorm.split(" ").filter(w => w.length >= 2);
    if (!dhWords.length) return 0;
    const sentWords = sentenceNorm.split(" ").filter(Boolean);
    const sentSet = new Set(sentWords);
    const paddedSent = " " + sentenceNorm + " ";

    // 1. Exact consecutive sub-phrase match (from start or any 2-4 word window)
    const maxN = Math.min(5, dhWords.length);
    for (let len = maxN; len >= 2; len--) {
      for (let start = 0; start <= Math.min(2, dhWords.length - len); start++) {
        const phrase = dhWords.slice(start, start + len).join(" ");
        if (phrase.length >= 5 && paddedSent.includes(" " + phrase + " ")) {
          return 100 + len * 25 + (start === 0 ? 15 : 0);
        }
        if (phrase.length >= 7 && sentenceNorm.includes(phrase)) {
          return 85 + len * 20 + (start === 0 ? 10 : 0);
        }
      }
    }

    // 2. Single-word Dibur HaMatchil (e.g. "מאימתי", "תהו", "דשא")
    if (dhWords.length === 1) {
      const w = dhWords[0];
      if (w.length >= 3 && sentSet.has(w)) return 60 + Math.min(w.length, 8) * 3;
      if (w.length >= 4 && sentenceNorm.includes(w)) return 45;
      return 0;
    }

    // 3. Multiple distinct content words from first 5 DH words appearing in the sentence
    const probe = dhWords.slice(0, 5).filter(w => w.length >= 3);
    if (probe.length >= 2) {
      let hits = 0;
      for (const w of probe) {
        if (sentSet.has(w) || (w.length >= 4 && sentenceNorm.includes(w))) hits++;
      }
      if (hits >= 2 && hits / probe.length >= 0.5) {
        return 50 + hits * 15;
      }
    }
    return 0;
  }

  function matchParagraphToSentence(rawOrRich, activeSentenceNorm, allSentencesNorm, activeIdx) {
    const parsed = typeof rawOrRich === "string"
      ? parseRichParagraph(rawOrRich)
      : { text: rawOrRich.text || "", explicitDhEnd: rawOrRich.explicitDhEnd || 0 };

    const text = parsed.text;
    if (!text) return { matched: false, score: 0, text: "", dhEnd: 0 };

    // Comments explicitly opening on Rashi/Tosafot without citing the Gemara phrase
    // are still checked, because many say "בפרש"י ד"ה עד סוף..." which matches the sentence!
    const dhEnd = findDiburHaMatchilEnd(text, parsed.explicitDhEnd);
    const dhRaw = dhEnd ? text.slice(0, dhEnd) : text.slice(0, 65);
    let dhForMatch = dhRaw;
    if (COMMENT_ON_COMMENT_RE.test(dhRaw.trim())) {
      // Extract the part after ד"ה / בד"ה if present
      const afterDh = dhRaw.split(/ב?ד[״"]ה\s*/)[1];
      if (afterDh) dhForMatch = afterDh;
    }
    const dhNorm = stripDhBoilerplate(dhForMatch);
    if (!dhNorm) return { matched: false, score: 0, text, dhEnd };

    const activeScore = scoreDhAgainstSentence(dhNorm, activeSentenceNorm);
    if (activeScore < 55) {
      return { matched: false, score: activeScore, text, dhEnd };
    }

    // Disambiguate against every other sentence on the same page/chapter
    if (Array.isArray(allSentencesNorm) && allSentencesNorm.length > 1) {
      let bestOtherScore = 0;
      for (let i = 0; i < allSentencesNorm.length; i++) {
        if (i === activeIdx) continue;
        const sc = scoreDhAgainstSentence(dhNorm, allSentencesNorm[i]);
        if (sc > bestOtherScore) bestOtherScore = sc;
      }
      // If another sentence on the page is a clearly better match, do not falsely match here
      if (bestOtherScore > activeScore + 15) {
        return { matched: false, score: activeScore, text, dhEnd };
      }
      // If it was only a weak single-word match and appears equally on multiple lines, skip
      if (activeScore < 80 && bestOtherScore >= activeScore) {
        return { matched: false, score: activeScore, text, dhEnd };
      }
    }

    return { matched: true, score: activeScore, text, dhEnd };
  }

  function buildParagraphElement(text, explicitDhEnd = 0, boldDh = true) {
    const p = document.createElement("p");
    p.className = "commentary-text";
    if (!boldDh || !text) {
      p.textContent = text || "";
      return p;
    }
    const dhEnd = findDiburHaMatchilEnd(text, explicitDhEnd);
    if (dhEnd >= 2 && dhEnd < text.length - 4) {
      const strong = document.createElement("strong");
      strong.className = "dh-bold";
      strong.textContent = text.slice(0, dhEnd);
      p.append(strong, document.createTextNode(text.slice(dhEnd)));
    } else {
      p.textContent = text;
    }
    return p;
  }

  /* ---------- Network Helper with Timeout & Deduplication ---------- */
  async function fetchJson(url, timeoutMs = 15000) {
    if (inflight.has(url)) return inflight.get(url);
    const p = (async () => {
      const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
      try {
        const res = await fetch(url, {
          signal: controller ? controller.signal : undefined,
          headers: { "Accept": "application/json" }
        });
        if (!res.ok) throw new Error("HTTP " + res.status);
        return await res.json();
      } finally {
        if (timer) clearTimeout(timer);
        inflight.delete(url);
      }
    })();
    inflight.set(url, p);
    return p;
  }

  /* ---------- Fetch Chapter / Daf Text from Sefaria ---------- */
  async function fetchChapter(part, chapter) {
    const ref = chapterRef(part, chapter);
    const cacheKey = "txt:" + ref;
    const cached = cacheGet(cacheKey);
    if (cached.hit) return { ...cached.value, fromCache: true };

    const url = API_BASE + "/v3/texts/" + encodeURIComponent(ref) + "?version=hebrew";
    const data = await fetchJson(url, 14000);
    const version = (data.versions || []).find(v => v.language === "he" || v.actualLanguage === "he") || data.versions?.[0];
    if (!version || version.text == null) throw new Error("empty_text");

    const rawText = version.text;
    const verses = [];
    let coords = null;

    if (Array.isArray(rawText) && rawText.some(x => Array.isArray(x))) {
      // Nested (e.g. Jerusalem Talmud: [halakhah][segment])
      coords = [];
      rawText.forEach((group, hIdx) => {
        const arr = Array.isArray(group) ? group : [group];
        arr.forEach((seg, sIdx) => {
          const clean = cleanSefariaHtml(seg);
          if (clean) {
            verses.push(clean);
            coords.push([hIdx, sIdx]);
          }
        });
      });
    } else if (Array.isArray(rawText)) {
      for (const line of rawText) {
        verses.push(cleanSefariaHtml(line));
      }
    } else {
      verses.push(cleanSefariaHtml(rawText));
    }

    const meta = {
      english: data.indexTitle || part.id,
      version: version.versionTitle || "ספריא",
      license: version.license || "",
      source: version.versionSource || ""
    };
    const result = { verses, coords, meta, ref };
    cacheSet(cacheKey, result);
    return { ...result, fromCache: false };
  }

  /* ---------- Anchor Matching for Sefaria Links ---------- */
  function classifyAnchor(anchorRef, info) {
    const a = String(anchorRef || "").trim();
    if (!a) return "page";

    if (info.part.kind === "bavli") {
      const targetDaf = parseHebrewDaf(info.part.labels?.[info.chapter - 1]);
      if (!targetDaf) return "page";
      // Match e.g. "Berakhot 2a:6", "Berakhot 2a:4-5", never matching "12a:6" for "2a"
      const mExact = a.match(new RegExp("(?:^|\\s)" + targetDaf + ":(\\d+)(?:-(\\d+))?$", "i"));
      if (mExact) {
        const start = Number(mExact[1]);
        const end = mExact[2] ? Number(mExact[2]) : start;
        if (end - start > 4) return "page";
        return (info.verse >= start && info.verse <= end) ? "direct" : "other_line";
      }
      // Cross-daf range starting on targetDaf (e.g. "Berakhot 2a:14-2b:1")
      const mCrossStart = a.match(new RegExp("(?:^|\\s)" + targetDaf + ":(\\d+)-\\d+[ab]:(\\d+)$", "i"));
      if (mCrossStart) {
        const start = Number(mCrossStart[1]);
        return info.verse >= start ? "direct" : "other_line";
      }
      // Cross-daf range ending on targetDaf (e.g. "Berakhot 2a:14-2b:1" when viewing 2b)
      const mCrossEnd = a.match(new RegExp("(?:^|\\s)\\d+[ab]:\\d+-" + targetDaf + ":(\\d+)$", "i"));
      if (mCrossEnd) {
        const end = Number(mCrossEnd[1]);
        return info.verse <= end ? "direct" : "other_line";
      }
      // Whole page anchor with no line number (e.g. "Berakhot 2a")
      if (new RegExp("(?:^|\\s)" + targetDaf + "$", "i").test(a)) return "page";
      return "other_line";
    }

    if (info.part.kind === "yerushalmi") {
      const coord = info.part.coords?.[info.chapter - 1]?.[info.verse - 1];
      if (!coord) return "page";
      const targetSeg = info.chapter + ":" + (coord[0] + 1) + ":" + (coord[1] + 1);
      if (a.includes(targetSeg)) return "direct";
      const segRange = a.match(/(\d+):(\d+):(\d+)-(\d+)$/);
      if (segRange && Number(segRange[1]) === info.chapter && Number(segRange[2]) === coord[0] + 1) {
        const s = Number(segRange[3]), e = Number(segRange[4]);
        if (e - s > 4) return "page";
        return (coord[1] + 1 >= s && coord[1] + 1 <= e) ? "direct" : "other_line";
      }
      return "page";
    }

    // Tanakh / Mishnah: e.g. "Genesis 1:1" or "Mishnah Berakhot 1:1"
    const mVerse = a.match(/(\d+):(\d+)(?:-(\d+))?$/);
    if (mVerse) {
      const ch = Number(mVerse[1]), s = Number(mVerse[2]), e = mVerse[3] ? Number(mVerse[3]) : s;
      if (ch !== info.chapter) return "other_line";
      if (e - s > 4) return "page";
      return (info.verse >= s && info.verse <= e) ? "direct" : "other_line";
    }
    return "page";
  }

  const FALLBACK_EXCLUDED_RE = /שטיינזלץ|שוטנשטיין|steinsaltz|schottenstein|william davidson|artscroll/i;
  function isExcludedCommentary(title, english = "") {
    if (typeof COMMENTATOR_DATA !== "undefined" && typeof COMMENTATOR_DATA.isExcluded === "function") {
      return COMMENTATOR_DATA.isExcluded(title, english);
    }
    return FALLBACK_EXCLUDED_RE.test(String(title || "") + " " + String(english || ""));
  }

  /* ---------- Fetch Links for a Unit / Daf from Sefaria ---------- */
  async function fetchCommentaryGroups(info) {
    const isBavli = info.part.kind === "bavli";
    const coord = info.part.coords?.[info.chapter - 1]?.[info.verse - 1];
    const queryRef = isBavli
      ? chapterRef(info.part, info.chapter)
      : unitRef(info.part, info.chapter, info.verse, coord);

    const cacheKey = "lnk:" + queryRef;
    const cached = cacheGet(cacheKey);
    let rawLinks;
    let fromCache = false;

    if (cached.hit) {
      rawLinks = cached.value;
      fromCache = true;
    } else {
      const url = API_BASE + "/links/" + encodeURIComponent(queryRef) + "?with_text=0";
      const allLinks = await fetchJson(url, 20000);
      // Store ONLY compact commentary link metadata in cache (tiny & super fast!)
      rawLinks = [];
      for (const item of (Array.isArray(allLinks) ? allLinks : [])) {
        const isComm = item.category === "Commentary" || item.type === "commentary";
        if (!isComm) continue;
        const heTitle = item.collectiveTitle?.he || item.sourceHeRef || "";
        const enTitle = item.index_title || item.collectiveTitle?.en || "";
        if (!heTitle || isExcludedCommentary(heTitle, enTitle)) continue;
        rawLinks.push({
          title: heTitle,
          english: enTitle,
          ref: item.ref || "",
          anchorRef: item.anchorRef || ""
        });
      }
      cacheSet(cacheKey, rawLinks);
    }

    const directMap = new Map();
    const pageMap = new Map();

    for (const item of rawLinks) {
      if (isExcludedCommentary(item.title, item.english)) continue;
      const kind = classifyAnchor(item.anchorRef, info);
      if (kind === "other_line") continue;
      const targetMap = kind === "direct" ? directMap : pageMap;
      const groupKey = item.english || item.title;
      if (!targetMap.has(groupKey)) {
        targetMap.set(groupKey, {
          title: item.title,
          english: item.english || item.title,
          refs: [],
          scope: kind === "direct" ? "direct" : "page"
        });
      }
      const g = targetMap.get(groupKey);
      if (item.ref && !g.refs.includes(item.ref)) g.refs.push(item.ref);
    }

    return {
      directGroups: Array.from(directMap.values()),
      pageGroups: Array.from(pageMap.values()),
      fromCache
    };
  }

  /* ---------- Fetch Text of Specific Commentary Refs (Lazy + Cached) ---------- */
  async function fetchSingleRefParagraphs(ref) {
    const cacheKey = "ref:" + ref;
    const cached = cacheGet(cacheKey);
    if (cached.hit) return cached.value;

    const url = API_BASE + "/v3/texts/" + encodeURIComponent(ref) + "?version=hebrew";
    const data = await fetchJson(url, 14000);
    const version = (data.versions || []).find(v => v.language === "he" || v.actualLanguage === "he") || data.versions?.[0];
    const paragraphs = [];

    const walk = node => {
      if (node == null) return;
      if (Array.isArray(node)) {
        for (const x of node) walk(x);
      } else {
        const parsed = parseRichParagraph(node);
        if (parsed.text) paragraphs.push(parsed);
      }
    };
    if (version && version.text != null) walk(version.text);

    const result = {
      paragraphs,
      meta: {
        english: data.indexTitle || ref,
        version: version?.versionTitle || "ספריא",
        license: version?.license || "",
        source: version?.versionSource || ""
      }
    };
    cacheSet(cacheKey, result);
    return result;
  }

  async function fetchGroupParagraphs(group) {
    // Limit parallel requests nicely (batch of 5) and cap runaway refs
    const refs = (group.refs || []).slice(0, 20);
    const paragraphs = [];
    let meta = { english: group.english, version: "ספריא", license: "", source: "" };

    for (let i = 0; i < refs.length; i += 5) {
      const batch = refs.slice(i, i + 5);
      const results = await Promise.all(batch.map(r => fetchSingleRefParagraphs(r).catch(() => null)));
      for (const res of results) {
        if (!res) continue;
        if (res.meta?.version) meta = res.meta;
        for (const p of res.paragraphs) paragraphs.push(p);
      }
    }
    return { paragraphs, meta };
  }

  /* ---------- Background Prefetch for Missing Core Commentators ---------- */
  const prefetchedChapterCore = new Map(); // chapterKey -> Array<entry>
  const prefetchedBavliDaf = new Map();    // dafRef -> Array<{ coreId, title, english, anchorRef, ref }>
  const prefetchStarted = new Set();

  async function fetchCoreChapterText(prefix, part, chapter, coreItem) {
    const chRef = chapterRef(part, chapter);
    const fullRef = toSefariaSlug(prefix + part.id) + "." + chRef.split(".").slice(1).join(".");
    const cacheKey = "corech:" + fullRef;
    const cached = cacheGet(cacheKey);
    if (cached.hit) return cached.value;

    const url = API_BASE + "/v3/texts/" + encodeURIComponent(fullRef) + "?version=hebrew";
    try {
      const data = await fetchJson(url, 10000);
      const version = (data.versions || []).find(v => v.language === "he" || v.actualLanguage === "he") || data.versions?.[0];
      if (!version || !Array.isArray(version.text)) {
        cacheSet(cacheKey, null);
        return null;
      }
      const byVerse = version.text.map(slot => {
        const arr = [];
        const walk = x => {
          if (x == null) return;
          if (Array.isArray(x)) x.forEach(walk);
          else {
            const p = parseRichParagraph(x);
            if (p.text) arr.push(p);
          }
        };
        walk(slot);
        return arr;
      });
      const result = {
        coreId: coreItem.id,
        title: data.heIndexTitle || coreItem.label,
        english: data.indexTitle || (prefix + part.id),
        era: coreItem.era,
        byVerse,
        meta: {
          english: data.indexTitle || (prefix + part.id),
          version: version.versionTitle || "ספריא",
          license: version.license || "",
          source: version.versionSource || ""
        }
      };
      cacheSet(cacheKey, result);
      return result;
    } catch {
      return null;
    }
  }

  async function prefetchCoreForChapter(info, missingCoreList, onReady) {
    if (!info?.part || info.book?.sample || !missingCoreList?.length) return;
    const chRef = chapterRef(info.part, info.chapter);
    const pKey = chRef + "|" + missingCoreList.map(x => x.id).join(",");
    if (prefetchStarted.has(pKey)) return;
    prefetchStarted.add(pKey);

    if (info.part.kind === "bavli") {
      try {
        const cacheKey = "lnk:" + chRef;
        let rawLinks;
        const cached = cacheGet(cacheKey);
        if (cached.hit) {
          rawLinks = cached.value;
        } else {
          const url = API_BASE + "/links/" + encodeURIComponent(chRef) + "?with_text=0";
          const allLinks = await fetchJson(url, 15000);
          rawLinks = [];
          for (const item of (Array.isArray(allLinks) ? allLinks : [])) {
            if (item.category !== "Commentary" && item.type !== "commentary") continue;
            const heTitle = item.collectiveTitle?.he || item.sourceHeRef || "";
            const enTitle = item.index_title || item.collectiveTitle?.en || "";
            if (!heTitle || isExcludedCommentary(heTitle, enTitle)) continue;
            rawLinks.push({
              title: heTitle,
              english: enTitle,
              ref: item.ref || "",
              anchorRef: item.anchorRef || ""
            });
          }
          cacheSet(cacheKey, rawLinks);
        }

        const missingIds = new Set(missingCoreList.map(x => x.id));
        const matchedLinks = [];
        for (const item of rawLinks) {
          const core = typeof COMMENTATOR_DATA !== "undefined"
            ? COMMENTATOR_DATA.matchCore(item.title, "gemara")
            : null;
          if (!core || !missingIds.has(core.id)) continue;
          matchedLinks.push({ ...item, coreId: core.id, era: core.era });
        }
        prefetchedBavliDaf.set(chRef, matchedLinks);

        // Pre-warm text cache for missing core links on this daf (up to 12 refs quietly)
        const uniqueRefs = [...new Set(matchedLinks.map(x => x.ref).filter(Boolean))].slice(0, 12);
        for (let i = 0; i < uniqueRefs.length; i += 4) {
          await Promise.all(uniqueRefs.slice(i, i + 4).map(r => fetchSingleRefParagraphs(r).catch(() => null)));
        }
        if (matchedLinks.length && typeof onReady === "function") onReady();
      } catch {}
      return;
    }

    // For Torah / Nach / Mishnah: fetch ONLY missing core commentators directly by chapter (~250ms each!)
    if (info.part.kind === "yerushalmi") return;
    const tasks = [];
    for (const coreItem of missingCoreList) {
      for (const prefix of (coreItem.sefariaPrefixes || [])) {
        tasks.push(fetchCoreChapterText(prefix, info.part, info.chapter, coreItem));
      }
    }
    const results = (await Promise.all(tasks)).filter(Boolean);
    if (results.length) {
      const existing = prefetchedChapterCore.get(chRef) || [];
      for (const r of results) {
        if (!existing.some(e => e.english === r.english)) existing.push(r);
      }
      prefetchedChapterCore.set(chRef, existing);
      if (typeof onReady === "function") onReady();
    }
  }

  function getPrefetchedCoreForUnit(info) {
    if (!info?.part || !info.verse) return [];
    const chRef = chapterRef(info.part, info.chapter);

    if (info.part.kind === "bavli") {
      const links = prefetchedBavliDaf.get(chRef);
      if (!links || !links.length) return [];
      const groups = new Map();
      for (const item of links) {
        const kind = classifyAnchor(item.anchorRef, info);
        if (kind !== "direct") continue;
        const gKey = item.english || item.title;
        if (!groups.has(gKey)) {
          groups.set(gKey, {
            title: item.title,
            english: item.english || item.title,
            coreId: item.coreId,
            era: item.era,
            refs: [],
            scope: "direct"
          });
        }
        const g = groups.get(gKey);
        if (item.ref && !g.refs.includes(item.ref)) g.refs.push(item.ref);
      }
      return Array.from(groups.values()).map(g => {
        // Attach pre-cached paragraphs immediately if already warmed!
        const cachedParas = [];
        let meta = { english: g.english, version: "ספריא", license: "", source: "" };
        let allCached = g.refs.length > 0;
        for (const r of g.refs) {
          const c = cacheGet("ref:" + r);
          if (c.hit && c.value?.paragraphs) {
            if (c.value.meta?.version) meta = c.value.meta;
            cachedParas.push(...c.value.paragraphs);
          } else {
            allCached = false;
          }
        }
        return {
          title: g.title,
          badge: "על השורה",
          isDhMatch: false,
          coreId: g.coreId,
          era: g.era,
          paragraphs: allCached ? cachedParas : null,
          meta: allCached ? meta : null,
          sefariaGroup: g,
          fromSefariaCore: true
        };
      });
    }

    const chList = prefetchedChapterCore.get(chRef);
    if (!chList || !chList.length) return [];
    const out = [];
    for (const entry of chList) {
      const paras = entry.byVerse?.[info.verse - 1] || [];
      if (!paras.length) continue;
      out.push({
        title: entry.title,
        badge: info.part.kind === "mishnah" ? "על המשנה" : "על הפסוק",
        isDhMatch: false,
        coreId: entry.coreId,
        era: entry.era,
        paragraphs: paras,
        meta: entry.meta,
        fromSefariaCore: true
      });
    }
    return out;
  }

  /* ---------- Whole-Daf Commentaries List & Text (for Tzurat HaDaf Mefarshim Drawer) ---------- */
  async function fetchBavliDafCommentaries(info) {
    if (!info?.part || info.part.kind !== "bavli") return [];
    const chRef = chapterRef(info.part, info.chapter);
    const cacheKey = "lnk:" + chRef;
    const cached = cacheGet(cacheKey);
    let rawLinks;
    if (cached.hit) {
      rawLinks = cached.value;
    } else {
      const url = API_BASE + "/links/" + encodeURIComponent(chRef) + "?with_text=0";
      const allLinks = await fetchJson(url, 20000);
      rawLinks = [];
      for (const item of (Array.isArray(allLinks) ? allLinks : [])) {
        const isComm = item.category === "Commentary" || item.type === "commentary";
        if (!isComm) continue;
        const heTitle = item.collectiveTitle?.he || item.sourceHeRef || "";
        const enTitle = item.index_title || item.collectiveTitle?.en || "";
        if (!heTitle || isExcludedCommentary(heTitle, enTitle)) continue;
        rawLinks.push({
          title: heTitle,
          english: enTitle,
          ref: item.ref || "",
          anchorRef: item.anchorRef || ""
        });
      }
      cacheSet(cacheKey, rawLinks);
    }

    const groups = new Map();
    for (const item of (rawLinks || [])) {
      if (isExcludedCommentary(item.title, item.english)) continue;
      const gKey = item.english || item.title;
      if (!groups.has(gKey)) {
        groups.set(gKey, {
          title: item.title,
          english: item.english || item.title,
          refs: [],
          scope: "page"
        });
      }
      const g = groups.get(gKey);
      if (item.ref && !g.refs.includes(item.ref)) g.refs.push(item.ref);
    }
    return Array.from(groups.values());
  }

  async function fetchWholeDafCommentaryText(group, info) {
    if (!group || !info?.part) return { paragraphs: [], meta: null };
    const dafStr = parseHebrewDaf(info.part.labels?.[info.chapter - 1])
      || (Math.floor((info.chapter - 1) / 2) + 2 + ((info.chapter - 1) % 2 === 0 ? "a" : "b"));

    // Fast path: 1 single HTTP request for the entire commentary on this daf (e.g. Tosafot_on_Berakhot.2a)
    if (group.english) {
      const wholeRef = toSefariaSlug(group.english) + "." + dafStr;
      const cacheKey = "dafcomm:" + wholeRef;
      const cached = cacheGet(cacheKey);
      if (cached.hit && cached.value?.paragraphs?.length) return cached.value;
      try {
        const res = await fetchSingleRefParagraphs(wholeRef);
        if (res?.paragraphs?.length) {
          cacheSet(cacheKey, res);
          return res;
        }
      } catch {}
    }

    // Fallback: fetch the specific linked refs (capped safely to 30)
    const fallbackGroup = { ...group, refs: (group.refs || []).slice(0, 30) };
    return await fetchGroupParagraphs(fallbackGroup);
  }

  return {
    normHe,
    parseHebrewDaf,
    chapterRef,
    unitRef,
    cleanSefariaHtml,
    parseRichParagraph,
    findDiburHaMatchilEnd,
    matchParagraphToSentence,
    buildParagraphElement,
    fetchChapter,
    fetchCommentaryGroups,
    fetchGroupParagraphs,
    fetchBavliDafCommentaries,
    fetchWholeDafCommentaryText,
    prefetchCoreForChapter,
    getPrefetchedCoreForUnit
  };
})();
