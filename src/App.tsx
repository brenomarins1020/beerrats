import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useState, type ReactNode } from 'react'
import { useStore, type Tab } from './lib/store'
import { Toasts } from './components/Toasts'
import { BottomNav } from './components/BottomNav'
import { PublishFab } from './components/Publish'
import { Auth } from './screens/Auth'
import { Onboarding } from './screens/Onboarding'
import { Feed } from './screens/Feed'
import { Reels } from './screens/Reels'
import { Arena } from './screens/Arena'
import { Ranking } from './screens/Ranking'
import { Profile } from './screens/Profile'

export function App() {
  const { session, onboarding } = useStore()
  return (
    <div className="app">
      <Toasts />
      {!session ? <Auth /> : onboarding ? <Onboarding /> : <Main />}
    </div>
  )
}

// As abas ficam montadas depois da primeira visita: trocar de aba não recarrega nem pisca.
function Main() {
  const { session, tab, viewing } = useStore()
  const [visited, setVisited] = useState<Set<Tab>>(() => new Set([tab]))
  useEffect(() => setVisited((v) => (v.has(tab) ? v : new Set(v).add(tab))), [tab])
  if (!session) return null

  const pane = (id: Tab, node: ReactNode) =>
    visited.has(id) || tab === id ? (
      <div key={id} className={`pane ${tab === id ? 'is-active' : ''}`} aria-hidden={tab !== id}>{node}</div>
    ) : null

  return (
    <div className="fill main-in">
      <main className="stage">
        {pane('ranking', <Ranking />)}
        {pane('feed', <Feed />)}
        {pane('arena', <Arena />)}
        {pane('reels', <Reels />)}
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
    </div>
  )
}
