-- Beer Rats — schema completo
-- Auth própria (usuário + senha, sem e-mail). Todas as tabelas ficam trancadas (RLS sem policies)
-- e o app só conversa com o banco através das funções RPC abaixo (security definer).

create extension if not exists pgcrypto with schema extensions;

-- ───────────── Tabelas ─────────────
create table if not exists public.br_users (
  id            uuid primary key default gen_random_uuid(),
  username      text not null check (username ~ '^[A-Za-z0-9_.]{3,20}$'),
  college       text not null check (char_length(college) between 2 and 60),
  password_hash text not null,
  avatar_url    text,
  created_at    timestamptz not null default now()
);
create unique index if not exists br_users_username_key on public.br_users (lower(username));

create table if not exists public.br_sessions (
  token      text primary key default encode(extensions.gen_random_bytes(32), 'hex'),
  user_id    uuid not null references public.br_users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists br_sessions_user_idx on public.br_sessions (user_id);

create table if not exists public.br_posts (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.br_users(id) on delete cascade,
  image_url  text not null,
  caption    text check (char_length(caption) <= 280),
  created_at timestamptz not null default now()
);
create index if not exists br_posts_created_idx on public.br_posts (created_at desc);
create index if not exists br_posts_user_idx on public.br_posts (user_id);

-- Votos da Arena: is_gelada = true (forte, +2 chopps pro dono) | false (quente, 0)
create table if not exists public.br_votes (
  voter_id   uuid not null references public.br_users(id) on delete cascade,
  post_id    uuid not null references public.br_posts(id) on delete cascade,
  is_gelada  boolean not null,
  created_at timestamptz not null default now(),
  primary key (voter_id, post_id)
);
create index if not exists br_votes_post_idx on public.br_votes (post_id);

alter table public.br_users    enable row level security;
alter table public.br_sessions enable row level security;
alter table public.br_posts    enable row level security;
alter table public.br_votes    enable row level security;
revoke all on public.br_users, public.br_sessions, public.br_posts, public.br_votes from anon, authenticated;

-- ───────────── Helpers internos ─────────────
create or replace function public.br_uid(p_token text)
returns uuid language plpgsql stable security definer set search_path = public as $$
declare v uuid;
begin
  select user_id into v from br_sessions where token = p_token;
  if v is null then raise exception 'invalid_session' using errcode = 'P0001'; end if;
  return v;
end $$;

-- Estatísticas de todos os usuários: chopps = fotos*1 + geladas*2
create or replace function public.br_stats()
returns table (id uuid, username text, college text, avatar_url text, created_at timestamptz,
               posts bigint, geladas bigint, quentes bigint, chopps bigint, rank bigint)
language sql stable security definer set search_path = public as $$
  with p as (select user_id, count(*) c from br_posts group by 1),
       v as (select po.user_id,
                    count(*) filter (where vo.is_gelada)     g,
                    count(*) filter (where not vo.is_gelada) q
             from br_votes vo join br_posts po on po.id = vo.post_id group by 1),
       s as (select u.id, u.username, u.college, u.avatar_url, u.created_at,
                    coalesce(p.c,0) posts, coalesce(v.g,0) geladas, coalesce(v.q,0) quentes,
                    coalesce(p.c,0) + 2*coalesce(v.g,0) chopps
             from br_users u left join p on p.user_id = u.id left join v on v.user_id = u.id)
  select s.*, rank() over (order by s.chopps desc) from s
$$;

create or replace function public.br_post_rows(p_viewer uuid)
returns table (j jsonb, post_id uuid, owner uuid, created_at timestamptz, geladas bigint)
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
           'id', po.id, 'image_url', po.image_url, 'caption', po.caption, 'created_at', po.created_at,
           'author', jsonb_build_object('id', u.id, 'username', u.username, 'college', u.college, 'avatar_url', u.avatar_url),
           'geladas', coalesce(v.g,0), 'quentes', coalesce(v.q,0),
           'my_vote', (select case when mv.is_gelada then 'gelada' else 'quente' end
                       from br_votes mv where mv.post_id = po.id and mv.voter_id = p_viewer)
         ), po.id, po.user_id, po.created_at, coalesce(v.g,0)
  from br_posts po
  join br_users u on u.id = po.user_id
  left join (select post_id, count(*) filter (where is_gelada) g, count(*) filter (where not is_gelada) q
             from br_votes group by 1) v on v.post_id = po.id
$$;

revoke all on function public.br_uid(text), public.br_stats(), public.br_post_rows(uuid) from public, anon, authenticated;

create or replace function public.br_user_json(p_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select to_jsonb(s) from br_stats() s where s.id = p_id
$$;
revoke all on function public.br_user_json(uuid) from public, anon, authenticated;

-- ───────────── API pública ─────────────
create or replace function public.br_sign_up(p_username text, p_college text, p_password text, p_avatar_url text default null)
returns jsonb language plpgsql volatile security definer set search_path = public, extensions as $$
declare v_id uuid; v_token text;
begin
  p_username := trim(p_username); p_college := trim(p_college);
  if p_username !~ '^[A-Za-z0-9_.]{3,20}$' then raise exception 'invalid_username'; end if;
  if char_length(coalesce(p_college,'')) < 2 then raise exception 'invalid_college'; end if;
  if char_length(coalesce(p_password,'')) < 4 then raise exception 'weak_password'; end if;
  if exists (select 1 from br_users where lower(username) = lower(p_username)) then raise exception 'username_taken'; end if;
  insert into br_users (username, college, password_hash, avatar_url)
  values (p_username, p_college, crypt(p_password, gen_salt('bf', 8)), nullif(p_avatar_url,''))
  returning id into v_id;
  insert into br_sessions (user_id) values (v_id) returning token into v_token;
  return jsonb_build_object('token', v_token, 'user', br_user_json(v_id));
end $$;

create or replace function public.br_sign_in(p_username text, p_password text)
returns jsonb language plpgsql volatile security definer set search_path = public, extensions as $$
declare v_id uuid; v_hash text; v_token text;
begin
  select id, password_hash into v_id, v_hash from br_users where lower(username) = lower(trim(p_username));
  if v_id is null or v_hash <> crypt(p_password, v_hash) then raise exception 'invalid_credentials'; end if;
  insert into br_sessions (user_id) values (v_id) returning token into v_token;
  return jsonb_build_object('token', v_token, 'user', br_user_json(v_id));
end $$;

create or replace function public.br_sign_out(p_token text)
returns void language sql volatile security definer set search_path = public as $$
  delete from br_sessions where token = p_token
$$;

create or replace function public.br_me(p_token text)
returns jsonb language sql stable security definer set search_path = public as $$
  select br_user_json(br_uid(p_token))
$$;

create or replace function public.br_update_profile(p_token text, p_avatar_url text default null, p_college text default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v uuid := br_uid(p_token);
begin
  update br_users set
    avatar_url = coalesce(nullif(p_avatar_url,''), avatar_url),
    college    = coalesce(nullif(trim(p_college),''), college)
  where id = v;
  return br_user_json(v);
end $$;

create or replace function public.br_create_post(p_token text, p_image_url text, p_caption text default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v uuid := br_uid(p_token); v_post uuid;
begin
  if p_image_url is null or p_image_url = '' then raise exception 'missing_image'; end if;
  insert into br_posts (user_id, image_url, caption)
  values (v, p_image_url, nullif(left(trim(coalesce(p_caption,'')), 280), ''))
  returning id into v_post;
  return (select j from br_post_rows(v) where post_id = v_post);
end $$;

create or replace function public.br_delete_post(p_token text, p_post_id uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  delete from br_posts where id = p_post_id and user_id = br_uid(p_token);
end $$;

-- Feed (recent) e Reels (hot)
create or replace function public.br_feed(p_token text default null, p_mode text default 'recent', p_limit int default 20, p_offset int default 0)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v uuid; r jsonb;
begin
  if p_token is not null then select user_id into v from br_sessions where token = p_token; end if;
  select coalesce(jsonb_agg(x.j order by x.ord1 desc, x.created_at desc), '[]'::jsonb) into r from (
    select j, created_at,
           case when p_mode = 'hot' then geladas else 0 end as ord1
    from br_post_rows(v)
    order by case when p_mode = 'hot' then geladas else 0 end desc, created_at desc
    limit least(greatest(p_limit,1),50) offset greatest(p_offset,0)
  ) x;
  return r;
end $$;

-- Arena: fotos dos outros que eu ainda não votei
create or replace function public.br_arena(p_token text, p_limit int default 15)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v uuid := br_uid(p_token);
begin
  return (select coalesce(jsonb_agg(x.j), '[]'::jsonb) from (
    select r.j from br_post_rows(v) r
    where r.owner <> v and not exists (select 1 from br_votes bv where bv.post_id = r.post_id and bv.voter_id = v)
    order by random() limit least(greatest(p_limit,1),30)
  ) x);
end $$;

create or replace function public.br_vote(p_token text, p_post_id uuid, p_gelada boolean)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v uuid := br_uid(p_token); v_owner uuid;
begin
  select user_id into v_owner from br_posts where id = p_post_id;
  if v_owner is null then raise exception 'post_not_found'; end if;
  if v_owner = v then raise exception 'own_post'; end if;
  insert into br_votes (voter_id, post_id, is_gelada) values (v, p_post_id, p_gelada)
  on conflict (voter_id, post_id) do nothing;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.br_ranking(p_limit int default 100)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(s) order by s.chopps desc, s.geladas desc, s.created_at asc), '[]'::jsonb)
  from (select * from br_stats() order by chopps desc, geladas desc, created_at asc limit least(greatest(p_limit,1),300)) s
$$;

create or replace function public.br_college_ranking()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(c order by c.chopps desc), '[]'::jsonb) from (
    select college, sum(chopps)::bigint chopps, count(*)::bigint members, sum(posts)::bigint posts
    from br_stats() group by college
  ) c
$$;

create or replace function public.br_profile(p_token text, p_username text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v uuid; v_id uuid;
begin
  if p_token is not null then select user_id into v from br_sessions where token = p_token; end if;
  select id into v_id from br_users where lower(username) = lower(p_username);
  if v_id is null then raise exception 'user_not_found'; end if;
  return jsonb_build_object(
    'user', br_user_json(v_id),
    'posts', (select coalesce(jsonb_agg(j order by created_at desc), '[]'::jsonb) from br_post_rows(v) where owner = v_id)
  );
end $$;

grant execute on function
  public.br_sign_up(text,text,text,text), public.br_sign_in(text,text), public.br_sign_out(text),
  public.br_me(text), public.br_update_profile(text,text,text), public.br_create_post(text,text,text),
  public.br_delete_post(text,uuid), public.br_feed(text,text,int,int), public.br_arena(text,int),
  public.br_vote(text,uuid,boolean), public.br_ranking(int), public.br_college_ranking(), public.br_profile(text,text)
to anon, authenticated;

-- ───────────── Storage ─────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('beerrats', 'beerrats', true, 8388608, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "beerrats upload" on storage.objects;
create policy "beerrats upload" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'beerrats' and (storage.foldername(name))[1] in ('posts','avatars'));
