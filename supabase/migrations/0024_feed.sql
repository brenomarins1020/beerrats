-- Feed (Arena em formato de feed): fotos do Geral, mais novas primeiro, paginadas por data
create or replace function public.br_feed_geral(p_token text, p_before timestamptz default null, p_limit integer default 12)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v uuid := br_uid(p_token);
begin
  if v is null then raise exception 'not_logged_in'; end if;
  return (select coalesce(jsonb_agg(x.j order by x.created_at desc), '[]'::jsonb) from (
    select r.j, r.created_at from br_post_rows(v) r join br_posts p on p.id = r.post_id
    where p.is_public and (p_before is null or r.created_at < p_before)
    order by r.created_at desc limit least(greatest(p_limit, 1), 30)
  ) x);
end $$;
revoke all on function public.br_feed_geral(text, timestamptz, integer) from public;
grant execute on function public.br_feed_geral(text, timestamptz, integer) to anon, authenticated;
