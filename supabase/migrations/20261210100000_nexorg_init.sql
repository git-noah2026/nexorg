-- =====================================================================
-- NEXORG – Supabase-Schema (Postgres)
-- Läuft im selben Supabase-Projekt wie NEXCOUNT, NEXLOGISTIC, NEXpay, NEXDEPT …
-- Alle Objekte tragen das Präfix no_, damit sich die Apps nicht in die Quere kommen.
-- Die Anmeldung (auth.users) ist gemeinsam: ein Andrerer-Konto für alle NEX-Apps.
--
-- NEXORG ist eine persönliche App: Jede Person sieht nur ihre eigene Finanzplanung.
-- Keine Firma, kein Team – die Daten hängen direkt am Benutzerkonto.
-- Wiederholbar: kann gefahrlos mehrfach eingespielt werden.
-- =====================================================================

-- ---------------------------------------------------------------- Tabelle
-- Alle Daten als JSON-Dokumente je Sammlung:
--   items    – Fixposten: regelmäßige und einmalige Einnahmen/Ausgaben (Betrag in Cent, Intervall …)
--   budgets  – Monatsbudget je Kategorie (Cent pro Monat)
--   expenses – erfasste Ausgaben für den Plan/Ist-Vergleich der Budgets
--   goals    – Sparziele mit Zielbetrag, Datum und Einzahlungen
--   settings – Kontostand für die Prognose und persönliche Einstellungen
-- Gelöscht wird weich (deleted = true), damit Live-Updates sauber gefiltert werden können.
create table if not exists public.no_records (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  collection text not null check (collection in ('items', 'budgets', 'expenses', 'goals', 'settings')),
  id         text not null check (id ~ '^[A-Za-z0-9_-]{1,64}$'),
  data       jsonb,
  deleted    boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, collection, id),
  check (deleted or (data is not null and jsonb_typeof(data) = 'object' and octet_length(data::text) <= 131072))
);

create or replace function public.no_touch_record() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if new.deleted then new.data := null; end if;
  return new;
end $$;

drop trigger if exists no_records_touch on public.no_records;
create trigger no_records_touch before insert or update on public.no_records
  for each row execute function public.no_touch_record();

-- ---------------------------------------------------------------- Row Level Security
alter table public.no_records enable row level security;

drop policy if exists "no: eigene Daten lesen" on public.no_records;
create policy "no: eigene Daten lesen" on public.no_records
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "no: eigene Daten anlegen" on public.no_records;
create policy "no: eigene Daten anlegen" on public.no_records
  for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists "no: eigene Daten ändern" on public.no_records;
create policy "no: eigene Daten ändern" on public.no_records
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.no_records from anon;
revoke delete, truncate on public.no_records from authenticated;
grant select, insert, update on public.no_records to authenticated;

revoke execute on function public.no_touch_record() from public, anon, authenticated;

-- ---------------------------------------------------------------- Live-Updates (Supabase Realtime)
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'no_records') then
    alter publication supabase_realtime add table public.no_records;
  end if;
end $$;
