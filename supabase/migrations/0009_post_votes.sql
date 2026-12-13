-- Quem votou na minha foto (só o dono da foto pode ver)
create or replace function public.br_post_votes(p_token text, p_post_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v uuid := br_uid(p_token);
begin
  if not exists (select 1 from br_posts where id = p_post_id and user_id = v) then
    raise exception 'not_owner' using errcode = 'P0001';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('username', u.username, 'avatar_url', u.avatar_url,
                                        'ponto', vo.is_hot, 'created_at', vo.created_at) order by vo.created_at desc)
    from br_votes vo join br_users u on u.id = vo.voter_id
    where vo.post_id = p_post_id
  ), '[]'::jsonb);
end $$;
grant execute on function public.br_post_votes(text, uuid) to anon, authenticated;
