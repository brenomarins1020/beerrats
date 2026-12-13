import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { useStore, TABS, type Tab } from './lib/store'
import { Splash } from './components/Splash'
import { Toasts } from './components/Toasts'
import { BottomNav } from './components/BottomNav'
import { PublishFab } from './components/Publish'
import { Auth } from './screens/Auth'
import { Feed } from './screens/Feed'
import { Reels } from './screens/Reels'
import { Arena } from './screens/Arena'
import { Ranking } from './screens/Ranking'
import { Profile } from './screens/Profile'

export function App() {
  const { session, tab, viewing } = useStore()
  const [splash, setSplash] = useState(true)
  const prev = useRef<Tab>(tab)
  const dir = TABS.indexOf(tab) >= TABS.indexOf(prev.current) ? 1 : -1
  useEffect(() => { prev.current = tab }, [tab])

  useEffect(() => {
    const t = setTimeout(() => setSplash(false), 1700)
    return () => clearTimeout(t)
  }, [])

  return (
    <div className="app">
      <Toasts />
      <AnimatePresence mode="wait">
        {splash ? (
          <Splash key="splash" />
        ) : !session ? (
          <motion.div key="auth" className="fill" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <Auth />
          </motion.div>
        ) : (
          <motion.div key="main" className="fill" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <main className="stage">
              <AnimatePresence initial={false} custom={dir} mode="popLayout">
                <motion.div
                  key={tab}
                  className="fill"
                  custom={dir}
                  variants={{
                    enter: (d: number) => ({ x: `${d * 18}%`, opacity: 0 }),
                    center: { x: 0, opacity: 1 },
                    leave: (d: number) => ({ x: `${d * -18}%`, opacity: 0 }),
                  }}
                  initial="enter"
                  animate="center"
                  exit="leave"
                  transition={{ type: 'spring', stiffness: 380, damping: 38 }}
                >
                  {tab === 'feed' && <Feed />}
                  {tab === 'reels' && <Reels />}
                  {tab === 'arena' && <Arena />}
                  {tab === 'ranking' && <Ranking />}
                  {tab === 'profile' && <Profile username={session.user.username} />}
                </motion.div>
              </AnimatePresence>

              <AnimatePresence>
                {viewing && (
                  <motion.div key={viewing} className="overlay" initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', stiffness: 360, damping: 38 }}>
                    <Profile username={viewing} asOverlay />
                  </motion.div>
                )}
              </AnimatePresence>
            </main>
            <PublishFab />
            <BottomNav />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
