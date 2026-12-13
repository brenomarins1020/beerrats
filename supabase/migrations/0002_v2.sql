-- Beer Rats v2
-- • Usuário só minúsculo (a-z 0-9 _ .)
-- • Cadastro só com usuário + senha; faculdade e fundo escolhidos depois (onboarding)
-- • Fundo (cover) do perfil
-- • Voto invertido: QUENTE = forte (+2 pontos), GELADA = fraco (0)
-- • "chopps" vira "points"

update public.br_users set username = lower(username);
alter table public.br_users drop constraint if exists br_users_username_check;
alter table public.br_users add constraint br_users_username_check check (username ~ '^[a-z0-9_.]{3,20}$');
alter table public.br_users drop constraint if exists br_users_college_check;
alter table public.br_users alter column college set default '';
alter table public.br_users add constraint br_users_college_check check (char_length(college) <= 60);
alter table public.br_users add column if not exists cover text not null default 'amber' check (char_length(cover) <= 20);

update public.br_votes set is_gelada = not is_gelada;
alter table public.br_votes rename column is_gelada to is_hot;

drop function if exists public.br_college_ranking();
drop function if exists public.br_sign_up(text,text,text,text);
drop function if exists public.br_vote(text,uuid,boolean);
drop function if exists public.br_update_profile(text,text,text);
drop function if exists public.br_stats();

create function public.br_stats()
returns table (id uuid, username text, college text, avatar_url text, cover text, created_at timestamptz,
               posts bigint, quentes bigint, geladas bigint, points bigint, rank bigint)
language sql stable security definer set search_path = public as $$
  with p as (select user_id, count(*) c from br_posts group by 1),
       v as (select po.user_id,
                    count(*) filter (where vo.is_hot)     h,
                    count(*) filter (where not vo.is_hot) g
             from br_votes vo join br_posts po on po.id = vo.post_id group by 1),
       s as (select u.id, u.username, u.college, u.avatar_url, u.cover, u.created_at,
                    coalesce(p.c,0) posts, coalesce(v.h,0) quentes, coalesce(v.g,0) geladas,
                    coalesce(p.c,0) + 2*coalesce(v.h,0) points
             from br_users u left join p on p.user_id = u.id left join v on v.user_id = u.id)
  select s.*, rank() over (order by s.points desc) from s
$$;
revoke all on function public.br_stats() from public, anon, authenticated;

create or replace function public.br_post_rows(p_viewer uuid)
returns table (j jsonb, post_id uuid, owner uuid, created_at timestamptz, geladas bigint)
language sql stable security definer set search_path = public as $$
  -- a coluna "geladas" do retorno é a chave de ordenação dos Reels (= quentes recebidos)
  select jsonb_build_object(
           'id', po.id, 'image_url', po.image_url, 'caption', po.caption, 'created_at', po.created_at,
           'author', jsonb_build_object('id', u.id, 'username', u.username, 'college', u.college, 'avatar_url', u.avatar_url),
           'quentes', coalesce(v.h,0), 'geladas', coalesce(v.g,0),
           'my_vote', (select case when mv.is_hot then 'quente' else 'gelada' end
                       from br_votes mv where mv.post_id = po.id and mv.voter_id = p_viewer)
         ), po.id, po.user_id, po.created_at, coalesce(v.h,0)
  from br_posts po
  join br_users u on u.id = po.user_id
  left join (select post_id, count(*) filter (where is_hot) h, count(*) filter (where not is_hot) g
             from br_votes group by 1) v on v.post_id = po.id
$$;
revoke all on function public.br_post_rows(uuid) from public, anon, authenticated;

create or replace function public.br_sign_up(p_username text, p_password text)
returns jsonb language plpgsql volatile security definer set search_path = public, extensions as $$
declare v_id uuid; v_token text;
begin
  p_username := lower(trim(p_username));
  if p_username !~ '^[a-z0-9_.]{3,20}$' then raise exception 'invalid_username'; end if;
  if char_length(coalesce(p_password,'')) < 4 then raise exception 'weak_password'; end if;
  if exists (select 1 from br_users where username = p_username) then raise exception 'username_taken'; end if;
  insert into br_users (username, password_hash) values (p_username, crypt(p_password, gen_salt('bf', 8)))
  returning id into v_id;
  insert into br_sessions (user_id) values (v_id) returning token into v_token;
  return jsonb_build_object('token', v_token, 'user', br_user_json(v_id));
end $$;

create or replace function public.br_sign_in(p_username text, p_password text)
returns jsonb language plpgsql volatile security definer set search_path = public, extensions as $$
declare v_id uuid; v_hash text; v_token text;
begin
  select id, password_hash into v_id, v_hash from br_users where username = lower(trim(p_username));
  if v_id is null or v_hash <> crypt(p_password, v_hash) then raise exception 'invalid_credentials'; end if;
  insert into br_sessions (user_id) values (v_id) returning token into v_token;
  return jsonb_build_object('token', v_token, 'user', br_user_json(v_id));
end $$;

create function public.br_update_profile(p_token text, p_avatar_url text default null, p_college text default null, p_cover text default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v uuid := br_uid(p_token);
begin
  update br_users set
    avatar_url = coalesce(nullif(p_avatar_url,''), avatar_url),
    college    = coalesce(nullif(left(trim(p_college),60),''), college),
    cover      = coalesce(nullif(left(p_cover,20),''), cover)
  where id = v;
  return br_user_json(v);
end $$;

create function public.br_vote(p_token text, p_post_id uuid, p_quente boolean)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v uuid := br_uid(p_token); v_owner uuid;
begin
  select user_id into v_owner from br_posts where id = p_post_id;
  if v_owner is null then raise exception 'post_not_found'; end if;
  if v_owner = v then raise exception 'own_post'; end if;
  insert into br_votes (voter_id, post_id, is_hot) values (v, p_post_id, p_quente)
  on conflict (voter_id, post_id) do nothing;
  return jsonb_build_object('ok', true);
end $$;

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

create or replace function public.br_ranking(p_limit int default 100)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(s) order by s.points desc, s.quentes desc, s.created_at asc), '[]'::jsonb)
  from (select * from br_stats() order by points desc, quentes desc, created_at asc limit least(greatest(p_limit,1),300)) s
$$;

create or replace function public.br_profile(p_token text, p_username text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v uuid; v_id uuid;
begin
  if p_token is not null then select user_id into v from br_sessions where token = p_token; end if;
  select id into v_id from br_users where username = lower(trim(p_username));
  if v_id is null then raise exception 'user_not_found'; end if;
  return jsonb_build_object(
    'user', br_user_json(v_id),
    'posts', (select coalesce(jsonb_agg(j order by created_at desc), '[]'::jsonb) from br_post_rows(v) where owner = v_id)
  );
end $$;

revoke all on function public.br_sign_up(text,text), public.br_update_profile(text,text,text,text), public.br_vote(text,uuid,boolean) from public;
grant execute on function public.br_sign_up(text,text), public.br_update_profile(text,text,text,text), public.br_vote(text,uuid,boolean) to anon, authenticated;
