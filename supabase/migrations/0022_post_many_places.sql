-- Uma foto pode ir pra vários lugares ao mesmo tempo: Geral e/ou um ou mais dos meus grupos.
-- Continua sendo UMA foto (conta 10 pts uma vez só).

alter table public.br_posts add column if not exists is_public boolean not null default true;
create table if not exists public.br_post_groups (
  post_id  uuid not null references public.br_posts(id) on delete cascade,
  group_id uuid not null references public.br_groups(id) on delete cascade,
  primary key (post_id, group_id)
);
create index if not exists br_post_groups_group_idx on public.br_post_groups (group_id);
alter table public.br_post_groups enable row level security;
revoke all on public.br_post_groups from anon, authenticated;

-- fotos que já existem: as de grupo eram só do grupo
update public.br_posts set is_public = false where group_id is not null and is_public;
insert into public.br_post_groups (post_id, group_id) select id, group_id from public.br_posts where group_id is not null on conflict do nothing;

-- quem pode ver a foto
create or replace function public.br_can_see(p_viewer uuid, p_post uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from br_posts p where p.id = p_post and (p.is_public or p.user_id = p_viewer
    or exists (select 1 from br_post_groups pg join br_group_members gm on gm.group_id = pg.group_id
               where pg.post_id = p.id and gm.user_id = p_viewer)))
$$;
revoke all on function public.br_can_see(uuid, uuid) from public, anon, authenticated;

create or replace function public.br_post_rows(p_viewer uuid)
returns table (j jsonb, post_id uuid, owner uuid, created_at timestamptz, geladas bigint)
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
           'id', po.id, 'image_url', po.image_url, 'caption', po.caption, 'created_at', po.created_at,
           'author', jsonb_build_object('id', u.id, 'username', u.username, 'college', u.college, 'avatar_url', u.avatar_url, 'streak', br_streak(u.id)),
           'quentes', coalesce(v.h,0), 'geladas', coalesce(v.g,0),
           'my_vote', (select case when mv.is_hot then 'quente' else 'gelada' end
                       from br_votes mv where mv.post_id = po.id and mv.voter_id = p_viewer),
           'public', po.is_public,
           'group_id', vg.id,
           'group', vg.name,
           'groups', coalesce((select jsonb_agg(gr.name order by gr.name) from br_post_groups pg join br_groups gr on gr.id = pg.group_id
                      where pg.post_id = po.id and (po.user_id = p_viewer
                        or exists (select 1 from br_group_members gm where gm.group_id = pg.group_id and gm.user_id = p_viewer))), '[]'::jsonb)
         ), po.id, po.user_id, po.created_at, coalesce(v.h,0)
  from br_posts po
  join br_users u on u.id = po.user_id
  left join (select post_id, count(*) filter (where is_hot) h, count(*) filter (where not is_hot) g
             from br_votes group by 1) v on v.post_id = po.id
  -- grupo da foto que quem está vendo conhece (o primeiro em que ele está, ou do dono)
  left join lateral (select gr.id, gr.name from br_post_groups pg join br_groups gr on gr.id = pg.group_id
             where pg.post_id = po.id and (po.user_id = p_viewer
               or exists (select 1 from br_group_members gm where gm.group_id = pg.group_id and gm.user_id = p_viewer))
             order by gr.name limit 1) vg on true
  where po.is_public or po.user_id = p_viewer
     or exists (select 1 from br_post_groups pg join br_group_members gm on gm.group_id = pg.group_id
                where pg.post_id = po.id and gm.user_id = p_viewer)
$$;

-- Arena geral: fotos postadas no Geral
create or replace function public.br_arena(p_token text, p_limit integer default 15)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v uuid := br_uid(p_token);
begin
  return (select coalesce(jsonb_agg(x.j), '[]'::jsonb) from (
    select r.j from br_post_rows(v) r join br_posts p on p.id = r.post_id
    where p.is_public and r.owner <> v
      and not exists (select 1 from br_votes bv where bv.post_id = r.post_id and bv.voter_id = v)
    order by random() limit least(greatest(p_limit,1),30)
  ) x);
end $$;

-- Arena dos meus grupos: fotos postadas em qualquer um dos meus grupos
create or replace function public.br_arena_group(p_token text, p_limit integer default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v uuid := br_uid(p_token);
begin
  return (select coalesce(jsonb_agg(x.j order by x.created_at desc), '[]'::jsonb) from (
    select r.j, r.created_at from br_post_rows(v) r
    where r.owner <> v
      and exists (select 1 from br_post_groups pg join br_group_members gm on gm.group_id = pg.group_id
                  where pg.post_id = r.post_id and gm.user_id = v)
      and not exists (select 1 from br_votes bv where bv.post_id = r.post_id and bv.voter_id = v)
    order by r.created_at desc limit least(greatest(p_limit,1),50)
  ) x);
end $$;

create or replace function public.br_arena_count(p_token text)
returns integer language plpgsql stable security definer set search_path = public as $$
declare v uuid := br_uid(p_token);
begin
  return (select count(*) from br_posts p
          where p.user_id <> v and br_can_see(v, p.id)
            and not exists (select 1 from br_votes bv where bv.post_id = p.id and bv.voter_id = v));
end $$;

create or replace function public.br_vote(p_token text, p_post_id uuid, p_quente boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v uuid := br_uid(p_token); v_owner uuid;
begin
  select user_id into v_owner from br_posts where id = p_post_id;
  if v_owner is null or not br_can_see(v, p_post_id) then raise exception 'post_not_found'; end if;
  if v_owner = v then raise exception 'own_post'; end if;
  insert into br_votes (voter_id, post_id, is_hot) values (v, p_post_id, p_quente)
  on conflict (voter_id, post_id) do nothing;
  return jsonb_build_object('ok', true);
end $$;

-- postar: no Geral (p_public) e/ou nos grupos escolhidos (p_group_ids). p_group_id = versão antiga do app (só pro grupo).
drop function if exists public.br_create_post(text, text, text, uuid);
create or replace function public.br_create_post(p_token text, p_image_url text, p_caption text default null, p_group_id uuid default null,
  p_group_ids uuid[] default null, p_public boolean default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v uuid := br_uid(p_token); v_post uuid; w record; gids uuid[]; pub boolean; gid uuid;
begin
  if p_image_url is null or p_image_url = '' then raise exception 'missing_image'; end if;
  gids := coalesce(p_group_ids, case when p_group_id is null then '{}'::uuid[] else array[p_group_id] end);
  select coalesce(array_agg(distinct x), '{}') into gids from unnest(gids) x where x is not null;
  pub := coalesce(p_public, cardinality(gids) = 0);
  if not pub and cardinality(gids) = 0 then pub := true; end if;
  foreach gid in array gids loop
    if not br_in_group(v, gid) then raise exception 'not_in_group' using errcode = 'P0001'; end if;
  end loop;
  select * into w from br_window();
  perform pg_advisory_xact_lock(hashtext('br_post_' || v::text));
  if exists (select 1 from br_posts where user_id = v and created_at >= w.starts and created_at < w.ends) then
    raise exception 'window_used' using errcode = 'P0001';
  end if;
  insert into br_posts (user_id, image_url, caption, group_id, is_public)
  values (v, p_image_url, nullif(left(trim(coalesce(p_caption,'')), 280), ''), case when cardinality(gids) > 0 then gids[1] end, pub)
  returning id into v_post;
  insert into br_post_groups (post_id, group_id) select v_post, unnest(gids);
  return (select j from br_post_rows(v) where post_id = v_post);
end $$;
grant execute on function public.br_create_post(text, text, text, uuid, uuid[], boolean) to anon, authenticated;
