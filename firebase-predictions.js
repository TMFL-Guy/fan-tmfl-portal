/* TMFL prediction data layer. Reuses the Fan Portal's existing Firebase SSO. */
(() => {
  if (!window.firebase || !window.tmflFirebaseAuth) {
    console.error("TMFL predictions could not find the existing Firebase SSO.");
    return;
  }
  const auth = window.tmflFirebaseAuth;
  const db = window.tmflFirestore || firebase.firestore();
  window.tmflFirestore = db;
  const stamp = () => firebase.firestore.FieldValue.serverTimestamp();
  const safe = value => String(value || "").toLowerCase().replace(/[^a-z0-9_-]/g, "-").slice(0, 60);

  async function saveGamePrediction(input) {
    const user = auth.currentUser;
    if (!user) throw new Error("Sign in with your TMFL Fan Account first.");
    const week = Number(input.week), awayScore = Number(input.awayScore), homeScore = Number(input.homeScore);
    if (!input.gameId || !input.awayTeam || !input.homeTeam ||
        !Number.isInteger(week) || week < 1 || week > 18 ||
        !Number.isInteger(awayScore) || awayScore < 0 || awayScore > 999 ||
        !Number.isInteger(homeScore) || homeScore < 0 || homeScore > 999) {
      throw new Error("That game prediction is incomplete or invalid.");
    }
    const gameKey = safe(input.gameId);
    const id = user.uid + "_" + gameKey;
    await db.collection("gamePredictions").doc(id).set({
      uid: user.uid,
      gameKey,
      displayName: String(user.displayName || ("TMFL Fan " + user.uid.slice(0, 5))).slice(0, 40),
      gameId: String(input.gameId).slice(0, 32),
      week,
      awayTeam: String(input.awayTeam).slice(0, 80),
      homeTeam: String(input.homeTeam).slice(0, 80),
      awayScore, homeScore, overtime: input.overtime === true,
      submittedAt: stamp()
    });
    return id;
  }

  async function savePoolPrediction(input) {
    const user = auth.currentUser;
    if (!user) throw new Error("Sign in with your TMFL Fan Account first.");
    const competition = String(input.competition || "");
    const group = String(input.group || "Overall").slice(0, 40);
    const week = Number(input.week || 0), order = input.order;
    if (!["rivalry", "division", "conference", "league"].includes(competition) ||
        !Number.isInteger(week) || week < 0 || week > 18 ||
        !Array.isArray(order) || !order.length || order.length > 100 ||
        new Set(order).size !== order.length || order.some(x => typeof x !== "string")) {
      throw new Error("That standings prediction is incomplete or invalid.");
    }
    const groupKey = safe(group);
    const id = [user.uid, competition, groupKey, week].join("_");
    await db.collection("poolPredictions").doc(id).set({
      uid: user.uid,
      displayName: String(user.displayName || ("TMFL Fan " + user.uid.slice(0, 5))).slice(0, 40),
      competition, group, groupKey, week, picks: { order }, updatedAt: stamp()
    }, { merge: true });
    return id;
  }

  async function clearGamePrediction(gameId) {
    const user = auth.currentUser;
    if (!user) return false;
    const id = user.uid + "_" + safe(gameId);
    await db.collection("gamePredictions").doc(id).delete();
    return true;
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
  window.TMFLFirebasePredictions = { db, saveGamePrediction, savePoolPrediction, clearGamePrediction, getPublicGamePredictions, getPublicPoolPredictions };
})();