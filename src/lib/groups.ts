import { useEffect, useState } from 'react'
import { PREVIEW_GRUPOS } from './preview'

// Grupos — por enquanto só na preview: tudo fica salvo só neste aparelho (nada vai pro servidor)
// Grupos são fechados: pra entrar precisa da senha que quem criou definiu
export type Group = { id: string; name: string; emoji: string; code: string; members: number; password?: string }
export const DEMO_PASSWORD = '1234' // senha dos grupos de exemplo da preview

export const MOCK_GROUPS: Group[] = [
  { id: 'g1', name: 'Rep Kzona', emoji: '🐀', code: 'KZN482', members: 12 },
  { id: 'g2', name: 'Atlética Unicamp', emoji: '🍻', code: 'ATL190', members: 48 },
  { id: 'g3', name: 'Turma da Sexta', emoji: '🔥', code: 'SXT777', members: 9 },
  { id: 'g4', name: 'Insper 2027', emoji: '🎓', code: 'INS027', members: 23 },
  { id: 'g5', name: 'Bar do Zé', emoji: '🍺', code: 'ZEB015', members: 7 },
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
export function useMyGroup() {
  const [g, setG] = useState<Group | null>(read)
  useEffect(() => {
    const on = (e: Event) => setG((e as CustomEvent).detail)
    window.addEventListener('br:group', on)
    return () => window.removeEventListener('br:group', on)
  }, [])
  return g
}
export const newCode = (name: string) =>
  (name.normalize('NFD').replace(/[^A-Za-z]/g, '').toUpperCase() + 'XXX').slice(0, 3) + String(100 + Math.floor(Math.random() * 900))

// Abrir a tela de grupos de qualquer lugar
export const openGroups = () => window.dispatchEvent(new Event('br:groups-open'))
