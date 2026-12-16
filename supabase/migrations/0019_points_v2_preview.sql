-- Pontos novos (só na preview ?preview=pontos): cada foto vale 10 pontos;
-- os joinhas dão um bônus que nunca chega a 10, então quem tem menos foto nunca passa quem tem mais.
create or replace function public.br_points_v2(p_posts bigint, p_quentes bigint)
returns numeric language sql immutable as $$
  select round(10 * p_posts + 9.9 * p_quentes::numeric / (p_quentes + 60), 1)
$$;

create or replace function public.br_ranking_v2(p_limit integer default 100)
returns jsonb language sql stable security definer set search_path = public as $$
  with s as (
    select st.id, st.username, st.college, st.avatar_url, st.cover, st.created_at, st.posts, st.quentes, st.geladas,
           br_points_v2(st.posts, st.quentes) points
    from br_stats() st
  ), r as (select s.*, rank() over (order by s.points desc) rank from s)
  select coalesce(jsonb_agg(to_jsonb(r) || jsonb_build_object('streak', br_streak(r.id), 'max_streak', br_max_streak(r.id)) order by r.points desc, r.quentes desc, r.created_at asc), '[]'::jsonb)
  from (select * from r order by points desc, quentes desc, created_at asc limit least(greatest(p_limit,1),300)) r
$$;
grant execute on function public.br_ranking_v2(integer) to anon, authenticated;
