import { PREVIEW_GRUPOS } from './preview'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api } from './api'
import { fmtHour } from './points'
import type { Comment, Session, User } from './types'

export type Tab = 'ranking' | 'arena' | 'groups' | 'profile'
export const TABS: Tab[] = PREVIEW_GRUPOS ? ['ranking', 'arena', 'groups', 'profile'] : ['ranking', 'arena', 'profile']

type Toast = { id: number; text: string; tone?: 'gelada' | 'quente' | 'info' }

export type Ask = { title: string; text?: string; ok: string; cancel?: string; danger?: boolean }

type Store = {
  session: Session | null
  setSession: (s: Session | null) => void
  updateUser: (u: User) => void
  tab: Tab
  setTab: (t: Tab) => void
  refreshKey: number
  bump: () => void
  viewing: string | null
  openProfile: (username: string | null) => void
  toasts: Toast[]
  ask: (q: Ask) => Promise<boolean>
  asking: (Ask & { resolve: (ok: boolean) => void }) | null
  toast: (text: string, tone?: Toast['tone']) => void
  logout: () => void
  onboarding: boolean
  setOnboarding: (v: boolean) => void
  postMenu: boolean
  postFile: File | null
  setPostFile: (f: File | null) => void
  setPostMenu: (v: boolean) => void
  arenaCount: number
  setArenaCount: (fn: (n: number) => number) => void
  refreshArenaCount: () => void
  groupsCount: number
  comments: Comment[]
  canPost: () => Promise<boolean>
  dismissComment: (id: string) => void
  refreshComments: () => void
}

const Ctx = createContext<Store>(null!)
const KEY = 'br_session'

export function StoreProvider({ children }: { children: ReactNode }) {
  const [session, setSessionState] = useState<Session | null>(() => {
    try {
      return JSON.parse(localStorage.getItem(KEY) || 'null')
    } catch {
      return null
    }
  })
  const [tab, setTab] = useState<Tab>('arena')
  const [postMenu, setPostMenu] = useState(false)
  const [postFile, setPostFile0] = useState<File | null>(null)
  const [arenaCount, setArenaCountState] = useState(0)
  const [groupsCount, setGroupsCount] = useState(0)
  const setArenaCount = useCallback((fn: (n: number) => number) => setArenaCountState((n) => Math.max(0, fn(n))), [])
  const [refreshKey, setRefresh] = useState(0)
  const [viewing, setViewing] = useState<string | null>(null)
  const [toasts, setToasts] = useState<Toast[]>([])
  const [asking, setAsking] = useState<(Ask & { resolve: (ok: boolean) => void }) | null>(null)
  // Pergunta do próprio app (no lugar do confirm() do navegador)
  const ask = useCallback((q: Ask) => new Promise<boolean>((res) => setAsking({ ...q, resolve: (ok) => { setAsking(null); res(ok) } })), [])
  const [onboarding, setOnboardingState] = useState(() => localStorage.getItem('br_onboarding') === '1')
  const setOnboarding = useCallback((v: boolean) => {
    setOnboardingState(v)
    if (v) localStorage.setItem('br_onboarding', '1')
    else localStorage.removeItem('br_onboarding')
  }, [])

  const setSession = useCallback((s: Session | null) => {
    setSessionState(s)
    if (s) localStorage.setItem(KEY, JSON.stringify(s))
    else localStorage.removeItem(KEY)
  }, [])

  const updateUser = useCallback((u: User) => {
    setSessionState((prev) => {
      if (!prev) return prev
      const next = { ...prev, user: u }
      localStorage.setItem(KEY, JSON.stringify(next))
      return next
    })
  }, [])

  const toast = useCallback((text: string, tone: Toast['tone'] = 'info') => {
    const id = Date.now() + Math.random()
    setToasts((t) => [...t.slice(-2), { id, text, tone }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2600)
  }, [])
  // Postar: só vale foto tirada agora (foto antiga da galeria é recusada, mesmo se o celular abrir a galeria)
  const setPostFile = useCallback((f: File | null) => {
    if (f && Date.now() - f.lastModified > 3 * 60 * 1000) { toast('Só dá pra postar foto tirada na hora 📸', 'gelada'); return }
    setPostFile0(f)
  }, [toast])

  const logout = useCallback(() => {
    if (session) api.signOut(session.token).catch(() => {})
    setSession(null)
    setOnboarding(false)
    setTab('arena')
    setViewing(null)
  }, [session, setSession, setOnboarding])

  // Revalida a sessão e atualiza os pontos quando o app abre
  useEffect(() => {
    if (!session) return
    api.me(session.token).then(updateUser).catch((e) => {
      if (e?.code === 'invalid_session') setSession(null)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.token, refreshKey])

  const token = session?.token
  const refreshArenaCount = useCallback(() => {
    if (!token) return
    // preview dos grupos: número separado pro Geral (Feed) e pros Grupos
    if (PREVIEW_GRUPOS) api.newCounts(token).then((c) => { setArenaCountState(c.geral); setGroupsCount(c.grupos) }).catch(() => {})
    else api.arenaCount(token).then((n) => setArenaCountState(n)).catch(() => {})
  }, [token])

  const [comments, setComments] = useState<Comment[]>([])
  // 3 fotos por dia (manhã 6h–12h, tarde 12h–21h, noite 21h–6h): avisa antes de abrir a câmera
  const canPost = useCallback(async () => {
    if (!token) return false
    try {
      const st = await api.postStatus(token)
      if (st.can_post) return true
      toast(`Você já postou na ${st.window}. Próxima foto liberada às ${fmtHour(st.next_at)} 🍺`, 'info')
      return false
    } catch { return true } // se a checagem falhar, o servidor ainda barra na hora de postar
  }, [token, toast])
  const refreshComments = useCallback(() => {
    if (!token) { setComments([]); return }
    api.myComments(token).then((c) => setComments(Array.isArray(c) ? c : [])).catch(() => {})
  }, [token])
  const dismissComment = useCallback((id: string) => {
    setComments((c) => c.filter((x) => x.id !== id))
    if (token) api.dismissComment(token, id).catch(() => {})
  }, [token])

  // Badges (fotos novas e comentários): atualiza a cada 20s e quando o app volta pra frente
  useEffect(() => {
    if (!token) { setComments([]); return }
    const tick = () => { refreshArenaCount() }
    tick()
    const id = setInterval(tick, 20000)
    const onVis = () => document.visibilityState === 'visible' && tick()
    document.addEventListener('visibilitychange', onVis)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', onVis) }
  }, [token, refreshArenaCount, refreshComments])

  const value = useMemo<Store>(
    () => ({
      session, setSession, updateUser, tab, setTab, refreshKey,
      bump: () => setRefresh((k) => k + 1),
      viewing, openProfile: setViewing, toasts, toast, ask, asking, logout, onboarding, setOnboarding,
      postMenu, setPostMenu, postFile, setPostFile, arenaCount, setArenaCount, refreshArenaCount, groupsCount,
      comments, dismissComment, refreshComments, canPost,
    }),
    [session, setSession, updateUser, tab, refreshKey, viewing, toasts, toast, ask, asking, logout, onboarding, setOnboarding,
      postMenu, postFile, arenaCount, setArenaCount, refreshArenaCount, comments, dismissComment, refreshComments, canPost],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const useStore = () => useContext(Ctx)
