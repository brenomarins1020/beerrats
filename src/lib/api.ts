import type { Comment, CommentOnMe, Group, GroupNotif, GroupRank, MyGroup, Post, PostComment, Session, StreakStatus, User } from './types'


const MESSAGES: Record<string, string> = {
  invalid_username: 'Usuário precisa ter 3 a 20 caracteres (letras minúsculas, números, _ ou .)',
  weak_password: 'Senha precisa ter pelo menos 4 caracteres',
  username_taken: 'Esse usuário já existe, escolhe outro',
  invalid_credentials: 'Usuário ou senha errados',
  invalid_session: 'Sua sessão expirou, entra de novo',
  own_post: 'Não dá pra votar na própria foto, espertinho',
  user_not_found: 'Rato não encontrado',
  missing_image: 'Faltou a foto',
  empty_comment: 'Escreve alguma coisa aí',
  own_comment: 'Não dá pra comentar em você mesmo',
  nothing_to_save: 'Seu foguinho tá aceso, não precisa salvar 🔥',
  save_cooldown: 'Você já salvou seu foguinho nos últimos 15 dias',
  slow_down: 'Calma aí, muitos comentários seguidos',
  not_owner: 'Só o dono da foto pode ver os votos',
  post_not_found: 'Essa foto não existe mais',
  window_used: 'Você já postou nesse horário. Espera o próximo!',
  group_name_taken: 'Já existe um grupo com esse nome',
  group_name: 'O nome do grupo precisa ter de 3 a 24 letras',
  group_not_found: 'Esse grupo não existe mais',
  already_member: 'Você já tá nesse grupo',
  not_group_owner: 'Só o dono do grupo pode fazer isso',
  not_in_group: 'Você não tá mais nesse grupo',
  group_limit: 'Você já está em 3 grupos (o máximo)',
  user_group_limit: 'Essa pessoa já está em 3 grupos (o máximo)',
}

export class ApiError extends Error {
  code: string
  constructor(code: string) {
    super(MESSAGES[code] ?? 'Deu ruim, tenta de novo')
    this.code = code
  }
}

// Tudo passa pela API do próprio site (/api/rpc), que chama as funções do banco
async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  let res: Response
  try {
    res = await fetch('/api/rpc', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fn, args }) })
  } catch {
    throw new ApiError('network')
  }
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const msg = String((data as { message?: string } | null)?.message ?? '')
    const code = Object.keys(MESSAGES).find((k) => msg.includes(k)) ?? 'unknown'
    throw new ApiError(code)
  }
  return data as T
}

export const api = {
  signUp: (username: string, password: string) =>
    rpc<Session>('br_sign_up', { p_username: username, p_password: password }),
  signIn: (username: string, password: string) =>
    rpc<Session>('br_sign_in', { p_username: username, p_password: password }),
  comment: (token: string, to: string, body: string) => rpc<void>('br_comment', { p_token: token, p_to_username: to, p_body: body }),
  myComments: (token: string) => rpc<Comment[]>('br_my_comments', { p_token: token }),
  commentsOnMe: (token: string) => rpc<CommentOnMe[]>('br_comments_on_me', { p_token: token }),
  dismissComment: (token: string, id: string) => rpc<void>('br_dismiss_comment', { p_token: token, p_id: id }),
  signOut: (token: string) => rpc<void>('br_sign_out', { p_token: token }),
  me: (token: string) => rpc<User>('br_me', { p_token: token }),
  updateProfile: (token: string, p: { avatar_url?: string; college?: string; cover?: string }) =>
    rpc<User>('br_update_profile', { p_token: token, p_avatar_url: p.avatar_url ?? null, p_college: p.college ?? null, p_cover: p.cover ?? null }),
  // Uma foto só, que pode ir pro Geral e/ou pra um ou mais dos meus grupos
  createPost: (token: string, image_url: string, caption: string, groupIds: string[] = [], isPublic = true) =>
    rpc<Post>('br_create_post', { p_token: token, p_image_url: image_url, p_caption: caption, p_group_ids: groupIds, p_public: isPublic }),
  postStatus: (token: string) => rpc<{ can_post: boolean; window: string; next_at: string }>('br_post_status', { p_token: token }),
  postVotes: (token: string, id: string) => rpc<{ username: string; avatar_url: string | null; ponto: boolean; created_at: string }[]>('br_post_votes', { p_token: token, p_post_id: id }),
  postComments: (token: string, id: string) => rpc<PostComment[]>('br_post_comments', { p_token: token, p_post_id: id }),
  addPostComment: (token: string, id: string, body: string) => rpc<PostComment>('br_add_post_comment', { p_token: token, p_post_id: id, p_body: body }),
  likePostComment: (token: string, id: string, like: boolean) => rpc<{ likes: number; liked: boolean }>('br_like_post_comment', { p_token: token, p_id: id, p_like: like }),
  deletePostComment: (token: string, id: string) => rpc<void>('br_delete_post_comment', { p_token: token, p_id: id }),
  deletePost: (token: string, id: string) => rpc<void>('br_delete_post', { p_token: token, p_post_id: id }),
  feed: (token: string | null, mode: 'recent' | 'hot', limit = 12, offset = 0) =>
    rpc<Post[]>('br_feed', { p_token: token, p_mode: mode, p_limit: limit, p_offset: offset }),
  arenaAll: (token: string, exclude: string[] = [], limit = 15) => rpc<Post[]>('br_arena_all', { p_token: token, p_exclude: exclude, p_limit: limit }),
  arena: (token: string, limit = 15) => rpc<Post[]>('br_arena', { p_token: token, p_limit: limit }),
  vote: (token: string, postId: string, quente: boolean) =>
    rpc<{ ok: boolean }>('br_vote', { p_token: token, p_post_id: postId, p_quente: quente }),
  newCounts: (token: string) => rpc<{ geral: number; grupos: number }>('br_new_counts', { p_token: token }),
  arenaCount: (token: string) => rpc<number>('br_arena_count', { p_token: token }),
  streakStatus: (token: string) => rpc<StreakStatus>('br_streak_status', { p_token: token }),
  saveStreak: (token: string) => rpc<StreakStatus>('br_save_streak', { p_token: token }),
  ranking: () => rpc<User[]>('br_ranking', { p_limit: 200 }),
  rankingGroups: () => rpc<GroupRank[]>('br_ranking_groups'),
  rankingGroup: (token: string, id: string) => rpc<User[]>('br_ranking_group', { p_token: token, p_group_id: id }),
  feedGeral: (token: string, before: string | null = null, limit = 12) => rpc<Post[]>('br_feed_geral', { p_token: token, p_before: before, p_limit: limit }),
  groupFeed: (token: string, limit = 30) => rpc<Post[]>('br_group_feed', { p_token: token, p_limit: limit }),
  arenaGroup: (token: string) => rpc<Post[]>('br_arena_group', { p_token: token, p_limit: 30 }),
  groupsSearch: (token: string, q: string, id: string | null = null) => rpc<Group[]>('br_groups_search', { p_token: token, p_q: q, p_id: id }),
  groupCreate: (token: string, name: string, photo: string | null) => rpc<Group>('br_group_create', { p_token: token, p_name: name, p_photo_url: photo }),
  groupRequest: (token: string, id: string) => rpc<Group>('br_group_request', { p_token: token, p_group_id: id }),
  groupCancel: (token: string, id: string) => rpc<void>('br_group_cancel', { p_token: token, p_group_id: id }),
  groupAnswer: (token: string, id: string, accept: boolean) => rpc<void>('br_group_answer', { p_token: token, p_request_id: id, p_accept: accept }),
  groupLeave: (token: string, id: string) => rpc<void>('br_group_leave', { p_token: token, p_group_id: id }),
  groupSetPhoto: (token: string, id: string, url: string) => rpc<Group>('br_group_set_photo', { p_token: token, p_photo_url: url, p_group_id: id }),
  myGroup: (token: string) => rpc<MyGroup>('br_my_group', { p_token: token }),
  groupNotifs: (token: string) => rpc<GroupNotif[]>('br_group_notifs', { p_token: token }),
  profile: (token: string | null, username: string) =>
    rpc<{ user: User; posts: Post[] }>('br_profile', { p_token: token, p_username: username }),
}

export async function uploadImage(blob: Blob, folder: 'posts' | 'avatars' | 'covers'): Promise<string> {
  const token = (() => { try { return JSON.parse(localStorage.getItem('br_session') ?? 'null')?.token ?? '' } catch { return '' } })()
  const res = await fetch(`/api/upload?folder=${folder}`, { method: 'POST', headers: { 'Content-Type': 'image/jpeg', 'x-token': token }, body: blob }).catch(() => null)
  const data = res ? await res.json().catch(() => null) : null
  if (!res?.ok || !data?.url) throw new ApiError(res?.status === 401 ? 'invalid_session' : 'upload_failed')
  return data.url as string
}
