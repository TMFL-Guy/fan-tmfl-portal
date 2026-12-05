# TMFL Fan Portal — Firebase setup

This branch replaces the Fan Portal's Supabase client with Firebase Authentication, Cloud Firestore, and a trusted Cloud Function for Fan Poll voting.

## 1. Authentication providers

In Firebase Console → Authentication → Sign-in method, enable:

- Email/Password
- Google
- GitHub

For GitHub sign-in:
1. Create a GitHub OAuth App in GitHub Developer Settings.
2. Set its Authorization callback URL to `https://tmfl-d2f19.firebaseapp.com/__/auth/handler`.
3. Copy the GitHub Client ID and Client Secret into Firebase Console → Authentication → Sign-in method → GitHub.
4. Enable the GitHub provider and save.

In Authentication → Settings → Authorized domains, confirm `tmfl-guy.github.io` is listed.

## 2. Firestore rules

In Firebase Console → Firestore Database → Rules, publish the contents of `firestore.rules`.

These rules:
- Allow public reads of poll definitions and aggregate result documents.
- Deny browser writes to poll definitions and aggregate results.
- Allow each signed-in fan to read only their own vote record.
- Deny all browser writes to individual vote records; votes must go through the callable Cloud Function.
- Keep user profile documents private to their owner.

Individual fan votes are not publicly readable. Only aggregate totals are exposed to the Fan Portal.

## 3. Poll configuration documents

Create a collection named `tmflPolls`. Each poll document needs:
- `choices`: array of allowed team names, spelled exactly as shown in the Fan Portal.
- `isOpen`: boolean. Set to `true` while voting is open and `false` when voting closes.

Create the championship poll:
- Document ID: `champion`
- `choices`: the current TMFL team names
- `isOpen`: `true` while open

Create the current Featured Matchup poll:
- The portal generates the ID from the game ID. For example, schedule game `W05G03` becomes `gotw-w05g03`.
- `choices`: the two teams in that matchup
- `isOpen`: `true` while open

When the Featured Matchup changes, create/update the corresponding poll document using the new generated ID and its two teams. Set the old poll's `isOpen` to `false` if voting should end. Also set `isOpen` to `false` for the championship poll when it closes.

The Cloud Function validates the poll document and choice on the server. The Fan Portal also displays an official-result lock, but the server-side `isOpen` setting is the authoritative voting lock.

## 4. Deploy the trusted voting function

The vote function uses Firebase Admin to validate the signed-in user, check the poll's allowed choices/open status, and atomically update:
- `users/{uid}/pollVotes/{pollId}` — private vote record
- `tmflPollResults/{pollId}` — public aggregate counts and total

The function is in `functions/index.js`. Deploy from the repository using the Firebase CLI after selecting project `tmfl-d2f19`:

```bash
firebase use tmfl-d2f19
firebase deploy --only firestore:rules,functions
```

Cloud Functions deployment may require the Firebase project to use the Blaze billing plan. Review any billing prompt and budget settings before enabling it.

## 5. Important rollout notes

- The Fan Portal code on this branch uses Firebase Authentication for Google, GitHub, and email/password sign-in.
- Fan Poll results update live through Firestore listeners.
- One account has one vote per poll and can change it; the trusted function updates totals transactionally.
- Do not publish this branch until the providers, poll documents, Firestore rules, and callable function are configured and tested.
- This pass migrates account authentication and Fan Poll voting/results. Other browser-local preferences and prediction history are not automatically synchronized across devices yet.
- Existing local-only account credentials cannot be converted automatically. Fans will need to create or sign into Firebase accounts.
