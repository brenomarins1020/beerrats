-- Dá pra trocar o voto (no ponto <-> xoxa)
create or replace function public.br_vote(p_token text, p_post_id uuid, p_quente boolean)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v uuid := br_uid(p_token); v_owner uuid;
begin
  select user_id into v_owner from br_posts where id = p_post_id;
  if v_owner is null or not br_can_see(v, p_post_id) then raise exception 'post_not_found'; end if;
  if v_owner = v then raise exception 'own_post'; end if;
  insert into br_votes (voter_id, post_id, is_hot) values (v, p_post_id, p_quente)
  on conflict (voter_id, post_id) do update set is_hot = excluded.is_hot
  where br_votes.is_hot is distinct from excluded.is_hot;
  return jsonb_build_object('ok', true);
end $$;

-- Quantas fotos novas (ainda sem meu voto) no Geral e nos meus grupos
create or replace function public.br_new_counts(p_token text)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v uuid := br_uid(p_token);
begin
  if v is null then return jsonb_build_object('geral', 0, 'grupos', 0); end if;
  return jsonb_build_object(
    'geral', (select count(*) from br_posts p where p.is_public and p.user_id <> v
              and not exists (select 1 from br_votes bv where bv.post_id = p.id and bv.voter_id = v)),
    'grupos', (select count(*) from br_posts p where p.user_id <> v
              and exists (select 1 from br_post_groups pg join br_group_members gm on gm.group_id = pg.group_id where pg.post_id = p.id and gm.user_id = v)
              and not exists (select 1 from br_votes bv where bv.post_id = p.id and bv.voter_id = v)));
end $$;
revoke all on function public.br_new_counts(text) from public;
grant execute on function public.br_new_counts(text) to anon, authenticated;
