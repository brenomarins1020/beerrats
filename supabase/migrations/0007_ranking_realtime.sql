-- Avisa quem está com o Ranking aberto sempre que algo que mexe nos pontos muda.
-- O aviso não carrega dados: o app só busca o ranking de novo.
create or replace function public.br_notify_ranking()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform realtime.send('{}'::jsonb, 'changed', 'beerrats-ranking', false);
  return null;
exception when others then
  return null; -- nunca deixa o aviso quebrar um voto ou um post
end $$;
revoke all on function public.br_notify_ranking() from public, anon, authenticated;

drop trigger if exists br_votes_rt on public.br_votes;
create trigger br_votes_rt after insert or update or delete on public.br_votes
  for each statement execute function public.br_notify_ranking();
drop trigger if exists br_posts_rt on public.br_posts;
create trigger br_posts_rt after insert or delete on public.br_posts
  for each statement execute function public.br_notify_ranking();
drop trigger if exists br_users_rt on public.br_users;
create trigger br_users_rt after insert or delete or update of username, avatar_url, college on public.br_users
  for each statement execute function public.br_notify_ranking();
