-- Beer Rats v3
-- • Fundo do perfil pode ser uma foto (URL) além das cores prontas
-- • Pasta "covers" no storage
-- • Contador de fotos novas na Arena (badge vermelho)

alter table public.br_users drop constraint if exists br_users_cover_check;
alter table public.br_users add constraint br_users_cover_check check (char_length(cover) <= 500);

create or replace function public.br_update_profile(p_token text, p_avatar_url text default null, p_college text default null, p_cover text default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v uuid := br_uid(p_token);
begin
  update br_users set
    avatar_url = coalesce(nullif(p_avatar_url,''), avatar_url),
    college    = coalesce(nullif(left(trim(p_college),60),''), college),
    cover      = coalesce(nullif(left(p_cover,500),''), cover)
  where id = v;
  return br_user_json(v);
end $$;

-- Quantas fotos de outras pessoas eu ainda não votei
create or replace function public.br_arena_count(p_token text)
returns int language plpgsql stable security definer set search_path = public as $$
declare v uuid := br_uid(p_token);
begin
  return (select count(*) from br_posts p
          where p.user_id <> v
            and not exists (select 1 from br_votes bv where bv.post_id = p.id and bv.voter_id = v));
end $$;
grant execute on function public.br_arena_count(text) to anon, authenticated;

drop policy if exists "beerrats upload" on storage.objects;
create policy "beerrats upload" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'beerrats' and (storage.foldername(name))[1] in ('posts','avatars','covers'));
