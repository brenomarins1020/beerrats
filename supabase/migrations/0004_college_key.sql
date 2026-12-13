-- Faculdade digitada livremente; variações de maiúscula/acento/espaço contam como a mesma.
create or replace function public.br_college_key(t text)
returns text language sql immutable set search_path = public as $$
  select regexp_replace(lower(translate(coalesce(t,''),
    'áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ',
    'aaaaaeeeeiiiiooooouuuucaaaaaeeeeiiiiooooouuuuc')), '[^a-z0-9]', '', 'g')
$$;
revoke execute on function public.br_college_key(text) from public, anon, authenticated;

create or replace function public.br_update_profile(p_token text, p_avatar_url text default null, p_college text default null, p_cover text default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v uuid := br_uid(p_token);
  c text := nullif(left(regexp_replace(trim(coalesce(p_college,'')), '\s+', ' ', 'g'), 60), '');
  existing text;
begin
  if c is not null then
    select u.college into existing from br_users u
     where u.id <> v and u.college <> '' and br_college_key(u.college) = br_college_key(c)
     group by u.college order by count(*) desc limit 1;
    c := coalesce(existing, c);
  end if;
  update br_users set
    avatar_url = coalesce(nullif(p_avatar_url,''), avatar_url),
    college    = coalesce(c, college),
    cover      = coalesce(nullif(left(p_cover,500),''), cover)
  where id = v;
  return br_user_json(v);
end $$;
