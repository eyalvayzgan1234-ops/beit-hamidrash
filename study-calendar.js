/* ===================================================
   לוח לימוד יומי ושבועי — הדף היומי ופרשת השבוע
   משלב חישוב מיידי מקומי עם סנכרון שקט מול לוח ספריא (ארץ ישראל)
   =================================================== */

const StudyCalendar = (() => {
  const CACHE_KEY = "bm-calendar-cache-v1";

  // מחזור הדף היומי ה-14 (התחיל ב-5 בינואר 2020 — 2,711 דפים)
  const DAF_YOMI_START_UTC = Date.UTC(2020, 0, 5);
  const DAF_YOMI_CYCLE = [
    { id: "Berakhot", name: "ברכות", start: 2, count: 63, desc: "הלכות קריאת שמע, תפילה, ברכות הנהנין וברכות השבח." },
    { id: "Shabbat", name: "שבת", start: 2, count: 156, desc: "ל״ט אבות מלאכה, הדלקת נרות, מוקצה ועונג שבת." },
    { id: "Eruvin", name: "עירובין", start: 2, count: 104, desc: "דיני רשויות בשבת, עירובי חצרות, שיתופי מבואות ותחומין." },
    { id: "Pesachim", name: "פסחים", start: 2, count: 120, desc: "בדיקת וביעור חמץ, קרבן פסח והלכות ליל הסדר." },
    { id: "Jerusalem Talmud Shekalim", name: "שקלים", start: 2, count: 21, desc: "מחצית השקל, תרומת הלשכה וניהול אוצרות המקדש." },
    { id: "Yoma", name: "יומא", start: 2, count: 87, desc: "סדר עבודת כהן גדול ביום הכיפורים, עינויים ותשובה." },
    { id: "Sukkah", name: "סוכה", start: 2, count: 55, desc: "הלכות סוכה, ארבעת המינים ושמחת בית השואבה." },
    { id: "Beitzah", name: "ביצה", start: 2, count: 39, desc: "מלאכת אוכל נפש, מוקצה והלכות יום טוב." },
    { id: "Rosh Hashanah", name: "ראש השנה", start: 2, count: 34, desc: "קידוש החודש, ארבעה ראשי שנים ותקיעת שופר." },
    { id: "Taanit", name: "תענית", start: 2, count: 30, desc: "תפילות גשמים, תעניות ציבור, מעמדות וצום תשעה באב." },
    { id: "Megillah", name: "מגילה", start: 2, count: 31, desc: "מקרא מגילה, הלכות פורים, קריאת התורה וקדושת בית הכנסת." },
    { id: "Moed Katan", name: "מועד קטן", start: 2, count: 28, desc: "מלאכת חול המועד והלכות אבלות." },
    { id: "Chagigah", name: "חגיגה", start: 2, count: 26, desc: "מצוות ראייה ועלייה לרגל, טהרת קודש ומעשה בראשית." },
    { id: "Yevamot", name: "יבמות", start: 2, count: 121, desc: "הלכות ייבום וחליצה, עריות, עגונה וגירות." },
    { id: "Ketubot", name: "כתובות", start: 2, count: 111, desc: "חיובי הכתובה, תנאי כתובה, מזונות ודיני ממון בין איש לאשתו." },
    { id: "Nedarim", name: "נדרים", start: 2, count: 90, desc: "לשונות נדרים, התרת נדרים והפרת נדרים." },
    { id: "Nazir", name: "נזיר", start: 2, count: 65, desc: "קבלת נזירות, איסורי הנזיר, טומאה ותגלחת הטהרה." },
    { id: "Sotah", name: "סוטה", start: 2, count: 48, desc: "פרשת סוטה, לשון הקודש, משוח מלחמה ועגלה ערופה." },
    { id: "Gittin", name: "גיטין", start: 2, count: 89, desc: "כתיבת הגט, שליחות, תקנות מפני תיקון העולם ודרכי שלום." },
    { id: "Kiddushin", name: "קידושין", start: 2, count: 81, desc: "דרכי קידושין, עבד עברי, קניינים, כיבוד אב ואם ויוחסין." },
    { id: "Bava Kamma", name: "בבא קמא", start: 2, count: 118, desc: "ארבעה אבות נזיקין, תשלומי חובל, גניבה וגזילה." },
    { id: "Bava Metzia", name: "בבא מציעא", start: 2, count: 118, desc: "השבת אבידה, אונאה, ריבית, שומרים, שכירות פועלים ושכנים." },
    { id: "Bava Batra", name: "בבא בתרא", start: 2, count: 175, desc: "חלוקת שותפים, חזקת קרקעות, מקח וממכר ודיני ירושה." },
    { id: "Sanhedrin", name: "סנהדרין", start: 2, count: 112, desc: "סדרי בתי דין, קבלת עדות, דיני נפשות ועיקרי האמונה." },
    { id: "Makkot", name: "מכות", start: 2, count: 23, desc: "עדים זוממים, ערי מקלט לגולה בשוגג והלכות מלקות." },
    { id: "Shevuot", name: "שבועות", start: 2, count: 48, desc: "שבועת ביטוי, שבועת העדות, שבועת הדיינים ושבועת השומרים." },
    { id: "Avodah Zarah", name: "עבודה זרה", start: 2, count: 75, desc: "הרחקה מעבודה זרה, יין נסך, הכשרת כלים ומאכלי נכרים." },
    { id: "Horayot", name: "הוריות", start: 2, count: 13, desc: "הוראת בית דין בשוגג, פר העלם דבר של ציבור וקדימה בכבוד." },
    { id: "Zevachim", name: "זבחים", start: 2, count: 119, desc: "הלכות הקרבת הקרבנות, פיגול ונותר, ומקום השחיטה והזריקה." },
    { id: "Menachot", name: "מנחות", start: 2, count: 109, desc: "דיני המנחות, שתי הלחם ולחם הפנים, ציצית ותפילין." },
    { id: "Chullin", name: "חולין", start: 2, count: 141, desc: "הלכות שחיטה, טרפות, בשר בחלב, גיד הנשה וכסוי הדם." },
    { id: "Bekhorot", name: "בכורות", start: 2, count: 60, desc: "בכור בהמה טהורה וטמאה, פדיון הבן ומעשר בהמה." },
    { id: "Arakhin", name: "ערכין", start: 2, count: 33, desc: "ערכין ונדרים לבדק הבית, שדה אחוזה, בתי ערי חומה ויובל." },
    { id: "Temurah", name: "תמורה", start: 2, count: 33, desc: "איסור המרת קרבן ודיני תמורה וולדות קדשים." },
    { id: "Keritot", name: "כריתות", start: 2, count: 27, desc: "ל״ו כריתות שבתורה, קרבן חטאת ואשם תלוי." },
    { id: "Meilah", name: "מעילה", start: 2, count: 21, desc: "איסור הנאה מן ההקדש ודיני מעילה בקדשים." },
    { id: "Mishnah Kinnim", name: "קנים", start: 22, count: 3, desc: "תערובת קרבנות עוף — מסכת קנים שבסוף סדר קדשים." },
    { id: "Tamid", name: "תמיד", start: 26, count: 8, desc: "סדר העבודה היומי של קרבן התמיד בבית המקדש." },
    { id: "Mishnah Middot", name: "מדות", start: 34, count: 4, desc: "מבנה בית המקדש, העזרות, המזבח וההיכל." },
    { id: "Niddah", name: "נדה", start: 2, count: 72, desc: "הלכות טהרת המשפחה, וסתות, כתמים ודיני טהרות." }
  ];

  const PARASHOT = [
    { key: "Bereshit", name: "בראשית", bookId: "Genesis", chapter: 1, verse: 1, range: "בראשית א׳–ו׳", focus: "בריאת העולם והאדם, גן עדן וראשית תולדות האנושות." },
    { key: "Noach", name: "נח", bookId: "Genesis", chapter: 6, verse: 9, range: "בראשית ו׳–י״א", focus: "המבול ותיבת נח, ברית הקשת בענן ומגדל בבל." },
    { key: "Lech-Lecha", name: "לך לך", bookId: "Genesis", chapter: 12, verse: 1, range: "בראשית י״ב–י״ז", focus: "המסע של אברהם לארץ ישראל, ברית בין הבתרים וברית המילה." },
    { key: "Vayera", name: "וירא", bookId: "Genesis", chapter: 18, verse: 1, range: "בראשית י״ח–כ״ב", focus: "הכנסת אורחים, תפילת אברהם על סדום, הולדת יצחק ועקדת יצחק." },
    { key: "Chayei Sara", name: "חיי שרה", bookId: "Genesis", chapter: 23, verse: 1, range: "בראשית כ״ג–כ״ה", focus: "רכישת מערת המכפלה ושליחות אליעזר למציאת רבקה ליצחק." },
    { key: "Toldot", name: "תולדות", bookId: "Genesis", chapter: 25, verse: 19, range: "בראשית כ״ה–כ״ח", focus: "תולדות יצחק, יעקב ועשיו, מכירת הבכורה והברכות." },
    { key: "Vayetzei", name: "ויצא", bookId: "Genesis", chapter: 28, verse: 10, range: "בראשית כ״ח–ל״ב", focus: "חלום סולם יעקב בבית אל, בניית בית ישראל אצל לבן והשיבה ארצה." },
    { key: "Vayishlach", name: "וישלח", bookId: "Genesis", chapter: 32, verse: 4, range: "בראשית ל״ב–ל״ו", focus: "מאבק יעקב עם המלאך, שם ישראל והמפגש המחודש עם עשיו." },
    { key: "Vayeshev", name: "וישב", bookId: "Genesis", chapter: 37, verse: 1, range: "בראשית ל״ז–מ׳", focus: "חלומות יוסף, ירידתו למצרים, יהודה ותמר ופתרון חלומות השרים." },
    { key: "Miketz", name: "מקץ", bookId: "Genesis", chapter: 41, verse: 1, range: "בראשית מ״א–מ״ד", focus: "חלומות פרעה, עליית יוסף לגדולה והמפגש הטעון עם אחיו במצרים." },
    { key: "Vayigash", name: "ויגש", bookId: "Genesis", chapter: 44, verse: 18, range: "בראשית מ״ד–מ״ז", focus: "ערבות יהודה, התגלות יוסף אל אחיו וירידת יעקב ובניו למצרים." },
    { key: "Vayechi", name: "ויחי", bookId: "Genesis", chapter: 47, verse: 28, range: "בראשית מ״ז–נ׳", focus: "ברכת אפרים ומנשה, ברכות יעקב לשנים עשר השבטים וסיום ספר בראשית." },
    { key: "Shemot", name: "שמות", bookId: "Exodus", chapter: 1, verse: 1, range: "שמות א׳–ו׳", focus: "שעבוד מצרים, לידת משה, התגלות הסנה הבוער ותחילת השליחות." },
    { key: "Vaera", name: "וארא", bookId: "Exodus", chapter: 6, verse: 2, range: "שמות ו׳–ט׳", focus: "ארבע לשונות של גאולה ושבע המכות הראשונות במצרים." },
    { key: "Bo", name: "בא", bookId: "Exodus", chapter: 10, verse: 1, range: "שמות י׳–י״ג", focus: "מכות ארבה, חושך ובכורות, קידוש החודש, קרבן פסח ויציאת מצרים." },
    { key: "Beshalach", name: "בשלח", bookId: "Exodus", chapter: 13, verse: 17, range: "שמות י״ג–י״ז", focus: "קריעת ים סוף, שירת הים, המן במדבר, השבת ומלחמת עמלק." },
    { key: "Yitro", name: "יתרו", bookId: "Exodus", chapter: 18, verse: 1, range: "שמות י״ח–כ׳", focus: "עצת יתרו למינוי שופטים, מעמד הר סיני ועשרת הדברות." },
    { key: "Mishpatim", name: "משפטים", bookId: "Exodus", chapter: 21, verse: 1, range: "שמות כ״א–כ״ד", focus: "דיני ממונות ונזיקין, צדק חברתי וכריתת הברית בהר סיני — נעשה ונשמע." },
    { key: "Terumah", name: "תרומה", bookId: "Exodus", chapter: 25, verse: 1, range: "שמות כ״ה–כ״ז", focus: "הציווי ״ועשו לי מקדש״ ותבנית הארון, השולחן, המנורה והמשכן." },
    { key: "Tetzaveh", name: "תצוה", bookId: "Exodus", chapter: 27, verse: 20, range: "שמות כ״ז–ל׳", focus: "הדלקת נר תמיד, בגדי הכהונה וקידוש אהרן ובניו לעבודה." },
    { key: "Ki Tisa", name: "כי תשא", bookId: "Exodus", chapter: 30, verse: 11, range: "שמות ל׳–ל״ד", focus: "מחצית השקל, חטא העגל, י״ג מידות הרחמים והלוחות השניים." },
    { key: "Vayakhel", name: "ויקהל", bookId: "Exodus", chapter: 35, verse: 1, range: "שמות ל״ה–ל״ח", focus: "מצוות השבת, נדבת הלב של עם ישראל ומלאכת הקמת המשכן וכליו." },
    { key: "Pekudei", name: "פקודי", bookId: "Exodus", chapter: 38, verse: 21, range: "שמות ל״ח–מ׳", focus: "חשבון פקודי המשכן, הקמתו והשראת כבוד ה׳ בתוך ישראל." },
    { key: "Vayikra", name: "ויקרא", bookId: "Leviticus", chapter: 1, verse: 1, range: "ויקרא א׳–ה׳", focus: "תורת הקרבנות — עולה, מנחה, שלמים, חטאת ואשם כדרך קרבה לה׳." },
    { key: "Tzav", name: "צו", bookId: "Leviticus", chapter: 6, verse: 1, range: "ויקרא ו׳–ח׳", focus: "דיני הכהנים בהקרבה, אש תמיד על המזבח ושבעת ימי המילואים." },
    { key: "Shmini", name: "שמיני", bookId: "Leviticus", chapter: 9, verse: 1, range: "ויקרא ט׳–י״א", focus: "חנוכת המשכן ביום השמיני, נדב ואביהוא ודיני מאכלות אסורות." },
    { key: "Tazria", name: "תזריע", bookId: "Leviticus", chapter: 12, verse: 1, range: "ויקרא י״ב–י״ג", focus: "דיני טומאה וטהרה של יולדת ונגעי אדם ובגדים." },
    { key: "Metzora", name: "מצורע", bookId: "Leviticus", chapter: 14, verse: 1, range: "ויקרא י״ד–ט״ו", focus: "טהרת המצורע, נגעי בתים והשמירה על טהרת הדיבור והמחנה." },
    { key: "Achrei Mot", name: "אחרי מות", bookId: "Leviticus", chapter: 16, verse: 1, range: "ויקרא ט״ז–י״ח", focus: "סדר עבודת יום הכיפורים, איסור שחוטי חוץ וקדושת חיי המשפחה." },
    { key: "Kedoshim", name: "קדושים", bookId: "Leviticus", chapter: 19, verse: 1, range: "ויקרא י״ט–כ׳", focus: "״קדושים תהיו״, כיבוד הורים, מתנות עניים ו״ואהבת לרעך כמוך״." },
    { key: "Emor", name: "אמור", bookId: "Leviticus", chapter: 21, verse: 1, range: "ויקרא כ״א–כ״ד", focus: "קדושת הכהנים, מועדי ישראל לאורך השנה, קידוש השם ולחם הפנים." },
    { key: "Behar", name: "בהר", bookId: "Leviticus", chapter: 25, verse: 1, range: "ויקרא כ״ה–כ״ו", focus: "מצוות השמיטה והיובל, צדק כלכלי ואיסור אונאה וריבית." },
    { key: "Bechukotai", name: "בחוקותי", bookId: "Leviticus", chapter: 26, verse: 3, range: "ויקרא כ״ו–כ״ז", focus: "ברכת העמל בתורה, התוכחה, ברית עולם ודיני ערכין והקדש." },
    { key: "Bamidbar", name: "במדבר", bookId: "Numbers", chapter: 1, verse: 1, range: "במדבר א׳–ד׳", focus: "מפקד שבטי ישראל, סדר הדגלים סביב המשכן ותפקיד הלויים." },
    { key: "Nasso", name: "נשא", bookId: "Numbers", chapter: 4, verse: 21, range: "במדבר ד׳–ז׳", focus: "סוטה ונזיר, ברכת כהנים וקרבנות הנשיאים לחנוכת המזבח." },
    { key: "Beha'alotcha", name: "בהעלותך", bookId: "Numbers", chapter: 8, verse: 1, range: "במדבר ח׳–י״ב", focus: "הדלקת המנורה, פסח שני, חצוצרות המסע והמסע מהר סיני." },
    { key: "Sh'lach", name: "שלח", bookId: "Numbers", chapter: 13, verse: 1, range: "במדבר י״ג–ט״ו", focus: "שליחות המרגלים לארץ ישראל, הפרשת חלה ומצוות ציצית." },
    { key: "Korach", name: "קרח", bookId: "Numbers", chapter: 16, verse: 1, range: "במדבר ט״ז–י״ח", focus: "מחלוקת קרח ועדתו, פריחת מטה אהרן ומתנות כהונה ולוויה." },
    { key: "Chukat", name: "חקת", bookId: "Numbers", chapter: 19, verse: 1, range: "במדבר י״ט–כ״ב", focus: "חוקת פרה אדומה, מי מריבה, נחש הנחושת והניצחונות בעבר הירדן." },
    { key: "Balak", name: "בלק", bookId: "Numbers", chapter: 22, verse: 2, range: "במדבר כ״ב–כ״ה", focus: "בלק ובלעם, הפיכת הקללות לברכות ו״מה טובו אוהליך יעקב״." },
    { key: "Pinchas", name: "פינחס", bookId: "Numbers", chapter: 25, verse: 10, range: "במדבר כ״ה–ל׳", focus: "ברית שלום לפינחס, בנות צלופחד, מינוי יהושע וקרבנות המועדים." },
    { key: "Matot", name: "מטות", bookId: "Numbers", chapter: 30, verse: 2, range: "במדבר ל׳–ל״ב", focus: "דיני נדרים ושבועות, מלחמת מדין ובקשת בני גד ובני ראובן." },
    { key: "Masei", name: "מסעי", bookId: "Numbers", chapter: 33, verse: 1, range: "במדבר ל״ג–ל״ו", focus: "מ״ב מסעות בני ישראל, גבולות הארץ וערי המקלט." },
    { key: "Devarim", name: "דברים", bookId: "Deuteronomy", chapter: 1, verse: 1, range: "דברים א׳–ג׳", focus: "פתיחת משנה תורה — סקירת מסעות המדבר ותוכחת משה לקראת הכניסה לארץ." },
    { key: "Vaetchanan", name: "ואתחנן", bookId: "Deuteronomy", chapter: 3, verse: 23, range: "דברים ג׳–ז׳", focus: "תפילת משה, חזרת עשרת הדברות ופרשת שמע ישראל ואהבת ה׳." },
    { key: "Eikev", name: "עקב", bookId: "Deuteronomy", chapter: 7, verse: 12, range: "דברים ז׳–י״א", focus: "שבח ארץ ישראל, ברכת המזון, ענווה ופרשת ״והיה אם שמוע״." },
    { key: "Re'eh", name: "ראה", bookId: "Deuteronomy", chapter: 11, verse: 26, range: "דברים י״א–ט״ז", focus: "הברכה והקללה, מקום המקדש, צדקה, שמיטת כספים ושלוש רגלים." },
    { key: "Shoftim", name: "שופטים", bookId: "Deuteronomy", chapter: 16, verse: 18, range: "דברים ט״ז–כ״א", focus: "״צדק צדק תרדוף״, סמכות בתי הדין, מלך, נביא, עדים ודיני מלחמה." },
    { key: "Ki Teitzei", name: "כי תצא", bookId: "Deuteronomy", chapter: 21, verse: 10, range: "דברים כ״א–כ״ה", focus: "ע״ד מצוות שבין אדם לחברו ולמקום — השבת אבידה, שילוח הקן, מעקה וצדק." },
    { key: "Ki Tavo", name: "כי תבוא", bookId: "Deuteronomy", chapter: 26, verse: 1, range: "דברים כ״ו–כ״ט", focus: "מקרא ביכורים והכרת הטוב, מעמד הר גריזים והר עיבל וכריתת הברית." },
    { key: "Nitzavim", name: "ניצבים", bookId: "Deuteronomy", chapter: 29, verse: 9, range: "דברים כ״ט–ל׳", focus: "ערבות כל ישראל, התשובה ו״כי קרוב אליך הדבר מאד — ובחרת בחיים״." },
    { key: "Vayeilech", name: "וילך", bookId: "Deuteronomy", chapter: 31, verse: 1, range: "דברים ל״א", focus: "חיזוק יהושע, מצוות הקהל וכתיבת ספר התורה כעדות לדורות." },
    { key: "Ha'Azinu", name: "האזינו", bookId: "Deuteronomy", chapter: 32, verse: 1, range: "דברים ל״ב", focus: "שירת האזינו — זיכרון ימות עולם, חסדי ה׳ ונחמת ישראל." },
    { key: "V'Zot HaBerachah", name: "וזאת הברכה", bookId: "Deuteronomy", chapter: 33, verse: 1, range: "דברים ל״ג–ל״ד", focus: "ברכת משה לשבטי ישראל וחותם התורה לפני הכניסה לארץ." }
  ];

  function todayIsoLocal() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function normKey(s) {
    return String(s || "").toLowerCase().replace(/[^a-zא-ת]/g, "");
  }

  function computeLocalDafYomi() {
    const now = new Date();
    const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    const diffDays = Math.floor((todayUtc - DAF_YOMI_START_UTC) / 86400000);
    const total = 2711;
    let idx = ((diffDays % total) + total) % total;

    for (const m of DAF_YOMI_CYCLE) {
      if (idx < m.count) {
        const dafNum = m.start + idx;
        return buildDafObject(m.id, m.name, dafNum, m.desc);
      }
      idx -= m.count;
    }
    return buildDafObject("Berakhot", "ברכות", 2, DAF_YOMI_CYCLE[0].desc);
  }

  function findBavliChapterForDaf(partId, dafNum) {
    const entry = typeof lookup !== "undefined" ? lookup.get(partId) : null;
    const part = entry?.part;
    if (!part) return 1;
    if (part.kind !== "bavli") return 1;
    const dafHeb = typeof heb === "function" ? heb(dafNum) : String(dafNum);
    const labels = part.labels || [];
    const exactA = labels.findIndex(l => l === `דף ${dafHeb} ע״א`);
    if (exactA !== -1) return exactA + 1;
    const exactB = labels.findIndex(l => l === `דף ${dafHeb} ע״ב`);
    if (exactB !== -1) return exactB + 1;
    return Math.max(1, Math.min(labels.length || 1, (dafNum - 2) * 2 + 1));
  }

  function buildDafObject(tractateId, heName, dafNum, descFallback) {
    const meta = DAF_YOMI_CYCLE.find(x => x.id === tractateId || normKey(x.name) === normKey(heName));
    const resolvedId = meta ? meta.id : tractateId;
    const resolvedName = heName || meta?.name || "ברכות";
    const resolvedDesc = descFallback || meta?.desc || "עיון בדף היומי במסכת " + resolvedName + ".";
    const dafHeb = typeof heb === "function" ? heb(dafNum) : String(dafNum);
    const part = typeof lookup !== "undefined" ? lookup.get(resolvedId)?.part : null;
    const isBavli = part?.kind === "bavli";
    const chapterA = findBavliChapterForDaf(resolvedId, dafNum);
    const labels = part?.labels || [];
    const hasB = isBavli && labels[chapterA] === `דף ${dafHeb} ע״ב`;
    const chapterB = hasB ? chapterA + 1 : null;

    return {
      tractateId: resolvedId,
      tractateName: resolvedName,
      dafNum,
      dafHeb,
      displayTitle: `${resolvedName} · דף ${dafHeb}`,
      desc: resolvedDesc,
      corpus: isBavli ? "bavli" : (part?.kind === "yerushalmi" ? "yerushalmi" : "mishnah"),
      unitNum: isBavli ? dafNum : chapterA,
      chapterA,
      chapterB,
      href: typeof readUrl === "function" ? readUrl(resolvedId, chapterA, 1) + "/commentary" : "#gemara"
    };
  }

  function parseSefariaDafItem(item) {
    if (!item) return null;
    const refEn = String(item.ref || item.url || "").replace(/_/g, " ").trim();
    const match = refEn.match(/^(.+?)\s+(\d+)[ab]?$/i);
    if (!match) return null;
    const rawTractate = match[1].trim();
    const dafNum = Number(match[2]);
    if (!dafNum) return null;

    const byId = DAF_YOMI_CYCLE.find(x =>
      normKey(x.id) === normKey(rawTractate)
      || normKey(x.id.replace(/^Jerusalem Talmud |^Mishnah /, "")) === normKey(rawTractate)
    );
    if (!byId) return null;
    return buildDafObject(byId.id, byId.name, dafNum, byId.desc);
  }

  function computeLocalParashaFallback() {
    // חישוב משוער לפי תאריך עברי כשלא זמין חיבור לספריא
    try {
      const now = new Date();
      const parts = new Intl.DateTimeFormat("en-u-ca-hebrew", { month: "long", day: "numeric" }).formatToParts(now);
      const month = (parts.find(p => p.type === "month")?.value || "").toLowerCase();
      const day = Number(parts.find(p => p.type === "day")?.value) || 1;
      const monthIndexMap = {
        tishri: 0, heshvan: 3, cheshvan: 3, kislev: 7, tevet: 11, shevat: 15,
        adar: 19, "adar i": 19, "adar ii": 22, nisan: 25, iyar: 29, sivan: 33,
        tamuz: 37, tammuz: 37, av: 41, elul: 46
      };
      const base = monthIndexMap[month] ?? 0;
      const approxIdx = Math.min(PARASHOT.length - 1, base + Math.floor((day - 1) / 7));
      return toParashaObject(PARASHOT[approxIdx]);
    } catch {
      return toParashaObject(PARASHOT[0]);
    }
  }

  function toParashaObject(p, overrideName = null) {
    return {
      key: p.key,
      name: overrideName || p.name,
      bookId: p.bookId,
      chapter: p.chapter,
      verse: p.verse,
      range: p.range,
      focus: p.focus,
      href: typeof readUrl === "function" ? readUrl(p.bookId, p.chapter, p.verse) + "/commentary" : "#tanakh"
    };
  }

  function parseSefariaParashaItem(item) {
    if (!item) return null;
    const heName = String(item.displayValue?.he || "").trim();
    const enName = String(item.displayValue?.en || "").trim();
    // טיפול בפרשות מחוברות (כגון "מטות-מסעי") — לוקחים את הפרשה הראשונה כנקודת פתיחה
    const firstHe = heName.split(/[-–—]/)[0].trim();
    const firstEn = enName.split(/[-–—]/)[0].trim();

    const found = PARASHOT.find(p =>
      normKey(p.name) === normKey(firstHe) || normKey(p.key) === normKey(firstEn)
    );
    if (found) {
      return toParashaObject(found, heName || found.name);
    }
    return null;
  }

  function readCachedToday() {
    try {
      const raw = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
      if (raw && raw.date === todayIsoLocal() && raw.daf && raw.parasha) {
        return raw;
      }
    } catch {}
    return null;
  }

  function writeCachedToday(data) {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ date: todayIsoLocal(), ...data }));
    } catch {}
  }

  let liveState = null;

  function getScheduleSync() {
    if (liveState && liveState.date === todayIsoLocal()) return liveState;
    const cached = readCachedToday();
    if (cached) {
      liveState = cached;
      return liveState;
    }
    liveState = {
      date: todayIsoLocal(),
      daf: computeLocalDafYomi(),
      parasha: computeLocalParashaFallback(),
      synced: false
    };
    return liveState;
  }

  async function syncWithSefaria() {
    const existing = getScheduleSync();
    if (existing.synced) return existing;
    try {
      const res = await fetch("https://www.sefaria.org/api/calendars?diaspora=0");
      if (!res.ok) return existing;
      const json = await res.json();
      const items = Array.isArray(json?.calendar_items) ? json.calendar_items : [];
      const dafItem = items.find(x => x.title?.en === "Daf Yomi");
      const parashaItem = items.find(x => x.title?.en === "Parashat Hashavua");

      const nextDaf = parseSefariaDafItem(dafItem) || existing.daf;
      const nextParasha = parseSefariaParashaItem(parashaItem) || existing.parasha;

      liveState = {
        date: todayIsoLocal(),
        daf: nextDaf,
        parasha: nextParasha,
        synced: true
      };
      writeCachedToday(liveState);
      return liveState;
    } catch {
      return existing;
    }
  }

  function isTodayDafYomi(part, chapter) {
    if (!part || !chapter) return false;
    const { daf } = getScheduleSync();
    if (!daf || daf.tractateId !== part.id) return false;
    if (part.kind === "bavli") {
      return chapter === daf.chapterA || (daf.chapterB && chapter === daf.chapterB);
    }
    return chapter === daf.chapterA;
  }

  function getDafNumberFromBavliChapter(part, chapter) {
    if (!part || part.kind !== "bavli") return chapter;
    const label = part.labels?.[chapter - 1] || "";
    // נמפה לפי המיקום היחסי במסכת (כולל מסכת תמיד המתחילה בדף כ״ה ע״ב)
    if (part.id === "Tamid") {
      // chapter 1 = 25b, 2 = 26a, 3 = 26b ...
      return 25 + Math.floor(chapter / 2);
    }
    return 2 + Math.floor((chapter - 1) / 2);
  }

  function getUniqueDafNumbersForBavli(part) {
    if (!part || part.kind !== "bavli") return [];
    const totalChapters = part.labels?.length || 0;
    const set = new Set();
    for (let ch = 1; ch <= totalChapters; ch++) {
      set.add(getDafNumberFromBavliChapter(part, ch));
    }
    return [...set].sort((a, b) => a - b);
  }

  const TORAH_BOOK_TOTAL_CHAPTERS = {
    Genesis: 50,
    Exodus: 40,
    Leviticus: 27,
    Numbers: 36,
    Deuteronomy: 34
  };

  const TORAH_BOOK_NAMES = {
    Genesis: "בראשית",
    Exodus: "שמות",
    Leviticus: "ויקרא",
    Numbers: "במדבר",
    Deuteronomy: "דברים"
  };

  function getAllParashot() {
    return PARASHOT.map((p, idx) => {
      const next = PARASHOT[idx + 1];
      const startCh = p.chapter;
      let endCh;
      if (next && next.bookId === p.bookId) {
        endCh = next.verse === 1 ? Math.max(startCh, next.chapter - 1) : next.chapter;
      } else {
        endCh = TORAH_BOOK_TOTAL_CHAPTERS[p.bookId] || startCh;
      }
      const chapters = [];
      for (let c = startCh; c <= endCh; c++) chapters.push(c);
      return {
        ...p,
        bookName: TORAH_BOOK_NAMES[p.bookId] || p.bookId,
        chapters
      };
    });
  }

  function isTorahBook(bookId) {
    return Boolean(bookId && TORAH_BOOK_NAMES[bookId]);
  }

  function getParashotForBook(bookId) {
    if (!bookId) return [];
    return getAllParashot().filter(p => p.bookId === bookId);
  }

  /* ---------- Bavli Tractate Chapters (Perakim) with Built-in Instant Data + Cached Sefaria Sync ---------- */
  const PERAKIM_CACHE_KEY = "bm-bavli-perakim-v1";
  const BAVLI_PERAKIM_BUILTIN = {
    Berakhot: [
      { num: 1, name: "מאימתי", start: "2a", end: "13a" },
      { num: 2, name: "היה קורא", start: "13a", end: "17b" },
      { num: 3, name: "מי שמתו", start: "17b", end: "26a" },
      { num: 4, name: "תפילת השחר", start: "26a", end: "30b" },
      { num: 5, name: "אין עומדין", start: "30b", end: "35a" },
      { num: 6, name: "כיצד מברכין", start: "35a", end: "45a" },
      { num: 7, name: "שלשה שאכלו", start: "45a", end: "51b" },
      { num: 8, name: "אלו דברים", start: "51b", end: "54a" },
      { num: 9, name: "הרואה", start: "54a", end: "64a" }
    ],
    Shabbat: [
      { num: 1, name: "יציאות השבת", start: "2a", end: "20b" },
      { num: 2, name: "במה מדליקין", start: "20b", end: "36b" },
      { num: 3, name: "כירה", start: "36b", end: "47b" },
      { num: 4, name: "במה טומנין", start: "47b", end: "51b" },
      { num: 5, name: "במה בהמה", start: "51b", end: "57a" },
      { num: 6, name: "במה אשה", start: "57a", end: "67b" },
      { num: 7, name: "כלל גדול", start: "67b", end: "76b" },
      { num: 8, name: "המוציא יין", start: "76b", end: "82a" },
      { num: 9, name: "אמר רבי עקיבא", start: "82a", end: "90b" },
      { num: 10, name: "המצניע", start: "90b", end: "96a" },
      { num: 11, name: "הזורק", start: "96a", end: "102b" },
      { num: 12, name: "הבונה", start: "102b", end: "105a" },
      { num: 13, name: "האורג", start: "105a", end: "107a" },
      { num: 14, name: "שמונה שרצים", start: "107a", end: "111b" },
      { num: 15, name: "אלו קשרים", start: "111b", end: "115a" },
      { num: 16, name: "כל כתבי", start: "115a", end: "122b" },
      { num: 17, name: "כל הכלים", start: "122b", end: "126b" },
      { num: 18, name: "מפנין", start: "126b", end: "130a" },
      { num: 19, name: "רבי אליעזר דמילה", start: "130a", end: "137b" },
      { num: 20, name: "תולין", start: "137b", end: "141a" },
      { num: 21, name: "נוטל", start: "141a", end: "143a" },
      { num: 22, name: "חבית", start: "143a", end: "148a" },
      { num: 23, name: "שואל", start: "148a", end: "153a" },
      { num: 24, name: "מי שהחשיך", start: "153a", end: "157b" }
    ],
    Ketubot: [
      { num: 1, name: "בתולה נישאת", start: "2a", end: "15b" },
      { num: 2, name: "האשה שנתארמלה", start: "15b", end: "29a" },
      { num: 3, name: "אלו נערות", start: "29a", end: "41b" },
      { num: 4, name: "נערה שנתפתתה", start: "41b", end: "54b" },
      { num: 5, name: "אף על פי", start: "54b", end: "65b" },
      { num: 6, name: "מציאת האשה", start: "65b", end: "70a" },
      { num: 7, name: "המדיר", start: "70a", end: "78a" },
      { num: 8, name: "האשה שנפלו", start: "78a", end: "83a" },
      { num: 9, name: "הכותב לאשתו", start: "83a", end: "90a" },
      { num: 10, name: "מי שהיה נשוי", start: "90a", end: "95b" },
      { num: 11, name: "אלמנה ניזונת", start: "95b", end: "101b" },
      { num: 12, name: "הנושא את האשה", start: "101b", end: "104b" },
      { num: 13, name: "שני דייני גזירות", start: "104b", end: "112b" }
    ],
    Kiddushin: [
      { num: 1, name: "האשה נקנית", start: "2a", end: "41a" },
      { num: 2, name: "האיש מקדש", start: "41a", end: "58b" },
      { num: 3, name: "האומר", start: "58b", end: "69a" },
      { num: 4, name: "עשרה יוחסין", start: "69a", end: "82b" }
    ],
    "Bava Kamma": [
      { num: 1, name: "ארבעה אבות", start: "2a", end: "17a" },
      { num: 2, name: "כיצד הרגל", start: "17a", end: "27a" },
      { num: 3, name: "המניח", start: "27a", end: "36b" },
      { num: 4, name: "שור שנגח ד׳ וה׳", start: "36b", end: "46a" },
      { num: 5, name: "שור שנגח את הפרה", start: "46a", end: "55b" },
      { num: 6, name: "הכונס", start: "55b", end: "62b" },
      { num: 7, name: "מרובה", start: "62b", end: "83b" },
      { num: 8, name: "החובל", start: "83b", end: "93b" },
      { num: 9, name: "הגוזל עצים", start: "93b", end: "111b" },
      { num: 10, name: "הגוזל בתרא", start: "111b", end: "119b" }
    ],
    "Bava Metzia": [
      { num: 1, name: "שנים אוחזין", start: "2a", end: "21a" },
      { num: 2, name: "אלו מציאות", start: "21a", end: "33b" },
      { num: 3, name: "המפקיד", start: "33b", end: "44a" },
      { num: 4, name: "הזהב", start: "44a", end: "60b" },
      { num: 5, name: "איזהו נשך", start: "60b", end: "75b" },
      { num: 6, name: "השוכר את האומנין", start: "75b", end: "83a" },
      { num: 7, name: "השוכר את הפועלים", start: "83a", end: "94a" },
      { num: 8, name: "השואל", start: "94a", end: "103a" },
      { num: 9, name: "המקבל", start: "103a", end: "116b" },
      { num: 10, name: "הבית והעליה", start: "116b", end: "119a" }
    ],
    "Bava Batra": [
      { num: 1, name: "השותפין", start: "2a", end: "17a" },
      { num: 2, name: "לא יחפור", start: "17a", end: "28a" },
      { num: 3, name: "חזקת הבתים", start: "28a", end: "61a" },
      { num: 4, name: "המוכר את הבית", start: "61a", end: "73a" },
      { num: 5, name: "המוכר את הספינה", start: "73a", end: "92a" },
      { num: 6, name: "המוכר פירות", start: "92a", end: "102b" },
      { num: 7, name: "בית כור", start: "102b", end: "108a" },
      { num: 8, name: "יש נוחלין", start: "108a", end: "139b" },
      { num: 9, name: "מי שמת", start: "139b", end: "160a" },
      { num: 10, name: "גט פשוט", start: "160a", end: "176b" }
    ],
    Sanhedrin: [
      { num: 1, name: "דיני ממונות", start: "2a", end: "18a" },
      { num: 2, name: "כהן גדול", start: "18a", end: "23a" },
      { num: 3, name: "זה בורר", start: "23a", end: "32a" },
      { num: 4, name: "אחד דיני ממונות", start: "32a", end: "40a" },
      { num: 5, name: "היו בודקין", start: "40a", end: "42b" },
      { num: 6, name: "נגמר הדין", start: "42b", end: "49b" },
      { num: 7, name: "ארבע מיתות", start: "49b", end: "68b" },
      { num: 8, name: "בן סורר ומורה", start: "68b", end: "76b" },
      { num: 9, name: "הנשרפין", start: "76b", end: "84b" },
      { num: 10, name: "אלו הן הנחנקין", start: "84b", end: "90a" },
      { num: 11, name: "חלק", start: "90a", end: "113b" }
    ]
  };

  function dafCodeToNum(code) {
    const m = String(code || "").match(/^(\d+)([ab])?$/i);
    return m ? Number(m[1]) : 0;
  }

  function dafCodeToChapterIndex(part, code) {
    if (!part || !code) return 1;
    const m = String(code).match(/^(\d+)([ab])?$/i);
    if (!m) return 1;
    const dafNum = Number(m[1]);
    const side = (m[2] || "a").toLowerCase();
    const dafHeb = typeof heb === "function" ? heb(dafNum) : String(dafNum);
    const want = `דף ${dafHeb} ע״${side === "b" ? "ב" : "א"}`;
    const labels = part.labels || [];
    const idx = labels.indexOf(want);
    if (idx !== -1) return idx + 1;
    const alt = labels.indexOf(`דף ${dafHeb} ע״${side === "b" ? "א" : "ב"}`);
    if (alt !== -1) return alt + 1;
    return findBavliChapterForDaf(part.id, dafNum);
  }

  function hydratePerakimForPart(part, rawList) {
    if (!part || !Array.isArray(rawList)) return [];
    const labels = part.labels || [];
    const maxCh = labels.length || part.chapters?.length || 1;
    return rawList.map((p, idx) => {
      const startCh = Math.max(1, Math.min(maxCh, dafCodeToChapterIndex(part, p.start)));
      const endCh = Math.max(startCh, Math.min(maxCh, dafCodeToChapterIndex(part, p.end || p.start)));
      const startDaf = dafCodeToNum(p.start) || getDafNumberFromBavliChapter(part, startCh);
      const endDaf = dafCodeToNum(p.end) || getDafNumberFromBavliChapter(part, endCh);
      const hebNum = typeof heb === "function" ? heb(p.num || (idx + 1)) : String(p.num || (idx + 1));
      const dafRange = typeof heb === "function"
        ? (startDaf === endDaf ? ("דף " + heb(startDaf)) : ("דפים " + heb(startDaf) + "–" + heb(endDaf)))
        : (startDaf + "-" + endDaf);
      return {
        num: p.num || (idx + 1),
        hebNum,
        name: p.name || ("פרק " + hebNum),
        startCh,
        endCh,
        startDaf,
        endDaf,
        dafRange
      };
    });
  }

  function readPerakimCache() {
    try { return JSON.parse(localStorage.getItem(PERAKIM_CACHE_KEY) || "{}") || {}; }
    catch { return {}; }
  }

  function writePerakimCache(cache) {
    try { localStorage.setItem(PERAKIM_CACHE_KEY, JSON.stringify(cache)); } catch {}
  }

  async function fetchBavliPerakim(part) {
    if (!part || part.kind !== "bavli") return [];
    if (BAVLI_PERAKIM_BUILTIN[part.id]) {
      return hydratePerakimForPart(part, BAVLI_PERAKIM_BUILTIN[part.id]);
    }
    const cache = readPerakimCache();
    if (Array.isArray(cache[part.id]) && cache[part.id].length) {
      return hydratePerakimForPart(part, cache[part.id]);
    }
    try {
      const slug = String(part.id).replace(/\s+/g, "_");
      const res = await fetch("https://www.sefaria.org/api/v2/index/" + encodeURIComponent(slug), {
        headers: { "Accept": "application/json" }
      });
      if (!res.ok) return [];
      const data = await res.json();
      const nodes = data?.alts?.Chapters?.nodes || [];
      const parsed = [];
      nodes.forEach((n, idx) => {
        const heTitle = String(n.heTitle || (n.titles || []).find(t => t.lang === "he")?.text || "").trim();
        const wholeRef = String(n.wholeRef || "");
        const m = wholeRef.match(/(\d+[ab])(?:\s*-\s*(\d+[ab]))?/i);
        if (!m) return;
        parsed.push({
          num: idx + 1,
          name: heTitle || ("פרק " + (idx + 1)),
          start: m[1].toLowerCase(),
          end: (m[2] || m[1]).toLowerCase()
        });
      });
      if (parsed.length) {
        cache[part.id] = parsed;
        writePerakimCache(cache);
        return hydratePerakimForPart(part, parsed);
      }
    } catch {}
    return [];
  }

  return {
    getScheduleSync,
    syncWithSefaria,
    isTodayDafYomi,
    getDafNumberFromBavliChapter,
    getUniqueDafNumbersForBavli,
    findBavliChapterForDaf,
    isTorahBook,
    getAllParashot,
    getParashotForBook,
    fetchBavliPerakim
  };
})();
