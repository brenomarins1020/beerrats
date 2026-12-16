import { useEffect, useState } from 'react'
import { PREVIEW_GRUPOS } from './preview'
import type { CommentOnMe } from './types'

// Grupos — por enquanto só na preview: tudo fica salvo só neste aparelho (nada vai pro servidor).
// Entrar num grupo = pedir pra entrar; o criador do grupo precisa aceitar.
export type Group = { id: string; name: string; emoji: string; photo?: string; code: string; members: number; owner: string; mine?: boolean; pending?: boolean; accepted?: boolean }

export const MOCK_GROUPS: Group[] = [
  { id: 'g1', name: 'Rep Kzona', emoji: '🐀', photo: '/rat-square.jpg', code: 'KZN482', members: 12, owner: 'ratao' },
  { id: 'g2', name: 'Atlética Unicamp', emoji: '🍻', code: 'ATL190', members: 48, owner: 'leaozinho' },
  { id: 'g3', name: 'Turma da Sexta', emoji: '🔥', code: 'SXT777', members: 9, owner: 'xoxinha' },
  { id: 'g4', name: 'Insper 2027', emoji: '🎓', code: 'INS027', members: 23, owner: 'guiserrano' },
  { id: 'g5', name: 'Bar do Zé', emoji: '🍺', code: 'ZEB015', members: 7, owner: 'zé' },
]
export const GROUP_EMOJIS = ['🍺', '🍻', '🐀', '🔥', '🎉', '🏆', '🥃', '🍷', '🎓', '⚽']

const KEY = 'br_pv_group'
// A preview sempre começa do zero (sem grupo) ao abrir o link
if (PREVIEW_GRUPOS) localStorage.removeItem(KEY)


const read = (): Group | null => { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') } catch { return null } }
export function setMyGroup(g: Group | null) {
  if (g) localStorage.setItem(KEY, JSON.stringify(g)); else localStorage.removeItem(KEY)
  window.dispatchEvent(new CustomEvent('br:group', { detail: g }))
}
function useRaw() {
  const [g, setG] = useState<Group | null>(read)
  useEffect(() => {
    const on = (e: Event) => setG((e as CustomEvent).detail)
    window.addEventListener('br:group', on)
    return () => window.removeEventListener('br:group', on)
  }, [])
  return g
}
// Grupo em que já estou (aceito)
export function useMyGroup() { const g = useRaw(); return g && !g.pending ? g : null }
// Pedido esperando o criador aceitar
export function usePendingGroup() { const g = useRaw(); return g?.pending ? g : null }

export const newCode = (name: string) =>
  (name.normalize('NFD').replace(/[^A-Za-z]/g, '').toUpperCase() + 'XXX').slice(0, 3) + String(100 + Math.floor(Math.random() * 900))

// Abrir a tela de grupos de qualquer lugar
export const openGroups = () => window.dispatchEvent(new Event('br:groups-open'))

// ===== Notificações (sininho no perfil) — na preview tudo é simulado neste aparelho =====
export type Notif = {
  id: string; at: number; read: boolean
  kind: 'sent' | 'accepted' | 'request' | 'comment'
  group?: Group; user?: string // quem pediu (request) ou o dono (accepted)
  answer?: 'aceito' | 'recusado' // request respondido
  entered?: boolean // accepted: já entrou no grupo
  withdrawn?: boolean // sent: você retirou o pedido
  comment?: { body: string; post_id: string; image_url: string; avatar_url: string | null } // comment: alguém comentou na sua foto
}
let notifs: Notif[] = []
const emitN = () => window.dispatchEvent(new Event('br:notifs'))
const addNotif = (n: Omit<Notif, 'id' | 'at' | 'read'>) => { notifs = [{ ...n, id: 'n' + Date.now() + Math.random(), at: Date.now(), read: false }, ...notifs]; emitN() }
export const notifPop = (text: string, icon = '🔔') => window.dispatchEvent(new CustomEvent('br:notif-pop', { detail: { text, icon, id: Date.now() } }))
export function markNotifsRead() {
  if (seenKey) localStorage.setItem(seenKey, String(Date.now()))
  if (notifs.some((n) => !n.read)) { notifs = notifs.map((n) => ({ ...n, read: true })); emitN() }
}

// Comentários nas minhas fotos (vêm do servidor). Lidos = mais antigos que a última vez que abriu o sino.
let seenKey = ''
let synced = false
export function syncComments(me: string, list: CommentOnMe[]) {
  seenKey = 'br_cn_seen_' + me
  const seen = Number(localStorage.getItem(seenKey) ?? 0)
  const have = new Set(notifs.map((n) => n.id))
  const fresh = list.filter((c) => !have.has('c' + c.id))
  if (!fresh.length) { synced = true; return }
  const add: Notif[] = fresh.map((c) => {
    const at = new Date(c.created_at).getTime()
    return { id: 'c' + c.id, at, read: at <= seen, kind: 'comment', user: c.author.username,
      comment: { body: c.body, post_id: c.post_id, image_url: c.image_url, avatar_url: c.author.avatar_url } }
  })
  notifs = [...add, ...notifs].sort((a, b) => b.at - a.at)
  emitN()
  // na primeira carga só acende a bolinha; depois, comentário novo também mostra o avisinho no canto
  if (synced) add.filter((n) => !n.read).slice(0, 2).forEach((n) => notifPop(`@${n.user} comentou na sua foto: “${n.comment!.body}”`, '💬'))
  synced = true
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

// Pedir pra entrar: vai pro sininho; na preview o dono "aceita" sozinho depois de uns segundos
let acceptTimer: ReturnType<typeof setTimeout> | undefined
export function requestJoin(g: Group) {
  setMyGroup({ ...g, pending: true })
  addNotif({ kind: 'sent', group: g, user: g.owner })
  notifPop(`Pedido enviado pro ${g.emoji} ${g.name}! Fala com o @${g.owner}, dono do grupo, pra ele aceitar 😉`, '📨')
  clearTimeout(acceptTimer)
  acceptTimer = setTimeout(() => {
    const cur = read()
    if (!cur?.pending || cur.id !== g.id) return
    // aceitou = já entra no grupo na hora (ao vivo), sem precisar tocar em nada
    const joined = { ...cur, pending: false, accepted: false, members: cur.members + 1 }
    setMyGroup(joined)
    addNotif({ kind: 'accepted', group: joined, user: cur.owner, entered: true })
    window.dispatchEvent(new CustomEvent('br:group-joined', { detail: joined }))
  }, 6000)
}
export function cancelRequest() {
  clearTimeout(acceptTimer); setMyGroup(null)
  // o pedido que estava no sininho fica marcado como retirado
  notifs = notifs.map((n) => (n.kind === 'sent' && !n.withdrawn ? { ...n, withdrawn: true } : n)); emitN()
}
// Toca em "Entrar no grupo" na notificação de aceito
export function enterGroup(id: string) {
  const cur = read()
  if (!cur) return
  const joined = { ...cur, pending: false, accepted: false, members: cur.members + 1 }
  setMyGroup(joined)
  notifs = notifs.map((n) => (n.id === id ? { ...n, entered: true } : n)); emitN()
  window.dispatchEvent(new CustomEvent('br:group-joined', { detail: joined }))
}

// Pedidos que chegam pro dono do grupo (na preview: chega um pedido de exemplo depois de criar)
export function simulateRequest() {
  setTimeout(() => {
    const g = read()
    if (!g?.mine) return
    addNotif({ kind: 'request', group: g, user: 'xoxinha' })
    notifPop(`@xoxinha quer entrar no seu grupo ${g.emoji} ${g.name}`, '👋')
  }, 6000)
}
export function answerRequest(id: string, accept: boolean) {
  notifs = notifs.map((n) => (n.id === id ? { ...n, answer: accept ? 'aceito' : 'recusado' } : n)); emitN()
  if (accept) {
    const g = read()
    const n = notifs.find((x) => x.id === id)
    if (g) setMyGroup({ ...g, members: g.members + 1 })
    if (g && n) notifPop(`@${n.user} já entrou no ${g.emoji} ${g.name} 🍻`, '✅')
  }
}

// Foto do grupo (preview): reduz pra 320px e guarda como data URL
export async function groupPhoto(f: File): Promise<string> {
  const { compressImage } = await import('./image')
  const blob = await compressImage(f, 320, 0.8)
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.onerror = rej; r.readAsDataURL(blob) })
}
