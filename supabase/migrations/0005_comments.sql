-- Comentários deixados pelo Ranking. Quem recebe vê no topo do Ranking; ao tocar, some.
create table if not exists public.br_comments (
  id         uuid primary key default gen_random_uuid(),
  to_user    uuid not null references public.br_users(id) on delete cascade,
  from_user  uuid not null references public.br_users(id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 140),
  created_at timestamptz not null default now()
);
create index if not exists br_comments_to_idx on public.br_comments (to_user, created_at desc);
alter table public.br_comments enable row level security;
revoke all on public.br_comments from anon, authenticated;

create or replace function public.br_comment(p_token text, p_to_username text, p_body text)
returns void language plpgsql volatile security definer set search_path = public as $$
declare v uuid := br_uid(p_token); t uuid; b text := left(trim(coalesce(p_body,'')), 140);
begin
  if b = '' then raise exception 'empty_comment' using errcode = 'P0001'; end if;
  select id into t from br_users where username = lower(trim(p_to_username));
  if t is null then raise exception 'user_not_found' using errcode = 'P0001'; end if;
  if t = v then raise exception 'own_comment' using errcode = 'P0001'; end if;
  -- evita spam: no máximo 20 comentários por minuto por pessoa
  if (select count(*) from br_comments where from_user = v and created_at > now() - interval '1 minute') >= 20 then
    raise exception 'slow_down' using errcode = 'P0001';
  end if;
  insert into br_comments (to_user, from_user, body) values (t, v, b);
end $$;

create or replace function public.br_my_comments(p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v uuid := br_uid(p_token);
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', c.id, 'body', c.body, 'created_at', c.created_at,
      'author', jsonb_build_object('id', u.id, 'username', u.username, 'avatar_url', u.avatar_url)) order by c.created_at desc)
    from br_comments c join br_users u on u.id = c.from_user
    where c.to_user = v
  ), '[]'::jsonb);
end $$;

create or replace function public.br_dismiss_comment(p_token text, p_id uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
declare v uuid := br_uid(p_token);
begin
  delete from br_comments where id = p_id and to_user = v;
end $$;

grant execute on function public.br_comment(text,text,text), public.br_my_comments(text), public.br_dismiss_comment(text,uuid) to anon, authenticated;
