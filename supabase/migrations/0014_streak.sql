-- Foguinhos: dias SEGUIDOS em que a pessoa postou pelo menos 1 foto.
-- O "dia" do app começa às 03:00 (horário de Brasília), igual às janelas de postar.
-- A sequência só zera depois de passar um dia inteiro sem postar (ontem ainda conta).
create or replace function public.br_streak(p_user uuid)
returns int language sql stable security definer set search_path = public as $$
  with d as (
    select distinct ((created_at at time zone 'America/Sao_Paulo') - interval '3 hours')::date as day
    from br_posts where user_id = p_user
  ), g as (
    select day, day + (row_number() over (order by day desc))::int as grp from d
  ), last as (select max(day) as day from d)
  select case
    when (select day from last) is null then 0
    when (select day from last) < ((now() at time zone 'America/Sao_Paulo') - interval '3 hours')::date - 1 then 0
    else (select count(*)::int from g where grp = (select grp from g order by day desc limit 1))
  end
$$;
revoke all on function public.br_streak(uuid) from public, anon, authenticated;

create or replace function public.br_user_json(p_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select to_jsonb(s) || jsonb_build_object('streak', br_streak(s.id)) from br_stats() s where s.id = p_id
$$;

create or replace function public.br_ranking(p_limit integer default 100)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(s) || jsonb_build_object('streak', br_streak(s.id)) order by s.points desc, s.quentes desc, s.created_at asc), '[]'::jsonb)
  from (select * from br_stats() order by points desc, quentes desc, created_at asc limit least(greatest(p_limit,1),300)) s
$$;

create or replace function public.br_post_rows(p_viewer uuid)
returns table(j jsonb, post_id uuid, owner uuid, created_at timestamptz, geladas bigint)
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
           'id', po.id, 'image_url', po.image_url, 'caption', po.caption, 'created_at', po.created_at,
           'author', jsonb_build_object('id', u.id, 'username', u.username, 'college', u.college, 'avatar_url', u.avatar_url, 'streak', br_streak(u.id)),
           'quentes', coalesce(v.h,0), 'geladas', coalesce(v.g,0),
           'my_vote', (select case when mv.is_hot then 'quente' else 'gelada' end
                       from br_votes mv where mv.post_id = po.id and mv.voter_id = p_viewer)
         ), po.id, po.user_id, po.created_at, coalesce(v.h,0)
  from br_posts po
  join br_users u on u.id = po.user_id
  left join (select post_id, count(*) filter (where is_hot) h, count(*) filter (where not is_hot) g
             from br_votes group by 1) v on v.post_id = po.id
$$;
