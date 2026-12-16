import { useEffect, useState } from 'react'
import { api, uploadImage } from './api'
import type { CommentOnMe, Group, GroupMember, GroupNotif } from './types'

// Grupos: cada pessoa fica em 1 grupo. Entrar = pedir; o dono do grupo aceita ou recusa.
// Tudo vem do servidor; este arquivo guarda o estado e avisa as telas quando muda.

type State = { group: Group | null; members: GroupMember[]; pending: Group | null; loaded: boolean }
let state: State = { group: null, members: [], pending: null, loaded: false }
let token = ''
let me = ''
const emit = () => window.dispatchEvent(new Event('br:group'))

function useGroupState() {
  const [s, setS] = useState(state)
  useEffect(() => {
    const on = () => setS(state)
    window.addEventListener('br:group', on)
    return () => window.removeEventListener('br:group', on)
  }, [])
  return s
}
// Grupo em que já estou
export const useMyGroup = () => useGroupState().group
// Pedido esperando o dono aceitar
export const usePendingGroup = () => useGroupState().pending
export const useGroupMembers = () => useGroupState().members
export const useGroupsLoaded = () => useGroupState().loaded

// Quem eu sou (chamado quando a sessão muda)
export function setGroupsSession(t: string, username: string) {
  if (t === token) return
  token = t; me = username
  state = { group: null, members: [], pending: null, loaded: false }
  notifs = []; firstSync = true
  emit(); emitN()
  if (t) { void refreshGroup(); void refreshNotifs() }
}

const joinedKey = () => 'br_group_joined_' + me
export async function refreshGroup() {
  if (!token) return
  const t = token
  try {
    const r = await api.myGroup(t)
    if (t !== token) return
    const was = state
    state = { group: r.group, members: r.members ?? [], pending: r.pending, loaded: true }
    emit()
    // aceitaram meu pedido: entra no grupo na hora com a animação (uma vez por grupo)
    const g = r.group
    if (g && !g.mine && localStorage.getItem(joinedKey()) !== g.id && (was.loaded ? was.group?.id !== g.id : true)) {
      localStorage.setItem(joinedKey(), g.id)
      window.dispatchEvent(new CustomEvent('br:group-joined', { detail: g }))
    }
    if (g?.mine) localStorage.setItem(joinedKey(), g.id)
  } catch { /* sem rede: tenta de novo depois */ }
}

// Abrir a tela de grupos de qualquer lugar (com um grupo em destaque, vindo de um link de convite)
export const openGroups = (focusId?: string) => window.dispatchEvent(new CustomEvent('br:groups-open', { detail: focusId ?? null }))
export const groupLink = (g: { id: string }) => `https://beerrats.vercel.app/?g=${g.id}`

const dataUrlToBlob = async (url: string) => (await fetch(url)).blob()

export async function createGroup(name: string, photo?: string) {
  const photo_url = photo ? await uploadImage(await dataUrlToBlob(photo), 'avatars') : null
  const g = await api.groupCreate(token, name, photo_url)
  localStorage.setItem(joinedKey(), g.id)
  await refreshGroup()
  return g
}
export async function setGroupPhoto(photo: string) {
  await api.groupSetPhoto(token, await uploadImage(await dataUrlToBlob(photo), 'avatars'))
  await refreshGroup()
}
export async function requestJoin(g: Group) {
  await api.groupRequest(token, g.id)
  state = { ...state, pending: { ...g, pending: true } }; emit()
  notifPop(`Pedido enviado pro ${g.name}! Fala com o @${g.owner}, dono do grupo, pra ele aceitar 😉`, '📨')
  void refreshGroup(); void refreshNotifs()
}
export async function cancelRequest() {
  state = { ...state, pending: null }; emit()
  await api.groupCancel(token).catch(() => {})
  void refreshGroup(); void refreshNotifs()
}
export async function leaveGroup() {
  await api.groupLeave(token)
  await refreshGroup()
}
export async function answerRequest(n: Notif, accept: boolean) {
  notifs = notifs.map((x) => (x.id === n.id ? { ...x, status: accept ? 'accepted' : 'declined' } : x)); emitN()
  try {
    await api.groupAnswer(token, n.id.slice(1), accept)
    if (accept) notifPop(`@${n.user} já entrou no ${n.group?.name} 🍻`, '✅')
  } catch (e) { notifPop((e as Error).message, '⚠️') }
  void refreshGroup(); void refreshNotifs()
}

// ===== Notificações (sininho no perfil): pedidos de grupo + comentários nas minhas fotos =====
export type Notif = {
  id: string; at: number; read: boolean
  kind: 'request' | 'sent' | 'comment'
  user?: string; avatar_url?: string | null
  group?: Group
  status?: GroupNotif['status']
  comment?: { body: string; post_id: string; image_url: string; avatar_url: string | null }
}
let notifs: Notif[] = []
let groupN: Notif[] = []
let commentN: Notif[] = []
let firstSync = true
const emitN = () => window.dispatchEvent(new Event('br:notifs'))
const seenKey = () => 'br_notif_seen_' + me
const seenAt = () => Number(localStorage.getItem(seenKey()) ?? 0)
export const notifPop = (text: string, icon = '🔔') => window.dispatchEvent(new CustomEvent('br:notif-pop', { detail: { text, icon, id: Date.now() + Math.random() } }))
export function markNotifsRead() {
  if (me) localStorage.setItem(seenKey(), String(Date.now()))
  if (notifs.some((n) => !n.read)) { notifs = notifs.map((n) => ({ ...n, read: true })); emitN() }
}

// junta as duas listas; o que é novo (e não lido) mostra o avisinho no canto — menos na primeira carga
function merge() {
  const seen = seenAt()
  const old = new Map(notifs.map((n) => [n.id + (n.status ?? ''), n]))
  const all = [...groupN, ...commentN].map((n) => ({ ...n, read: n.at <= seen })).sort((a, b) => b.at - a.at)
  const fresh = all.filter((n) => !n.read && !old.has(n.id + (n.status ?? '')))
  notifs = all
  emitN()
  if (!firstSync) fresh.slice(0, 2).forEach((n) => {
    if (n.kind === 'comment') notifPop(`@${n.user} comentou na sua foto: “${n.comment!.body}”`, '💬')
    else if (n.kind === 'request' && n.status === 'pending') notifPop(`@${n.user} quer entrar no seu grupo ${n.group?.name}`, '👋')
    else if (n.kind === 'sent' && n.status === 'declined') notifPop(`O @${n.user} recusou seu pedido pro ${n.group?.name}`, '🙅')
  })
  firstSync = false
}

export async function refreshNotifs() {
  if (!token) return
  const t = token
  const [g, c] = await Promise.all([api.groupNotifs(t).catch(() => null), api.commentsOnMe(t).catch(() => null)])
  if (t !== token) return
  if (Array.isArray(g)) groupN = g.map((n) => ({
    id: (n.kind === 'request' ? 'r' : 's') + n.id, at: new Date(n.at).getTime(), read: false, kind: n.kind,
    user: n.user, avatar_url: n.avatar_url, group: n.group, status: n.status,
  }))
  if (Array.isArray(c)) commentN = (c as CommentOnMe[]).map((x) => ({
    id: 'c' + x.id, at: new Date(x.created_at).getTime(), read: false, kind: 'comment' as const, user: x.author.username,
    avatar_url: x.author.avatar_url, comment: { body: x.body, post_id: x.post_id, image_url: x.image_url, avatar_url: x.author.avatar_url },
  }))
  merge()
}

export const openMyPost = (postId: string) => window.dispatchEvent(new CustomEvent('br:open-my-post', { detail: postId }))
export function useNotifs() {
  const [n, setN] = useState(notifs)
  useEffect(() => {
    const on = () => setN(notifs)
    window.addEventListener('br:notifs', on)
    return () => window.removeEventListener('br:notifs', on)
  }, [])
  return n
}
