# TMFL Fan Portal — Firebase Predictions (Spark plan)

This branch prepares a Firestore-only prediction backend for the existing Firebase project:

- Project: `tmfl-d2f19`
- Firestore region: `us-central1`
- Authentication: Email/Password and Google
- Hosting remains GitHub Pages
- No GitHub sign-in, GitHub Issues, Cloud Functions, or Blaze billing required for prediction submissions

## Firestore collections

### `users/{uid}`
Private profile data. Only the signed-in owner can read or write it. Keep email addresses here only if needed; do not copy them into public prediction documents.

### `gamePredictions/{uid_gameId}`
Public game prediction entries. Each document stores the fan's Firebase UID, display name, game ID, week, teams, predicted scores, overtime choice, and server submission timestamp. One immutable document per fan and game preserves the first submitted pick. It must never contain an email address or password.

### `poolPredictions/{uid_competition_group_week}`
Public entries for the remaining standings pools: rivalry, division, conference, and league. ISC prediction types are intentionally excluded.

### `predictionLocks/{lockId}`
Public read-only lock documents. The commissioner manages these from Firebase Console (Console/Admin writes bypass Firestore client rules). To close a regular-season week, create/update `regular-week-5` with `locked: true`. To close a weekly pool, use `pool-division-week-5`, `pool-conference-week-5`, or `pool-league-week-5`. For a rivalry pool, use `pool-rivalry`. A missing lock document means the relevant competition is open.

## Firebase Console checklist

1. In Authentication → Sign-in method, enable **Email/Password** and **Google**. Do not enable GitHub as a TMFL sign-in method.
2. In Authentication → Settings → Authorized domains, confirm `tmfl-guy.github.io` is present.
3. In Firestore Database → Rules, publish the contents of `firestore.rules`.
4. Keep the project on the **Spark** plan. This prediction design does not deploy Cloud Functions.
5. Do not publish this branch to the live portal until the client integration and leaderboard have been tested.

## Important scoring note

Firestore stores fan-submitted picks, not fan-submitted scores or points. The Fan Portal calculates leaderboard points from the official schedule/results data it already loads. A fan's first game submission is immutable, matching the previous first-submission scoring rule. That keeps clients from writing their own scores. Prediction documents are public so the portal can build public leaderboards without a server function; only the owning fan can create or change their own documents, and lock documents prevent edits after the commissioner closes a competition.
