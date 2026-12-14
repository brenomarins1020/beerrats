import { motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { useStore } from '../lib/store'
import { buzz } from '../lib/haptics'
import { Avatar } from './Avatar'
import { IconChat } from './Icons'

// Pop-up de novidade pro app inteiro (aparece 1 vez por pessoa).
// LIVE = false: só aparece no link de preview (?preview=comentarios), abrindo no perfil.
const LIVE = false
const ID = 'comentarios'
const seenKey = (u: string) => `br_announce_${ID}_${u}`

const EXAMPLES = [
  { user: 'ratao', text: 'Isso aí é água com gás né 😂' },
  { user: 'ceva_gelada', text: 'Quarta-feira e já tá assim?' },
  { user: 'bebum', text: 'Me chama na próxima 🍺' },
]

export const isAnnouncePreview = () => new URLSearchParams(location.search).get('preview') === ID

export function Announce() {
  const { session, setTab } = useStore()
  const user = session?.user.username ?? ''
  const preview = isAnnouncePreview()
  const [open, setOpen] = useState(() =>
    !!user && (preview || (LIVE && !localStorage.getItem(seenKey(user)) && !!localStorage.getItem(`br_tour_${user}`))))

  useEffect(() => { if (preview) setTab('profile') }, []) // eslint-disable-line react-hooks/exhaustive-deps
  if (!open) return null

  const close = (go?: boolean) => {
    buzz(8)
    if (!preview) localStorage.setItem(seenKey(user), '1')
    else history.replaceState(null, '', location.pathname)
    setOpen(false)
    if (go) setTab('arena')
  }

  return (
    <motion.div className="announce" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }} onClick={() => close()}>
      <motion.div className="announce__card" onClick={(e) => e.stopPropagation()}
        initial={{ y: 30, scale: 0.94 }} animate={{ y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 320, damping: 26 }}>
        {preview && <span className="announce__tag">PREVIEW · só você está vendo</span>}
        <div className="announce__photo">
          <img src="/rat-hero.jpg" alt="" />
          <div className="announce__shade" />
          <span className="card__slot announce__slot">🍻 HAPPY HOUR · 18:47</span>
          <div className="announce__bubbles">
            {EXAMPLES.map((c, i) => (
              <motion.div key={c.user} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 + i * 0.45, duration: 0.35, ease: 'easeOut' }}>
                <motion.div className="floaty__in" animate={{ y: [0, -4, 0] }} transition={{ duration: 3 + i * 0.4, repeat: Infinity, ease: 'easeInOut', delay: 1.5 + i * 0.3 }}>
                  <Avatar url={null} name={c.user} size={20} />
                  <p><b>@{c.user}</b> {c.text}</p>
                </motion.div>
              </motion.div>
            ))}
          </div>
          <span className="announce__chat"><IconChat size={20} /></span>
        </div>
        <div className="announce__body">
          <h2>Chegaram os comentários 💬</h2>
          <p>Pronto, agora você pode encher o saco do seu amigo comentando.</p>
          <p className="announce__hint">Toca no 💬 em qualquer foto da Arena.</p>
          <motion.button className="btn btn--primary btn--block" whileTap={{ scale: 0.97 }} onClick={() => close(true)}>Bora comentar 🍺</motion.button>
          <button className="announce__later" onClick={() => close()}>Agora não</button>
        </div>
      </motion.div>
    </motion.div>
  )
}
