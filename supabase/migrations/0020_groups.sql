-- Grupos (no lugar de faculdade) + pontos novos.
-- Cada pessoa fica em 1 grupo. Entrar = pedir; o dono do grupo aceita ou recusa.
-- Foto postada "no grupo" só aparece pra quem é do grupo. Ela conta pontos normalmente.

create table if not exists public.br_groups (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 3 and 24),
  photo_url  text,
  owner_id   uuid not null references public.br_users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create unique index if not exists br_groups_name_key on public.br_groups (lower(name));
alter table public.br_groups enable row level security;
revoke all on public.br_groups from anon, authenticated;

create table if not exists public.br_group_members (
  group_id  uuid not null references public.br_groups(id) on delete cascade,
  user_id   uuid not null references public.br_users(id) on delete cascade unique,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
alter table public.br_group_members enable row level security;
revoke all on public.br_group_members from anon, authenticated;

create table if not exists public.br_group_requests (
  id          uuid primary key default gen_random_uuid(),
  group_id    uuid not null references public.br_groups(id) on delete cascade,
  user_id     uuid not null references public.br_users(id) on delete cascade,
  status      text not null default 'pending' check (status in ('pending','accepted','declined','withdrawn')),
  created_at  timestamptz not null default now(),
  answered_at timestamptz
);
create unique index if not exists br_group_requests_one_pending on public.br_group_requests (user_id) where status = 'pending';
create index if not exists br_group_requests_group_idx on public.br_group_requests (group_id, created_at desc);
alter table public.br_group_requests enable row level security;
revoke all on public.br_group_requests from anon, authenticated;

alter table public.br_posts add column if not exists group_id uuid references public.br_groups(id) on delete cascade;
create index if not exists br_posts_group_idx on public.br_posts (group_id) where group_id is not null;

-- ===== helpers =====
create or replace function public.br_group_of(p_user uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select group_id from br_group_members where user_id = p_user
$$;
revoke all on function public.br_group_of(uuid) from public, anon, authenticated;

create or replace function public.br_group_json(p_group uuid, p_viewer uuid default null)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', g.id, 'name', g.name, 'photo_url', g.photo_url,
    'owner', o.username, 'mine', g.owner_id = p_viewer,
    'members', (select count(*) from br_group_members m where m.group_id = g.id))
  from br_groups g join br_users o on o.id = g.owner_id where g.id = p_group
$$;
revoke all on function public.br_group_json(uuid, uuid) from public, anon, authenticated;

-- Sair do grupo atual. Se o dono sai e sobra gente, o membro mais antigo vira dono.
create or replace function public.br_group_leave_internal(p_user uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
declare g uuid := br_group_of(p_user); heir uuid;
begin
  if g is null then return; end if;
  delete from br_group_members where user_id = p_user;
  if (select owner_id from br_groups where id = g) = p_user then
    select user_id into heir from br_group_members where group_id = g order by joined_at limit 1;
    if heir is not null then update br_groups set owner_id = heir where id = g; end if;
  end if;
end $$;
revoke all on function public.br_group_leave_internal(uuid) from public, anon, authenticated;

-- ===== pontos novos: cada foto vale 10; joinhas dão bônus de até 9,9 =====
create or replace function public.br_points_v2(p_posts bigint, p_quentes bigint)
returns numeric language sql immutable as $$
  select round(10 * p_posts + 9.9 * p_quentes::numeric / (p_quentes + 60), 1)
$$;

create or replace function public.br_stats()
returns table (id uuid, username text, college text, avatar_url text, cover text, created_at timestamptz,
               posts bigint, quentes bigint, geladas bigint, points numeric, rank bigint)
language sql stable security definer set search_path = public as $$
  with pv as (select po.id, po.user_id,
                     count(vo.*) filter (where vo.is_hot)     h,
                     count(vo.*) filter (where not vo.is_hot) g
              from br_posts po left join br_votes vo on vo.post_id = po.id group by po.id, po.user_id),
       agg as (select user_id, count(*) posts, sum(h) h, sum(g) g from pv group by user_id),
       s as (select u.id, u.username, u.college, u.avatar_url, u.cover, u.created_at,
                    coalesce(a.posts,0)::bigint posts, coalesce(a.h,0)::bigint quentes, coalesce(a.g,0)::bigint geladas,
                    br_points_v2(coalesce(a.posts,0)::bigint, coalesce(a.h,0)::bigint) points
             from br_users u left join agg a on a.user_id = u.id)
  select s.*, rank() over (order by s.points desc) from s
$$;

-- usuário agora leva o grupo dele
create or replace function public.br_user_json(p_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select to_jsonb(s) || jsonb_build_object('streak', br_streak(s.id), 'max_streak', br_max_streak(s.id),
    'group', (select jsonb_build_object('id', g.id, 'name', g.name, 'photo_url', g.photo_url)
              from br_group_members m join br_groups g on g.id = m.group_id where m.user_id = s.id))
  from br_stats() s where s.id = p_id
$$;

-- ===== fotos: as do grupo só aparecem pra quem é do grupo =====
create or replace function public.br_post_rows(p_viewer uuid)
returns table (j jsonb, post_id uuid, owner uuid, created_at timestamptz, geladas bigint)
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
           'id', po.id, 'image_url', po.image_url, 'caption', po.caption, 'created_at', po.created_at,
           'author', jsonb_build_object('id', u.id, 'username', u.username, 'college', u.college, 'avatar_url', u.avatar_url, 'streak', br_streak(u.id)),
           'quentes', coalesce(v.h,0), 'geladas', coalesce(v.g,0),
           'my_vote', (select case when mv.is_hot then 'quente' else 'gelada' end
                       from br_votes mv where mv.post_id = po.id and mv.voter_id = p_viewer),
           'group_id', po.group_id,
           'group', (select gr.name from br_groups gr where gr.id = po.group_id)
         ), po.id, po.user_id, po.created_at, coalesce(v.h,0)
  from br_posts po
  join br_users u on u.id = po.user_id
  left join (select post_id, count(*) filter (where is_hot) h, count(*) filter (where not is_hot) g
             from br_votes group by 1) v on v.post_id = po.id
  where po.group_id is null or po.user_id = p_viewer
     or exists (select 1 from br_group_members gm where gm.group_id = po.group_id and gm.user_id = p_viewer)
$$;

-- Arena geral: só fotos do Geral
create or replace function public.br_arena(p_token text, p_limit integer default 15)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v uuid := br_uid(p_token);
begin
  return (select coalesce(jsonb_agg(x.j), '[]'::jsonb) from (
    select r.j from br_post_rows(v) r join br_posts p on p.id = r.post_id
    where p.group_id is null and r.owner <> v
      and not exists (select 1 from br_votes bv where bv.post_id = r.post_id and bv.voter_id = v)
    order by random() limit least(greatest(p_limit,1),30)
  ) x);
end $$;

-- Arena do meu grupo: só fotos postadas no grupo, mais novas primeiro
create or replace function public.br_arena_group(p_token text, p_limit integer default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v uuid := br_uid(p_token); g uuid := br_group_of(v);
begin
  if g is null then return '[]'::jsonb; end if;
  return (select coalesce(jsonb_agg(x.j order by x.created_at desc), '[]'::jsonb) from (
    select r.j, r.created_at from br_post_rows(v) r join br_posts p on p.id = r.post_id
    where p.group_id = g and r.owner <> v
      and not exists (select 1 from br_votes bv where bv.post_id = r.post_id and bv.voter_id = v)
    order by r.created_at desc limit least(greatest(p_limit,1),50)
  ) x);
end $$;
grant execute on function public.br_arena_group(text, integer) to anon, authenticated;

create or replace function public.br_arena_count(p_token text)
returns integer language plpgsql stable security definer set search_path = public as $$
declare v uuid := br_uid(p_token); g uuid := br_group_of(v);
begin
  return (select count(*) from br_posts p
          where p.user_id <> v and (p.group_id is null or p.group_id = g)
            and not exists (select 1 from br_votes bv where bv.post_id = p.id and bv.voter_id = v));
end $$;

-- votar: foto de grupo só quem é do grupo
create or replace function public.br_vote(p_token text, p_post_id uuid, p_quente boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v uuid := br_uid(p_token); v_owner uuid; v_group uuid;
begin
  select user_id, group_id into v_owner, v_group from br_posts where id = p_post_id;
  if v_owner is null or (v_group is not null and v_group is distinct from br_group_of(v)) then raise exception 'post_not_found'; end if;
  if v_owner = v then raise exception 'own_post'; end if;
  insert into br_votes (voter_id, post_id, is_hot) values (v, p_post_id, p_quente)
  on conflict (voter_id, post_id) do nothing;
  return jsonb_build_object('ok', true);
end $$;

-- postar: Geral ou no meu grupo
drop function if exists public.br_create_post(text, text, text);
create or replace function public.br_create_post(p_token text, p_image_url text, p_caption text default null, p_group_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v uuid := br_uid(p_token); v_post uuid; w record;
begin
  if p_image_url is null or p_image_url = '' then raise exception 'missing_image'; end if;
  if p_group_id is not null and p_group_id is distinct from br_group_of(v) then raise exception 'not_in_group' using errcode = 'P0001'; end if;
  select * into w from br_window();
  perform pg_advisory_xact_lock(hashtext('br_post_' || v::text));
  if exists (select 1 from br_posts where user_id = v and created_at >= w.starts and created_at < w.ends) then
    raise exception 'window_used' using errcode = 'P0001';
  end if;
  insert into br_posts (user_id, image_url, caption, group_id)
  values (v, p_image_url, nullif(left(trim(coalesce(p_caption,'')), 280), ''), p_group_id)
  returning id into v_post;
  return (select j from br_post_rows(v) where post_id = v_post);
end $$;
grant execute on function public.br_create_post(text, text, text, uuid) to anon, authenticated;

-- ===== grupos: buscar, criar, pedir, cancelar, responder, sair, foto =====
create or replace function public.br_groups_search(p_token text, p_q text default '', p_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v uuid := br_uid(p_token); q text := lower(trim(coalesce(p_q,'')));
begin
  return coalesce((select jsonb_agg(j order by n desc, nm) from (
    select br_group_json(g.id, v) || jsonb_build_object(
             'pending', exists (select 1 from br_group_requests r where r.group_id = g.id and r.user_id = v and r.status = 'pending'),
             'member', exists (select 1 from br_group_members m where m.group_id = g.id and m.user_id = v)) j,
           (select count(*) from br_group_members m where m.group_id = g.id) n, lower(g.name) nm
    from br_groups g
    where (p_id is null or g.id = p_id)
      and (q = '' or lower(g.name) like '%' || q || '%')
      and exists (select 1 from br_group_members m where m.group_id = g.id)
    order by n desc, nm limit 60) s), '[]'::jsonb);
end $$;

create or replace function public.br_group_create(p_token text, p_name text, p_photo_url text default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v uuid := br_uid(p_token); nm text := regexp_replace(trim(coalesce(p_name,'')), '\s+', ' ', 'g'); g uuid;
begin
  if char_length(nm) < 3 or char_length(nm) > 24 then raise exception 'group_name' using errcode = 'P0001'; end if;
  if exists (select 1 from br_groups where lower(name) = lower(nm)) then raise exception 'group_name_taken' using errcode = 'P0001'; end if;
  perform br_group_leave_internal(v);
  update br_group_requests set status = 'withdrawn', answered_at = now() where user_id = v and status = 'pending';
  insert into br_groups (name, photo_url, owner_id) values (nm, nullif(left(p_photo_url, 500), ''), v) returning id into g;
  insert into br_group_members (group_id, user_id) values (g, v);
  return br_group_json(g, v);
end $$;

create or replace function public.br_group_request(p_token text, p_group_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v uuid := br_uid(p_token);
begin
  if not exists (select 1 from br_groups where id = p_group_id) then raise exception 'group_not_found' using errcode = 'P0001'; end if;
  if br_group_of(v) = p_group_id then raise exception 'already_member' using errcode = 'P0001'; end if;
  update br_group_requests set status = 'withdrawn', answered_at = now() where user_id = v and status = 'pending';
  insert into br_group_requests (group_id, user_id) values (p_group_id, v);
  return br_group_json(p_group_id, v);
end $$;

create or replace function public.br_group_cancel(p_token text)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  update br_group_requests set status = 'withdrawn', answered_at = now() where user_id = br_uid(p_token) and status = 'pending';
end $$;

create or replace function public.br_group_answer(p_token text, p_request_id uuid, p_accept boolean)
returns void language plpgsql volatile security definer set search_path = public as $$
declare v uuid := br_uid(p_token); r br_group_requests;
begin
  select * into r from br_group_requests where id = p_request_id for update;
  if r.id is null or (select owner_id from br_groups where id = r.group_id) <> v then raise exception 'not_group_owner' using errcode = 'P0001'; end if;
  if r.status <> 'pending' then return; end if;
  update br_group_requests set status = case when p_accept then 'accepted' else 'declined' end, answered_at = now() where id = r.id;
  if p_accept then
    perform br_group_leave_internal(r.user_id);
    insert into br_group_members (group_id, user_id) values (r.group_id, r.user_id) on conflict do nothing;
  end if;
end $$;

create or replace function public.br_group_leave(p_token text)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  perform br_group_leave_internal(br_uid(p_token));
end $$;

create or replace function public.br_group_set_photo(p_token text, p_photo_url text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v uuid := br_uid(p_token); g uuid := br_group_of(v);
begin
  if g is null or (select owner_id from br_groups where id = g) <> v then raise exception 'not_group_owner' using errcode = 'P0001'; end if;
  update br_groups set photo_url = nullif(left(p_photo_url, 500), '') where id = g;
  return br_group_json(g, v);
end $$;

-- Meu grupo (com os membros, do que tem mais ponto pro que tem menos) + pedido esperando
create or replace function public.br_my_group(p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v uuid := br_uid(p_token); g uuid := br_group_of(v); pg uuid;
begin
  select group_id into pg from br_group_requests where user_id = v and status = 'pending';
  return jsonb_build_object(
    'group', case when g is null then null else br_group_json(g, v) end,
    'members', case when g is null then '[]'::jsonb else (
      select coalesce(jsonb_agg(jsonb_build_object('username', s.username, 'avatar_url', s.avatar_url, 'points', s.points,
               'owner', s.id = (select owner_id from br_groups where id = g), 'me', s.id = v) order by s.points desc, m.joined_at), '[]'::jsonb)
      from br_group_members m join br_stats() s on s.id = m.user_id where m.group_id = g) end,
    'pending', case when pg is null then null else br_group_json(pg, v) end);
end $$;

-- Sininho: pedidos que chegaram nos meus grupos + respostas dos meus pedidos (últimos 30 dias)
create or replace function public.br_group_notifs(p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v uuid := br_uid(p_token);
begin
  return coalesce((select jsonb_agg(j order by t desc) from (
    select jsonb_build_object('id', r.id, 'kind', 'request', 'at', r.created_at, 'status', r.status,
             'user', u.username, 'avatar_url', u.avatar_url, 'group', br_group_json(r.group_id, v)) j, r.created_at t
    from br_group_requests r join br_groups g on g.id = r.group_id join br_users u on u.id = r.user_id
    where g.owner_id = v and r.status in ('pending','accepted','declined') and r.created_at > now() - interval '30 days'
    union all
    select jsonb_build_object('id', r.id, 'kind', 'sent', 'at', coalesce(r.answered_at, r.created_at), 'status', r.status,
             'user', o.username, 'avatar_url', o.avatar_url, 'group', br_group_json(r.group_id, v)) j, coalesce(r.answered_at, r.created_at) t
    from br_group_requests r join br_groups g on g.id = r.group_id join br_users o on o.id = g.owner_id
    where r.user_id = v and r.created_at > now() - interval '30 days'
    order by 2 desc limit 50) s), '[]'::jsonb);
end $$;

-- ===== rankings =====
-- Ranking geral (todo mundo) já usa os pontos novos via br_stats.
-- Ranking dos grupos: soma dos pontos de quem está em cada grupo
create or replace function public.br_ranking_groups()
returns jsonb language sql stable security definer set search_path = public as $$
  with gs as (
    select g.id, g.name, g.photo_url, count(*) members, coalesce(sum(s.points),0) points, coalesce(sum(s.posts),0) posts
    from br_groups g join br_group_members m on m.group_id = g.id join br_stats() s on s.id = m.user_id
    group by g.id
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'photo_url', photo_url, 'members', members,
           'points', points, 'posts', posts, 'rank', rk) order by points desc, members desc), '[]'::jsonb)
  from (select gs.*, rank() over (order by points desc) rk from gs) x
$$;

-- Ranking dentro do meu grupo (mesmo formato do ranking geral)
create or replace function public.br_ranking_group(p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v uuid := br_uid(p_token); g uuid := br_group_of(v);
begin
  if g is null then return '[]'::jsonb; end if;
  return (select coalesce(jsonb_agg(to_jsonb(s) || jsonb_build_object('streak', br_streak(s.id), 'max_streak', br_max_streak(s.id))
            order by s.points desc, s.quentes desc, s.created_at asc), '[]'::jsonb)
          from br_stats() s join br_group_members m on m.user_id = s.id where m.group_id = g);
end $$;

grant execute on function public.br_groups_search(text, text, uuid), public.br_group_create(text, text, text), public.br_group_request(text, uuid),
  public.br_group_cancel(text), public.br_group_answer(text, uuid, boolean), public.br_group_leave(text), public.br_group_set_photo(text, text),
  public.br_my_group(text), public.br_group_notifs(text), public.br_ranking_groups(), public.br_ranking_group(text) to anon, authenticated;

-- ===== ao vivo: pedido novo / resposta avisa o dono e quem pediu =====
create or replace function public.br_notify_groups()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform realtime.send(jsonb_build_object('owner', (select owner_id from br_groups where id = new.group_id), 'user', new.user_id),
                        'changed', 'beerrats-groups', false);
  return null;
exception when others then
  return null;
end $$;
revoke all on function public.br_notify_groups() from public, anon, authenticated;
drop trigger if exists br_group_requests_rt on public.br_group_requests;
create trigger br_group_requests_rt after insert or update on public.br_group_requests
  for each row execute function public.br_notify_groups();
-- ranking ao vivo também quando alguém entra/sai de grupo
drop trigger if exists br_group_members_rt on public.br_group_members;
create trigger br_group_members_rt after insert or delete on public.br_group_members
  for each statement execute function public.br_notify_ranking();
