-- Hebrew language support (specs/features/20261210-0720-hebrew-language-support.md):
-- user_languages holds the user's language choice, one row per user, synced
-- like the exercise-type selection (later change wins). No row means the user
-- never chose; each device then follows its browser language.
--
-- Rollback:
--   drop table user_languages;

create table user_languages (
  user_id           uuid primary key default auth.uid()
                    constraint user_languages_owner_fkey references auth.users (id) on delete cascade,
  language          text,
  modified_at       timestamptz not null,
  server_updated_at timestamptz not null default now(),
  deleted           boolean not null default false,
  -- "is not null" too: a CHECK passes on null, so "null in (...)" alone would accept it.
  check (deleted or (language is not null and language in ('en', 'he')))
);

-- The same sync triggers and owner-only policies as the other user tables
-- (*_user_data.sql). No delete policy: clients soft-delete; account deletion
-- cascades through the foreign key.
create trigger set_server_updated_at before insert on user_languages
  for each row execute function set_server_updated_at();
create trigger skip_stale_update before update on user_languages
  for each row execute function skip_stale_update();

alter table user_languages enable row level security;
create policy "own rows: select" on user_languages for select to authenticated
  using (user_id = (select auth.uid()));
create policy "own rows: insert" on user_languages for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "own rows: update" on user_languages for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Explicit grants, as in *_table_grants.sql: signed-in users select, insert
-- and update; anonymous clients get nothing.
revoke all on user_languages from anon, authenticated;
grant select, insert, update on user_languages to authenticated;
