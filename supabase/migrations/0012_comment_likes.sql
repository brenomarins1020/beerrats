-- Curtidas (coração) nos comentários das fotos + dados do autor (faculdade e nº de "no ponto")
create table if not exists public.br_comment_likes (
  comment_id uuid not null references public.br_post_comments(id) on delete cascade,
  user_id    uuid not null references public.br_users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);
alter table public.br_comment_likes enable row level security;
revoke all on public.br_comment_likes from anon, authenticated;

create or replace function public.br_post_comment_json2(c public.br_post_comments, p_viewer uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', c.id, 'body', c.body, 'created_at', c.created_at,
    'likes', (select count(*) from br_comment_likes l where l.comment_id = c.id),
    'liked', exists (select 1 from br_comment_likes l where l.comment_id = c.id and l.user_id = p_viewer),
    'author', jsonb_build_object('id', u.id, 'username', u.username, 'avatar_url', u.avatar_url, 'college', u.college,
      'quentes', (select count(*) from br_votes v join br_posts p on p.id = v.post_id where p.user_id = u.id and v.is_hot)))
  from br_users u where u.id = c.user_id
$$;
revoke all on function public.br_post_comment_json2(public.br_post_comments, uuid) from public, anon, authenticated;

-- Lista (ordem de chegada; a tela nova ordena por curtidas)
create or replace function public.br_post_comments(p_token text, p_post_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v uuid := br_uid(p_token);
begin
  return coalesce((select jsonb_agg(j order by t)
                   from (select br_post_comment_json2(c, v) j, c.created_at t from br_post_comments c where c.post_id = p_post_id) s), '[]'::jsonb);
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
  return br_post_comment_json2(c, v);
end $$;

-- Curtir / descurtir
create or replace function public.br_like_post_comment(p_token text, p_id uuid, p_like boolean)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v uuid := br_uid(p_token);
begin
  if not exists (select 1 from br_post_comments where id = p_id) then raise exception 'comment_not_found' using errcode = 'P0001'; end if;
  if p_like then insert into br_comment_likes (comment_id, user_id) values (p_id, v) on conflict do nothing;
  else delete from br_comment_likes where comment_id = p_id and user_id = v; end if;
  return jsonb_build_object('likes', (select count(*) from br_comment_likes where comment_id = p_id),
                            'liked', exists (select 1 from br_comment_likes where comment_id = p_id and user_id = v));
end $$;
grant execute on function public.br_like_post_comment(text, uuid, boolean) to anon, authenticated;
