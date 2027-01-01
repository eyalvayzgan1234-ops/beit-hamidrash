/* ===================================================
   שכבת הענן של בית המדרש — Firebase Auth + Firestore
   עובדת ישירות בדפדפן דרך Firebase CDN (ללא צורך בבנייה).
   =================================================== */

const CloudService = (() => {
  let app = null;
  let auth = null;
  let db = null;
  let initialized = false;
  let initError = "";

  let currentUser = null;     // Firebase Auth user
  let currentProfile = null;  // Firestore users/{uid} doc
  let authListeners = [];
  let authInitialized = false;
  let profileUnsub = null;
  let progressUnsub = null;
  let privateNotesUnsub = null;
  let myEntriesUnsub = null;
  let myRepliesUnsub = null;
  let notifUnsub = null;
  let chatsUnsub = null;
  let activeChatMessagesUnsub = null;
  let activeChatId = "";
  let pendingUnsubEntries = null;
  let pendingUnsubReplies = null;
  let pendingUnsubNameReqs = null;
  let pendingUnsubActionReqs = null;
  let unitUnsubs = [];

  let studyProgress = { tanakh: {}, bavli: {}, yerushalmi: {}, mishnah: {} };
  let progressListeners = [];

  let privateNotesMap = new Map();
  let privateNotesListeners = [];

  let myOwnEntriesMap = new Map();
  let myOwnRepliesMap = new Map();
  let myWrittenByUnit = new Map();
  let myActivityListeners = [];

  let notificationsList = [];
  let notifListeners = [];
  let cachedAdminUids = null;

  let chatsList = [];
  let chatListListeners = [];

  const profileCache = new Map();
  let unitState = {
    unitKey: "",
    entriesByTag: new Map(), // tag -> Map(id -> entry doc)
    repliesByTag: new Map(), // tag -> Map(id -> reply doc)
    loaded: false,
    onChange: null
  };

  let pendingState = {
    entries: [],
    replies: [],
    nameRequests: [],
    actionRequests: [],
    listeners: []
  };

  function safeInit() {
    if (initialized) return true;
    try {
      if (typeof firebase === "undefined" || typeof FIREBASE_CONFIG === "undefined") {
        initError = "ספריית הענן אינה זמינה (בדקו חיבור לאינטרנט).";
        return false;
      }
      app = firebase.apps.length ? firebase.app() : firebase.initializeApp(FIREBASE_CONFIG);
      auth = firebase.auth();
      db = firebase.firestore();
      initialized = true;
      setupAuthObserver();
      return true;
    } catch (err) {
      initError = err?.message || "שגיאה באתחול החיבור לענן.";
      return false;
    }
  }

  function isReady() {
    return initialized && Boolean(db) && Boolean(auth);
  }

  function getAuthState() {
    const rankId = currentProfile?.rank || (currentUser && isAdminEmail(currentUser.email) ? "admin" : null);
    const rank = rankId ? getRankInfo(rankId) : null;
    return {
      ready: isReady(),
      authResolved: authInitialized,
      initError,
      signedIn: Boolean(currentUser),
      user: currentUser,
      profile: currentProfile,
      rankId,
      rank,
      isModerator: Boolean(rank?.canModerate),
      isAdmin: Boolean(rank?.canAdmin),
      canTzarich: Boolean(rank?.canTzarich),
      canAutoPublish: Boolean(rank?.canAutoPublish),
      needsNameSetup: Boolean(currentUser && currentProfile?.needsNameSetup),
      rulesAccepted: Boolean(currentUser && currentProfile?.rulesAccepted)
    };
  }

  function notifyAuth() {
    const st = getAuthState();
    for (const fn of authListeners) {
      try { fn(st); } catch {}
    }
  }

  function onAuthChange(fn) {
    authListeners.push(fn);
    return () => { authListeners = authListeners.filter(f => f !== fn); };
  }

  function cleanName(name, fallback = "לומד") {
    const s = typeof stripEmojis === "function" ? stripEmojis(name) : String(name || "");
    return s.trim().slice(0, 60) || fallback;
  }

  function getPublicName(profile, fallback = "לומד") {
    const nick = cleanName(profile?.nickname || "", "");
    if (nick) return nick;
    return cleanName(profile?.displayName || "", fallback);
  }

  function defaultStats() {
    return { messages: 0, reactions: 0, chidushim: 0, articles: 0 };
  }

  async function ensureUserProfile(fbUser) {
    const ref = db.collection("users").doc(fbUser.uid);
    const isOwner = isAdminEmail(fbUser.email);

    try {
      const snap = await ref.get();
      if (!snap.exists) {
        // בהרשמה ראשונה לא לוקחים אוטומטית את השם מהמייל — מסמנים בחירת שם/כינוי ואישור כללי בית המדרש
        const docData = {
          uid: fbUser.uid,
          displayName: "לומד חדש",
          nickname: "",
          needsNameSetup: true,
          rulesAccepted: false,
          rank: isOwner ? "admin" : "mevakesh",
          stats: defaultStats(),
          createdAt: firebase.firestore.FieldValue.serverTimestamp(),
          updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        };
        await ref.set(docData);
        try {
          await db.collection("users_private").doc(fbUser.uid).set({
            uid: fbUser.uid,
            email: String(fbUser.email || "").toLowerCase(),
            displayName: docData.displayName,
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
          }, { merge: true });
        } catch {}
        return { ...docData, stats: defaultStats() };
      }

      const existing = snap.data() || {};
      const patch = {};
      if (isOwner && existing.rank !== "admin") {
        patch.rank = "admin";
      }
      if (!existing.stats) {
        patch.stats = defaultStats();
      }
      if (Object.keys(patch).length) {
        patch.updatedAt = firebase.firestore.FieldValue.serverTimestamp();
        await ref.update(patch);
      }
      try {
        await db.collection("users_private").doc(fbUser.uid).set({
          uid: fbUser.uid,
          email: String(fbUser.email || "").toLowerCase(),
          displayName: existing.displayName || "לומד",
          updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        }, { merge: true });
      } catch {}

      return {
        uid: fbUser.uid,
        displayName: existing.displayName || "לומד",
        nickname: existing.nickname || "",
        needsNameSetup: Boolean(existing.needsNameSetup),
        rulesAccepted: Boolean(existing.rulesAccepted),
        rulesAcceptedAt: existing.rulesAcceptedAt || null,
        rank: isOwner ? "admin" : (existing.rank || "mevakesh"),
        stats: { ...defaultStats(), ...(existing.stats || {}) }
      };
    } catch {
      return {
        uid: fbUser.uid,
        displayName: "לומד",
        nickname: "",
        needsNameSetup: false,
        rulesAccepted: false,
        rulesAcceptedAt: null,
        rank: isOwner ? "admin" : "mevakesh",
        stats: defaultStats()
      };
    }
  }

  function stopModerationWatchers() {
    if (pendingUnsubEntries) { pendingUnsubEntries(); pendingUnsubEntries = null; }
    if (pendingUnsubReplies) { pendingUnsubReplies(); pendingUnsubReplies = null; }
    if (pendingUnsubNameReqs) { pendingUnsubNameReqs(); pendingUnsubNameReqs = null; }
    if (pendingUnsubActionReqs) { pendingUnsubActionReqs(); pendingUnsubActionReqs = null; }
    pendingState.entries = [];
    pendingState.replies = [];
    pendingState.nameRequests = [];
    pendingState.actionRequests = [];
    notifyPending();
  }

  function buildPendingPayload() {
    const isAdmin = getAuthState().isAdmin;
    const nameReqs = isAdmin ? pendingState.nameRequests : [];
    const actionReqs = isAdmin ? pendingState.actionRequests : [];
    const messageTotal = pendingState.entries.length + pendingState.replies.length;
    return {
      entries: pendingState.entries,
      replies: pendingState.replies,
      nameRequests: nameReqs,
      actionRequests: actionReqs,
      messageTotal,
      total: messageTotal + nameReqs.length + actionReqs.length
    };
  }

  function notifyPending() {
    const payload = buildPendingPayload();
    for (const fn of pendingState.listeners) {
      try { fn(payload); } catch {}
    }
  }

  function onPendingChange(fn) {
    pendingState.listeners.push(fn);
    fn(buildPendingPayload());
    return () => { pendingState.listeners = pendingState.listeners.filter(f => f !== fn); };
  }

  function startModerationWatchers() {
    stopModerationWatchers();
    const st = getAuthState();
    if (!isReady() || !st.isModerator) return;

    pendingUnsubEntries = db.collection("entries")
      .where("status", "==", "pending")
      .onSnapshot(snap => {
        const list = [];
        snap.forEach(doc => list.push(normalizeDocCoords({ id: doc.id, itemType: "entry", ...doc.data() })));
        list.sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
        pendingState.entries = list;
        notifyPending();
      }, () => {});

    pendingUnsubReplies = db.collection("replies")
      .where("status", "==", "pending")
      .onSnapshot(snap => {
        const list = [];
        snap.forEach(doc => list.push(normalizeDocCoords({ id: doc.id, itemType: "reply", ...doc.data() })));
        list.sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
        pendingState.replies = list;
        notifyPending();
      }, () => {});

    if (st.isAdmin) {
      pendingUnsubNameReqs = db.collection("name_requests")
        .where("status", "==", "pending")
        .onSnapshot(snap => {
          const list = [];
          snap.forEach(doc => list.push({ id: doc.id, ...doc.data() }));
          list.sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
          pendingState.nameRequests = list;
          notifyPending();
        }, () => {});

      pendingUnsubActionReqs = db.collection("action_requests")
        .where("status", "==", "pending")
        .onSnapshot(snap => {
          const list = [];
          snap.forEach(doc => list.push({ id: doc.id, ...doc.data() }));
          list.sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
          pendingState.actionRequests = list;
          notifyPending();
        }, () => {});
    }
  }

  function setupAuthObserver() {
    auth.onAuthStateChanged(async fbUser => {
      authInitialized = true;
      if (profileUnsub) { profileUnsub(); profileUnsub = null; }
      if (progressUnsub) { progressUnsub(); progressUnsub = null; }
      if (privateNotesUnsub) { privateNotesUnsub(); privateNotesUnsub = null; }
      if (myEntriesUnsub) { myEntriesUnsub(); myEntriesUnsub = null; }
      if (myRepliesUnsub) { myRepliesUnsub(); myRepliesUnsub = null; }
      if (notifUnsub) { notifUnsub(); notifUnsub = null; }
      if (chatsUnsub) { chatsUnsub(); chatsUnsub = null; }
      if (activeChatMessagesUnsub) { activeChatMessagesUnsub(); activeChatMessagesUnsub = null; activeChatId = ""; }
      currentUser = fbUser || null;
      if (!fbUser) {
        currentProfile = null;
        studyProgress = { tanakh: {}, bavli: {}, yerushalmi: {}, mishnah: {} };
        privateNotesMap = new Map();
        myOwnEntriesMap = new Map();
        myOwnRepliesMap = new Map();
        myWrittenByUnit = new Map();
        notificationsList = [];
        chatsList = [];
        notifyProgress();
        notifyPrivateNotes();
        notifyMyActivity();
        notifyNotifs();
        notifyChats();
        stopModerationWatchers();
        notifyAuth();
        if (unitState.unitKey && unitState.onChange) {
          subscribeUnit(unitState.unitKey, unitState.onChange);
        }
        return;
      }

      currentProfile = await ensureUserProfile(fbUser);
      profileCache.set(fbUser.uid, currentProfile);
      notifyAuth();

      // Listen live to own profile changes (rank, approved displayName, nickname, onboarding)
      profileUnsub = db.collection("users").doc(fbUser.uid).onSnapshot(snap => {
        if (!snap.exists) return;
        const d = snap.data() || {};
        const prevMod = getAuthState().isModerator;
        const prevAdmin = getAuthState().isAdmin;
        currentProfile = {
          uid: fbUser.uid,
          displayName: d.displayName || currentProfile?.displayName || "לומד",
          nickname: d.nickname || "",
          needsNameSetup: Boolean(d.needsNameSetup),
          rulesAccepted: Boolean(d.rulesAccepted),
          rulesAcceptedAt: d.rulesAcceptedAt || null,
          rank: isAdminEmail(fbUser.email) ? "admin" : (d.rank || "mevakesh"),
          stats: { ...defaultStats(), ...(d.stats || {}) }
        };
        profileCache.set(fbUser.uid, currentProfile);
        const nowMod = getAuthState().isModerator;
        const nowAdmin = getAuthState().isAdmin;
        if (nowMod !== prevMod || nowAdmin !== prevAdmin) {
          if (nowMod) startModerationWatchers();
          else stopModerationWatchers();
          if (unitState.unitKey && unitState.onChange) {
            subscribeUnit(unitState.unitKey, unitState.onChange);
          }
        }
        notifyAuth();
      }, () => {});

      // Listen live to own personal Learning Tracker (study_progress/{uid})
      progressUnsub = db.collection("study_progress").doc(fbUser.uid).onSnapshot(snap => {
        const d = snap.exists ? (snap.data() || {}) : {};
        studyProgress = {
          tanakh: (d.tanakh && typeof d.tanakh === "object") ? d.tanakh : {},
          bavli: (d.bavli && typeof d.bavli === "object") ? d.bavli : {},
          yerushalmi: (d.yerushalmi && typeof d.yerushalmi === "object") ? d.yerushalmi : {},
          mishnah: (d.mishnah && typeof d.mishnah === "object") ? d.mishnah : {}
        };
        notifyProgress();
      }, () => {});

      // Listen live to own Personal Notebook (users/{uid}/private_notes)
      privateNotesUnsub = db.collection("users").doc(fbUser.uid).collection("private_notes")
        .onSnapshot(snap => {
          const next = new Map();
          snap.forEach(doc => {
            const d = doc.data() || {};
            if (typeof d.text === "string" && d.text.trim()) {
              next.set(doc.id, { id: doc.id, ...d });
            }
          });
          privateNotesMap = next;
          notifyPrivateNotes();
        }, () => {});

      // Listen live to user's OWN written questions/answers/chiddushim for personal verse icons ONLY
      myEntriesUnsub = db.collection("entries")
        .where("authorUid", "==", fbUser.uid)
        .onSnapshot(snap => {
          const next = new Map();
          snap.forEach(doc => {
            const d = normalizeDocCoords({ id: doc.id, ...(doc.data() || {}) });
            if (d.status !== "rejected" && d.unitKey) next.set(doc.id, d);
          });
          myOwnEntriesMap = next;
          rebuildMyWrittenByUnit();
        }, () => {});

      myRepliesUnsub = db.collection("replies")
        .where("authorUid", "==", fbUser.uid)
        .onSnapshot(snap => {
          const next = new Map();
          snap.forEach(doc => {
            const d = normalizeDocCoords({ id: doc.id, ...(doc.data() || {}) });
            if (d.status !== "rejected" && d.unitKey) next.set(doc.id, d);
          });
          myOwnRepliesMap = next;
          rebuildMyWrittenByUnit();
        }, () => {});

      // Listen live to own Notifications (notifications where recipientUid == uid)
      notifUnsub = db.collection("notifications")
        .where("recipientUid", "==", fbUser.uid)
        .onSnapshot(snap => {
          const list = [];
          snap.forEach(doc => list.push({ id: doc.id, ...doc.data() }));
          list.sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
          notificationsList = list.slice(0, 60);
          notifyNotifs();
        }, () => {});

      // Listen live to own 1-on-1 Private Chats (private_chats where participants contains uid)
      chatsUnsub = db.collection("private_chats")
        .where("participants", "array-contains", fbUser.uid)
        .onSnapshot(snap => {
          const list = [];
          snap.forEach(doc => list.push({ id: doc.id, ...doc.data() }));
          list.sort((a, b) => tsMillis(b.lastMessageAt || b.updatedAt) - tsMillis(a.lastMessageAt || a.updatedAt));
          chatsList = list;
          notifyChats();
        }, () => {});

      if (getAuthState().isModerator) startModerationWatchers();
      if (unitState.unitKey && unitState.onChange) {
        subscribeUnit(unitState.unitKey, unitState.onChange);
      }
    });
  }

  /* ---------- Sign In / Sign Out ---------- */
  async function signInWithGoogle() {
    if (!safeInit()) {
      throw new Error("לא ניתן להתחבר כרגע לענן. בדקו את החיבור לאינטרנט.");
    }
    const provider = new firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    try {
      await auth.signInWithPopup(provider);
      return getAuthState();
    } catch (err) {
      if (err?.code === "auth/operation-not-supported-in-this-environment") {
        throw new Error("התחברות עם גוגל אינה זמינה בפתיחה ישירה של קובץ מקומי. הפעילו את קובץ start-local.bat שבתיקייה והאתר ייפתח בכתובת localhost.");
      }
      if (err?.code === "auth/popup-closed-by-user" || err?.code === "auth/cancelled-popup-request") {
        return null;
      }
      if (err?.code === "auth/unauthorized-domain") {
        throw new Error("הדומיין הזה עדיין אינו מאושר בהגדרות ההתחברות של Firebase.");
      }
      throw new Error("ההתחברות עם גוגל לא הושלמה: " + (err?.message || "נסו שוב."));
    }
  }

  async function signOut() {
    if (!isReady()) return;
    await auth.signOut();
  }

  /* ---------- Timestamps & Ordering ---------- */
  function tsMillis(ts) {
    if (!ts) return Date.now();
    if (typeof ts.toMillis === "function") return ts.toMillis();
    if (typeof ts.seconds === "number") return ts.seconds * 1000;
    return Number(ts) || 0;
  }

  /* ---------- Real-time Subscription for Active Verse / Line ---------- */
  function clearUnitListeners() {
    for (const unsub of unitUnsubs) {
      try { unsub(); } catch {}
    }
    unitUnsubs = [];
  }

  function mergeTaggedMaps(byTagMap) {
    const merged = new Map();
    for (const [tag, subMap] of byTagMap.entries()) {
      for (const [id, doc] of subMap.entries()) {
        const prev = merged.get(id);
        // Prefer approved snapshot if both approved & mine listeners report the same doc
        if (!prev || doc.status === "approved" || tag === "mod" || tag === "mod_fb") {
          merged.set(id, doc);
        }
      }
    }
    return merged;
  }

  function emitUnitChange() {
    if (!unitState.onChange) return;
    const entriesMerged = mergeTaggedMaps(unitState.entriesByTag);
    const repliesMerged = mergeTaggedMaps(unitState.repliesByTag);

    const entries = [...entriesMerged.values()]
      .filter(e => e.status !== "rejected")
      .sort((a, b) => tsMillis(a.createdAt) - tsMillis(b.createdAt));

    const repliesByEntry = new Map();
    for (const r of repliesMerged.values()) {
      if (r.status === "rejected") continue;
      if (!repliesByEntry.has(r.entryId)) repliesByEntry.set(r.entryId, []);
      repliesByEntry.get(r.entryId).push(r);
    }
    for (const arr of repliesByEntry.values()) {
      arr.sort((a, b) => tsMillis(a.createdAt) - tsMillis(b.createdAt));
    }

    const hydrated = entries.map(e => ({
      ...e,
      replies: repliesByEntry.get(e.id) || []
    }));

    unitState.onChange(hydrated, unitState.loaded);
  }

  function subscribeUnit(rawUnitKey, onChange) {
    clearUnitListeners();
    const reqCoords = parseUnitCoords(rawUnitKey);
    const unitKey = reqCoords.unitKey;
    unitState = {
      unitKey,
      entriesByTag: new Map(),
      repliesByTag: new Map(),
      loaded: false,
      onChange
    };
    if (!unitKey || !isReady()) {
      unitState.loaded = true;
      emitUnitChange();
      return;
    }

    const st = getAuthState();
    const attachQuery = (query, targetByTag, sourceTag, colName, filterByCoords = false) => {
      const unsub = query.onSnapshot(snap => {
        const nextMap = new Map();
        snap.forEach(doc => {
          const raw = { id: doc.id, ...doc.data() };
          const norm = normalizeDocCoords(raw);
          if (filterByCoords && norm.unitKey !== unitKey) return;
          maybeHealDocCoords(colName, raw);
          nextMap.set(doc.id, norm);
        });
        targetByTag.set(sourceTag, nextMap);
        unitState.loaded = true;
        emitUnitChange();
      }, err => {
        if (typeof console !== "undefined" && console.warn) {
          console.warn("Firestore unit listener warning (" + sourceTag + "):", err?.code || err?.message || err);
        }
        unitState.loaded = true;
        emitUnitChange();
      });
      unitUnsubs.push(unsub);
    };

    if (st.isModerator) {
      // Moderators & Admin see ALL entries & replies on this unit (approved + pending)
      attachQuery(db.collection("entries").where("unitKey", "==", unitKey), unitState.entriesByTag, "mod", "entries", false);
      attachQuery(db.collection("replies").where("unitKey", "==", unitKey), unitState.repliesByTag, "mod", "replies", false);
      // Safe fallback matching by partId + normalized chapter/verse so legacy/mismatched unitKey items never disappear
      if (reqCoords.partId) {
        attachQuery(db.collection("entries").where("partId", "==", reqCoords.partId), unitState.entriesByTag, "mod_fb", "entries", true);
        attachQuery(db.collection("replies").where("partId", "==", reqCoords.partId), unitState.repliesByTag, "mod_fb", "replies", true);
      }
    } else {
      // Guests & regular learners ALWAYS get all approved entries & replies
      attachQuery(
        db.collection("entries").where("unitKey", "==", unitKey).where("status", "==", "approved"),
        unitState.entriesByTag,
        "approved",
        "entries",
        false
      );
      attachQuery(
        db.collection("replies").where("unitKey", "==", unitKey).where("status", "==", "approved"),
        unitState.repliesByTag,
        "approved",
        "replies",
        false
      );
      // Safe fallback matching by partId + status == approved for items whose stored unitKey format differed
      if (reqCoords.partId) {
        attachQuery(
          db.collection("entries").where("partId", "==", reqCoords.partId).where("status", "==", "approved"),
          unitState.entriesByTag,
          "approved_fb",
          "entries",
          true
        );
        attachQuery(
          db.collection("replies").where("partId", "==", reqCoords.partId).where("status", "==", "approved"),
          unitState.repliesByTag,
          "approved_fb",
          "replies",
          true
        );
      }
      // Signed-in regular learner ALSO sees their own pending entries & replies!
      if (st.signedIn && st.user?.uid) {
        attachQuery(
          db.collection("entries").where("unitKey", "==", unitKey).where("authorUid", "==", st.user.uid),
          unitState.entriesByTag,
          "mine",
          "entries",
          false
        );
        attachQuery(
          db.collection("replies").where("unitKey", "==", unitKey).where("authorUid", "==", st.user.uid),
          unitState.repliesByTag,
          "mine",
          "replies",
          false
        );
        if (reqCoords.partId) {
          attachQuery(
            db.collection("entries").where("partId", "==", reqCoords.partId).where("authorUid", "==", st.user.uid),
            unitState.entriesByTag,
            "mine_fb",
            "entries",
            true
          );
          attachQuery(
            db.collection("replies").where("partId", "==", reqCoords.partId).where("authorUid", "==", st.user.uid),
            unitState.repliesByTag,
            "mine_fb",
            "replies",
            true
          );
        }
      }
    }
  }

  /* ---------- Stats Increment Helper ---------- */
  async function bumpOwnStat(field, delta) {
    if (!isReady() || !currentUser) return;
    try {
      const ref = db.collection("users").doc(currentUser.uid);
      if (delta > 0) {
        await ref.update({
          ["stats." + field]: firebase.firestore.FieldValue.increment(delta),
          updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        });
      } else {
        // Safe non-negative decrement
        const curVal = Number(currentProfile?.stats?.[field]) || 0;
        const nextVal = Math.max(0, curVal + delta);
        await ref.update({
          ["stats." + field]: nextVal,
          updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        });
      }
    } catch {}
  }

  /* ---------- Reaction Labels & Exclusive Reaction Groups ---------- */
  const REACTION_DISPLAY_NAMES = {
    mitztaref: "מצטרף לקושיה",
    tzarichGadol: "צריך עיון גדול",
    yishavta: "יישבת לי",
    mahalach: "מהלך אדיר / חידוש עצום",
    sfatayim: "שפתיים יישק!",
    chidushYafe: "חידוש יפה",
    maamarYafe: "מאמר יפה",
    todahRaba: "תודה רבה"
  };

  const EXCLUSIVE_REACTION_GROUPS = [
    ["mitztaref", "tzarichGadol"],
    ["yishavta", "mahalach", "sfatayim"],
    ["chidushYafe", "maamarYafe"]
  ];

  function getExclusiveSiblings(reactionKey) {
    for (const grp of EXCLUSIVE_REACTION_GROUPS) {
      if (grp.includes(reactionKey)) return grp.filter(k => k !== reactionKey);
    }
    return [];
  }

  function buildTargetHashForDoc(docData, focusId) {
    const coords = parseUnitCoords(docData?.unitKey, docData);
    if (!coords.partId) return "#home";
    const tab = (docData?.kind === "h" || docData?.parentKind === "h") ? "innovations" : "discussion";
    const suffix = focusId ? ("?focus=" + encodeURIComponent(focusId)) : "";
    return "#read/" + encodeURIComponent(coords.partId) + "/" + coords.chapter + "/" + coords.verse + "/" + tab + suffix;
  }

  function shortNotifText(text, maxLen = 95) {
    const cleaned = cleanName(String(text || "").replace(/\s+/g, " "), "");
    return cleaned.length > maxLen ? cleaned.slice(0, maxLen).trim() + "…" : cleaned;
  }

  async function fetchAdminUids() {
    if (Array.isArray(cachedAdminUids) && cachedAdminUids.length) return cachedAdminUids;
    if (!isReady()) return [];
    try {
      const snap = await db.collection("users").where("rank", "==", "admin").get();
      const uids = [];
      snap.forEach(d => uids.push(d.id));
      if (uids.length) cachedAdminUids = uids;
      return uids;
    } catch {
      return [];
    }
  }

  function buildNotifContextBody(docData, parentEntry = null, includeReplySnippet = false) {
    const src = cleanName(docData?.refLabel || parentEntry?.refLabel || "", "");
    const topicRaw = parentEntry?.title || docData?.title || parentEntry?.text || docData?.text || "";
    const topic = shortNotifText(topicRaw, 65);
    const parts = [];
    if (src) parts.push(src);
    if (topic) parts.push("״" + topic + "״");
    const prefix = parts.join(" · ");
    if (includeReplySnippet) {
      const snip = shortNotifText(docData?.text || "", 80);
      if (snip && snip !== topic) return (prefix ? prefix + " — " : "") + snip;
    }
    return prefix || shortNotifText(docData?.text || "", 95);
  }

  async function sendNotification(recipientUid, { type, title, body, targetHash, targetId, unitKey = "", entryId = "", refLabel = "" }) {
    const st = getAuthState();
    if (!isReady() || !st.signedIn || !recipientUid) return;
    if (recipientUid === st.user.uid) return; // ללא התראה עצמית
    const safeTitle = String(typeof stripEmojis === "function" ? stripEmojis(title) : title || "").trim().slice(0, 150);
    const safeBody = String(typeof stripEmojis === "function" ? stripEmojis(body) : body || "").trim().slice(0, 260);
    if (!safeTitle) return;
    try {
      await db.collection("notifications").add({
        recipientUid,
        type: type || "info",
        title: safeTitle,
        body: safeBody,
        targetHash: targetHash || "#home",
        targetId: targetId || "",
        unitKey: unitKey || "",
        entryId: entryId || "",
        refLabel: refLabel || "",
        actorUid: st.user.uid,
        actorName: getPublicName(st.profile),
        isRead: false,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
    } catch {}
  }

  async function notifyAdmins({ type, title, body, targetHash, targetId }) {
    const st = getAuthState();
    if (!isReady() || !st.signedIn) return;
    const adminUids = await fetchAdminUids();
    await Promise.all(adminUids.map(uid => sendNotification(uid, { type, title, body, targetHash, targetId })));
  }

  function getNotifications() {
    const unreadCount = notificationsList.filter(n => !n.isRead).length;
    return { items: [...notificationsList], unreadCount };
  }

  function notifyNotifs() {
    const payload = getNotifications();
    for (const fn of notifListeners) {
      try { fn(payload); } catch {}
    }
  }

  function onNotificationsChange(fn) {
    notifListeners.push(fn);
    try { fn(getNotifications()); } catch {}
    return () => { notifListeners = notifListeners.filter(f => f !== fn); };
  }

  async function markNotificationRead(notifId) {
    const st = getAuthState();
    if (!isReady() || !st.signedIn || !notifId) return;
    const item = notificationsList.find(n => n.id === notifId);
    if (item && item.isRead) return;
    if (item) {
      item.isRead = true;
      notifyNotifs();
    }
    try {
      await db.collection("notifications").doc(notifId).update({ isRead: true });
    } catch {}
  }

  async function markNotificationsReadForContext({ unitKey = "", entryIds = [], replyIds = [], tab = "" } = {}) {
    const st = getAuthState();
    if (!isReady() || !st.signedIn) return 0;
    const entrySet = new Set((entryIds || []).filter(Boolean));
    const replySet = new Set((replyIds || []).filter(Boolean));
    if (!unitKey && !entrySet.size && !replySet.size) return 0;

    const unitParts = String(unitKey || "").split(":");
    const expectedHashPrefix = unitParts.length === 3
      ? ("#read/" + encodeURIComponent(unitParts[0]) + "/" + unitParts[1] + "/" + unitParts[2])
      : "";
    const tabSlug = tab === "h" ? "/innovations" : tab === "q" ? "/discussion" : "";

    const matched = [];
    for (const n of notificationsList) {
      if (n.isRead) continue;
      if (!["reply", "reaction", "moderation"].includes(n.type || "")) continue;
      const hitTarget = Boolean(
        (n.entryId && entrySet.has(n.entryId))
        || (n.targetId && (entrySet.has(n.targetId) || replySet.has(n.targetId)))
      );
      const hitUnitAndTab = Boolean(
        expectedHashPrefix
        && typeof n.targetHash === "string"
        && n.targetHash.startsWith(expectedHashPrefix)
        && (!tabSlug || n.targetHash.includes(tabSlug))
        && (!n.entryId || entrySet.size === 0 || entrySet.has(n.entryId))
      );
      if (hitTarget || hitUnitAndTab) {
        n.isRead = true;
        matched.push(n);
      }
    }
    if (!matched.length) return 0;
    notifyNotifs();
    try {
      const batch = db.batch();
      for (const n of matched) {
        batch.update(db.collection("notifications").doc(n.id), { isRead: true });
      }
      await batch.commit();
    } catch {}
    return matched.length;
  }

  async function markAllNotificationsRead() {
    const st = getAuthState();
    if (!isReady() || !st.signedIn) return;
    const unread = notificationsList.filter(n => !n.isRead);
    if (!unread.length) return;
    for (const n of unread) n.isRead = true;
    notifyNotifs();
    try {
      const batch = db.batch();
      for (const n of unread) {
        batch.update(db.collection("notifications").doc(n.id), { isRead: true });
      }
      await batch.commit();
    } catch {}
  }

  /* ---------- Private 1-on-1 Chats (private_chats/{chatId}/messages) ---------- */
  function buildChatId(uidA, uidB) {
    return [String(uidA || ""), String(uidB || "")].sort().join("__");
  }

  function getChatsSnapshot() {
    const myUid = currentUser?.uid || "";
    let totalUnread = 0;
    const items = chatsList.map(c => {
      const unread = myUid ? (Number(c.unreadBy?.[myUid]) || 0) : 0;
      totalUnread += unread;
      const otherUid = (Array.isArray(c.participants) ? c.participants : []).find(u => u !== myUid) || "";
      return {
        ...c,
        otherUid,
        otherName: cleanName(c.participantNames?.[otherUid] || "לומד"),
        otherRank: c.participantRanks?.[otherUid] || "mevakesh",
        unread
      };
    });
    return { items, totalUnread };
  }

  function notifyChats() {
    const payload = getChatsSnapshot();
    for (const fn of chatListListeners) {
      try { fn(payload); } catch {}
    }
  }

  function onChatsChange(fn) {
    chatListListeners.push(fn);
    try { fn(getChatsSnapshot()); } catch {}
    return () => { chatListListeners = chatListListeners.filter(f => f !== fn); };
  }

  function subscribeChatMessages(chatId, onMessages) {
    if (activeChatMessagesUnsub) {
      activeChatMessagesUnsub();
      activeChatMessagesUnsub = null;
    }
    activeChatId = chatId || "";
    if (!chatId || !isReady() || !currentUser) {
      if (typeof onMessages === "function") onMessages([], true);
      return () => {};
    }
    activeChatMessagesUnsub = db.collection("private_chats")
      .doc(chatId)
      .collection("messages")
      .orderBy("createdAt", "asc")
      .limitToLast(120)
      .onSnapshot(snap => {
        const msgs = [];
        snap.forEach(doc => msgs.push({ id: doc.id, ...doc.data() }));
        if (typeof onMessages === "function") onMessages(msgs, true);
      }, () => {
        if (typeof onMessages === "function") onMessages([], true);
      });
    return () => {
      if (activeChatMessagesUnsub) {
        activeChatMessagesUnsub();
        activeChatMessagesUnsub = null;
        activeChatId = "";
      }
    };
  }

  async function markChatAsRead(chatId) {
    const st = getAuthState();
    if (!isReady() || !st.signedIn || !chatId) return;
    const existing = chatsList.find(c => c.id === chatId);
    if (!existing || !(Number(existing.unreadBy?.[st.user.uid]) > 0)) return;
    try {
      await db.collection("private_chats").doc(chatId).update({
        ["unreadBy." + st.user.uid]: 0
      });
    } catch {}
  }

  async function sendPrivateMessage(targetUid, targetName, targetRank, rawText) {
    const st = getAuthState();
    if (!isReady() || !st.signedIn) throw new Error("יש להתחבר עם גוגל כדי לשלוח הודעה פרטית.");
    if (!targetUid || targetUid === st.user.uid) throw new Error("לא ניתן לשלוח הודעה פרטית לעצמך.");
    const text = String(typeof stripEmojis === "function" ? stripEmojis(rawText) : rawText || "").trim().slice(0, 1500);
    if (!text) throw new Error("נא לכתוב הודעה לפני השליחה.");

    const myUid = st.user.uid;
    const myName = getPublicName(st.profile);
    const myRank = st.rankId || "mevakesh";
    const peerName = cleanName(targetName || "לומד");
    const peerRank = targetRank || "mevakesh";
    const participants = [myUid, targetUid].sort();
    const chatId = buildChatId(myUid, targetUid);
    const chatRef = db.collection("private_chats").doc(chatId);

    const existingSnap = await chatRef.get().catch(() => null);
    const preview = shortNotifText(text, 110);
    if (!existingSnap || !existingSnap.exists) {
      await chatRef.set({
        participants,
        participantNames: { [myUid]: myName, [targetUid]: peerName },
        participantRanks: { [myUid]: myRank, [targetUid]: peerRank },
        lastMessage: preview,
        lastMessageBy: myUid,
        lastMessageAt: firebase.firestore.FieldValue.serverTimestamp(),
        unreadBy: { [myUid]: 0, [targetUid]: 1 },
        createdAt: firebase.firestore.FieldValue.serverTimestamp(),
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      });
    } else {
      const prevUnread = Number(existingSnap.data()?.unreadBy?.[targetUid]) || 0;
      await chatRef.update({
        ["participantNames." + myUid]: myName,
        ["participantNames." + targetUid]: peerName,
        ["participantRanks." + myUid]: myRank,
        ["participantRanks." + targetUid]: peerRank,
        lastMessage: preview,
        lastMessageBy: myUid,
        lastMessageAt: firebase.firestore.FieldValue.serverTimestamp(),
        ["unreadBy." + myUid]: 0,
        ["unreadBy." + targetUid]: prevUnread + 1,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      });
    }

    const msgRef = await chatRef.collection("messages").add({
      senderUid: myUid,
      senderName: myName,
      text,
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    });

    sendNotification(targetUid, {
      type: "private_message",
      title: "הודעה פרטית חדשה מ" + myName,
      body: preview,
      targetHash: "#chat/" + encodeURIComponent(chatId),
      targetId: chatId
    });

    return { chatId, messageId: msgRef.id };
  }

  async function fetchLearnersDirectory() {
    if (!isReady()) return [];
    const myUid = currentUser?.uid || "";
    try {
      const snap = await db.collection("users").limit(120).get();
      const list = [];
      snap.forEach(doc => {
        if (doc.id === myUid) return;
        const d = doc.data() || {};
        list.push({
          uid: doc.id,
          displayName: cleanName(d.displayName || "לומד"),
          nickname: cleanName(d.nickname || "", ""),
          rank: d.rank || "mevakesh"
        });
      });
      list.sort((a, b) => a.displayName.localeCompare(b.displayName, "he"));
      return list;
    } catch {
      return [];
    }
  }

  /* ---------- Create / Edit Entries & Replies ---------- */
  const healedCoordDocIds = new Set();

  function safeDecodePartId(raw) {
    const s = String(raw || "").trim();
    if (!s) return "";
    try { return decodeURIComponent(s).trim(); } catch { return s; }
  }

  function parseUnitCoords(unitKey, fallback = {}) {
    const rawKey = String(unitKey || fallback?.unitKey || fallback?.sourceKey || "").trim();
    const parts = rawKey ? rawKey.split(":").map(s => s.trim()) : [];
    const keyPartId = safeDecodePartId(parts[0] || "");
    const keyCh = Number(parts[1]);
    const keyVerse = Number(parts[2]);
    const hasValidKeyTriple = Boolean(
      parts.length >= 3 &&
      keyPartId &&
      Number.isFinite(keyCh) && keyCh >= 1 &&
      Number.isFinite(keyVerse) && keyVerse >= 1
    );

    const fbPartId = safeDecodePartId(fallback?.partId || "");
    const fbCh = Number(fallback?.chapter);
    const fbVerse = Number(fallback?.verse);

    const partId = hasValidKeyTriple ? keyPartId : (fbPartId || keyPartId);
    const chapter = hasValidKeyTriple
      ? Math.trunc(keyCh)
      : (Number.isFinite(fbCh) && fbCh >= 1 ? Math.trunc(fbCh) : (Number.isFinite(keyCh) && keyCh >= 1 ? Math.trunc(keyCh) : 1));
    const verse = hasValidKeyTriple
      ? Math.trunc(keyVerse)
      : (Number.isFinite(fbVerse) && fbVerse >= 1 ? Math.trunc(fbVerse) : (Number.isFinite(keyVerse) && keyVerse >= 1 ? Math.trunc(keyVerse) : 1));
    const normalizedKey = partId ? (partId + ":" + chapter + ":" + verse) : rawKey;
    return { unitKey: normalizedKey, partId, chapter, verse };
  }

  function normalizeDocCoords(doc) {
    if (!doc || typeof doc !== "object") return doc;
    const coords = parseUnitCoords(doc.unitKey, doc);
    if (!coords.partId || !coords.unitKey) return doc;
    return {
      ...doc,
      unitKey: coords.unitKey,
      partId: coords.partId,
      chapter: coords.chapter,
      verse: coords.verse
    };
  }

  function maybeHealDocCoords(colName, rawDoc) {
    if (!rawDoc || !rawDoc.id || !isReady()) return;
    const st = getAuthState();
    if (!st.isModerator) return;
    const healTag = colName + ":" + rawDoc.id;
    if (healedCoordDocIds.has(healTag)) return;
    const coords = parseUnitCoords(rawDoc.unitKey, rawDoc);
    if (!coords.partId || !coords.unitKey) return;
    const needsHeal = (
      rawDoc.unitKey !== coords.unitKey ||
      rawDoc.partId !== coords.partId ||
      Number(rawDoc.chapter) !== coords.chapter ||
      Number(rawDoc.verse) !== coords.verse
    );
    if (!needsHeal) {
      healedCoordDocIds.add(healTag);
      return;
    }
    healedCoordDocIds.add(healTag);
    db.collection(colName).doc(rawDoc.id).update({
      unitKey: coords.unitKey,
      partId: coords.partId,
      chapter: coords.chapter,
      verse: coords.verse
    }).catch(() => {});
  }

  async function createEntry(payload) {
    const st = getAuthState();
    if (!isReady() || !st.signedIn) throw new Error("יש להתחבר עם גוגל כדי לפרסם.");

    const coords = parseUnitCoords(payload.unitKey, payload);
    if (!coords.unitKey || !coords.partId) {
      throw new Error("לא ניתן לשמור ללא מקור פתוח. בחרו פסוק או שורה ונסו שוב.");
    }

    const status = st.canAutoPublish ? "approved" : "pending";
    const nowTs = firebase.firestore.FieldValue.serverTimestamp();
    const docData = {
      unitKey: coords.unitKey,
      refLabel: payload.refLabel || "",
      partId: coords.partId,
      chapter: coords.chapter,
      verse: coords.verse,
      kind: payload.kind === "h" ? "h" : "q",
      subKind: payload.kind === "h" ? (payload.subKind === "article" ? "article" : "chidush") : "",
      status,
      tzarichIyun: false,
      wasTzarichResolved: false,
      settledReplyId: "",
      title: cleanName(payload.title || "", "").slice(0, 120),
      text: payload.text,
      html: payload.html || "",
      format: payload.format || { font: "normal", size: 2 },
      quote: payload.quote || null,
      authorUid: st.user.uid,
      authorName: getPublicName(st.profile),
      authorRank: st.rankId || "mevakesh",
      source: "",
      reactions: {},
      reactionUsers: {},
      createdAt: nowTs,
      updatedAt: nowTs
    };
    if (status === "approved") {
      docData.approvedAt = nowTs;
      docData.approvedBy = st.user.uid;
    }

    const ref = await db.collection("entries").add(docData);
    // Update learner stats
    if (docData.kind === "q") {
      await bumpOwnStat("messages", 1);
    } else if (docData.subKind === "article") {
      await bumpOwnStat("articles", 1);
    } else {
      await bumpOwnStat("chidushim", 1);
    }
    if (status === "pending") {
      const kindLbl = docData.kind === "q" ? "קושיה" : (docData.subKind === "article" ? "מאמר" : "חידוש");
      notifyAdmins({
        type: "pending_content",
        title: docData.authorName + " שלח " + kindLbl + " לאישור",
        body: (docData.refLabel ? docData.refLabel + " · " : "") + shortNotifText(docData.text),
        targetHash: "#admin/pending",
        targetId: ref.id
      });
    }
    return { id: ref.id, status };
  }

  async function updateEntryContent(entryId, payload) {
    const st = getAuthState();
    if (!isReady() || !st.signedIn) throw new Error("יש להתחבר עם גוגל.");
    const nowTs = firebase.firestore.FieldValue.serverTimestamp();
    const patch = {
      title: cleanName(payload.title || "", "").slice(0, 120),
      text: payload.text,
      html: payload.html || "",
      format: payload.format || { font: "normal", size: 2 },
      quote: payload.quote || null,
      editedAt: nowTs,
      updatedAt: nowTs
    };
    if (!payload.existingAuthorUid || payload.existingAuthorUid === st.user.uid) {
      patch.authorName = getPublicName(st.profile);
    }
    if (payload.kind === "h" && payload.subKind) {
      patch.subKind = payload.subKind === "article" ? "article" : "chidush";
    }
    await db.collection("entries").doc(entryId).update(patch);
  }

  async function updateReplyContent(replyId, payload) {
    const st = getAuthState();
    if (!isReady() || !st.signedIn) throw new Error("יש להתחבר עם גוגל.");
    const nowTs = firebase.firestore.FieldValue.serverTimestamp();
    const patch = {
      title: cleanName(payload.title || "", "").slice(0, 120),
      text: payload.text,
      html: payload.html || "",
      format: payload.format || { font: "normal", size: 2 },
      quote: payload.quote || null,
      editedAt: nowTs,
      updatedAt: nowTs
    };
    if (!payload.existingAuthorUid || payload.existingAuthorUid === st.user.uid) {
      patch.authorName = getPublicName(st.profile);
    }
    await db.collection("replies").doc(replyId).update(patch);
  }

  async function createReply(parentEntry, payload, targetReply = null) {
    const st = getAuthState();
    if (!isReady() || !st.signedIn) throw new Error("יש להתחבר עם גוגל כדי להוסיף תשובה או תגובה.");

    const coords = parseUnitCoords(parentEntry.unitKey || payload.unitKey, {
      partId: parentEntry.partId || payload.partId,
      chapter: parentEntry.chapter || payload.chapter,
      verse: parentEntry.verse || payload.verse
    });
    if (!coords.unitKey || !coords.partId) {
      throw new Error("לא ניתן לשמור תגובה ללא מקור פתוח.");
    }

    const status = st.canAutoPublish ? "approved" : "pending";
    const nowTs = firebase.firestore.FieldValue.serverTimestamp();
    const branchRootId = targetReply ? (targetReply.branchRootId || targetReply.id || "") : "";
    const replyToReplyId = targetReply ? (targetReply.id || "") : "";
    const replyToAuthorUid = targetReply ? (targetReply.authorUid || "") : "";
    const replyToAuthorName = targetReply ? cleanName(targetReply.authorName || targetReply.author || "", "") : "";

    const docData = {
      entryId: parentEntry.id,
      branchRootId,
      replyToReplyId,
      replyToAuthorUid,
      replyToAuthorName,
      unitKey: coords.unitKey,
      partId: coords.partId,
      chapter: coords.chapter,
      verse: coords.verse,
      refLabel: parentEntry.refLabel || payload.refLabel || "",
      parentTitle: cleanName(parentEntry.title || "", "").slice(0, 120),
      parentKind: parentEntry.kind || "q",
      parentAuthorUid: parentEntry.authorUid || "",
      status,
      settledQuestion: false,
      text: payload.text,
      html: payload.html || "",
      format: payload.format || { font: "normal", size: 2 },
      quote: payload.quote || null,
      authorUid: st.user.uid,
      authorName: getPublicName(st.profile),
      authorRank: st.rankId || "mevakesh",
      source: "",
      reactions: {},
      reactionUsers: {},
      createdAt: nowTs,
      updatedAt: nowTs
    };
    if (status === "approved") {
      docData.approvedAt = nowTs;
      docData.approvedBy = st.user.uid;
    }

    const ref = await db.collection("replies").add(docData);
    await bumpOwnStat("messages", 1);

    if (status === "approved") {
      const notified = new Set([st.user.uid]);
      const targetHash = buildTargetHashForDoc(docData, ref.id);
      const notifBody = buildNotifContextBody(docData, parentEntry, true);

      // 1. התראה למחבר התשובה או התגובה שעליה הגיבו
      if (replyToAuthorUid && !notified.has(replyToAuthorUid)) {
        notified.add(replyToAuthorUid);
        sendNotification(replyToAuthorUid, {
          type: "reply",
          title: docData.authorName + " הגיב לתגובה שלך",
          body: notifBody,
          targetHash,
          targetId: ref.id,
          unitKey: docData.unitKey,
          entryId: parentEntry.id,
          refLabel: docData.refLabel
        });
      }
      // 2. התראה גם לבעל השאלה / החידוש המקורי (ללא כפילות)
      if (parentEntry.authorUid && !notified.has(parentEntry.authorUid)) {
        notified.add(parentEntry.authorUid);
        const actionVerb = docData.parentKind === "h"
          ? "הגיב לחידוש/מאמר שלך"
          : (replyToReplyId ? "הגיב בדיון על השאלה שלך" : "ענה לשאלה שלך");
        sendNotification(parentEntry.authorUid, {
          type: "reply",
          title: docData.authorName + " " + actionVerb,
          body: notifBody,
          targetHash,
          targetId: ref.id,
          unitKey: docData.unitKey,
          entryId: parentEntry.id,
          refLabel: docData.refLabel
        });
      }
    } else if (status === "pending") {
      notifyAdmins({
        type: "pending_content",
        title: docData.authorName + " שלח תגובה לאישור",
        body: (docData.refLabel ? docData.refLabel + " · " : "") + shortNotifText(docData.text),
        targetHash: "#admin/pending",
        targetId: ref.id
      });
    }
    return { id: ref.id, status };
  }

  /* ---------- Move / Return "צריך עיון", Soft-Delete & User Action Requests (Admin Approval ONLY) ---------- */
  async function moveEntryToTzarich(entryId) {
    const st = getAuthState();
    if (!isReady() || !st.isAdmin) {
      throw new Error("רק מנהל בית המדרש יכול להעביר שאלה ישירות ל״צריך עיון״.");
    }
    await db.collection("entries").doc(entryId).update({
      tzarichIyun: true,
      wasTzarichResolved: false,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    });
  }

  async function removeEntryFromTzarich(entryId) {
    const st = getAuthState();
    if (!isReady() || !st.isAdmin) {
      throw new Error("רק מנהל בית המדרש יכול לבטל סטטוס ״צריך עיון״.");
    }
    await db.collection("entries").doc(entryId).update({
      tzarichIyun: false,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    });
  }

  async function softDeleteItem(itemType, docId) {
    const st = getAuthState();
    if (!isReady() || !st.isAdmin) {
      throw new Error("מחיקה ישירה זמינה למנהל בית המדרש בלבד.");
    }
    await setItemStatus(itemType, docId, "rejected");
  }

  async function submitActionRequest({ type, itemType, item }) {
    const st = getAuthState();
    if (!isReady() || !st.signedIn) {
      throw new Error("יש להתחבר עם גוגל כדי לשלוח בקשה למנהל.");
    }
    if (type !== "delete" && type !== "tzarich") {
      throw new Error("סוג בקשה לא תקין.");
    }
    if (!item?.id) throw new Error("הפריט לא נמצא.");
    if (type === "delete" && item.authorUid !== st.user.uid) {
      throw new Error("ניתן לבקש מחיקה אך ורק על תוכן שכתבת בעצמך.");
    }

    // מניעת בקשה כפולה שכבר ממתינה לאישור מאותו משתמש על אותו פריט
    try {
      const existingSnap = await db.collection("action_requests")
        .where("requesterUid", "==", st.user.uid)
        .where("status", "==", "pending")
        .get();
      let dup = false;
      existingSnap.forEach(d => {
        const data = d.data() || {};
        if (data.type === type && data.itemId === item.id) dup = true;
      });
      if (dup) return { alreadyPending: true };
    } catch {}

    const coords = parseUnitCoords(item.unitKey, item);
    const requesterName = getPublicName(st.profile);
    const itemKind = itemType === "reply"
      ? (item.parentKind === "h" ? "תגובה" : "תשובה")
      : (item.kind === "q" ? "קושיה" : item.subKind === "article" ? "מאמר" : "חידוש");

    const reqDoc = {
      type,
      itemType: itemType === "reply" ? "reply" : "entry",
      itemId: item.id,
      itemKind,
      unitKey: coords.unitKey || item.unitKey || "",
      partId: coords.partId || item.partId || "",
      chapter: coords.chapter || item.chapter || 1,
      verse: coords.verse || item.verse || 1,
      refLabel: cleanName(item.refLabel || "", ""),
      kind: item.kind || "",
      parentKind: item.parentKind || "",
      itemTitle: cleanName(item.title || item.parentTitle || "", "").slice(0, 120),
      itemText: shortNotifText(item.text || "", 260),
      itemAuthorUid: item.authorUid || "",
      itemAuthorName: cleanName(item.authorName || item.author || "לומד"),
      requesterUid: st.user.uid,
      requesterName,
      requesterRank: st.rankId || "mevakesh",
      status: "pending",
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    };

    const ref = await db.collection("action_requests").add(reqDoc);
    const titleStr = type === "delete"
      ? (requesterName + " ביקש למחוק " + itemKind)
      : (requesterName + " ביקש להעביר קושיה ל״צריך עיון״");
    const bodyStr = [reqDoc.refLabel, reqDoc.itemTitle ? ("״" + reqDoc.itemTitle + "״") : shortNotifText(reqDoc.itemText, 85)].filter(Boolean).join(" · ");

    notifyAdmins({
      type: "action_request",
      title: titleStr,
      body: bodyStr,
      targetHash: "#admin/requests",
      targetId: ref.id
    });

    return { id: ref.id, alreadyPending: false };
  }

  async function resolveActionRequest(requestId, approve) {
    const st = getAuthState();
    if (!isReady() || !st.isAdmin) {
      throw new Error("אישור או דחייה של בקשות זמינים למנהל בית המדרש בלבד.");
    }
    const reqRef = db.collection("action_requests").doc(requestId);
    const snap = await reqRef.get();
    if (!snap.exists) throw new Error("הבקשה לא נמצאה.");
    const reqData = snap.data() || {};

    if (approve) {
      if (reqData.type === "delete") {
        await setItemStatus(reqData.itemType === "reply" ? "reply" : "entry", reqData.itemId, "rejected");
      } else if (reqData.type === "tzarich") {
        await moveEntryToTzarich(reqData.itemId);
      }
    }

    await reqRef.update({
      status: approve ? "approved" : "rejected",
      reviewedBy: st.user.uid,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    });

    if (reqData.requesterUid && reqData.requesterUid !== st.user.uid) {
      const isDel = reqData.type === "delete";
      const notifTitle = isDel
        ? (approve ? "בקשת המחיקה שלך אושרה" : "בקשת המחיקה שלך לא אושרה")
        : (approve ? "הבקשה להעברה ל״צריך עיון״ אושרה" : "הבקשה להעברה ל״צריך עיון״ לא אושרה");
      const notifBody = [reqData.refLabel, reqData.itemTitle ? ("״" + reqData.itemTitle + "״") : shortNotifText(reqData.itemText, 85)].filter(Boolean).join(" · ");
      sendNotification(reqData.requesterUid, {
        type: "action_request",
        title: notifTitle,
        body: notifBody,
        targetHash: isDel ? "#personal/messages" : buildTargetHashForDoc(reqData, reqData.itemId),
        targetId: reqData.itemId || requestId
      });
    }
  }

  /* ---------- Toggle Torah Reactions (Exclusive Single Choice per User + Stats + Notification) ---------- */
  async function toggleReaction(collectionName, docId, reactionKey, extraSettleContext = null) {
    const st = getAuthState();
    if (!isReady() || !st.signedIn) {
      throw new Error("יש להתחבר עם גוגל כדי לסמן תגובה תורנית.");
    }
    const uid = st.user.uid;
    const docRef = db.collection(collectionName).doc(docId);
    const siblings = getExclusiveSiblings(reactionKey);
    let turnedOn = false;
    let switchedFrom = "";
    let resolvedTzarich = false;
    let targetDocSnapshot = null;

    await db.runTransaction(async tx => {
      const snap = await tx.get(docRef);
      if (!snap.exists) return;
      const data = snap.data() || {};
      targetDocSnapshot = data;
      const rUsers = { ...(data.reactionUsers || {}) };
      const rCounts = { ...(data.reactions || {}) };
      const arr = Array.isArray(rUsers[reactionKey]) ? [...rUsers[reactionKey]] : [];
      const idx = arr.indexOf(uid);

      if (idx === -1) {
        arr.push(uid);
        turnedOn = true;
        // העברה אוטומטית מדרגה אחרת באותה קבוצה (בחירה בלעדית אחת למשתמש)
        for (const sibKey of siblings) {
          const sibArr = Array.isArray(rUsers[sibKey]) ? [...rUsers[sibKey]] : [];
          const sibIdx = sibArr.indexOf(uid);
          if (sibIdx !== -1) {
            sibArr.splice(sibIdx, 1);
            rUsers[sibKey] = sibArr;
            rCounts[sibKey] = sibArr.length;
            switchedFrom = sibKey;
          }
        }
      } else {
        arr.splice(idx, 1);
        turnedOn = false;
      }
      rUsers[reactionKey] = arr;
      rCounts[reactionKey] = arr.length;

      const patch = {
        reactions: rCounts,
        reactionUsers: rUsers
      };

      // If clicking or switching away from "יישבת לי" on a reply by question owner or moderator, sync settledQuestion
      if (collectionName === "replies" && extraSettleContext && (reactionKey === "yishavta" || switchedFrom === "yishavta")) {
        const { parentEntry } = extraSettleContext;
        const canSettle = st.isModerator || (parentEntry && parentEntry.authorUid === uid);
        if (canSettle) {
          patch.settledQuestion = (reactionKey === "yishavta" && turnedOn);
        }
      }
      tx.update(docRef, patch);
    });

    // If turning on "יישבת לי" settled an open "צריך עיון" question, close the loop!
    if (turnedOn && collectionName === "replies" && reactionKey === "yishavta" && extraSettleContext?.parentEntry) {
      const pe = extraSettleContext.parentEntry;
      const canSettle = st.isModerator || pe.authorUid === uid;
      if (canSettle && pe.tzarichIyun && !pe.wasTzarichResolved) {
        await db.collection("entries").doc(pe.id).update({
          tzarichIyun: false,
          wasTzarichResolved: true,
          settledReplyId: docId,
          updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        });
        resolvedTzarich = true;
      }
    }

    if (turnedOn && targetDocSnapshot?.authorUid && targetDocSnapshot.authorUid !== uid) {
      const actorName = getPublicName(st.profile);
      const rLabel = REACTION_DISPLAY_NAMES[reactionKey] || "סימון תורני";
      const parentForCtx = extraSettleContext?.parentEntry || (targetDocSnapshot.parentTitle ? { title: targetDocSnapshot.parentTitle } : null);
      const reactBody = buildNotifContextBody(targetDocSnapshot, parentForCtx, collectionName === "replies");
      sendNotification(targetDocSnapshot.authorUid, {
        type: "reaction",
        title: actorName + " סימן ״" + rLabel + "״ על ההודעה שלך",
        body: reactBody,
        targetHash: buildTargetHashForDoc(targetDocSnapshot, docId),
        targetId: docId,
        unitKey: targetDocSnapshot.unitKey || "",
        entryId: targetDocSnapshot.entryId || docId,
        refLabel: targetDocSnapshot.refLabel || ""
      });
    }

    const statDelta = turnedOn ? (switchedFrom ? 0 : 1) : -1;
    if (statDelta !== 0) {
      await bumpOwnStat("reactions", statDelta);
    }
    return { turnedOn, switchedFrom, resolvedTzarich };
  }

  /* ---------- Moderation: Approve / Reject Pending Items & Moderation History ---------- */
  async function setItemStatus(itemType, docId, newStatus) {
    const st = getAuthState();
    if (!isReady() || !st.isModerator) {
      throw new Error("פעולה זו זמינה למשיבים ולמנהל בית המדרש בלבד.");
    }
    const col = itemType === "reply" ? "replies" : "entries";
    const docRef = db.collection(col).doc(docId);
    let docData = null;
    try {
      const snap = await docRef.get();
      if (snap.exists) docData = snap.data() || null;
    } catch {}

    const nowTs = firebase.firestore.FieldValue.serverTimestamp();
    const patch = {
      status: newStatus,
      moderatedBy: st.user.uid,
      updatedAt: nowTs
    };
    // תיקון ונרמול אוטומטי של מפתח ושדות המיקום (כולל תאימות לאחור לרשומות קיימות) כדי שההודעה תמיד תופיע מיד במקור המדויק שלה
    let effectiveDoc = docData ? { ...docData } : null;
    if (docData) {
      const coords = parseUnitCoords(docData.unitKey, docData);
      if (coords.unitKey && docData.unitKey !== coords.unitKey) {
        patch.unitKey = coords.unitKey;
        effectiveDoc.unitKey = coords.unitKey;
      }
      if (coords.partId && docData.partId !== coords.partId) {
        patch.partId = coords.partId;
        effectiveDoc.partId = coords.partId;
      }
      if (coords.chapter && Number(docData.chapter) !== coords.chapter) {
        patch.chapter = coords.chapter;
        effectiveDoc.chapter = coords.chapter;
      }
      if (coords.verse && Number(docData.verse) !== coords.verse) {
        patch.verse = coords.verse;
        effectiveDoc.verse = coords.verse;
      }
    }
    if (newStatus === "approved") {
      patch.approvedAt = nowTs;
      patch.approvedBy = st.user.uid;
    } else if (newStatus === "rejected") {
      patch.rejectedAt = nowTs;
      patch.rejectedBy = st.user.uid;
    }

    await docRef.update(patch);

    // רענון מיידי של המקור הפתוח כרגע אם ההודעה שייכת אליו
    if (effectiveDoc?.unitKey && unitState.unitKey === effectiveDoc.unitKey && unitState.onChange) {
      subscribeUnit(unitState.unitKey, unitState.onChange);
    }

    if (effectiveDoc?.authorUid && effectiveDoc.authorUid !== st.user.uid) {
      const isApproved = newStatus === "approved";
      sendNotification(effectiveDoc.authorUid, {
        type: "moderation",
        title: isApproved ? "ההודעה שלך אושרה ופורסמה בבית המדרש" : "ההודעה שלך לא אושרה לפרסום",
        body: buildNotifContextBody(effectiveDoc, effectiveDoc.parentTitle ? { title: effectiveDoc.parentTitle } : null, itemType === "reply"),
        targetHash: isApproved ? buildTargetHashForDoc(effectiveDoc, docId) : "#personal/messages",
        targetId: docId,
        unitKey: effectiveDoc.unitKey || "",
        entryId: effectiveDoc.entryId || docId,
        refLabel: effectiveDoc.refLabel || ""
      });
    }
    if (itemType === "reply" && newStatus === "approved" && effectiveDoc) {
      const notified = new Set([effectiveDoc.authorUid, st.user.uid].filter(Boolean));
      const targetHash = buildTargetHashForDoc(effectiveDoc, docId);
      const notifBody = buildNotifContextBody(effectiveDoc, effectiveDoc.parentTitle ? { title: effectiveDoc.parentTitle } : null, true);
      const actor = cleanName(effectiveDoc.authorName || "לומד");

      if (effectiveDoc.replyToAuthorUid && !notified.has(effectiveDoc.replyToAuthorUid)) {
        notified.add(effectiveDoc.replyToAuthorUid);
        sendNotification(effectiveDoc.replyToAuthorUid, {
          type: "reply",
          title: actor + " הגיב לתגובה שלך",
          body: notifBody,
          targetHash,
          targetId: docId,
          unitKey: effectiveDoc.unitKey || "",
          entryId: effectiveDoc.entryId || docId,
          refLabel: effectiveDoc.refLabel || ""
        });
      }
      if (effectiveDoc.parentAuthorUid && !notified.has(effectiveDoc.parentAuthorUid)) {
        notified.add(effectiveDoc.parentAuthorUid);
        const verb = effectiveDoc.parentKind === "h"
          ? "הגיב לחידוש/מאמר שלך"
          : (effectiveDoc.replyToReplyId ? "הגיב בדיון על השאלה שלך" : "ענה לשאלה שלך");
        sendNotification(effectiveDoc.parentAuthorUid, {
          type: "reply",
          title: actor + " " + verb,
          body: notifBody,
          targetHash,
          targetId: docId,
          unitKey: effectiveDoc.unitKey || "",
          entryId: effectiveDoc.entryId || docId,
          refLabel: effectiveDoc.refLabel || ""
        });
      }
    }
  }

  async function fetchModerationHistory(status) {
    const st = getAuthState();
    if (!isReady() || !st.isModerator) return [];
    const targetStatus = status === "rejected" ? "rejected" : "approved";
    const [eSnap, rSnap] = await Promise.all([
      db.collection("entries").where("status", "==", targetStatus).limit(120).get().catch(() => null),
      db.collection("replies").where("status", "==", targetStatus).limit(120).get().catch(() => null)
    ]);
    const list = [];
    if (eSnap) {
      eSnap.forEach(doc => {
        const raw = { id: doc.id, itemType: "entry", ...doc.data() };
        maybeHealDocCoords("entries", raw);
        list.push(normalizeDocCoords(raw));
      });
    }
    if (rSnap) {
      rSnap.forEach(doc => {
        const raw = { id: doc.id, itemType: "reply", ...doc.data() };
        maybeHealDocCoords("replies", raw);
        list.push(normalizeDocCoords(raw));
      });
    }
    const timeKey = targetStatus === "approved" ? "approvedAt" : "rejectedAt";
    list.sort((a, b) => {
      const ta = tsMillis(a[timeKey] || a.updatedAt || a.createdAt);
      const tb = tsMillis(b[timeKey] || b.updatedAt || b.createdAt);
      return tb - ta;
    });
    return list;
  }

  async function deleteItemPermanently(itemType, docId) {
    const st = getAuthState();
    if (!isReady() || !st.isAdmin) {
      throw new Error("מחיקה לצמיתות זמינה למנהל בית המדרש בלבד.");
    }
    const col = itemType === "reply" ? "replies" : "entries";
    await db.collection(col).doc(docId).delete();
  }

  /* ---------- Learner Profile, Initial Name Setup, Nickname & Admin User Management ---------- */
  async function fetchUserProfile(uid) {
    if (!uid) return null;
    if (!isReady()) return profileCache.get(uid) || null;
    try {
      const snap = await db.collection("users").doc(uid).get();
      if (!snap.exists) return null;
      const d = snap.data() || {};
      const prof = {
        uid,
        displayName: d.displayName || "לומד",
        nickname: d.nickname || "",
        needsNameSetup: Boolean(d.needsNameSetup),
        rank: d.rank || "mevakesh",
        stats: { ...defaultStats(), ...(d.stats || {}) }
      };
      profileCache.set(uid, prof);
      return prof;
    } catch {
      return profileCache.get(uid) || null;
    }
  }

  async function completeInitialNameSetup(chosenName, nickname = "", rulesAccepted = true) {
    const st = getAuthState();
    if (!isReady() || !st.signedIn) throw new Error("יש להתחבר עם גוגל.");
    const cleanedName = cleanName(chosenName, "").slice(0, 40);
    if (!cleanedName || cleanedName.length < 2) {
      throw new Error("נא לבחור שם או כינוי תורני (לפחות שתי אותיות).");
    }
    if (!rulesAccepted) {
      throw new Error("יש לאשר את כללי בית המדרש לפני הכניסה.");
    }
    const cleanedNick = cleanName(nickname || cleanedName, cleanedName).slice(0, 40);
    const nowTs = firebase.firestore.FieldValue.serverTimestamp();
    const userRef = db.collection("users").doc(st.user.uid);
    let rulesSavedInCloud = true;
    try {
      await userRef.update({
        displayName: cleanedName,
        nickname: cleanedNick,
        needsNameSetup: false,
        rulesAccepted: true,
        rulesAcceptedAt: nowTs,
        updatedAt: nowTs
      });
    } catch (err) {
      // נפילה בטוחה אם כללי Firestore טרם פורסמו עם שדות אישור הכללים
      if (err && (err.code === "permission-denied" || /permission/i.test(String(err.message || "")))) {
        rulesSavedInCloud = false;
        await userRef.update({
          displayName: cleanedName,
          nickname: cleanedNick,
          needsNameSetup: false,
          updatedAt: nowTs
        });
      } else {
        throw err;
      }
    }
    try {
      await db.collection("users_private").doc(st.user.uid).set({
        displayName: cleanedName,
        rulesAccepted: true,
        rulesAcceptedAt: nowTs,
        updatedAt: nowTs
      }, { merge: true });
    } catch {}
    return { saved: true, rulesSavedInCloud };
  }

  async function updateOwnIdentity({ displayName, nickname }) {
    const st = getAuthState();
    if (!isReady() || !st.signedIn) throw new Error("יש להתחבר עם גוגל.");
    if (!st.isAdmin) throw new Error("לאחר ההרשמה, שינוי שם או כינוי מתבצע רק דרך בקשה לאישור מנהל בית המדרש.");
    const cleanedName = cleanName(displayName, "");
    if (!cleanedName || cleanedName.length < 2) throw new Error("נא להזין שם תצוגה תקין (לפחות שתי אותיות).");
    const cleanedNick = cleanName(nickname || "", "").slice(0, 40);
    await db.collection("users").doc(st.user.uid).update({
      displayName: cleanedName,
      nickname: cleanedNick,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    });
    try {
      await db.collection("users_private").doc(st.user.uid).set({ displayName: cleanedName }, { merge: true });
    } catch {}
  }

  /* ---------- Identity Change Requests (Name / Nickname / Both — Admin Approval Required) ---------- */
  const IDENTITY_TYPE_LABELS = {
    displayName: "שינוי שם תצוגה רשמי",
    nickname: "שינוי כינוי",
    both: "שינוי שם וכינוי"
  };

  async function requestIdentityChange({ requestType = "displayName", requestedName = "", requestedNickname = "" }) {
    const st = getAuthState();
    if (!isReady() || !st.signedIn) throw new Error("יש להתחבר עם גוגל כדי לשלוח בקשה לשינוי פרטים.");
    const type = ["displayName", "nickname", "both"].includes(requestType) ? requestType : "displayName";
    const cleanedName = (type === "displayName" || type === "both") ? cleanName(requestedName, "") : "";
    const cleanedNick = (type === "nickname" || type === "both") ? cleanName(requestedNickname, "").slice(0, 40) : "";

    if ((type === "displayName" || type === "both") && cleanedName.length < 2) {
      throw new Error("נא להזין שם תצוגה רשמי מבוקש (לפחות שתי אותיות).");
    }
    if ((type === "nickname" || type === "both") && cleanedNick.length < 2) {
      throw new Error("נא להזין כינוי מבוקש (לפחות שתי אותיות).");
    }

    const currentName = cleanName(st.profile?.displayName || "לומד");
    const currentNickname = cleanName(st.profile?.nickname || "", "");
    if (type === "displayName" && cleanedName === currentName) {
      throw new Error("השם המבוקש זהה לשם התצוגה הרשמי הנוכחי שלך.");
    }
    if (type === "nickname" && cleanedNick === currentNickname) {
      throw new Error("הכינוי המבוקש זהה לכינוי הנוכחי שלך.");
    }
    if (type === "both" && cleanedName === currentName && cleanedNick === currentNickname) {
      throw new Error("הפרטים שהוזנו זהים לפרטים הנוכחיים שלך.");
    }

    const existingSnap = await db.collection("name_requests").where("uid", "==", st.user.uid).get();
    let hasPending = false;
    existingSnap.forEach(doc => {
      if (doc.data()?.status === "pending") hasPending = true;
    });
    if (hasPending) {
      throw new Error("כבר קיימת אצלך בקשה לשינוי שם או כינוי הממתינה לאישור מנהל בית המדרש.");
    }

    const ref = await db.collection("name_requests").add({
      uid: st.user.uid,
      requestType: type,
      currentName,
      currentNickname,
      requestedName: cleanedName,
      requestedNickname: cleanedNick,
      userRank: st.rankId || "mevakesh",
      status: "pending",
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    });

    const typeLbl = IDENTITY_TYPE_LABELS[type] || "שינוי שם";
    const summaryParts = [];
    if (cleanedName) summaryParts.push("שם רשמי: ״" + cleanedName + "״");
    if (cleanedNick) summaryParts.push("כינוי: ״" + cleanedNick + "״");

    notifyAdmins({
      type: "name_request",
      title: typeLbl + " — בקשה חדשה מ" + getPublicName(st.profile),
      body: summaryParts.join(" · "),
      targetHash: "#admin/names",
      targetId: ref.id
    });
    return { id: ref.id, requestType: type, requestedName: cleanedName, requestedNickname: cleanedNick, status: "pending" };
  }

  async function requestDisplayNameChange(requestedName) {
    return requestIdentityChange({ requestType: "displayName", requestedName });
  }

  async function fetchMyNameRequests() {
    const st = getAuthState();
    if (!isReady() || !st.signedIn) return [];
    try {
      const snap = await db.collection("name_requests").where("uid", "==", st.user.uid).get();
      const list = [];
      snap.forEach(doc => list.push({ id: doc.id, ...doc.data() }));
      list.sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
      return list;
    } catch {
      return [];
    }
  }

  async function resolveNameRequest(requestId, approve) {
    const st = getAuthState();
    if (!isReady() || !st.isAdmin) throw new Error("רק מנהל בית המדרש רשאי לאשר או לדחות בקשות שינוי שם או כינוי.");
    const reqRef = db.collection("name_requests").doc(requestId);
    const snap = await reqRef.get();
    if (!snap.exists) throw new Error("הבקשה לא נמצאה.");
    const reqData = snap.data() || {};
    const type = ["displayName", "nickname", "both"].includes(reqData.requestType) ? reqData.requestType : "displayName";
    const newName = cleanName(reqData.requestedName || "", "");
    const newNick = cleanName(reqData.requestedNickname || "", "").slice(0, 40);

    if (approve) {
      if (!reqData.uid) throw new Error("פרטי הבקשה אינם תקינים.");
      const userSnap = await db.collection("users").doc(reqData.uid).get();
      const curData = userSnap.exists ? (userSnap.data() || {}) : {};
      const finalName = (type === "displayName" || type === "both") ? newName : cleanName(curData.displayName || "לומד");
      const finalNick = (type === "nickname" || type === "both") ? newNick : cleanName(curData.nickname || "", "").slice(0, 40);
      if (!finalName) throw new Error("שם התצוגה אינו תקין.");
      await db.collection("users").doc(reqData.uid).update({
        displayName: finalName,
        nickname: finalNick,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      if (type === "displayName" || type === "both") {
        try {
          await db.collection("users_private").doc(reqData.uid).set({
            displayName: finalName,
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
          }, { merge: true });
        } catch {}
      }
    }

    await reqRef.update({
      status: approve ? "approved" : "rejected",
      reviewedBy: st.user.uid,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    });

    if (reqData.uid && reqData.uid !== st.user.uid) {
      const typeLbl = IDENTITY_TYPE_LABELS[type] || "שינוי שם";
      const parts = [];
      if (newName) parts.push("שם רשמי: ״" + newName + "״");
      if (newNick) parts.push("כינוי: ״" + newNick + "״");
      sendNotification(reqData.uid, {
        type: "name_request",
        title: approve ? ("בקשתך ל" + typeLbl + " אושרה") : ("בקשתך ל" + typeLbl + " לא אושרה"),
        body: approve
          ? ("הפרופיל שלך עודכן (" + parts.join(" · ") + ").")
          : ("הבקשה (" + parts.join(" · ") + ") נדחתה. ניתן לשלוח בקשה חדשה."),
        targetHash: "#personal/details",
        targetId: requestId
      });
    }
  }

  async function fetchAllUsersForAdmin() {
    const st = getAuthState();
    if (!isReady() || !st.isAdmin) throw new Error("גישה למנהל בית המדרש בלבד.");
    const [uSnap, pSnap] = await Promise.all([
      db.collection("users").get(),
      db.collection("users_private").get().catch(() => null)
    ]);
    const emails = new Map();
    if (pSnap) pSnap.forEach(d => emails.set(d.id, d.data()?.email || ""));
    const list = [];
    uSnap.forEach(doc => {
      const d = doc.data() || {};
      list.push({
        uid: doc.id,
        displayName: d.displayName || "לומד",
        nickname: d.nickname || "",
        email: emails.get(doc.id) || "",
        rank: d.rank || "mevakesh",
        stats: { ...defaultStats(), ...(d.stats || {}) }
      });
    });
    list.sort((a, b) => (getRankInfo(b.rank).order - getRankInfo(a.rank).order) || a.displayName.localeCompare(b.displayName, "he"));
    return list;
  }

  async function setUserRank(targetUid, newRank) {
    const st = getAuthState();
    if (!isReady() || !st.isAdmin) throw new Error("רק מנהל בית המדרש יכול לשנות דרגות.");
    if (!ASSIGNABLE_RANKS.includes(newRank)) throw new Error("דרגה לא תקינה.");
    await db.collection("users").doc(targetUid).update({
      rank: newRank,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    });
  }

  /* ---------- Reports (Create by Anyone, View/Delete by Admin ONLY) ---------- */
  async function submitReport(payload) {
    if (!isReady()) throw new Error("אין חיבור לענן כרגע.");
    const st = getAuthState();
    const ref = await db.collection("reports").add({
      text: payload.text,
      context: payload.context || "",
      ref: payload.ref || "",
      meta: payload.meta || {},
      reporterUid: st.signedIn ? st.user.uid : null,
      reporterName: st.signedIn ? getPublicName(st.profile) : "קורא",
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    });
    if (st.signedIn) {
      notifyAdmins({
        type: "report",
        title: "דיווח חדש התקבל מ" + getPublicName(st.profile),
        body: (payload.context ? payload.context + " · " : "") + shortNotifText(payload.text),
        targetHash: "#admin/reports",
        targetId: ref.id
      });
    }
  }

  async function fetchReportsForAdmin() {
    const st = getAuthState();
    if (!isReady() || !st.isAdmin) throw new Error("גישה למנהל בית המדרש בלבד.");
    const snap = await db.collection("reports").get();
    const list = [];
    snap.forEach(doc => list.push({ id: doc.id, ...doc.data() }));
    list.sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
    return list;
  }

  async function deleteReport(reportId) {
    const st = getAuthState();
    if (!isReady() || !st.isAdmin) throw new Error("גישה למנהל בית המדרש בלבד.");
    await db.collection("reports").doc(reportId).delete();
  }

  /* ---------- Personal Notebook (users/{uid}/private_notes/{sourceKey}) ---------- */
  function safePrivateNoteDocId(sourceKey) {
    return String(sourceKey || "").replace(/[\/\\#?]/g, "_").trim();
  }

  function notifyMyActivity() {
    for (const fn of myActivityListeners) {
      try { fn(myWrittenByUnit); } catch {}
    }
  }

  function rebuildMyWrittenByUnit() {
    const next = new Map();
    const bump = (unitKey, field) => {
      if (!unitKey) return;
      let rec = next.get(unitKey);
      if (!rec) { rec = { hasQA: false, hasChidush: false, qaCount: 0, chidushCount: 0 }; next.set(unitKey, rec); }
      if (field === "qa") { rec.hasQA = true; rec.qaCount++; }
      else { rec.hasChidush = true; rec.chidushCount++; }
    };
    for (const e of myOwnEntriesMap.values()) {
      bump(e.unitKey, e.kind === "h" ? "chidush" : "qa");
    }
    for (const r of myOwnRepliesMap.values()) {
      bump(r.unitKey, r.parentKind === "h" ? "chidush" : "qa");
    }
    myWrittenByUnit = next;
    notifyMyActivity();
  }

  function onMyActivityChange(fn) {
    myActivityListeners.push(fn);
    try { fn(myWrittenByUnit); } catch {}
    return () => { myActivityListeners = myActivityListeners.filter(f => f !== fn); };
  }

  function getMyActivityForUnit(unitKey) {
    if (!unitKey) return { hasQA: false, hasChidush: false, qaCount: 0, chidushCount: 0 };
    return myWrittenByUnit.get(unitKey) || { hasQA: false, hasChidush: false, qaCount: 0, chidushCount: 0 };
  }

  function notifyPrivateNotes() {
    for (const fn of privateNotesListeners) {
      try { fn(privateNotesMap); } catch {}
    }
  }

  function onPrivateNotesChange(fn) {
    privateNotesListeners.push(fn);
    try { fn(privateNotesMap); } catch {}
    return () => { privateNotesListeners = privateNotesListeners.filter(f => f !== fn); };
  }

  function getPrivateNotesForSource(sourceKey) {
    const safeId = safePrivateNoteDocId(sourceKey);
    if (!safeId) return [];
    const list = [];
    for (const note of privateNotesMap.values()) {
      const noteKey = safePrivateNoteDocId(note.sourceKey || note.id);
      if (noteKey === safeId) {
        list.push(note);
      }
    }
    // הערות ישנות (עם מזהה שווה למפתח המקור) תמיד מופיעות ראשונות, והשאר לפי סדר יצירה
    list.sort((a, b) => {
      const aLegacy = a.id === safeId ? 0 : 1;
      const bLegacy = b.id === safeId ? 0 : 1;
      if (aLegacy !== bLegacy) return aLegacy - bLegacy;
      return tsMillis(a.createdAt || a.updatedAt) - tsMillis(b.createdAt || b.updatedAt);
    });
    return list;
  }

  function getAllPrivateNotes() {
    const list = [...privateNotesMap.values()];
    list.sort((a, b) => tsMillis(b.updatedAt || b.createdAt) - tsMillis(a.updatedAt || a.createdAt));
    return list;
  }

  function getPrivateNote(sourceKey) {
    const list = getPrivateNotesForSource(sourceKey);
    return list.length ? list[0] : null;
  }

  function hasPrivateNote(sourceKey) {
    return getPrivateNotesForSource(sourceKey).length > 0;
  }

  async function createPrivateNote(sourceKey, { title = "", text = "" }, meta = {}) {
    const st = getAuthState();
    if (!isReady() || !st.signedIn) throw new Error("יש להתחבר עם גוגל כדי לשמור הערה אישית.");
    const safeId = safePrivateNoteDocId(sourceKey);
    if (!safeId) throw new Error("מזהה מקור לא תקין.");
    const cleanTitle = String(typeof stripEmojis === "function" ? stripEmojis(title) : title || "").trim().slice(0, 120);
    const cleanText = String(typeof stripEmojis === "function" ? stripEmojis(text) : text || "").trim().slice(0, 5000);
    if (!cleanText) throw new Error("נא לכתוב תוכן להערה האישית.");

    const nowTs = firebase.firestore.FieldValue.serverTimestamp();
    const payload = {
      sourceKey,
      title: cleanTitle,
      text: cleanText,
      refLabel: cleanName(meta.refLabel || "", ""),
      partId: meta.partId || "",
      chapter: Number(meta.chapter) || 1,
      verse: Number(meta.verse) || 1,
      createdAt: nowTs,
      updatedAt: nowTs
    };
    const colRef = db.collection("users").doc(st.user.uid).collection("private_notes");
    const docRef = await colRef.add(payload);
    const localNow = Date.now();
    privateNotesMap.set(docRef.id, {
      id: docRef.id,
      ...payload,
      createdAt: localNow,
      updatedAt: localNow
    });
    notifyPrivateNotes();
    return { id: docRef.id, saved: true };
  }

  async function updatePrivateNote(noteId, { title = "", text = "" }) {
    const st = getAuthState();
    if (!isReady() || !st.signedIn) throw new Error("יש להתחבר עם גוגל כדי לערוך הערה אישית.");
    if (!noteId) throw new Error("מזהה הערה לא תקין.");
    const cleanTitle = String(typeof stripEmojis === "function" ? stripEmojis(title) : title || "").trim().slice(0, 120);
    const cleanText = String(typeof stripEmojis === "function" ? stripEmojis(text) : text || "").trim().slice(0, 5000);
    if (!cleanText) throw new Error("נא לכתוב תוכן להערה האישית.");

    const prev = privateNotesMap.get(noteId);
    const nowTs = firebase.firestore.FieldValue.serverTimestamp();
    const patch = {
      title: cleanTitle,
      text: cleanText,
      editedAt: nowTs,
      updatedAt: nowTs
    };
    if (prev && !prev.createdAt) {
      patch.createdAt = prev.updatedAt || nowTs;
    }
    await db.collection("users").doc(st.user.uid).collection("private_notes").doc(noteId).set(patch, { merge: true });
    const localNow = Date.now();
    if (prev) {
      privateNotesMap.set(noteId, {
        ...prev,
        title: cleanTitle,
        text: cleanText,
        createdAt: prev.createdAt || prev.updatedAt || localNow,
        editedAt: localNow,
        updatedAt: localNow
      });
      notifyPrivateNotes();
    }
    return { id: noteId, saved: true };
  }

  async function deletePrivateNoteById(noteId) {
    const st = getAuthState();
    if (!isReady() || !st.signedIn) throw new Error("יש להתחבר עם גוגל.");
    if (!noteId) return;
    await db.collection("users").doc(st.user.uid).collection("private_notes").doc(noteId).delete();
    privateNotesMap.delete(noteId);
    notifyPrivateNotes();
  }

  async function savePrivateNote(sourceKey, rawText, meta = {}) {
    const existing = getPrivateNote(sourceKey);
    const cleanText = String(typeof stripEmojis === "function" ? stripEmojis(rawText) : rawText || "").trim();
    if (!cleanText) {
      if (existing) await deletePrivateNoteById(existing.id);
      return { deleted: true };
    }
    if (existing) {
      return await updatePrivateNote(existing.id, { title: existing.title || "", text: cleanText });
    }
    return await createPrivateNote(sourceKey, { title: "", text: cleanText }, meta);
  }

  async function deletePrivateNote(sourceKey) {
    const existing = getPrivateNote(sourceKey);
    if (existing) await deletePrivateNoteById(existing.id);
  }

  /* ---------- Personal Study Progress Tracker (study_progress/{uid}) ---------- */
  function getStudyProgress() {
    return {
      tanakh: { ...(studyProgress.tanakh || {}) },
      bavli: { ...(studyProgress.bavli || {}) },
      yerushalmi: { ...(studyProgress.yerushalmi || {}) },
      mishnah: { ...(studyProgress.mishnah || {}) }
    };
  }

  function notifyProgress() {
    const snap = getStudyProgress();
    for (const fn of progressListeners) {
      try { fn(snap); } catch {}
    }
  }

  function onProgressChange(fn) {
    progressListeners.push(fn);
    try { fn(getStudyProgress()); } catch {}
    return () => { progressListeners = progressListeners.filter(f => f !== fn); };
  }

  function isUnitCompleted(corpus, tractateId, unitNum) {
    const arr = studyProgress?.[corpus]?.[tractateId];
    return Array.isArray(arr) && arr.includes(Number(unitNum));
  }

  async function saveStudyProgressDoc() {
    const st = getAuthState();
    if (!isReady() || !st.signedIn) throw new Error("יש להתחבר עם גוגל כדי לשמור את לוח הסימון.");
    await db.collection("study_progress").doc(st.user.uid).set({
      uid: st.user.uid,
      tanakh: studyProgress.tanakh || {},
      bavli: studyProgress.bavli || {},
      yerushalmi: studyProgress.yerushalmi || {},
      mishnah: studyProgress.mishnah || {},
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });
  }

  async function toggleStudyUnit(corpus, tractateId, unitNum) {
    const st = getAuthState();
    if (!isReady() || !st.signedIn) throw new Error("יש להתחבר עם גוגל כדי לסמן לימוד.");
    if (!["tanakh", "bavli", "yerushalmi", "mishnah"].includes(corpus)) throw new Error("סוג מקור לא תקין.");
    const num = Number(unitNum);
    const map = { ...(studyProgress[corpus] || {}) };
    const cur = Array.isArray(map[tractateId]) ? [...map[tractateId]] : [];
    const idx = cur.indexOf(num);
    let completed = false;
    if (idx === -1) {
      cur.push(num);
      cur.sort((a, b) => a - b);
      completed = true;
    } else {
      cur.splice(idx, 1);
      completed = false;
    }
    if (cur.length) map[tractateId] = cur;
    else delete map[tractateId];

    studyProgress = { ...studyProgress, [corpus]: map };
    notifyProgress();
    await saveStudyProgressDoc();
    return { completed };
  }

  async function setTractateUnits(corpus, tractateId, unitsArray) {
    const st = getAuthState();
    if (!isReady() || !st.signedIn) throw new Error("יש להתחבר עם גוגל כדי לעדכן את לוח הסימון.");
    if (!["tanakh", "bavli", "yerushalmi", "mishnah"].includes(corpus)) throw new Error("סוג מקור לא תקין.");
    const map = { ...(studyProgress[corpus] || {}) };
    const clean = [...new Set((unitsArray || []).map(Number).filter(n => Number.isFinite(n) && n > 0))].sort((a, b) => a - b);
    if (clean.length) map[tractateId] = clean;
    else delete map[tractateId];

    studyProgress = { ...studyProgress, [corpus]: map };
    notifyProgress();
    await saveStudyProgressDoc();
  }

  /* ---------- Personal Area: My Messages, Incoming Replies & Detailed Received Reactions ---------- */
  async function fetchUserActivity(uid) {
    if (!uid || !isReady()) return { items: [], receivedBreakdown: {}, receivedEvents: [], totalReceived: 0 };
    const st = getAuthState();
    const isSelf = st.signedIn && st.user?.uid === uid;
    const entriesQuery = isSelf
      ? db.collection("entries").where("authorUid", "==", uid)
      : db.collection("entries").where("authorUid", "==", uid).where("status", "==", "approved");
    const repliesQuery = isSelf
      ? db.collection("replies").where("authorUid", "==", uid)
      : db.collection("replies").where("authorUid", "==", uid).where("status", "==", "approved");
    const incomingRepliesQuery = isSelf
      ? db.collection("replies").where("parentAuthorUid", "==", uid).where("status", "==", "approved")
      : null;

    const [eSnap, rSnap, incSnap] = await Promise.all([
      entriesQuery.get().catch(() => null),
      repliesQuery.get().catch(() => null),
      incomingRepliesQuery ? incomingRepliesQuery.get().catch(() => null) : Promise.resolve(null)
    ]);

    const incomingByEntry = new Map();
    if (incSnap) {
      incSnap.forEach(doc => {
        const d = doc.data() || {};
        if (!d.entryId) return;
        if (!incomingByEntry.has(d.entryId)) incomingByEntry.set(d.entryId, []);
        incomingByEntry.get(d.entryId).push({ id: doc.id, itemType: "reply", ...d });
      });
      for (const arr of incomingByEntry.values()) {
        arr.sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
      }
    }

    const items = [];
    const receivedBreakdown = {};
    let totalReceived = 0;
    const rawEvents = [];
    const reactorUids = new Set();

    const collect = (snap, itemType) => {
      if (!snap) return;
      snap.forEach(doc => {
        const d = doc.data() || {};
        const reacts = d.reactions || {};
        const rUsers = d.reactionUsers || {};
        let itemTotal = 0;
        for (const [k, v] of Object.entries(reacts)) {
          const n = Number(v) || 0;
          if (n > 0) {
            itemTotal += n;
            receivedBreakdown[k] = (receivedBreakdown[k] || 0) + n;
            totalReceived += n;
          }
        }
        const entryObj = normalizeDocCoords({
          id: doc.id,
          itemType,
          ...d,
          totalReactions: itemTotal,
          incomingReplies: itemType === "entry" ? (incomingByEntry.get(doc.id) || []) : []
        });
        items.push(entryObj);

        for (const [k, uList] of Object.entries(rUsers)) {
          if (!Array.isArray(uList)) continue;
          for (const rUid of uList) {
            if (!rUid) continue;
            reactorUids.add(rUid);
            rawEvents.push({ reactorUid: rUid, reactionKey: k, item: entryObj });
          }
        }
      });
    };

    collect(eSnap, "entry");
    collect(rSnap, "reply");
    items.sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));

    // Resolve reactor profiles so "סימונים שקיבלתי" shows who marked each reaction
    const resolvedProfiles = new Map();
    await Promise.all([...reactorUids].map(async rUid => {
      const p = profileCache.get(rUid) || await fetchUserProfile(rUid);
      if (p) resolvedProfiles.set(rUid, p);
    }));

    const receivedEvents = rawEvents.map(ev => {
      const p = resolvedProfiles.get(ev.reactorUid);
      return {
        reactorUid: ev.reactorUid,
        reactorName: getPublicName(p),
        reactorRank: p?.rank || "mevakesh",
        reactionKey: ev.reactionKey,
        reactionLabel: REACTION_DISPLAY_NAMES[ev.reactionKey] || "סימון תורני",
        item: ev.item
      };
    });
    receivedEvents.sort((a, b) => tsMillis(b.item.createdAt) - tsMillis(a.item.createdAt));

    return { items, receivedBreakdown, receivedEvents, totalReceived };
  }

  /* ---------- Home Page Recent Approved Highlights ---------- */
  async function fetchRecentApprovedHighlights() {
    if (!isReady()) return [];
    try {
      const snap = await db.collection("entries").where("status", "==", "approved").limit(80).get();
      const list = [];
      snap.forEach(doc => {
        const raw = { id: doc.id, ...doc.data() };
        maybeHealDocCoords("entries", raw);
        list.push(normalizeDocCoords(raw));
      });
      list.sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
      return list;
    } catch {
      return [];
    }
  }

  return {
    init: safeInit,
    isReady,
    parseUnitCoords,
    normalizeDocCoords,
    getAuthState,
    onAuthChange,
    onPendingChange,
    onProgressChange,
    onPrivateNotesChange,
    onMyActivityChange,
    getMyActivityForUnit,
    getPrivateNotesForSource,
    getAllPrivateNotes,
    getPrivateNote,
    hasPrivateNote,
    createPrivateNote,
    updatePrivateNote,
    deletePrivateNoteById,
    savePrivateNote,
    deletePrivateNote,
    onNotificationsChange,
    getNotifications,
    markNotificationRead,
    markNotificationsReadForContext,
    markAllNotificationsRead,
    onChatsChange,
    getChatsSnapshot,
    buildChatId,
    subscribeChatMessages,
    markChatAsRead,
    sendPrivateMessage,
    fetchLearnersDirectory,
    getStudyProgress,
    isUnitCompleted,
    toggleStudyUnit,
    setTractateUnits,
    fetchUserActivity,
    signInWithGoogle,
    signOut,
    subscribeUnit,
    createEntry,
    updateEntryContent,
    updateReplyContent,
    createReply,
    moveEntryToTzarich,
    removeEntryFromTzarich,
    softDeleteItem,
    submitActionRequest,
    resolveActionRequest,
    toggleReaction,
    setItemStatus,
    fetchModerationHistory,
    deleteItemPermanently,
    fetchUserProfile,
    getPublicName,
    completeInitialNameSetup,
    updateOwnIdentity,
    requestIdentityChange,
    requestDisplayNameChange,
    fetchMyNameRequests,
    resolveNameRequest,
    fetchAllUsersForAdmin,
    setUserRank,
    submitReport,
    fetchReportsForAdmin,
    deleteReport,
    fetchRecentApprovedHighlights
  };
})();
