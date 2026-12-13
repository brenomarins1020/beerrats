-- 1) Liberação extra às 17h: 4 fotos por dia (horário de Brasília)
--    manhã 06h–12h · tarde 12h–17h · happy hour 17h–21h · noite 21h–06h
-- 2) Comentários nas fotos

create or replace function public.br_window(p_at timestamptz default now())
returns table (starts timestamptz, ends timestamptz, label text)
language plpgsql stable set search_path = public as $$
declare l timestamp := p_at at time zone 'America/Sao_Paulo'; d date := l::date; h int := extract(hour from l);
        s timestamp; e timestamp; n text;
begin
  if h >= 6 and h < 12 then s := d + time '06:00'; e := d + time '12:00'; n := 'manhã';
  elsif h >= 12 and h < 17 then s := d + time '12:00'; e := d + time '17:00'; n := 'tarde';
  elsif h >= 17 and h < 21 then s := d + time '17:00'; e := d + time '21:00'; n := 'happy hour';
  elsif h >= 21 then s := d + time '21:00'; e := d + 1 + time '06:00'; n := 'noite';
  else s := d - 1 + time '21:00'; e := d + time '06:00'; n := 'noite';
  end if;
  return query select s at time zone 'America/Sao_Paulo', e at time zone 'America/Sao_Paulo', n;
end $$;

-- Comentários nas fotos
create table if not exists public.br_post_comments (
  id         uuid primary key default gen_random_uuid(),
  post_id    uuid not null references public.br_posts(id) on delete cascade,
  user_id    uuid not null references public.br_users(id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 200),
  created_at timestamptz not null default now()
);
create index if not exists br_post_comments_post_idx on public.br_post_comments (post_id, created_at);
alter table public.br_post_comments enable row level security;
revoke all on public.br_post_comments from anon, authenticated;

create or replace function public.br_post_comment_json(c public.br_post_comments)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', c.id, 'body', c.body, 'created_at', c.created_at,
    'author', jsonb_build_object('id', u.id, 'username', u.username, 'avatar_url', u.avatar_url))
  from br_users u where u.id = c.user_id
$$;
revoke all on function public.br_post_comment_json(public.br_post_comments) from public, anon, authenticated;

create or replace function public.br_post_comments(p_token text, p_post_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v uuid := br_uid(p_token);
begin
  return coalesce((select jsonb_agg(br_post_comment_json(c) order by c.created_at)
                   from br_post_comments c where c.post_id = p_post_id), '[]'::jsonb);
end $$;

create or replace function public.br_add_post_comment(p_token text, p_post_id uuid, p_body text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v uuid := br_uid(p_token); b text := left(trim(coalesce(p_body,'')), 200); c br_post_comments;
begin
  if b = '' then raise exception 'empty_comment' using errcode = 'P0001'; end if;
  if not exists (select 1 from br_posts where id = p_post_id) then raise exception 'post_not_found' using errcode = 'P0001'; end if;
  if (select count(*) from br_post_comments where user_id = v and created_at > now() - interval '1 minute') >= 20 then
    raise exception 'slow_down' using errcode = 'P0001';
  end if;
  insert into br_post_comments (post_id, user_id, body) values (p_post_id, v, b) returning * into c;
  return br_post_comment_json(c);
end $$;

-- Apaga: quem escreveu ou o dono da foto
create or replace function public.br_delete_post_comment(p_token text, p_id uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
declare v uuid := br_uid(p_token);
begin
  delete from br_post_comments c where c.id = p_id
    and (c.user_id = v or exists (select 1 from br_posts p where p.id = c.post_id and p.user_id = v));
end $$;

grant execute on function public.br_post_comments(text,uuid), public.br_add_post_comment(text,uuid,text),
  public.br_delete_post_comment(text,uuid) to anon, authenticated;
