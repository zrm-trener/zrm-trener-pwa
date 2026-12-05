-- ZRM Trener — webhook powiadomień: INSERT do public.feedback -> Edge Function notify-feedback
-- Uruchom PO schema.sql. Skrypt jest idempotentny i NIE zawiera sekretu.
--
-- Sekret WEBHOOK_SECRET (ten sam, co w sekretach Edge Functions) trzymany jest w Supabase Vault
-- (nazwa: zrm_webhook_secret). Vault jest niedostępny dla ról anon i authenticated.
-- Wgranie sekretu (jednorazowo, wartość podstaw lokalnie, nie commituj):
--   select vault.create_secret('<WEBHOOK_SECRET>', 'zrm_webhook_secret');
--   -- zmiana: select vault.update_secret((select id from vault.secrets where name='zrm_webhook_secret'), '<nowy>');
--
-- Wysyłka jest asynchroniczna (pg_net): błąd maila nigdy nie blokuje zapisu zgłoszenia.

create extension if not exists pg_net with schema extensions;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.notify_feedback() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_secret text;
begin
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'zrm_webhook_secret' limit 1;
  if v_secret is null then
    return new; -- brak sekretu: nie wysyłamy, ale zgłoszenie zostaje zapisane
  end if;
  perform net.http_post(
    url     := 'https://migbjjhhqwbkpqtlepre.supabase.co/functions/v1/notify-feedback',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-webhook-secret', v_secret),
    body    := jsonb_build_object('type', 'INSERT', 'table', 'feedback', 'schema', 'public', 'record', to_jsonb(new))
  );
  return new;
exception when others then
  return new; -- powiadomienie jest „best effort”
end $$;

revoke all on function private.notify_feedback() from public, anon, authenticated;

drop trigger if exists zrm_notify_feedback on public.feedback;
create trigger zrm_notify_feedback after insert on public.feedback
  for each row execute function private.notify_feedback();
