/* ===================================================
   מיפוי המפרשים העיקריים וחלוקה לראשונים ואחרונים
   קובץ נתונים מסודר שניתן לעדכן בקלות בכל שלב.
   =================================================== */

const COMMENTATOR_DATA = (() => {
  function normTitle(t) {
    return String(t || "")
      .replace(/[\u0591-\u05C7]/g, "")
      .replace(/[׳״'"“”‘’]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  /* ---------------------------------------------------
     1. מפרשים עיקריים לפי תחום — בסדר הצגה קבוע
        (רש״י תמיד ראשון בתורה, בנ״ך ובגמרא)
     sefariaPrefixes: קידומות באנגלית להשלמה שקטה מספריא אם המפרש חסר מקומית
     --------------------------------------------------- */
  const CORE_BY_CORPUS = {
    torah: [
      { id: "rashi",      label: "רש״י",        era: "rishonim",  patterns: ["^רשי(?:$|\\s)", "רשי על"], sefariaPrefixes: ["Rashi on "] },
      { id: "ramban",     label: "רמב״ן",       era: "rishonim",  patterns: ["^רמבן(?:$|\\s)", "רמבן על"], sefariaPrefixes: ["Ramban on "] },
      { id: "ibnezra",    label: "אבן עזרא",    era: "rishonim",  patterns: ["^אבן עזרא(?:$|\\s)", "אבן עזרא על"], sefariaPrefixes: ["Ibn Ezra on "] },
      { id: "rashbam",    label: "רשב״ם",       era: "rishonim",  patterns: ["^רשבם(?:$|\\s)", "רשבם על"], sefariaPrefixes: ["Rashbam on "] },
      { id: "sforno",     label: "ספורנו",      era: "rishonim",  patterns: ["ספורנו"], sefariaPrefixes: ["Sforno on "] },
      { id: "orhachaim",  label: "אור החיים",   era: "acharonim", patterns: ["אור החיים"], sefariaPrefixes: ["Or HaChaim on "] },
      { id: "kliyakar",   label: "כלי יקר",     era: "acharonim", patterns: ["כלי יקר"], sefariaPrefixes: ["Kli Yakar on "] },
      { id: "baalhaturim",label: "בעל הטורים",  era: "rishonim",  patterns: ["^בעל הטורים(?:$|\\s)", "בעל הטורים על"], sefariaPrefixes: ["Baal HaTurim on "] }
    ],
    nach: [
      { id: "rashi",      label: "רש״י",        era: "rishonim",  patterns: ["^רשי(?:$|\\s)", "רשי על"], sefariaPrefixes: ["Rashi on "] },
      { id: "radak",      label: "רד״ק",        era: "rishonim",  patterns: ["^רדק(?:$|\\s)", "רדק על"], sefariaPrefixes: ["Radak on "] },
      { id: "metzudot",   label: "מצודות",      era: "acharonim", patterns: ["מצודת דוד", "מצודת ציון", "מצודות"], sefariaPrefixes: ["Metzudat David on ", "Metzudat Zion on "] },
      { id: "malbim",     label: "מלבי״ם",      era: "acharonim", patterns: ["מלבים"], sefariaPrefixes: ["Malbim on "] },
      { id: "ibnezra",    label: "אבן עזרא",    era: "rishonim",  patterns: ["^אבן עזרא(?:$|\\s)", "אבן עזרא על"], sefariaPrefixes: ["Ibn Ezra on "] }
    ],
    mishnah: [
      { id: "bartenura",  label: "ברטנורא",     era: "rishonim",  patterns: ["ברטנורא", "עובדיה מברטנורא"], sefariaPrefixes: ["Bartenura on "] },
      { id: "rambam",     label: "רמב״ם",       era: "rishonim",  patterns: ["^רמבם(?:$|\\s)", "רמבם על", "פירוש המשנה להרמבם"], sefariaPrefixes: ["Rambam on "] },
      { id: "tyt",        label: "תוספות יום טוב", era: "acharonim", patterns: ["תוספות יום טוב", "עיקר תוספות יום טוב"], sefariaPrefixes: ["Tosafot Yom Tov on "] },
      { id: "tiferet",    label: "תפארת ישראל", era: "acharonim", patterns: ["תפארת ישראל", "^יכין(?:$|\\s)", "^בועז(?:$|\\s)"], sefariaPrefixes: ["Yachin on ", "Boaz on "] }
    ],
    gemara: [
      { id: "rashi",      label: "רש״י",        era: "rishonim",  patterns: ["^רשי(?:$|\\s)", "רשי על", "כתב יד רשי"], sefariaPrefixes: ["Rashi on "] },
      { id: "tosafot",    label: "תוספות",      era: "rishonim",  patterns: ["^תוספות(?:$|\\s)(?!.*יום טוב)(?!.*הראש)(?!.*ישנים)(?!.*שאנץ)(?!.*ריד)(?!.*רבי עקיבא)"], sefariaPrefixes: ["Tosafot on "] },
      { id: "ramban",     label: "רמב״ן",       era: "rishonim",  patterns: ["חידושי רמבן", "חדושי רמבן", "חידושי הרמבן", "^רמבן(?:$|\\s)"], sefariaPrefixes: ["Chiddushei Ramban on "] },
      { id: "rashba",     label: "רשב״א",       era: "rishonim",  patterns: ["^רשבא(?:$|\\s)", "רשבא על", "חידושי הרשבא", "חדושי הרשבא", "חידושי רשבא"], sefariaPrefixes: ["Rashba on "] },
      { id: "ritva",      label: "ריטב״א",      era: "rishonim",  patterns: ["^ריטבא(?:$|\\s)", "ריטבא על", "חידושי הריטבא", "חדושי הריטבא", "חידושי ריטבא"], sefariaPrefixes: ["Ritva on "] },
      { id: "ran",        label: "ר״ן",         era: "rishonim",  patterns: ["^רן(?:$|\\s)", "חדושי הרן", "חידושי הרן", "רן על"], sefariaPrefixes: ["Ran on ", "Chiddushei HaRan on "] },
      { id: "rosh",       label: "רא״ש",        era: "rishonim",  patterns: ["^ראש(?:$|\\s)", "פסקי הראש", "פירוש הראש", "ראש על"], sefariaPrefixes: ["Rosh on "] },
      { id: "maharsha",   label: "מהרש״א",      era: "acharonim", patterns: ["מהרשא", "חידושי הלכות", "חדושי הלכות", "חידושי אגדות", "חדושי אגדות"], sefariaPrefixes: ["Chiddushei Halachot on ", "Chiddushei Agadot on "] },
      { id: "pneiyehoshua",label:"פני יהושע",   era: "acharonim", patterns: ["פני יהושע"], sefariaPrefixes: ["Penei Yehoshua on "] },
      { id: "rae",        label: "רבי עקיבא איגר", era: "acharonim", patterns: ["רבי עקיבא איגר", "עקיבא איגר", "רעקא", "גליון השס"], sefariaPrefixes: ["Chiddushei Rabbi Akiva Eiger on ", "Gilyon HaShas on "] }
    ],
    yerushalmi: [
      { id: "pneimoshe",  label: "פני משה",     era: "acharonim", patterns: ["פני משה"], sefariaPrefixes: ["Penei Moshe on "] },
      { id: "korbanhaedah",label:"קרבן העדה",   era: "acharonim", patterns: ["קרבן העדה"], sefariaPrefixes: ["Korban HaEdah on "] },
      { id: "marehhapanim",label:"מראה הפנים",  era: "acharonim", patterns: ["מראה הפנים"], sefariaPrefixes: ["Mareh HaPanim on "] },
      { id: "shireikorban",label:"שיירי קרבן",  era: "acharonim", patterns: ["שיירי קרבן"], sefariaPrefixes: ["Shirei Korban on "] },
      { id: "ridvaz",     label: "רידב״ז",      era: "acharonim", patterns: ["רידבז"], sefariaPrefixes: ["Ridvaz on "] }
    ]
  };

  /* ---------------------------------------------------
     2. רשימות סיווג לראשונים ואחרונים (לכל המפרשים)
        אפשר להעביר שם מרשימה לרשימה בכל עת בקלות.
     --------------------------------------------------- */
  const RISHONIM_NAMES = [
    "רשי", "רמבן", "תוספות", "אבן עזרא", "רשבם", "רדק", "רשבא", "ריטבא",
    "רן", "חדושי הרן", "חידושי הרן", "ראש", "פסקי הראש", "פירוש הראש",
    "רמבם", "מאירי", "רבינו יונה", "מרדכי", "נימוקי יוסף", "בעל הטורים",
    "ספורנו", "ברטנורא", "עובדיה מברטנורא", "רבינו בחיי", "רלבג", "חזקוני",
    "תוספות הראש", "תוספות ישנים", "תוספות שאנץ", "תוספות ריד", "תוספות חכמי אנגליה",
    "רבינו חננאל", "רבינו גרשום", "רב נסים גאון", "סעדיה גאון", "המאור הגדול",
    "המאור הקטן", "מלחמת השם", "יד רמה", "שיטה מקובצת", "שטה מקובצת",
    "ריף", "פסקי תוספות", "פסקי ריד", "פסקי ריאז", "אברבנאל", "צרור המור",
    "עקדת יצחק", "אור זרוע", "ספר הזכות", "אשכול הכופר", "ראבד",
    "רי מלוניל", "עזרא בן שלמה", "תוספות רבי יהודה", "חידושי הראה", "ראביה",
    "רבינו אברהם מן ההר", "יראים", "המכריע", "העיטור", "ספר החינוך",
    "הריף", "תלמידי רבינו יונה", "מפרש", "כתוב שם", "רדא", "דעת זקנים",
    "מושב זקנים", "הדר זקנים", "רבינו אפרים", "רבי יוסף בכור שור", "בכור שור",
    "פירוש הריד", "פירוש הראש", "פסקי הריד", "רש משאנץ", "רש סירליאו",
    "תרגום אונקלוס", "תרגום יונתן", "תרגום ירושלמי", "ספר הישר", "ערוך"
  ];

  const ACHARONIM_NAMES = [
    "אור החיים", "כלי יקר", "מהרשא", "חידושי הלכות", "חדושי הלכות",
    "חידושי אגדות", "חדושי אגדות", "פני יהושע", "רבי עקיבא איגר", "עקיבא איגר",
    "גליון השס", "תוספות יום טוב", "עיקר תוספות יום טוב", "תפארת ישראל",
    "יכין", "בועז", "מצודת דוד", "מצודת ציון", "מצודות", "מלבים",
    "העמק דבר", "הרחב דבר", "ביאור הגרא", "גרא", "רשש", "חתם סופר",
    "חכמת שלמה", "מהרל", "מהרשל", "באר שבע", "פני משה", "קרבן העדה",
    "מראה הפנים", "שיירי קרבן", "מלאכת שלמה", "חוות יאיר", "דברי חמודות",
    "מעדני יום טוב", "קרבן נתנאל", "פלפולא חריפתא", "שלטי הגיבורים",
    "פתח עינים", "רשימות שיעורים",
    "רשר הירש", "הירש", "כלי פז", "שפתי חכמים", "מזרחי", "גור אריה",
    "צפנת פענח", "משך חכמה", "תורה תמימה", "אלשיך", "עץ יוסף", "ענף יוסף",
    "עיון יעקב", "בן יהוידע", "בן איש חי", "חידא", "לחם שמים",
    "יש סדר למשנה", "ראשון לציון", "כתר כהונה", "תורה אור", "תפארת שמואל",
    "חלקת מחוקק", "רידבז", "חידושי אנשי שם", "אמרי יושר", "אגרת שמואל",
    "דברים טובים", "דברים ניחומים", "נחל אשכול", "מחיר יין", "משאת משה",
    "עיני משה", "פלגי מים", "ככר לאדן", "חבצלת השרון", "גבורת ארי",
    "הפלאה", "מגילת סתרים", "תוספות רבי עקיבא איגר", "הגהות מהר",
    "הגהות רד", "הגהות חוות יאיר", "הגהות יפ", "הגהות הבח", "הגהות הגרא",
    "שדל", "קהתי", "פירוש קהתי", "ערוך לנר", "קצות החושן", "נתיבות המשפט",
    "שפת אמת", "טורי אבן", "שאגת אריה", "נודע ביהודה", "צלח", "צל״ח",
    "מרומי שדה", "רש״ש", "חידושי מהרם", "מהרם שיף", "מהרם", "ברכת אברהם",
    "אור שמח", "חזון איש", "ברכת שמואל", "חידושי רבי חיים", "אבן האזל",
    "קובץ שיעורים", "קובץ הערות", "הכתב והקבלה", "דעת מקרא", "העמק שאלה",
    "תוספות חדשים", "תוספות אנשי שם", "משנה אחרונה", "עץ חיים", "נחלת דוד",
    "שיעורי הרב", "כסא רחמים", "עין יעקב", "משנה למלך", "לחם משנה", "מגיד משנה",
    "כסף משנה", "בית יוסף", "טז", "שך", "מגן אברהם", "משנה ברורה"
  ];

  // Precompile core regexes
  const compiledCore = {};
  for (const [corpus, list] of Object.entries(CORE_BY_CORPUS)) {
    compiledCore[corpus] = list.map((item, idx) => ({
      ...item,
      order: idx,
      regexes: item.patterns.map(p => new RegExp(p))
    }));
  }

  function getCorpusType(info) {
    if (!info?.part) return "torah";
    if (info.part.kind === "bavli") return "gemara";
    if (info.part.kind === "yerushalmi") return "yerushalmi";
    if (info.part.kind === "mishnah") return "mishnah";
    if (info.book?.group === "תורה") return "torah";
    return "nach";
  }

  function matchCore(title, corpusType) {
    const n = normTitle(title);
    const list = compiledCore[corpusType] || [];
    for (const item of list) {
      for (const re of item.regexes) {
        if (re.test(n)) return item;
      }
    }
    return null;
  }

  function getEra(title, corpusType) {
    const n = normTitle(title);
    // 1. Check specific Acharonim that contain a Rishon word (e.g. "תוספות יום טוב", "תוספות רבי עקיבא איגר", "רש״ש")
    if (/תוספות יום טוב|תוספות רבי עקיבא|תוספות חדשים|תוספות אנשי שם|^רשש(?:$|\s)/.test(n)) {
      return "acharonim";
    }
    // 2. Check core list first if corpus known
    if (corpusType) {
      const core = matchCore(title, corpusType);
      if (core) return core.era;
    }
    // 3. Check Acharonim exact/prefix list
    for (const name of ACHARONIM_NAMES) {
      const nn = normTitle(name);
      if (nn && (n === nn || n.startsWith(nn + " ") || n.includes(" " + nn + " ") || n.endsWith(" " + nn))) {
        return "acharonim";
      }
    }
    // 4. Check Rishonim exact/prefix list
    for (const name of RISHONIM_NAMES) {
      const nn = normTitle(name);
      if (nn && (n === nn || n.startsWith(nn + " ") || n.includes(" " + nn + " ") || n.endsWith(" " + nn))) {
        return "rishonim";
      }
    }
    // 5. Unclassified -> "other" (נוספים) so no commentator ever disappears!
    return "other";
  }

  const EXCLUDED_COMMENTATOR_RE = /שטיינזלץ|שוטנשטיין|steinsaltz|schottenstein|william davidson|artscroll/i;

  function isExcluded(title, english = "") {
    const n = normTitle(title);
    const raw = String(title || "") + " " + String(english || "");
    return EXCLUDED_COMMENTATOR_RE.test(n) || EXCLUDED_COMMENTATOR_RE.test(raw);
  }

  function getCoreList(corpusType) {
    return compiledCore[corpusType] || [];
  }

  return {
    CORE_BY_CORPUS,
    RISHONIM_NAMES,
    ACHARONIM_NAMES,
    getCorpusType,
    getCoreList,
    matchCore,
    getEra,
    isExcluded,
    normTitle
  };
})();
