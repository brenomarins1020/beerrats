import { motion } from 'framer-motion'
import { useStore, type Tab } from '../lib/store'
import { buzz } from '../lib/haptics'
import { IconHome, IconMug, IconPlay, IconTrophy, IconUser } from './Icons'

const ITEMS: { id: Tab; label: string; Icon: typeof IconHome }[] = [
  { id: 'ranking', label: 'Ranking', Icon: IconTrophy },
  { id: 'feed', label: 'Feed', Icon: IconHome },
  { id: 'arena', label: 'Arena', Icon: IconMug },
  { id: 'reels', label: 'Reels', Icon: IconPlay },
  { id: 'profile', label: 'Perfil', Icon: IconUser },
]

export function BottomNav() {
  const { tab, setTab, openProfile } = useStore()
  const go = (t: Tab) => {
    buzz(8)
    openProfile(null)
    setTab(t)
  }
  return (
    <nav className={`nav ${tab === 'reels' ? 'nav--dark' : ''}`}>
      {ITEMS.map(({ id, label, Icon }) =>
        id === 'arena' ? (
          <button key={id} className="nav__arena-slot" onClick={() => go(id)} aria-label="Arena">
            <motion.span
              className={`nav__arena ${tab === id ? 'is-active' : ''}`}
              whileTap={{ scale: 0.86 }}
              animate={tab === id ? { rotate: [0, -10, 10, 0] } : { rotate: 0 }}
              transition={{ duration: 0.5 }}
            >
              <Icon size={28} />
            </motion.span>
            <span className="nav__label">Arena</span>
          </button>
        ) : (
          <motion.button key={id} className={`nav__item ${tab === id ? 'is-active' : ''}`} onClick={() => go(id)} whileTap={{ scale: 0.85 }}>
            {tab === id && <motion.span layoutId="nav-pill" className="nav__pill" transition={{ type: 'spring', stiffness: 500, damping: 36 }} />}
            <Icon size={23} />
            <span className="nav__label">{label}</span>
          </motion.button>
        ),
      )}
    </nav>
  )
}
