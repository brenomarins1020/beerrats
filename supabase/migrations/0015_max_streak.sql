-- Maior sequência de dias seguidos postando (pra foto de compartilhar o ranking)
create or replace function public.br_max_streak(p_user uuid)
returns int language sql stable security definer set search_path = public as $$
  with d as (
    select distinct ((created_at at time zone 'America/Sao_Paulo') - interval '3 hours')::date as day
    from br_posts where user_id = p_user
  ), g as (
    select day - (row_number() over (order by day))::int as grp from d
  )
  select coalesce(max(n), 0)::int from (select count(*) n from g group by grp) x
$$;
revoke all on function public.br_max_streak(uuid) from public, anon, authenticated;

create or replace function public.br_user_json(p_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select to_jsonb(s) || jsonb_build_object('streak', br_streak(s.id), 'max_streak', br_max_streak(s.id)) from br_stats() s where s.id = p_id
$$;

create or replace function public.br_ranking(p_limit integer default 100)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(s) || jsonb_build_object('streak', br_streak(s.id), 'max_streak', br_max_streak(s.id)) order by s.points desc, s.quentes desc, s.created_at asc), '[]'::jsonb)
  from (select * from br_stats() order by points desc, quentes desc, created_at asc limit least(greatest(p_limit,1),300)) s
$$;
