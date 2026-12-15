import { useEffect, useState } from 'react'
import { PREVIEW_GRUPOS } from './preview'

// Grupos — por enquanto só na preview: tudo fica salvo só neste aparelho (nada vai pro servidor).
// Entrar num grupo = pedir pra entrar; o criador do grupo precisa aceitar.
export type Group = { id: string; name: string; emoji: string; code: string; members: number; owner: string; mine?: boolean; pending?: boolean }

export const MOCK_GROUPS: Group[] = [
  { id: 'g1', name: 'Rep Kzona', emoji: '🐀', code: 'KZN482', members: 12, owner: 'ratao' },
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

export const joinWatch = { active: 0 }

// Pedir pra entrar: na preview o criador "aceita" sozinho depois de uns segundos
let acceptTimer: ReturnType<typeof setTimeout> | undefined
export function requestJoin(g: Group) {
  setMyGroup({ ...g, pending: true })
  clearTimeout(acceptTimer)
  acceptTimer = setTimeout(() => {
    const cur = read()
    if (!cur?.pending || cur.id !== g.id) return
    const joined = { ...cur, pending: false, members: cur.members + 1 }
    setMyGroup(joined)
    // se a tela do pedido ainda estiver aberta, ela mesma mostra o "aceito"; senão aparece a animação por cima de tudo
    if (!joinWatch.active) window.dispatchEvent(new CustomEvent('br:group-joined', { detail: joined }))
  }, 5000)
}
export function cancelRequest() { clearTimeout(acceptTimer); setMyGroup(null) }

// Pedidos que chegam pro criador do grupo (na preview: chega um pedido de exemplo depois de criar)
export type JoinRequest = { id: string; username: string }
let requests: JoinRequest[] = []
const emitReq = () => window.dispatchEvent(new Event('br:group-requests'))
export function simulateRequest() {
  setTimeout(() => { requests = [...requests, { id: 'r' + Date.now(), username: 'xoxinha' }]; emitReq() }, 6000)
}
export function answerRequest(id: string, accept: boolean) {
  requests = requests.filter((r) => r.id !== id); emitReq()
  if (accept) { const g = read(); if (g) setMyGroup({ ...g, members: g.members + 1 }) }
}
export function useRequests() {
  const [r, setR] = useState(requests)
  useEffect(() => {
    const on = () => setR(requests)
    window.addEventListener('br:group-requests', on)
    return () => window.removeEventListener('br:group-requests', on)
  }, [])
  return r
}
