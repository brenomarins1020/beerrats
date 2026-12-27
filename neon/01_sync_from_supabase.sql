-- Versões finais de 3 funções que foram ajustadas direto no banco do Supabase (copiadas de lá)
CREATE OR REPLACE FUNCTION public.br_comment(p_token text, p_to_username text, p_body text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v uuid := br_uid(p_token); t uuid; b text := left(trim(coalesce(p_body,'')), 140);
begin
  if b = '' then raise exception 'empty_comment' using errcode = 'P0001'; end if;
  select id into t from br_users where username = lower(trim(p_to_username));
  if t is null then raise exception 'user_not_found' using errcode = 'P0001'; end if;
  if t = v then raise exception 'own_comment' using errcode = 'P0001'; end if;
  if (select count(*) from br_comments where from_user = v and created_at > now() - interval '1 minute') >= 20 then
    raise exception 'slow_down' using errcode = 'P0001';
  end if;
  insert into br_comments (to_user, from_user, body) values (t, v, b);
end $function$
;

CREATE OR REPLACE FUNCTION public.br_my_group(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v uuid := br_uid(p_token); g uuid := br_group_of(v);
begin
  return jsonb_build_object(
    'groups', coalesce((select jsonb_agg(br_group_json(m.group_id, v) || jsonb_build_object('list', br_group_members_json(m.group_id, v)) order by m.joined_at)
               from br_group_members m where m.user_id = v), '[]'::jsonb),
    'pendings', coalesce((select jsonb_agg(br_group_json(r.group_id, v) order by r.created_at)
               from br_group_requests r where r.user_id = v and r.status = 'pending'), '[]'::jsonb),
    'group', case when g is null then null else br_group_json(g, v) end,
    'members', case when g is null then '[]'::jsonb else br_group_members_json(g, v) end,
    'pending', (select br_group_json(r.group_id, v) from br_group_requests r where r.user_id = v and r.status = 'pending' order by r.created_at desc limit 1));
end $function$
;

CREATE OR REPLACE FUNCTION public.br_post_rows(p_viewer uuid)
 RETURNS TABLE(j jsonb, post_id uuid, owner uuid, created_at timestamp with time zone, geladas bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select jsonb_build_object(
           'id', po.id, 'image_url', po.image_url, 'caption', po.caption, 'created_at', po.created_at,
           'author', jsonb_build_object('id', u.id, 'username', u.username, 'college', u.college, 'avatar_url', u.avatar_url, 'streak', br_streak(u.id)),
           'quentes', coalesce(v.h,0), 'geladas', coalesce(v.g,0),
           'my_vote', (select case when mv.is_hot then 'quente' else 'gelada' end
                       from br_votes mv where mv.post_id = po.id and mv.voter_id = p_viewer),
           'public', po.is_public,
           'group_id', vg.id,
           'group', vg.name,
           'groups', coalesce((select jsonb_agg(gr.name order by gr.name) from br_post_groups pg join br_groups gr on gr.id = pg.group_id
                      where pg.post_id = po.id and (po.user_id = p_viewer
                        or exists (select 1 from br_group_members gm where gm.group_id = pg.group_id and gm.user_id = p_viewer))), '[]'::jsonb)
         ), po.id, po.user_id, po.created_at, coalesce(v.h,0)
  from br_posts po
  join br_users u on u.id = po.user_id
  left join (select post_id, count(*) filter (where is_hot) h, count(*) filter (where not is_hot) g
             from br_votes group by 1) v on v.post_id = po.id
  left join lateral (select gr.id, gr.name from br_post_groups pg join br_groups gr on gr.id = pg.group_id
             where pg.post_id = po.id and (po.user_id = p_viewer
               or exists (select 1 from br_group_members gm where gm.group_id = pg.group_id and gm.user_id = p_viewer))
             order by gr.name limit 1) vg on true
  where po.is_public or po.user_id = p_viewer
     or exists (select 1 from br_post_groups pg join br_group_members gm on gm.group_id = pg.group_id
                where pg.post_id = po.id and gm.user_id = p_viewer)
$function$
;
