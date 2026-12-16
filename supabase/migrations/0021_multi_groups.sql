-- Até 3 grupos por pessoa. Os pontos da pessoa contam pra todos os grupos em que ela está.

alter table public.br_group_members drop constraint if exists br_group_members_user_id_key;
create index if not exists br_group_members_user_idx on public.br_group_members (user_id, joined_at);
drop index if exists public.br_group_requests_one_pending;
create unique index if not exists br_group_requests_one_pending_per_group on public.br_group_requests (user_id, group_id) where status = 'pending';

-- ===== helpers =====
create or replace function public.br_in_group(p_user uuid, p_group uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from br_group_members where user_id = p_user and group_id = p_group)
$$;
revoke all on function public.br_in_group(uuid, uuid) from public, anon, authenticated;

create or replace function public.br_group_count(p_user uuid)
returns integer language sql stable security definer set search_path = public as $$
  select count(*)::int from br_group_members where user_id = p_user
$$;
revoke all on function public.br_group_count(uuid) from public, anon, authenticated;

-- primeiro grupo (o mais antigo); usado onde só cabe um
create or replace function public.br_group_of(p_user uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select group_id from br_group_members where user_id = p_user order by joined_at limit 1
$$;

-- Sair de um grupo. Se o dono sai e sobra gente, o membro mais antigo vira dono.
drop function if exists public.br_group_leave_internal(uuid);
create or replace function public.br_group_leave_internal(p_user uuid, p_group uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
declare heir uuid;
begin
  if p_group is null then return; end if;
  delete from br_group_members where user_id = p_user and group_id = p_group;
  if (select owner_id from br_groups where id = p_group) = p_user then
    select user_id into heir from br_group_members where group_id = p_group order by joined_at limit 1;
    if heir is not null then update br_groups set owner_id = heir where id = p_group; end if;
  end if;
end $$;
revoke all on function public.br_group_leave_internal(uuid, uuid) from public, anon, authenticated;

-- usuário: 'groups' (todos, na ordem em que entrou) + 'group' (o primeiro, pra compatibilidade)
create or replace function public.br_user_json(p_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select to_jsonb(s) || jsonb_build_object('streak', br_streak(s.id), 'max_streak', br_max_streak(s.id),
    'groups', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'photo_url', g.photo_url) order by m.joined_at)
              from br_group_members m join br_groups g on g.id = m.group_id where m.user_id = s.id), '[]'::jsonb),
    'group', (select jsonb_build_object('id', g.id, 'name', g.name, 'photo_url', g.photo_url)
              from br_group_members m join br_groups g on g.id = m.group_id where m.user_id = s.id order by m.joined_at limit 1))
  from br_stats() s where s.id = p_id
$$;

-- ===== Arena =====
-- Arena dos meus grupos: fotos postadas em qualquer um dos meus grupos
create or replace function public.br_arena_group(p_token text, p_limit integer default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v uuid := br_uid(p_token);
begin
  return (select coalesce(jsonb_agg(x.j order by x.created_at desc), '[]'::jsonb) from (
    select r.j, r.created_at from br_post_rows(v) r join br_posts p on p.id = r.post_id
    where p.group_id in (select group_id from br_group_members where user_id = v) and r.owner <> v
      and not exists (select 1 from br_votes bv where bv.post_id = r.post_id and bv.voter_id = v)
    order by r.created_at desc limit least(greatest(p_limit,1),50)
  ) x);
end $$;

create or replace function public.br_arena_count(p_token text)
returns integer language plpgsql stable security definer set search_path = public as $$
declare v uuid := br_uid(p_token);
begin
  return (select count(*) from br_posts p
          where p.user_id <> v and (p.group_id is null or p.group_id in (select group_id from br_group_members where user_id = v))
            and not exists (select 1 from br_votes bv where bv.post_id = p.id and bv.voter_id = v));
end $$;

create or replace function public.br_vote(p_token text, p_post_id uuid, p_quente boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v uuid := br_uid(p_token); v_owner uuid; v_group uuid;
begin
  select user_id, group_id into v_owner, v_group from br_posts where id = p_post_id;
  if v_owner is null or (v_group is not null and not br_in_group(v, v_group)) then raise exception 'post_not_found'; end if;
  if v_owner = v then raise exception 'own_post'; end if;
  insert into br_votes (voter_id, post_id, is_hot) values (v, p_post_id, p_quente)
  on conflict (voter_id, post_id) do nothing;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.br_create_post(p_token text, p_image_url text, p_caption text default null, p_group_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v uuid := br_uid(p_token); v_post uuid; w record;
begin
  if p_image_url is null or p_image_url = '' then raise exception 'missing_image'; end if;
  if p_group_id is not null and not br_in_group(v, p_group_id) then raise exception 'not_in_group' using errcode = 'P0001'; end if;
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

-- ===== grupos =====
create or replace function public.br_group_create(p_token text, p_name text, p_photo_url text default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v uuid := br_uid(p_token); nm text := regexp_replace(trim(coalesce(p_name,'')), '\s+', ' ', 'g'); g uuid;
begin
  if char_length(nm) < 3 or char_length(nm) > 24 then raise exception 'group_name' using errcode = 'P0001'; end if;
  if br_group_count(v) >= 3 then raise exception 'group_limit' using errcode = 'P0001'; end if;
  if exists (select 1 from br_groups where lower(name) = lower(nm)) then raise exception 'group_name_taken' using errcode = 'P0001'; end if;
  insert into br_groups (name, photo_url, owner_id) values (nm, nullif(left(p_photo_url, 500), ''), v) returning id into g;
  insert into br_group_members (group_id, user_id) values (g, v);
  if br_group_count(v) >= 3 then
    update br_group_requests set status = 'withdrawn', answered_at = now() where user_id = v and status = 'pending';
  end if;
  return br_group_json(g, v);
end $$;

create or replace function public.br_group_request(p_token text, p_group_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v uuid := br_uid(p_token);
begin
  if not exists (select 1 from br_groups where id = p_group_id) then raise exception 'group_not_found' using errcode = 'P0001'; end if;
  if br_in_group(v, p_group_id) then raise exception 'already_member' using errcode = 'P0001'; end if;
  if br_group_count(v) >= 3 then raise exception 'group_limit' using errcode = 'P0001'; end if;
  if not exists (select 1 from br_group_requests where user_id = v and group_id = p_group_id and status = 'pending') then
    insert into br_group_requests (group_id, user_id) values (p_group_id, v);
  end if;
  return br_group_json(p_group_id, v);
end $$;

drop function if exists public.br_group_cancel(text);
create or replace function public.br_group_cancel(p_token text, p_group_id uuid default null)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  update br_group_requests set status = 'withdrawn', answered_at = now()
  where user_id = br_uid(p_token) and status = 'pending' and (p_group_id is null or group_id = p_group_id);
end $$;

create or replace function public.br_group_answer(p_token text, p_request_id uuid, p_accept boolean)
returns void language plpgsql volatile security definer set search_path = public as $$
declare v uuid := br_uid(p_token); r br_group_requests;
begin
  select * into r from br_group_requests where id = p_request_id for update;
  if r.id is null or (select owner_id from br_groups where id = r.group_id) <> v then raise exception 'not_group_owner' using errcode = 'P0001'; end if;
  if r.status <> 'pending' then return; end if;
  if p_accept and not br_in_group(r.user_id, r.group_id) and br_group_count(r.user_id) >= 3 then
    raise exception 'user_group_limit' using errcode = 'P0001';
  end if;
  update br_group_requests set status = case when p_accept then 'accepted' else 'declined' end, answered_at = now() where id = r.id;
  if p_accept then
    insert into br_group_members (group_id, user_id) values (r.group_id, r.user_id) on conflict do nothing;
    if br_group_count(r.user_id) >= 3 then
      update br_group_requests set status = 'withdrawn', answered_at = now() where user_id = r.user_id and status = 'pending';
    end if;
  end if;
end $$;

drop function if exists public.br_group_leave(text);
create or replace function public.br_group_leave(p_token text, p_group_id uuid default null)
returns void language plpgsql volatile security definer set search_path = public as $$
declare v uuid := br_uid(p_token);
begin
  perform br_group_leave_internal(v, coalesce(p_group_id, br_group_of(v)));
end $$;

drop function if exists public.br_group_set_photo(text, text);
create or replace function public.br_group_set_photo(p_token text, p_photo_url text, p_group_id uuid default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v uuid := br_uid(p_token); g uuid := coalesce(p_group_id, br_group_of(v));
begin
  if g is null or (select owner_id from br_groups where id = g) <> v then raise exception 'not_group_owner' using errcode = 'P0001'; end if;
  update br_groups set photo_url = nullif(left(p_photo_url, 500), '') where id = g;
  return br_group_json(g, v);
end $$;

-- membros de um grupo (do que tem mais ponto pro que tem menos)
create or replace function public.br_group_members_json(p_group uuid, p_viewer uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('username', s.username, 'avatar_url', s.avatar_url, 'points', s.points,
           'owner', s.id = (select owner_id from br_groups where id = p_group), 'me', s.id = p_viewer) order by s.points desc, m.joined_at), '[]'::jsonb)
  from br_group_members m join br_stats() s on s.id = m.user_id where m.group_id = p_group
$$;
revoke all on function public.br_group_members_json(uuid, uuid) from public, anon, authenticated;

-- Meus grupos (cada um com os membros) + pedidos esperando
create or replace function public.br_my_group(p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v uuid := br_uid(p_token); g uuid := br_group_of(v);
begin
  return jsonb_build_object(
    'groups', coalesce((select jsonb_agg(br_group_json(m.group_id, v) || jsonb_build_object('list', br_group_members_json(m.group_id, v)) order by m.joined_at)
               from br_group_members m where m.user_id = v), '[]'::jsonb),
    'pendings', coalesce((select jsonb_agg(br_group_json(r.group_id, v) order by r.created_at)
               from br_group_requests r where r.user_id = v and r.status = 'pending'), '[]'::jsonb),
    -- compatibilidade com a versão anterior do app
    'group', case when g is null then null else br_group_json(g, v) end,
    'members', case when g is null then '[]'::jsonb else br_group_members_json(g, v) end,
    'pending', (select br_group_json(r.group_id, v) from br_group_requests r where r.user_id = v and r.status = 'pending' order by r.created_at desc limit 1));
end $$;

-- Ranking dentro de um dos meus grupos
drop function if exists public.br_ranking_group(text);
create or replace function public.br_ranking_group(p_token text, p_group_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v uuid := br_uid(p_token); g uuid := coalesce(p_group_id, br_group_of(v));
begin
  if g is null or not br_in_group(v, g) then return '[]'::jsonb; end if;
  return (select coalesce(jsonb_agg(to_jsonb(s) || jsonb_build_object('streak', br_streak(s.id), 'max_streak', br_max_streak(s.id))
            order by s.points desc, s.quentes desc, s.created_at asc), '[]'::jsonb)
          from br_stats() s join br_group_members m on m.user_id = s.id where m.group_id = g);
end $$;

grant execute on function public.br_group_cancel(text, uuid), public.br_group_leave(text, uuid), public.br_group_set_photo(text, text, uuid),
  public.br_ranking_group(text, uuid) to anon, authenticated;
