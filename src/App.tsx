import { AnimatePresence, motion } from 'framer-motion'
import { useState, type ReactNode } from 'react'
import { useStore, type Tab } from './lib/store'
import { Toasts } from './components/Toasts'
import { ConfirmDialog } from './components/ConfirmDialog'
import { BottomNav } from './components/BottomNav'
import { PublishFab } from './components/Publish'
import { Tour } from './components/Tour'
import { Announce } from './components/Announce'
import { StreakFx, StreakSaveAsk } from './components/Streak'
import { CommentNotifs, GroupJoinedFx, GroupsAnnounce, GroupsSheet, NotifFly, NotifPop } from './components/Groups'
import { PREVIEW_GRUPOS_NOVO } from './lib/preview'
import { Auth } from './screens/Auth'
import { Onboarding } from './screens/Onboarding'
import { Arena } from './screens/Arena'
import { Ranking } from './screens/Ranking'
import { Profile } from './screens/Profile'

export function App() {
  const { session, onboarding } = useStore()
  // Preview ?preview=gruposnovo: mostra o cadastro do zero (sem criar conta de verdade)
  const [pv, setPv] = useState<'auth' | 'onb' | null>(PREVIEW_GRUPOS_NOVO ? 'auth' : null)
  const [pvName, setPvName] = useState('')
  return (
    <div className="app">
      <Toasts />
      <ConfirmDialog />
      {pv === 'auth' ? <Auth preview={(n) => { setPvName(n); setPv('onb') }} />
        : pv === 'onb' ? <Onboarding pv={{ username: pvName, onDone: () => setPv(null) }} />
        : !session ? <Auth /> : onboarding ? <Onboarding /> : <Main />}
    </div>
  )
}

// As 3 abas ficam montadas o tempo todo (já carregam em segundo plano): trocar de aba é instantâneo.
function Main() {
  const { session, tab, viewing } = useStore()
  if (!session) return null

  const pane = (id: Tab, node: ReactNode) =>
    <div key={id} className={`pane ${tab === id ? 'is-active' : ''}`} aria-hidden={tab !== id}>{node}</div>

  return (
    <div className="fill main-in">
      <main className="stage">
        {pane('ranking', <Ranking />)}
        {pane('arena', <Arena />)}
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
      <NotifFly />
      <GroupJoinedFx />
      <CommentNotifs />
    </div>
  )
}
