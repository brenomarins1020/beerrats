import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, type ReactNode } from 'react'
import { useStore, type Tab } from './lib/store'
import { Toasts } from './components/Toasts'
import { ConfirmDialog } from './components/ConfirmDialog'
import { BottomNav } from './components/BottomNav'
import { PublishFab } from './components/Publish'
import { Tour } from './components/Tour'
import { Announce } from './components/Announce'
import { StreakFx, StreakSaveAsk } from './components/Streak'
import { NotifSync, GroupJoinedFx, GroupsAnnounce, GroupsSheet, NotifPop } from './components/Groups'
import { openGroups, setGroupsSession } from './lib/groups'
import { Auth } from './screens/Auth'
import { Onboarding } from './screens/Onboarding'
import { Arena } from './screens/Arena'
import { Ranking } from './screens/Ranking'
import { Profile } from './screens/Profile'
import { CamTest, isCamTest } from './components/CamTest'
import { GroupsTab } from './screens/GroupsTab'
import { Feed } from './screens/Feed'
import { PREVIEW_GRUPOS } from './lib/preview'

export function App() {
  const { session, onboarding } = useStore()
  // Grupos e notificações seguem quem está logado
  useEffect(() => { setGroupsSession(session?.token ?? '', session?.user.username ?? '') }, [session?.token, session?.user.username])
  return (
    <div className="app">
      <Toasts />
      <ConfirmDialog />
      {isCamTest() ? <CamTest /> : !session ? <Auth /> : onboarding ? <Onboarding /> : <Main />}
    </div>
  )
}

// As 3 abas ficam montadas o tempo todo (já carregam em segundo plano): trocar de aba é instantâneo.
function Main() {
  const { session, tab, viewing } = useStore()
  // Link de convite (?g=<id do grupo>): abre a tela pra pedir pra entrar nesse grupo
  useEffect(() => {
    const g = new URLSearchParams(location.search).get('g')
    if (!g) return
    history.replaceState(null, '', location.pathname)
    const t = setTimeout(() => openGroups(g), 600)
    return () => clearTimeout(t)
  }, [])
  if (!session) return null

  const pane = (id: Tab, node: ReactNode) =>
    <div key={id} className={`pane ${tab === id ? 'is-active' : ''}`} aria-hidden={tab !== id}>{node}</div>

  return (
    <div className="fill main-in">
      <main className="stage">
        {pane('ranking', <Ranking />)}
        {pane('arena', PREVIEW_GRUPOS ? <Feed /> : <Arena />)}
        {PREVIEW_GRUPOS && pane('groups', <GroupsTab />)}
        {pane('profile', <Profile username={session.user.username} />)}

        <AnimatePresence>
          {viewing && (
            <motion.div key={viewing} className="overlay" initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', stiffness: 380, damping: 40 }}>
              <Profile username={viewing} asOverlay />
            </motion.div>
          )}
        </AnimatePresence>
      </main>
      <PublishFab />
      <BottomNav />
      <Tour />
      <Announce />
      <StreakSaveAsk />
      <StreakFx />
      <GroupsAnnounce />
      <GroupsSheet />
      <NotifPop />
      <GroupJoinedFx />
      <NotifSync />
    </div>
  )
}
