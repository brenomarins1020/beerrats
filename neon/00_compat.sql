-- Peças que o Supabase tinha e as funções do beerrats usam. Roda uma vez antes das migrations.
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;

-- Storage (só para as migrations antigas rodarem; as fotos agora ficam no Vercel Blob)
create schema if not exists storage;
create table if not exists storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table if not exists storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
create or replace function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;

-- "Ao vivo": no lugar do Realtime do Supabase, os avisos ficam numa tabela que o app consulta (/api/live)
create table if not exists public.br_live_events (
  id bigserial primary key,
  topic text not null,
  payload jsonb not null default '{}',
  at timestamptz not null default now()
);
create schema if not exists realtime;
create or replace function realtime.send(payload jsonb, event text, topic text, private boolean default false)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.br_live_events (topic, payload) values (topic, coalesce(payload, '{}'));
  -- guarda só a última hora
  if random() < 0.05 then delete from public.br_live_events where at < now() - interval '1 hour'; end if;
end $$;
