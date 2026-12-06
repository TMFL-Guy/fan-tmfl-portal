# TMFL Firebase Predictions — Setup

This branch connects the Fan Portal's existing Firebase Authentication sign-in to Firestore predictions. It is designed for the Firebase Spark plan and does not use Cloud Functions.

## What this adds

- Game score predictions save to `gamePredictions`, keyed by Firebase user ID and game ID.
- Standings pool predictions save to `poolPredictions`, keyed by user, competition, group, and week.
- Prediction Leaderboards read those same Firestore collections.
- Public prediction records contain a display name and picks/scores, not email addresses or passwords.
- The existing email, Google, and GitHub SSO controls are reused; this branch does not add another account screen.
- ISC prediction pools are not included.
- Fan Polls are not part of this migration.

## Firebase project

Use the existing project:

- Project ID: `tmfl-d2f19`
- Region: `us-central1`
- Plan target: Spark

Do not create a second Firebase project. Do not upgrade to Blaze for this prediction feature.

## One-time Firestore setup

1. Open Firebase Console and select `tmfl-d2f19`.
2. Open **Build → Firestore Database**.
3. If Firestore Database has not been created in this project, create it in **us-central1**. If it already exists, use the existing database.
4. Open the **Rules** tab.
5. Review the currently published rules before changing anything. Do not blindly replace rules used by other existing features.
6. Merge the prediction collection rules from this branch's `firestore.rules` into the existing rules, preserving any unrelated rules that are already in use, then publish.

The rules allow public reads of prediction documents so the public leaderboards can load. Signed-in users can create and update only their own predictions. Game predictions and pool predictions cannot be deleted by fans.

## Prediction locks

The rules check documents in `predictionLocks`. If a lock document does not exist, the corresponding prediction remains open. To close a competition, create or edit the relevant document and set its `locked` field to boolean `true`.

Examples:

- `predictionLocks/regular-week-5`
- `predictionLocks/pool-rivalry`
- `predictionLocks/pool-division-week-5`
- `predictionLocks/pool-conference-week-5`
- `predictionLocks/pool-league-week-5`

To reopen a competition, set `locked` to boolean `false`. Lock documents are managed by the commissioner in Firebase Console; the public Fan Portal cannot edit them.

Create the relevant lock documents before relying on server-side lock enforcement. The portal also prevents submissions after its own official-results lock is reached, but the Firestore lock is the server-side protection.

## Public leaderboard data

Anyone who can read the public leaderboard can also read the prediction documents used to build it. The documents contain Firebase UID, display name, game/pool selection, scores, and timestamps. They do not contain email addresses or passwords. Fans should choose a display name they are comfortable showing publicly.

## Spark plan notes

This implementation uses Firestore client reads and writes only. It does not require Cloud Functions, scheduled functions, or Blaze billing. Firestore's free usage limits still apply; the portal currently reads prediction documents to calculate the public leaderboard, which is suitable for the league's early scale but should be optimized if submissions grow substantially.

## Current scoring status

- Game Predictor leaderboard: ranks by correct outcomes, then exact scores, then number of official games scored. This is an explicit accuracy-based ranking and does not claim to reproduce the former GitHub leaderboard's points formula.
- Division, conference, and league standings pools: use the portal's existing `tmflPoolPoints` calculation when official standings are available.
- Rivalry standings pool: submissions are stored and listed, but the official rivalry-pool scoring calculation still needs to be connected before points can be shown.

## Test before merging to main

1. Publish the reviewed Firestore rules.
2. Open the development branch's GitHub Pages preview (or test locally over HTTPS).
3. Sign in with an existing TMFL Fan Account.
4. Save one regular-season game prediction and submit one complete standings pool.
5. Confirm the documents appear in `gamePredictions` and `poolPredictions`.
6. Open Prediction Leaderboards and confirm the entries appear.
7. Test a lock document with `locked: true` and confirm a submission is rejected.
8. Only merge into `main` after these checks pass and the commissioner approves.
