/* ===================================================
   הגדרות Firebase, מנהל בית המדרש ו-4 דרגות הלומדים
   שמות הדרגות שמורים כאן במקום מרכזי אחד — קל לשנות בכל עת.
   =================================================== */

const FIREBASE_CONFIG = {
  apiKey: "AIzaSyBuCbQOR0UBOPrUA6Qmw7GjosOAMBBcFb0",
  authDomain: "bit-midrash.firebaseapp.com",
  projectId: "bit-midrash",
  storageBucket: "bit-midrash.firebasestorage.app",
  messagingSenderId: "493783180249",
  appId: "1:493783180249:web:3f469e9eb8b27dcc136fc8",
  measurementId: "G-QHQ9616D5H"
};

/* כתובת המייל של מנהל בית המדרש (בעל האתר) */
const ADMIN_EMAIL = "eyalvayzgan1234@gmail.com";

/* 4 דרגות לומדים מחוברים — לשינוי שם דרגה בעתיד עורכים רק את שדה label */
const USER_RANKS = {
  mevakesh: {
    id: "mevakesh",
    label: "מבקש תורה",
    description: "הודעות חדשות נשלחות למסלול אישור לפני פרסום לציבור",
    order: 1,
    canAutoPublish: false,
    canModerate: false,
    canTzarich: false,
    canAdmin: false
  },
  avrech: {
    id: "avrech",
    label: "אברך",
    description: "פרסום חופשי ומיידי באתר",
    order: 2,
    canAutoPublish: true,
    canModerate: false,
    canTzarich: false,
    canAdmin: false
  },
  meshiv: {
    id: "meshiv",
    label: "משיב",
    description: "אישור ודחיית הודעות ממתינות והעברה לצריך עיון",
    order: 3,
    canAutoPublish: true,
    canModerate: true,
    canTzarich: true,
    canAdmin: false
  },
  admin: {
    id: "admin",
    label: "מנהל בית המדרש",
    description: "שליטה מלאה באתר, בדרגות הלומדים ובדיווחים",
    order: 4,
    canAutoPublish: true,
    canModerate: true,
    canTzarich: true,
    canAdmin: true
  }
};

/* הדרגות שמנהל בית המדרש יכול להעניק ללומדים אחרים */
const ASSIGNABLE_RANKS = ["mevakesh", "avrech", "meshiv"];

function getRankInfo(rankId) {
  return USER_RANKS[rankId] || USER_RANKS.mevakesh;
}

function getRankLabel(rankId) {
  return getRankInfo(rankId).label;
}

function isAdminEmail(email) {
  return String(email || "").trim().toLowerCase() === ADMIN_EMAIL.toLowerCase();
}
