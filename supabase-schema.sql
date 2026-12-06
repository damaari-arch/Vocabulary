-- Run once in the Supabase SQL editor. Row-level security keeps every user's data private.
create table if not exists public.vocabulary_cards (
  user_id uuid not null references auth.users(id) on delete cascade,
  card_id text not null,
  payload jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, card_id)
);

create table if not exists public.review_events (
  user_id uuid not null references auth.users(id) on delete cascade,
  review_id text not null,
  payload jsonb not null,
  reviewed_at timestamptz not null,
  primary key (user_id, review_id)
);

alter table public.vocabulary_cards enable row level security;
alter table public.review_events enable row level security;

revoke all on table public.vocabulary_cards from anon;
revoke all on table public.review_events from anon;
grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.vocabulary_cards to authenticated;
grant select, insert, update, delete on table public.review_events to authenticated;

drop policy if exists "Users select their own cards" on public.vocabulary_cards;
create policy "Users select their own cards" on public.vocabulary_cards for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists "Users insert their own cards" on public.vocabulary_cards;
create policy "Users insert their own cards" on public.vocabulary_cards for insert to authenticated
  with check ((select auth.uid()) = user_id);
drop policy if exists "Users update their own cards" on public.vocabulary_cards;
create policy "Users update their own cards" on public.vocabulary_cards for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "Users delete their own cards" on public.vocabulary_cards;
create policy "Users delete their own cards" on public.vocabulary_cards for delete to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users select their own reviews" on public.review_events;
create policy "Users select their own reviews" on public.review_events for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists "Users insert their own reviews" on public.review_events;
create policy "Users insert their own reviews" on public.review_events for insert to authenticated
  with check ((select auth.uid()) = user_id);
drop policy if exists "Users update their own reviews" on public.review_events;
create policy "Users update their own reviews" on public.review_events for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "Users delete their own reviews" on public.review_events;
create policy "Users delete their own reviews" on public.review_events for delete to authenticated
  using ((select auth.uid()) = user_id);

create index if not exists vocabulary_cards_updated_at_idx on public.vocabulary_cards (user_id, updated_at desc);
create index if not exists review_events_reviewed_at_idx on public.review_events (user_id, reviewed_at desc);
