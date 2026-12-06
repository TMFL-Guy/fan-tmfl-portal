-- TMFL Fan Polls: Firebase Authentication + Supabase database
-- Run this complete script in the Supabase SQL Editor after adding the Firebase
-- third-party auth integration in Supabase Dashboard (project ID: tmfl-d2f19).
--
-- Existing Supabase-auth votes are retained in tmfl_fan_poll_votes and included
-- in public totals. New votes are stored separately by Firebase UID (text).

create table if not exists public.tmfl_fan_poll_votes (
  poll_id text not null,
  voter_id uuid not null references auth.users(id) on delete cascade,
  choice text not null,
  updated_at timestamptz not null default now(),
  primary key (poll_id, voter_id),
  constraint tmfl_poll_choice_length check (length(choice) between 1 and 64)
);

create table if not exists public.tmfl_fan_poll_votes_firebase (
  poll_id text not null,
  voter_id text not null,
  choice text not null,
  updated_at timestamptz not null default now(),
  primary key (poll_id, voter_id),
  constraint tmfl_firebase_poll_id_valid
    check (poll_id = 'champion' or (poll_id like 'gotw-%' and length(poll_id) between 6 and 64)),
  constraint tmfl_firebase_poll_choice_length check (length(choice) between 1 and 64)
);

-- Keep both vote tables inaccessible through direct client table access.
alter table public.tmfl_fan_poll_votes enable row level security;
alter table public.tmfl_fan_poll_votes_firebase enable row level security;
revoke all on public.tmfl_fan_poll_votes_firebase from anon, authenticated;
revoke all on public.tmfl_fan_poll_votes from anon, authenticated;

create or replace function public.tmfl_assert_firebase_fan()
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  claims jsonb := auth.jwt();
  fan_uid text;
begin
  fan_uid := claims ->> 'sub';
  if coalesce(fan_uid, '') = ''
     or coalesce(claims ->> 'iss', '') <> 'https://securetoken.google.com/tmfl-d2f19'
     or coalesce(claims ->> 'aud', '') <> 'tmfl-d2f19' then
    raise exception 'A valid signed-in TMFL Firebase account is required';
  end if;
  return fan_uid;
end;
$$;

create or replace function public.tmfl_cast_poll_vote(p_poll_id text, p_choice text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  fan_uid text;
begin
  fan_uid := public.tmfl_assert_firebase_fan();
  if not (p_poll_id = 'champion' or (p_poll_id like 'gotw-%' and length(p_poll_id) between 6 and 64))
     or p_choice is null or length(p_choice) not between 1 and 64 then
    raise exception 'Invalid poll vote';
  end if;

  insert into public.tmfl_fan_poll_votes_firebase(poll_id, voter_id, choice)
  values (p_poll_id, fan_uid, p_choice)
  on conflict (poll_id, voter_id) do update
    set choice = excluded.choice, updated_at = now();
end;
$$;

create or replace function public.tmfl_get_poll_results()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(poll_id, counts), '{}'::jsonb)
  from (
    select poll_id, jsonb_object_agg(choice, vote_count) as counts
    from (
      select poll_id, choice, count(*)::integer as vote_count
      from (
        select poll_id, choice from public.tmfl_fan_poll_votes
        union all
        select poll_id, choice from public.tmfl_fan_poll_votes_firebase
      ) all_votes
      group by poll_id, choice
    ) tally
    group by poll_id
  ) per_poll;
$$;

create or replace function public.tmfl_get_my_poll_votes()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  fan_uid text;
begin
  fan_uid := public.tmfl_assert_firebase_fan();
  return (
    select coalesce(jsonb_object_agg(poll_id, choice), '{}'::jsonb)
    from public.tmfl_fan_poll_votes_firebase
    where voter_id = fan_uid
  );
end;
$$;

revoke all on function public.tmfl_assert_firebase_fan() from public;
revoke all on function public.tmfl_cast_poll_vote(text, text) from public;
revoke all on function public.tmfl_get_poll_results() from public;
revoke all on function public.tmfl_get_my_poll_votes() from public;

-- Firebase ID tokens without a custom "role" claim are treated as anon by
-- Supabase. These RPCs are safe for anon execution because each private RPC
-- verifies the Firebase issuer, audience and UID; table access stays revoked.
grant execute on function public.tmfl_get_poll_results() to anon, authenticated;
grant execute on function public.tmfl_cast_poll_vote(text, text) to anon, authenticated;
grant execute on function public.tmfl_get_my_poll_votes() to anon, authenticated;
