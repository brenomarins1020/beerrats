-- Feed geral: só fotos públicas dos últimos 15 dias que eu ainda não votei
create or replace function public.br_arena_all(p_token text, p_exclude uuid[] default '{}', p_limit integer default 15)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v uuid := br_uid(p_token);
begin
  return (select coalesce(jsonb_agg(x.j), '[]'::jsonb) from (
    select r.j from br_post_rows(v) r join br_posts p on p.id = r.post_id
    where p.is_public and r.owner is distinct from v
      and r.created_at > now() - interval '15 days'
      and not exists (select 1 from br_votes bv where bv.post_id = r.post_id and bv.voter_id = v)
      and not (r.post_id = any(coalesce(p_exclude, '{}')))
    order by random() limit least(greatest(p_limit,1),30)
  ) x);
end $$;

create or replace function public.br_new_counts(p_token text)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v uuid := br_uid(p_token);
begin
  if v is null then return jsonb_build_object('geral', 0, 'grupos', 0); end if;
  return jsonb_build_object(
    'geral', (select count(*) from br_posts p where p.is_public and p.user_id <> v
              and p.created_at > now() - interval '15 days'
              and not exists (select 1 from br_votes bv where bv.post_id = p.id and bv.voter_id = v)),
    'grupos', (select count(*) from br_posts p where p.user_id <> v
              and exists (select 1 from br_post_groups pg join br_group_members gm on gm.group_id = pg.group_id where pg.post_id = p.id and gm.user_id = v)
              and not exists (select 1 from br_votes bv where bv.post_id = p.id and bv.voter_id = v)));
end $$;
