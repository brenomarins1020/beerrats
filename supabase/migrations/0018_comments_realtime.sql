-- Ao vivo: avisa quem está com a foto aberta quando entra/sai um comentário ou uma curtida.
-- O aviso só leva o id da foto e do dono; o app busca os comentários de novo.
create or replace function public.br_notify_comments()
returns trigger language plpgsql security definer set search_path = public as $$
declare pid uuid; owner uuid;
begin
  if tg_table_name = 'br_post_comments' then
    pid := coalesce(new.post_id, old.post_id);
  else
    select c.post_id into pid from br_post_comments c where c.id = coalesce(new.comment_id, old.comment_id);
  end if;
  if pid is null then return null; end if;
  select p.user_id into owner from br_posts p where p.id = pid;
  perform realtime.send(jsonb_build_object('post_id', pid, 'owner', owner), 'changed', 'beerrats-comments', false);
  return null;
exception when others then
  return null; -- nunca deixa o aviso quebrar um comentário ou curtida
end $$;
revoke all on function public.br_notify_comments() from public, anon, authenticated;

drop trigger if exists br_post_comments_rt on public.br_post_comments;
create trigger br_post_comments_rt after insert or delete on public.br_post_comments
  for each row execute function public.br_notify_comments();
drop trigger if exists br_comment_likes_rt on public.br_comment_likes;
create trigger br_comment_likes_rt after insert or delete on public.br_comment_likes
  for each row execute function public.br_notify_comments();
