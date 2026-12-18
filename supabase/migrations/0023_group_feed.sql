-- Fotos postadas nos meus grupos (qualquer um dos meus grupos), mais novas primeiro.
-- Inclui as minhas e as que eu já avaliei (é só pra ver, não é a Arena).
create or replace function public.br_group_feed(p_token text, p_limit integer default 30)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v uuid := br_uid(p_token);
begin
  if v is null then raise exception 'not_logged_in'; end if;
  return (select coalesce(jsonb_agg(x.j order by x.created_at desc), '[]'::jsonb) from (
    select r.j, r.created_at from br_post_rows(v) r
    where exists (select 1 from br_post_groups pg join br_group_members gm on gm.group_id = pg.group_id
                  where pg.post_id = r.post_id and gm.user_id = v)
    order by r.created_at desc limit least(greatest(p_limit, 1), 50)
  ) x);
end $$;
revoke all on function public.br_group_feed(text, integer) from public;
grant execute on function public.br_group_feed(text, integer) to anon, authenticated;
