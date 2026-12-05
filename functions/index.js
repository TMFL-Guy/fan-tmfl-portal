const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");

initializeApp();
const db = getFirestore();

exports.castTmflPollVote = onCall({ region: "us-central1", maxInstances: 20 }, async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Sign in to vote.");
  }

  const pollId = String(request.data?.pollId || "");
  const choice = String(request.data?.choice || "");
  if (!/^(champion|gotw-[a-z0-9]+)$/.test(pollId) || !choice || choice.length > 120) {
    throw new HttpsError("invalid-argument", "That poll selection is not valid.");
  }

  const uid = request.auth.uid;
  const pollRef = db.collection("tmflPolls").doc(pollId);
  const resultRef = db.collection("tmflPollResults").doc(pollId);
  const voteRef = db.collection("users").doc(uid).collection("pollVotes").doc(pollId);

  await db.runTransaction(async (tx) => {
    const [pollSnap, voteSnap, resultSnap] = await Promise.all([
      tx.get(pollRef), tx.get(voteRef), tx.get(resultRef)
    ]);
    if (!pollSnap.exists) throw new HttpsError("not-found", "This poll is not configured yet.");

    const poll = pollSnap.data();
    if (poll.isOpen !== true) throw new HttpsError("failed-precondition", "This poll is closed.");
    if (!Array.isArray(poll.choices) || !poll.choices.includes(choice)) {
      throw new HttpsError("invalid-argument", "Choose one of the listed poll options.");
    }

    const counts = { ...(resultSnap.exists ? resultSnap.data().counts || {} : {}) };
    const previous = voteSnap.exists ? voteSnap.data().choice : null;
    if (previous === choice) return;

    if (previous && typeof previous === "string") {
      counts[previous] = Math.max(0, (Number(counts[previous]) || 0) - 1);
    }
    counts[choice] = (Number(counts[choice]) || 0) + 1;

    tx.set(resultRef, {
      counts,
      totalVotes: Object.values(counts).reduce((sum, n) => sum + Math.max(0, Number(n) || 0), 0),
      updatedAt: FieldValue.serverTimestamp()
    }, { merge: true });
    tx.set(voteRef, {
      choice,
      updatedAt: FieldValue.serverTimestamp()
    });
  });

  return { success: true };
});
