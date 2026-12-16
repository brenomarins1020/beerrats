-- Notificações: comentários que os outros deixaram nas minhas fotos (últimos 14 dias)
create or replace function public.br_comments_on_me(p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v uuid := br_uid(p_token);
begin
  return coalesce((
    select jsonb_agg(j order by t desc) from (
      select jsonb_build_object('id', c.id, 'body', c.body, 'created_at', c.created_at,
        'post_id', p.id, 'image_url', p.image_url,
        'author', jsonb_build_object('id', u.id, 'username', u.username, 'avatar_url', u.avatar_url)) j, c.created_at t
      from br_post_comments c
      join br_posts p on p.id = c.post_id
      join br_users u on u.id = c.user_id
      where p.user_id = v and c.user_id <> v and c.created_at > now() - interval '14 days'
      order by c.created_at desc
      limit 40
    ) s
  ), '[]'::jsonb);
end $$;
grant execute on function public.br_comments_on_me(text) to anon, authenticated;
