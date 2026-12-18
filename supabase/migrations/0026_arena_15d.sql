-- Feed geral: todas as fotos públicas dos últimos 15 dias (não votadas primeiro, depois as já votadas)
create or replace function public.br_arena_all(p_token text, p_exclude uuid[] default '{}', p_limit integer default 15)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v uuid := br_uid(p_token);
begin
  return (select coalesce(jsonb_agg(x.j order by x.voted, x.k), '[]'::jsonb) from (
    select r.j,
           exists (select 1 from br_votes bv where bv.post_id = r.post_id and bv.voter_id = v) as voted,
           case when exists (select 1 from br_votes bv where bv.post_id = r.post_id and bv.voter_id = v)
                then extract(epoch from now() - r.created_at) else random() end as k
    from br_post_rows(v) r join br_posts p on p.id = r.post_id
    where p.is_public and r.owner is distinct from v
      and r.created_at > now() - interval '15 days'
      and not (r.post_id = any(coalesce(p_exclude, '{}')))
    order by 2, 3 limit least(greatest(p_limit,1),30)
  ) x);
end $$;
grant execute on function public.br_arena_all(text, uuid[], integer) to anon, authenticated;
