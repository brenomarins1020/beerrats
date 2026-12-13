-- Pontos: foto postada = +1, "no ponto" recebido = +2, "xoxa" recebida = -1.
-- Apagar a foto apaga os votos dela (on delete cascade), então os pontos dela somem juntos.
create or replace function public.br_stats()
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
                    coalesce(p.c,0) + 2*coalesce(v.h,0) - coalesce(v.g,0) points
             from br_users u left join p on p.user_id = u.id left join v on v.user_id = u.id)
  select s.*, rank() over (order by s.points desc) from s
$$;
revoke all on function public.br_stats() from public, anon, authenticated;
