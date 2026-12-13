import { createClient } from '@supabase/supabase-js'
import { BUCKET, SUPABASE_KEY, SUPABASE_URL } from './config'
import type { College, Post, Session, User } from './types'

export const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
})

const MESSAGES: Record<string, string> = {
  invalid_username: 'Usuário precisa ter 3 a 20 caracteres (letras, números, _ ou .)',
  invalid_college: 'Coloca o nome da sua faculdade',
  weak_password: 'Senha precisa ter pelo menos 4 caracteres',
  username_taken: 'Esse usuário já existe, escolhe outro',
  invalid_credentials: 'Usuário ou senha errados',
  invalid_session: 'Sua sessão expirou, entra de novo',
  own_post: 'Não dá pra votar na própria foto, espertinho',
  user_not_found: 'Rato não encontrado',
  missing_image: 'Faltou a foto',
}

export class ApiError extends Error {
  code: string
  constructor(code: string) {
    super(MESSAGES[code] ?? 'Deu ruim, tenta de novo')
    this.code = code
  }
}

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await sb.rpc(fn, args)
  if (error) {
    const code = Object.keys(MESSAGES).find((k) => error.message?.includes(k)) ?? 'unknown'
    throw new ApiError(code)
  }
  return data as T
}

export const api = {
  signUp: (username: string, college: string, password: string, avatar_url: string | null) =>
    rpc<Session>('br_sign_up', { p_username: username, p_college: college, p_password: password, p_avatar_url: avatar_url }),
  signIn: (username: string, password: string) =>
    rpc<Session>('br_sign_in', { p_username: username, p_password: password }),
  signOut: (token: string) => rpc<void>('br_sign_out', { p_token: token }),
  me: (token: string) => rpc<User>('br_me', { p_token: token }),
  updateProfile: (token: string, avatar_url?: string, college?: string) =>
    rpc<User>('br_update_profile', { p_token: token, p_avatar_url: avatar_url ?? null, p_college: college ?? null }),
  createPost: (token: string, image_url: string, caption: string) =>
    rpc<Post>('br_create_post', { p_token: token, p_image_url: image_url, p_caption: caption }),
  deletePost: (token: string, id: string) => rpc<void>('br_delete_post', { p_token: token, p_post_id: id }),
  feed: (token: string | null, mode: 'recent' | 'hot', limit = 12, offset = 0) =>
    rpc<Post[]>('br_feed', { p_token: token, p_mode: mode, p_limit: limit, p_offset: offset }),
  arena: (token: string, limit = 15) => rpc<Post[]>('br_arena', { p_token: token, p_limit: limit }),
  vote: (token: string, postId: string, gelada: boolean) =>
    rpc<{ ok: boolean }>('br_vote', { p_token: token, p_post_id: postId, p_gelada: gelada }),
  ranking: () => rpc<User[]>('br_ranking', { p_limit: 200 }),
  colleges: () => rpc<College[]>('br_college_ranking'),
  profile: (token: string | null, username: string) =>
    rpc<{ user: User; posts: Post[] }>('br_profile', { p_token: token, p_username: username }),
}

export async function uploadImage(blob: Blob, folder: 'posts' | 'avatars'): Promise<string> {
  const path = `${folder}/${crypto.randomUUID()}.jpg`
  const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' })
  if (error) throw new ApiError('upload_failed')
  return sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
}
