/* TMFL Fan Portal Firebase client — Spark-plan compatible, no Cloud Functions. */
(() => {
  const config = {
    apiKey: "AIzaSyB9AvTnf26hQjmhxWeP8hJiEsq8Is-Wb3I",
    authDomain: "tmfl-d2f19.firebaseapp.com",
    projectId: "tmfl-d2f19",
    storageBucket: "tmfl-d2f19.firebasestorage.app",
    messagingSenderId: "533537244636",
    appId: "1:533537244636:web:9959a6cd12271db6513b19"
  };

  if (!window.firebase) {
    console.error("TMFL Firebase SDK did not load.");
    return;
  }
  if (!firebase.apps.length) firebase.initializeApp(config);

  // Reuse the same Firebase Auth and Firestore instances used by the
  // existing TMFL Firebase SSO implementation on the migration branch.
  const auth = firebase.auth();
  const db = firebase.firestore();
  window.tmflFirebaseAuth = auth;
  window.tmflFirestore = db;
  const serverTimestamp = () => firebase.firestore.FieldValue.serverTimestamp();

  function requireUser() {
    const user = auth.currentUser;
    if (!user) throw new Error("Sign in to your TMFL Fan Account before submitting predictions.");
    return user;
  }

  async function ensureProfile(user, preferredName) {
    const ref = db.collection("users").doc(user.uid);
    const snap = await ref.get();
    const old = snap.exists ? snap.data() : {};
    const displayName = String(preferredName || old.displayName || user.displayName || "TMFL Fan").trim().slice(0, 40) || "TMFL Fan";
    await ref.set({
      uid: user.uid,
      displayName,
      createdAt: old.createdAt || serverTimestamp(),
      updatedAt: serverTimestamp()
    }, { merge: true });
    return displayName;
  }

  function safeId(value) {
    return String(value || "").toLowerCase().replace(/[^a-z0-9_-]/g, "-").slice(0, 60);
  }

  async function signInEmail(email, password) {
    const result = await auth.signInWithEmailAndPassword(String(email || "").trim(), String(password || ""));
    await ensureProfile(result.user);
    return result.user;
  }

  async function createEmailAccount(email, password, displayName) {
    if (String(password || "").length < 8) throw new Error("Use a password with at least 8 characters.");
    const result = await auth.createUserWithEmailAndPassword(String(email || "").trim(), String(password || ""));
    const cleanName = String(displayName || "").trim().slice(0, 40);
    if (cleanName) await result.user.updateProfile({ displayName: cleanName });
    await ensureProfile(result.user, cleanName);
    return result.user;
  }

  async function signInGoogle() {
    const provider = new firebase.auth.GoogleAuthProvider();
    const result = await auth.signInWithPopup(provider);
    await ensureProfile(result.user);
    return result.user;
  }

  async function saveGamePrediction(input) {
    const user = requireUser();
    const week = Number(input.week), awayScore = Number(input.awayScore), homeScore = Number(input.homeScore);
    if (!input.gameId || !input.awayTeam || !input.homeTeam ||
        !Number.isInteger(week) || week < 1 || week > 18 ||
        !Number.isInteger(awayScore) || awayScore < 0 || awayScore > 999 ||
        !Number.isInteger(homeScore) || homeScore < 0 || homeScore > 999) {
      throw new Error("That game prediction is incomplete or invalid.");
    }
    const displayName = await ensureProfile(user, input.displayName);
    const docId = user.uid + "_" + safeId(input.gameId);
    await db.collection("gamePredictions").doc(docId).set({
      uid: user.uid,
      displayName,
      gameId: String(input.gameId).slice(0, 32),
      week,
      awayTeam: String(input.awayTeam).slice(0, 80),
      homeTeam: String(input.homeTeam).slice(0, 80),
      awayScore,
      homeScore,
      overtime: input.overtime === true,
      submittedAt: serverTimestamp()
    });
    return { success: true, id: docId };
  }

  async function savePoolPrediction(input) {
    const user = requireUser();
    const competition = String(input.competition || "");
    const group = String(input.group || "Overall").slice(0, 40);
    const week = Number(input.week || 0);
    const picks = input.picks;
    if (!["rivalry", "division", "conference", "league"].includes(competition) ||
        !Number.isInteger(week) || week < 0 || week > 18 ||
        !picks || typeof picks !== "object" || Array.isArray(picks) ||
        Object.keys(picks).length > 100) {
      throw new Error("That standings prediction is incomplete or invalid.");
    }
    const displayName = await ensureProfile(user, input.displayName);
    const docId = [user.uid, competition, safeId(group), week].join("_");
    await db.collection("poolPredictions").doc(docId).set({
      uid: user.uid,
      displayName,
      competition,
      group,
      week,
      picks,
      updatedAt: serverTimestamp()
    }, { merge: true });
    return { success: true, id: docId };
  }

  async function getPublicGamePredictions() {
    const snap = await db.collection("gamePredictions").get();
    return snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  }

  async function getPublicPoolPredictions(competition) {
    let query = db.collection("poolPredictions");
    if (competition) query = query.where("competition", "==", competition);
    const snap = await query.get();
    return snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  }

  window.TMFLFirebase = {
    auth, db,
    signInEmail, createEmailAccount, signInGoogle,
    signOut: () => auth.signOut(),
    ensureProfile,
    saveGamePrediction,
    savePoolPrediction,
    getPublicGamePredictions,
    getPublicPoolPredictions
  };

  auth.onAuthStateChanged(user => {
    window.dispatchEvent(new CustomEvent("tmfl-firebase-auth-changed", { detail: { user } }));
  });
})();
