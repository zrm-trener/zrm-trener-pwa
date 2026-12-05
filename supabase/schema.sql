-- ZRM Trener — schemat Supabase (projekt migbjjhhqwbkpqtlepre, region eu-central-1 / Frankfurt)
-- Wgraj w SQL Editor jako całość. Skrypt jest idempotentny (można uruchomić ponownie).
--
-- Zasady:
--  * RLS włączone jawnie na KAŻDEJ tabeli (w tym projekcie nie włącza się automatycznie).
--  * Rola anon (aplikacja): tylko INSERT do launches / installs / feedback
--    + RPC delete_my_stats(install_id) usuwające WYŁĄCZNIE rekordy podanego ID.
--  * Odczyt i zmiana statusu zgłoszeń: tylko zalogowany administrator (Supabase Auth e-mail + hasło),
--    którego user_id jest w tabeli public.admins.
--  * install_id to losowy UUID z urządzenia — dana pseudonimowa; powstaje tylko po zgodzie T7.
--  * Żadnych danych pacjentów. Zgłoszenia nie zawierają install_id.


-- ---------------------------------------------------------------- tabele
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.installs (
  install_id uuid primary key,
  created_at timestamptz not null default now(),
  app_version text check (char_length(app_version) <= 20),
  platform text check (platform in ('android', 'ios', 'inne'))
);

create table if not exists public.launches (
  id bigint generated always as identity primary key,
  install_id uuid not null,
  created_at timestamptz not null default now(),
  app_version text check (char_length(app_version) <= 20),
  standalone boolean not null default false
);
create index if not exists launches_created_at_idx on public.launches (created_at);
create index if not exists launches_install_idx on public.launches (install_id);

create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  type text not null check (type in ('pomysl', 'sugestia', 'blad-tresc', 'blad-aplikacja', 'watpliwosc')),
  title text not null check (char_length(title) between 1 and 120),
  description text not null check (char_length(description) between 1 and 4000),
  contact text check (char_length(contact) <= 200),
  app_version text check (char_length(app_version) <= 20),
  screen text check (char_length(screen) <= 80),
  scenario_id text check (char_length(scenario_id) <= 80),
  status text not null default 'nowe' check (status in ('nowe', 'w-toku', 'zamkniete')),
  status_changed_at timestamptz,
  closed_at timestamptz
);
create index if not exists feedback_created_at_idx on public.feedback (created_at desc);

-- created_at klienta (kolejka offline) — przyjmujemy, ale nie z przyszłości
create or replace function public.clamp_created_at() returns trigger
language plpgsql as $$
begin
  if new.created_at is null or new.created_at > now() + interval '5 minutes' or new.created_at < now() - interval '30 days' then
    new.created_at := now();
  end if;
  return new;
end $$;
drop trigger if exists launches_clamp on public.launches;
create trigger launches_clamp before insert on public.launches for each row execute function public.clamp_created_at();
drop trigger if exists feedback_clamp on public.feedback;
create trigger feedback_clamp before insert on public.feedback for each row execute function public.clamp_created_at();

-- status zgłoszenia: zawsze 'nowe' przy INSERT, znaczniki przy zmianie
create or replace function public.feedback_status_guard() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    new.status := 'nowe';
    new.status_changed_at := null;
    new.closed_at := null;
  elsif new.status is distinct from old.status then
    new.status_changed_at := now();
    new.closed_at := case when new.status = 'zamkniete' then now() else null end;
  end if;
  return new;
end $$;
drop trigger if exists feedback_status on public.feedback;
create trigger feedback_status before insert or update on public.feedback for each row execute function public.feedback_status_guard();

-- ---------------------------------------------------------------- admin?
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins a where a.user_id = auth.uid());
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

-- ---------------------------------------------------------------- RLS
alter table public.admins   enable row level security;
alter table public.installs enable row level security;
alter table public.launches enable row level security;
alter table public.feedback enable row level security;
alter table public.admins   force row level security;
alter table public.installs force row level security;
alter table public.launches force row level security;
alter table public.feedback force row level security;

-- czyścimy stare polityki (idempotencja)
do $$
declare r record;
begin
  for r in select policyname, tablename from pg_policies where schemaname = 'public' and tablename in ('admins', 'installs', 'launches', 'feedback') loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- anon + authenticated: tylko INSERT
create policy installs_insert on public.installs for insert to anon, authenticated with check (true);
create policy launches_insert on public.launches for insert to anon, authenticated with check (true);
create policy feedback_insert on public.feedback for insert to anon, authenticated with check (status = 'nowe');

-- admin: odczyt
create policy installs_admin_select on public.installs for select to authenticated using (public.is_admin());
create policy launches_admin_select on public.launches for select to authenticated using (public.is_admin());
create policy feedback_admin_select on public.feedback for select to authenticated using (public.is_admin());
-- admin: zmiana statusu zgłoszeń
create policy feedback_admin_update on public.feedback for update to authenticated using (public.is_admin()) with check (public.is_admin());
-- admin widzi tylko swój wpis w admins (lista adminów zarządzana z SQL Editora / service_role)
create policy admins_self_select on public.admins for select to authenticated using (user_id = auth.uid());

-- ---------------------------------------------------------------- GRANT (jawnie)
revoke all on public.admins, public.installs, public.launches, public.feedback from anon, authenticated;
grant insert (install_id, app_version, platform) on public.installs to anon, authenticated;
grant insert (install_id, app_version, standalone, created_at) on public.launches to anon, authenticated;
grant insert (id, type, title, description, contact, app_version, screen, scenario_id, created_at) on public.feedback to anon, authenticated;
grant select on public.installs, public.launches, public.feedback to authenticated;
grant update (status) on public.feedback to authenticated;
grant select on public.admins to authenticated;
grant usage on schema public to anon, authenticated;

-- ---------------------------------------------------------------- wycofanie zgody: usuń własne rekordy
-- anon może usunąć WYŁĄCZNIE rekordy podanego install_id (losowy UUID znany tylko urządzeniu).
create or replace function public.delete_my_stats(p_install_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare n_l int; n_i int;
begin
  if p_install_id is null then
    raise exception 'install_id wymagany';
  end if;
  delete from public.launches where install_id = p_install_id;
  get diagnostics n_l = row_count;
  delete from public.installs where install_id = p_install_id;
  get diagnostics n_i = row_count;
  return jsonb_build_object('launches', n_l, 'installs', n_i);
end $$;
revoke all on function public.delete_my_stats(uuid) from public;
grant execute on function public.delete_my_stats(uuid) to anon, authenticated;

-- ---------------------------------------------------------------- widoki agregatów (tylko admin)
-- security_invoker = true: widok respektuje RLS wywołującego (anon nie zobaczy nic).
create or replace view public.admin_stats_daily with (security_invoker = true) as
  select (created_at at time zone 'Europe/Warsaw')::date as day,
         count(*)::int as launches,
         count(distinct install_id)::int as devices
  from public.launches
  group by 1;

create or replace view public.admin_stats_totals with (security_invoker = true) as
  select count(*)::int as launches_total,
         count(distinct install_id)::int as devices_total,
         count(*) filter (where (created_at at time zone 'Europe/Warsaw')::date = (now() at time zone 'Europe/Warsaw')::date)::int as launches_today,
         count(distinct install_id) filter (where (created_at at time zone 'Europe/Warsaw')::date = (now() at time zone 'Europe/Warsaw')::date)::int as devices_today,
         (select count(*)::int from public.installs) as installs_registered,
         (select count(*)::int from public.feedback where status = 'nowe') as feedback_new
  from public.launches;

revoke all on public.admin_stats_daily, public.admin_stats_totals from anon, authenticated;
grant select on public.admin_stats_daily, public.admin_stats_totals to authenticated;

-- ---------------------------------------------------------------- retencja (do potwierdzenia przez Michała)
-- Dane kontaktowe w zgłoszeniu: usuwamy najpóźniej 12 miesięcy po zamknięciu zgłoszenia.
-- Uruchamiaj okresowo (np. pg_cron, jeśli włączony):
--   select cron.schedule('zrm-retencja', '0 3 * * *', $$update public.feedback set contact = null where closed_at < now() - interval '12 months' and contact is not null$$);

-- ---------------------------------------------------------------- pierwszy administrator
-- 1. Authentication → Users → Add user (e-mail + silne hasło, „Auto confirm”).
-- 2. Wykonaj (podmień e-mail):
--   insert into public.admins (user_id) select id from auth.users where email = 'ADMIN@EXAMPLE.COM' on conflict do nothing;
