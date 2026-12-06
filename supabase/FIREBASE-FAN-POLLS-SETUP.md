# Firebase authentication for TMFL Fan Polls

The Fan Portal continues to use Firebase Authentication for email/password, Google, and GitHub fan accounts. Supabase remains the poll database; fans do not need a separate Supabase account.

## One-time Supabase dashboard setup

1. Open the Supabase project for `xdohsjfwzzhixurlynvj`.
2. Go to **Authentication → Sign In / Providers → Third-Party Auth** (the exact label may vary).
3. Add **Firebase** and enter Firebase project ID: `tmfl-d2f19`.
4. Save the integration.

## Apply the database migration

1. Open the Supabase **SQL Editor**.
2. Open this repository's `supabase/fan-polls.sql`.
3. Run the entire script.
4. Confirm it completes without SQL errors.

The migration enables Row Level Security (RLS) on both `tmfl_fan_poll_votes` and `tmfl_fan_poll_votes_firebase`, and revokes direct table access from client roles. In **Database → Policies**, each table should show a **Disable RLS** control, indicating RLS is enabled. No client-facing table policies are needed; the portal uses the secured RPC functions.

The migration stores new ballots under Firebase UID text values and checks Firebase token issuer, audience, and UID inside the vote RPCs. Public poll totals include legacy Supabase-auth ballots plus new Firebase-auth ballots. Existing Supabase users are not required for new votes.

## Verify before publishing

On the `firebase-poll-auth` branch, verify:
- Signed-out visitors can read aggregate poll totals but cannot vote.
- A signed-in Firebase fan can vote and change their vote.
- A second Firebase account cannot read the first account's private ballot.
- A non-TMFL Firebase project token is rejected.
- The existing Supabase account/leaderboard client still behaves independently.

**Important:** The code change is staged on a separate GitHub branch. The dashboard integration and SQL script are manual Supabase steps; they have not been applied from GitHub. Do not merge this branch to `main` until the integration is configured and the tests pass.
