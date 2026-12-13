-- 1) 3 fotos por dia, uma por horário (horário de Brasília):
--    manhã 06h–12h · tarde 12h–21h · noite 21h–06h
-- 2) Pontos: cada foto vale 1 × 1,1^(nº de "no ponto"). Xoxa não muda nada.

-- Início e fim do horário em que um instante cai
create or replace function public.br_window(p_at timestamptz default now())
returns table (starts timestamptz, ends timestamptz, label text)
language plpgsql stable set search_path = public as $$
declare l timestamp := p_at at time zone 'America/Sao_Paulo'; d date := l::date; h int := extract(hour from l);
        s timestamp; e timestamp; n text;
begin
  if h >= 6 and h < 12 then s := d + time '06:00'; e := d + time '12:00'; n := 'manhã';
  elsif h >= 12 and h < 21 then s := d + time '12:00'; e := d + time '21:00'; n := 'tarde';
  elsif h >= 21 then s := d + time '21:00'; e := d + 1 + time '06:00'; n := 'noite';
  else s := d - 1 + time '21:00'; e := d + time '06:00'; n := 'noite';
  end if;
  return query select s at time zone 'America/Sao_Paulo', e at time zone 'America/Sao_Paulo', n;
end $$;

-- Posso postar agora? E quando libera a próxima?
create or replace function public.br_post_status(p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v uuid := br_uid(p_token); w record; used boolean;
begin
  select * into w from br_window();
  used := exists (select 1 from br_posts where user_id = v and created_at >= w.starts and created_at < w.ends);
  return jsonb_build_object('can_post', not used, 'window', w.label, 'next_at', w.ends);
end $$;
grant execute on function public.br_post_status(text) to anon, authenticated;

create or replace function public.br_create_post(p_token text, p_image_url text, p_caption text default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v uuid := br_uid(p_token); v_post uuid; w record;
begin
  if p_image_url is null or p_image_url = '' then raise exception 'missing_image'; end if;
  select * into w from br_window();
  -- trava por pessoa para dois envios ao mesmo tempo não passarem juntos
  perform pg_advisory_xact_lock(hashtext('br_post_' || v::text));
  if exists (select 1 from br_posts where user_id = v and created_at >= w.starts and created_at < w.ends) then
    raise exception 'window_used' using errcode = 'P0001';
  end if;
  insert into br_posts (user_id, image_url, caption)
  values (v, p_image_url, nullif(left(trim(coalesce(p_caption,'')), 280), ''))
  returning id into v_post;
  return (select j from br_post_rows(v) where post_id = v_post);
end $$;

-- Pontos com casas decimais: o tipo muda, então recria a função
drop function if exists public.br_stats();
create function public.br_stats()
returns table (id uuid, username text, college text, avatar_url text, cover text, created_at timestamptz,
               posts bigint, quentes bigint, geladas bigint, points numeric, rank bigint)
language sql stable security definer set search_path = public as $$
  with pv as (select po.id, po.user_id,
                     count(vo.*) filter (where vo.is_hot)     h,
                     count(vo.*) filter (where not vo.is_hot) g
              from br_posts po left join br_votes vo on vo.post_id = po.id group by po.id, po.user_id),
       agg as (select user_id, count(*) posts, sum(h) h, sum(g) g, sum(power(1.1::numeric, h::int)) pts
               from pv group by user_id),
       s as (select u.id, u.username, u.college, u.avatar_url, u.cover, u.created_at,
                    coalesce(a.posts,0)::bigint posts, coalesce(a.h,0)::bigint quentes, coalesce(a.g,0)::bigint geladas,
                    round(coalesce(a.pts,0), 2) points
             from br_users u left join agg a on a.user_id = u.id)
  select s.*, rank() over (order by s.points desc) from s
$$;
revoke all on function public.br_stats() from public, anon, authenticated;
