// דף הפתיחה התורני-מודרני של בית המדרש הדיגיטלי, מחובר ישירות לענן ולמערכת הדרגות.
function welcomePage() {
  const page = document.createElement("div");
  page.className = "welcome-page";

  const authSt = typeof CloudService !== "undefined" ? CloudService.getAuthState() : { signedIn: false };
  const heroImgSrc = (typeof ASSET_ROOT !== "undefined" ? ASSET_ROOT : "assets/") + "welcome/beit_midrash_hero.jpg";
  const escHtml = s => String(s || "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  const rawName = (authSt.profile?.nickname || "").trim() || authSt.profile?.displayName || "לומד";
  const safeName = escHtml(typeof stripEmojis === "function" ? stripEmojis(rawName) : rawName);
  const safeRankLabel = escHtml(typeof getRankLabel === "function" ? getRankLabel(authSt.rankId) : "מבקש תורה");

  const navAuthHtml = authSt.signedIn
    ? `<button type="button" class="welcome-user-pill" data-open-card>
         <span>${safeName}</span>
         <span class="rank-badge rank-${authSt.rankId || "mevakesh"}">${safeRankLabel}</span>
       </button>
       <a class="welcome-nav-enter" href="#home">כניסה לבית המדרש</a>`
    : `<button type="button" class="welcome-nav-google" data-google-login>התחברות עם גוגל</button>
       <a class="welcome-nav-enter" href="#home">כניסה לבית המדרש</a>`;

  const heroSecondaryHtml = authSt.signedIn
    ? `<button type="button" class="welcome-cta-glass" data-open-card>כרטיס הלומד שלי</button>`
    : `<button type="button" class="welcome-cta-glass" data-google-login>התחברות עם גוגל</button>`;

  const closingSecondaryHtml = authSt.signedIn
    ? `<button type="button" class="welcome-cta-glass welcome-cta-lg" data-open-card>כרטיס הלומד שלי</button>`
    : `<button type="button" class="welcome-cta-glass welcome-cta-lg" data-google-login>התחברות עם גוגל</button>`;

  const ranksCardAttr = authSt.signedIn ? "data-open-card" : "data-google-login";
  const ranksCardCta = authSt.signedIn ? "צפייה בכרטיס הלומד ←" : "התחברות והצטרפות ←";

  const sampleData = {
    "1": {
      commentary: {
        title: "רש״י על בראשית א׳, א׳",
        body: "רש״י פותח בשאלה מדוע התחילה התורה בתיאור הבריאה ולא במצווה הראשונה. פתחו את המקור כדי לעיין ברש״י, רמב״ן, אבן עזרא ושאר המפרשים."
      },
      discussion: {
        title: "שקלא וטריא חי סביב פסוק א׳",
        body: "לומדים שואלים קושיות, מצטטים ישירות מתוך המפרשים, משיבים בתשובות ומדרגים תובנות תורניות בזמן אמת."
      },
      innovations: {
        title: "חידושים ומאמרים שמורים בענן",
        body: "כותבים חידוש ממוקד או מאמר רחב בעיצוב נקי וגופנים עבריים, ומשתפים את העיון עם כלל הלומדים באתר."
      }
    },
    "2": {
      commentary: {
        title: "רמב״ן ואבן עזרא על בראשית א׳, ב׳",
        body: "המפרשים מבארים את משמעות ״תהו ובהו״ ואת היחס בין חומר היולי לצורה — בסידור נקי לפי ראשונים ואחרונים."
      },
      discussion: {
        title: "שקלא וטריא סביב פסוק ב׳",
        body: "ניתן לסמן משפט מתוך רש״י או רמב״ן, לפתוח קושיה עם ציטוט מובנה, ולהעביר קושיות פתוחות לעיון נוסף."
      },
      innovations: {
        title: "חידושים על סדר הבריאה",
        body: "הפרדה ברורה בין חידוש קצר למאמר רחב, עם תגובות לומדים ושמירה מיידית בענן לכל בית המדרש."
      }
    },
    "3": {
      commentary: {
        title: "ספורנו ובעל הטורים על בראשית א׳, ג׳",
        body: "ביאור בריאת האור במאמר ה׳ והקשר בין אור היום הראשון למאורות היום הרביעי, מול הפסוק ובלי להיעלם בדף."
      },
      discussion: {
        title: "שקלא וטריא סביב פסוק ג׳",
        body: "שאלות ותשובות עם אפשרות להסתיר תשובות עד שתנסו ליישב לבד, ודירוג תשובות שיישבו את הקושיה."
      },
      innovations: {
        title: "מאמרים ועיונים על ״יהי אור״",
        body: "מעבר חלק בין עיון בפסוק לבין מאמרים של לומדים אחרים, תוך שמירת מסלול הלימוד האישי שלך."
      }
    }
  };

  let activeSampleVerse = "1";
  let activeSampleTab = "commentary";

  page.innerHTML = `
    <header class="welcome-header">
      <div class="welcome-nav">
        <a class="welcome-brand" href="#welcome">
          <span class="welcome-mark" aria-hidden="true">
            <svg viewBox="0 0 48 48"><path d="M24 13c-6-4-12-5-19-3v25c7-2 13-1 19 3 6-4 12-5 19-3V10c-7-2-13-1-19 3Zm0 0v25M10 16c4-1 8 0 11 2m6 0c3-2 7-3 11-2"/></svg>
          </span>
          <span>בית המדרש<small>בית המדרש הדיגיטלי</small></span>
        </a>
        <nav class="welcome-nav-links" aria-label="ניווט בדף הפתיחה">
          <a href="#welcome" data-scroll="welcome-features">יתרונות האתר</a>
          <a href="#welcome" data-scroll="welcome-example">דוגמה ללימוד</a>
          <a href="#welcome" data-scroll="welcome-library">הספרייה</a>
        </nav>
        <div class="welcome-nav-actions">
          <button type="button" class="theme-toggle-btn welcome-theme-toggle" data-theme-toggle aria-label="מעבר למצב לילה חמים" title="מצב לילה חמים"></button>
          ${navAuthHtml}
        </div>
      </div>
    </header>

    <section class="welcome-hero">
      <div class="welcome-hero-bg" aria-hidden="true">
        <img src="${heroImgSrc}" alt="">
        <div class="welcome-hero-overlay"></div>
      </div>
      <div class="welcome-hero-frame" aria-hidden="true"></div>
      <div class="welcome-hero-inner">
        <div class="welcome-hero-copy">
          <span class="welcome-eyebrow"><i></i>בית מדרש חי ומסונכרן בענן</span>
          <h1>בית המדרש</h1>
          <p class="welcome-lead">החיבור התורני שלך. לומדים, מעיינים ויוצרים יחד</p>
          <p class="welcome-description">ספריית מקורות חיה ומסונכרנת בענן: תנ״ך, משנה, בבלי וירושלמי, לצד דיון חי של לומדים, שאלות ותשובות, חידושים, וסימון אישי של ״מה שלמדתי״ השמור עבורך בענן.</p>
          <div class="welcome-hero-actions">
            <a class="welcome-cta-gold" href="#home">כניסה לבית המדרש <span aria-hidden="true">←</span></a>
            ${heroSecondaryHtml}
          </div>
          <div class="welcome-hero-metrics" aria-label="היקף הספרייה">
            <div><strong>כ״ד</strong><span>ספרי תנ״ך</span></div>
            <div><strong>ס״ג</strong><span>מסכתות משנה</span></div>
            <div><strong>ל״ז</strong><span>מסכתות בבלי</span></div>
            <div><strong>ל״ט</strong><span>מסכתות ירושלמי</span></div>
          </div>
        </div>
      </div>
    </section>

    <div class="welcome-content">
      <section id="welcome-features" class="welcome-section">
        <div class="welcome-section-intro">
          <span class="welcome-kicker">כל כלי הלימוד במקום אחד</span>
          <h2>בית המדרש הדיגיטלי — מסודר, חי ומכובד</h2>
          <p>תשתית לימודית נקייה המשלבת בין ספריית מקורות מלאה לבין שיח תורני חי, מפוקח ומסונכרן בזמן אמת.</p>
        </div>
        <div class="welcome-features-grid">
          <a class="welcome-glass-card" href="#tanakh">
            <span class="welcome-card-icon" aria-hidden="true">
              <svg viewBox="0 0 28 28"><path d="M14 7c-3.5-2.4-7.5-3-11-1.6v16.2c3.5-1.4 7.5-.8 11 1.6 3.5-2.4 7.5-3 11-1.6V5.4C21.5 4 17.5 4.6 14 7Zm0 0v16.2M6 10.5c2.2-.4 4.3 0 6 1.2m4 0c1.7-1.2 3.8-1.6 6-1.2"/></svg>
            </span>
            <h3>הספרייה התורנית</h3>
            <p>תנ״ך, בבלי, ירושלמי ומשנה בגישה מהירה, עם כל המפרשים מול העיניים.</p>
            <span class="welcome-card-cta">פתיחת הספרייה ←</span>
          </a>

          <a class="welcome-glass-card" href="#read/Genesis/1/1/discussion">
            <span class="welcome-card-icon" aria-hidden="true">
              <svg viewBox="0 0 28 28"><path d="M6 19.5A4.5 4.5 0 0 1 6.8 10.6a6.5 6.5 0 0 1 12.6-1.2A4.5 4.5 0 0 1 21 19.5H6Z"/><path d="M10 15h8M10 12h5"/></svg>
            </span>
            <h3>דיון וחידושים בענן</h3>
            <p>שאלות ותשובות, הערות, חידושים ומאמרים שנשמרים ומתעדכנים מיידית לכולם.</p>
            <span class="welcome-card-cta">עיון בשקלא וטריא ←</span>
          </a>

          <button type="button" class="welcome-glass-card" ${ranksCardAttr}>
            <span class="welcome-card-icon" aria-hidden="true">
              <svg viewBox="0 0 28 28"><path d="M14 3.5 22.5 7v6.8c0 5.4-3.6 9.6-8.5 11.2-4.9-1.6-8.5-5.8-8.5-11.2V7L14 3.5Z"/><path d="m10.5 14 2.3 2.3 4.8-5"/></svg>
            </span>
            <h3>4 דרגות לומדים</h3>
            <p>ממבקש תורה ואברך ועד משיב ומנהל בית המדרש — מקום מוגן, מפוקח ומכובד לכל לומד.</p>
            <span class="welcome-card-cta">${ranksCardCta}</span>
          </button>

          <a class="welcome-glass-card" href="#home">
            <span class="welcome-card-icon" aria-hidden="true">
              <svg viewBox="0 0 28 28"><rect x="4" y="4" width="20" height="20" rx="4"/><path d="m9.5 14.5 3.2 3.2 6-6.8"/></svg>
            </span>
            <h3>סימון ״מה שלמדתי״ בענן</h3>
            <p>סמנו בלחיצה אחת כל פרק תנ״ך, דף גמרא או פרק משנה שלמדתם — עם מעקב הספקים אישי בענן, שביל לימוד וכרטיס לומד.</p>
            <span class="welcome-card-cta">מעבר ללימוד ולמעקב ←</span>
          </a>
        </div>
      </section>

      <section id="welcome-example" class="welcome-section welcome-example">
        <div class="welcome-section-intro">
          <span class="welcome-kicker">הצצה למסך הלימוד</span>
          <h2>כך מעיינים בבית המדרש הדיגיטלי</h2>
          <p>לחצו על אחד הפסוקים ודפדפו בין הלשוניות כדי לראות כיצד המפרשים, השקלא וטריא והחידושים מסודרים לצד הטקסט.</p>
        </div>
        <div class="welcome-sample">
          <div class="welcome-sample-ref">תנ״ך · בראשית א׳, א׳–ג׳</div>
          <div class="welcome-sample-verses" role="group" aria-label="בחירת פסוק לדוגמה">
            <button type="button" class="welcome-sample-verse" data-sample-verse="1" aria-pressed="true">
              <span class="welcome-verse-num">א</span>
              <span class="welcome-verse-text">בְּרֵאשִׁית בָּרָא אֱלֹהִים אֵת הַשָּׁמַיִם וְאֵת הָאָרֶץ׃</span>
            </button>
            <button type="button" class="welcome-sample-verse" data-sample-verse="2" aria-pressed="false">
              <span class="welcome-verse-num">ב</span>
              <span class="welcome-verse-text">וְהָאָרֶץ הָיְתָה תֹהוּ וָבֹהוּ וְחֹשֶׁךְ עַל־פְּנֵי תְהוֹם וְרוּחַ אֱלֹהִים מְרַחֶפֶת עַל־פְּנֵי הַמָּיִם׃</span>
            </button>
            <button type="button" class="welcome-sample-verse" data-sample-verse="3" aria-pressed="false">
              <span class="welcome-verse-num">ג</span>
              <span class="welcome-verse-text">וַיֹּאמֶר אֱלֹהִים יְהִי אוֹר וַיְהִי־אוֹר׃</span>
            </button>
          </div>
          <div class="welcome-tabs" role="group" aria-label="בחירת לשונית בדוגמה">
            <button type="button" data-preview="commentary" aria-pressed="true">מפרשים</button>
            <button type="button" data-preview="discussion" aria-pressed="false">שקלא וטריא</button>
            <button type="button" data-preview="innovations" aria-pressed="false">חידושים</button>
          </div>
          <div class="welcome-sample-body" aria-live="polite">
            <strong data-sample-title>${sampleData["1"].commentary.title}</strong>
            <p data-sample-text>${sampleData["1"].commentary.body}</p>
          </div>
          <a class="welcome-sample-link" data-example-link href="#read/Genesis/1/1/commentary">פתיחת המקור בבית המדרש ←</a>
        </div>
      </section>

      <section id="welcome-library" class="welcome-section">
        <div class="welcome-section-intro">
          <span class="welcome-kicker">פתיחת ספר</span>
          <h2>מאיפה מתחילים ללמוד?</h2>
          <p>בחרו תחום בספרייה, פתחו פרק או דף, ועיינו מיד במפרשים ובדיונים של הלומדים.</p>
        </div>
        <div class="welcome-library-links">
          <a href="#tanakh"><strong>תנ״ך</strong><span>תורה, נביאים וכתובים</span><b>←</b></a>
          <a href="#gemara"><strong>תלמוד בבלי</strong><span>ל״ז מסכתות ופירושי הראשונים והאחרונים</span><b>←</b></a>
          <a href="#yerushalmi"><strong>תלמוד ירושלמי</strong><span>ל״ט מסכתות בחלוקה נוחה להלכות וקטעים</span><b>←</b></a>
          <a href="#mishnah"><strong>משנה</strong><span>שישה סדרים ומפרשי המשנה העיקריים</span><b>←</b></a>
        </div>
      </section>

      <section class="welcome-closing-banner" aria-label="קריאה לפתיחת לימוד">
        <div class="welcome-closing-ornament" aria-hidden="true"></div>
        <div class="welcome-closing-copy">
          <span class="welcome-eyebrow"><i></i>בית המדרש הדיגיטלי</span>
          <h2>הגמרא פתוחה. בואו נלמד יחד.</h2>
          <p>הצטרף לעשרות לומדים ואברכים המעיינים ונושאים ונותנים בעומקה של תורה.</p>
        </div>
        <div class="welcome-closing-actions">
          <a class="welcome-cta-gold welcome-cta-lg" href="#home">כניסה לבית המדרש <span aria-hidden="true">←</span></a>
          ${closingSecondaryHtml}
        </div>
      </section>
    </div>

    <footer class="welcome-footer">
      <strong>בית המדרש הדיגיטלי · הספרייה התורנית</strong>
      <span>מקורות מתוך <a href="https://www.sefaria.org/" target="_blank" rel="noreferrer">ספריא</a> · פרטי הנוסח והרישיון מופיעים ליד כל מקור.</span>
    </footer>`;

  function updateSampleView() {
    const verseEntry = sampleData[activeSampleVerse] || sampleData["1"];
    const tabEntry = verseEntry[activeSampleTab] || verseEntry.commentary;
    const titleEl = page.querySelector("[data-sample-title]");
    const textEl = page.querySelector("[data-sample-text]");
    if (titleEl) titleEl.textContent = tabEntry.title;
    if (textEl) textEl.textContent = tabEntry.body;

    page.querySelectorAll("[data-sample-verse]").forEach(btn => {
      btn.setAttribute("aria-pressed", String(btn.dataset.sampleVerse === activeSampleVerse));
    });
    page.querySelectorAll("[data-preview]").forEach(btn => {
      btn.setAttribute("aria-pressed", String(btn.dataset.preview === activeSampleTab));
    });

    const linkEl = page.querySelector("[data-example-link]");
    if (linkEl) {
      const base = typeof readUrl === "function" ? readUrl("Genesis", 1, Number(activeSampleVerse)) : `#read/Genesis/1/${activeSampleVerse}`;
      linkEl.href = base + "/" + activeSampleTab;
    }
  }

  page.addEventListener("click", event => {
    const target = event.target.closest("[data-scroll],[data-google-login],[data-open-card],[data-preview],[data-sample-verse],[data-theme-toggle]");
    if (!target) return;
    event.preventDefault();

    if (target.hasAttribute("data-theme-toggle")) {
      if (typeof toggleWarmNightTheme === "function") toggleWarmNightTheme();
      return;
    }

    if (target.hasAttribute("data-scroll")) {
      page.querySelector("#" + target.dataset.scroll)?.scrollIntoView({ behavior: "smooth" });
      return;
    }

    if (target.hasAttribute("data-google-login")) {
      if (typeof handleGoogleLogin === "function") {
        handleGoogleLogin().then(() => {
          if (typeof CloudService !== "undefined" && CloudService.getAuthState().signedIn) {
            location.hash = "#home";
          }
        });
      }
      return;
    }

    if (target.hasAttribute("data-open-card")) {
      if (typeof CloudService !== "undefined" && typeof openLearnerCard === "function") {
        const st = CloudService.getAuthState();
        if (st.signedIn && st.user?.uid) {
          openLearnerCard(st.user.uid, st.profile?.displayName, st.rankId);
        }
      }
      return;
    }

    if (target.hasAttribute("data-sample-verse")) {
      activeSampleVerse = target.dataset.sampleVerse || "1";
      updateSampleView();
      return;
    }

    if (target.hasAttribute("data-preview")) {
      activeSampleTab = target.dataset.preview || "commentary";
      updateSampleView();
    }
  });

  if (typeof syncThemeButtons === "function") setTimeout(syncThemeButtons, 0);
  return page;
}

function localProfile() {
  if (typeof CloudService !== "undefined") {
    const st = CloudService.getAuthState();
    if (st.signedIn) {
      const nick = (st.profile?.nickname || "").trim();
      if (nick) return nick;
      if (st.profile?.displayName) return st.profile.displayName;
    }
  }
  return "";
}

function initializeWelcome() {
  // ההתחברות והפרופילים מנוהלים כעת במלואם דרך cloud.js ו-Firebase Auth.
}
