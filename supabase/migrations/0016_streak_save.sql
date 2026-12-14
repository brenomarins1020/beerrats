-- Salvar o foguinho: se a pessoa perdeu ONTEM (e anteontem estava acesa), pode "salvar" o dia que faltou.
-- Só 1 vez a cada 15 dias. O dia salvo conta como um dia da sequência.
create table if not exists public.br_streak_saves (
  user_id uuid not null references public.br_users(id) on delete cascade,
  day date not null,
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);
alter table public.br_streak_saves enable row level security;
revoke all on public.br_streak_saves from anon, authenticated;

-- "Hoje" do app (o dia começa às 03:00 de Brasília)
create or replace function public.br_today()
returns date language sql stable set search_path = public as $$
  select ((now() at time zone 'America/Sao_Paulo') - interval '3 hours')::date
$$;

-- Dia aceso: postou foto ou salvou o foguinho naquele dia
create or replace function public.br_day_on(p_user uuid, p_day date)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from br_posts where user_id = p_user
                   and ((created_at at time zone 'America/Sao_Paulo') - interval '3 hours')::date = p_day)
      or exists (select 1 from br_streak_saves where user_id = p_user and day = p_day)
$$;

-- Quantos dias seguidos acesos terminando em p_day
create or replace function public.br_streak_at(p_user uuid, p_day date)
returns int language plpgsql stable security definer set search_path = public as $$
declare n int := 0; d date := p_day;
begin
  while br_day_on(p_user, d) loop n := n + 1; d := d - 1; end loop;
  return n;
end $$;

create or replace function public.br_streak(p_user uuid)
returns int language sql stable security definer set search_path = public as $$
  select case when br_day_on(p_user, br_today()) then br_streak_at(p_user, br_today())
              else br_streak_at(p_user, br_today() - 1) end
$$;

create or replace function public.br_max_streak(p_user uuid)
returns int language sql stable security definer set search_path = public as $$
  with d as (
    select ((created_at at time zone 'America/Sao_Paulo') - interval '3 hours')::date as day from br_posts where user_id = p_user
    union select day from br_streak_saves where user_id = p_user
  ), g as (select day - (row_number() over (order by day))::int as grp from d)
  select coalesce(max(n), 0)::int from (select count(*) n from g group by grp) x
$$;

-- Situação do foguinho de quem está logado
create or replace function public.br_streak_status(p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v uuid := br_uid(p_token); t date := br_today(); lost int := 0; last_save timestamptz; nxt timestamptz;
begin
  if not br_day_on(v, t - 1) and br_day_on(v, t - 2) then lost := br_streak_at(v, t - 2); end if;
  select max(created_at) into last_save from br_streak_saves where user_id = v;
  nxt := last_save + interval '15 days';
  return jsonb_build_object(
    'streak', br_streak(v), 'max_streak', br_max_streak(v), 'lost', lost,
    'can_save', lost > 0 and (last_save is null or now() >= nxt),
    'next_save_at', case when last_save is not null and now() < nxt then nxt end
  );
end $$;

create or replace function public.br_save_streak(p_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v uuid := br_uid(p_token); t date := br_today(); st jsonb;
begin
  perform pg_advisory_xact_lock(hashtext('br_save_' || v::text));
  st := br_streak_status(p_token);
  if (st->>'lost')::int = 0 then raise exception 'nothing_to_save' using errcode = 'P0001'; end if;
  if not (st->>'can_save')::boolean then raise exception 'save_cooldown' using errcode = 'P0001'; end if;
  insert into br_streak_saves (user_id, day) values (v, t - 1);
  return br_streak_status(p_token);
end $$;

revoke all on function public.br_today(), public.br_day_on(uuid, date), public.br_streak_at(uuid, date) from public, anon, authenticated;
grant execute on function public.br_streak_status(text), public.br_save_streak(text) to anon, authenticated;
