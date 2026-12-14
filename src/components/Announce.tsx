import { AnimatePresence, motion } from 'framer-motion'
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
  { user: 'xoxinha', text: 'Copo americano raiz 👏' },
  { user: 'rata_de_bar', text: 'Essa tá mais quente que o sol' },
  { user: 'pinguço', text: 'Saideira é a décima, né?' },
]

// Foto de exemplo com gente comentando "ao vivo": digita na barrinha e o comentário sobe pros balões
function DemoPhoto() {
  const [shown, setShown] = useState([{ ...EXAMPLES[0], k: 0 }])
  const [typing, setTyping] = useState('')
  const [who, setWho] = useState('')
  useEffect(() => {
    let i = 1, alive = true
    const timers: number[] = []
    const later = (ms: number, f: () => void) => timers.push(window.setTimeout(() => alive && f(), ms))
    const cycle = () => {
      const ex = EXAMPLES[i % EXAMPLES.length], k = i++
      setWho(ex.user)
      const chars = [...ex.text]
      chars.forEach((_, n) => later(500 + n * 45, () => setTyping(chars.slice(0, n + 1).join(''))))
      const sent = 500 + chars.length * 45 + 350
      later(sent, () => { setTyping(''); setWho(''); setShown((l) => [...l, { ...ex, k }].slice(-3)) })
      later(sent + 1500, cycle)
    }
    later(700, cycle)
    return () => { alive = false; timers.forEach(clearTimeout) }
  }, [])
  const total = shown[shown.length - 1].k + 1
  return (
    <div className="announce__photo">
      <img src="/rat-hero.jpg" alt="" />
      <div className="announce__shade" />
      <span className="card__slot announce__slot">🍻 HAPPY HOUR · 18:47</span>
      <div className="announce__bubbles">
        <AnimatePresence initial={false}>
          {shown.map((c) => (
            <motion.div key={c.k} layout="position"
              initial={{ opacity: 0, y: 70, scale: 1.05 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -16 }}
              transition={{ duration: 0.45, ease: 'easeOut' }}>
              <div className="floaty__in">
                <Avatar url={null} name={c.user} size={20} />
                <p><b>@{c.user}</b> {c.text}</p>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      <span className="announce__chat"><IconChat size={20} /><span className="card__chat-n">{total}</span></span>
      <div className={`announce__typing ${who ? 'is-on' : ''}`}>
        <Avatar url={null} name={who || 'a'} size={22} />
        <span>{typing}<i className="announce__caret" /></span>
      </div>
    </div>
  )
}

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
        <DemoPhoto />
        <div className="announce__body">
          <h2>Chegaram os comentários 💬</h2>
          <p>Pronto, agora você pode encher o saco do seu amigo comentando.</p>
          <p className="announce__hint">Toca no 💬 em qualquer foto da Arena.</p>
          <div className="announce__extra">
            <span className="announce__mini"><img src="/rat-square.jpg" alt="" /></span>
            <div>
              <strong>E tem mais: compartilha seu ranking 📸</strong>
              <p>Toca no botão verde no canto do Ranking e manda pros amigos quem tá bebendo mais.</p>
            </div>
          </div>
          <motion.button className="btn btn--primary btn--block" whileTap={{ scale: 0.97 }} onClick={() => close(true)}>Bora comentar 🍺</motion.button>
          <button className="announce__later" onClick={() => close()}>Agora não</button>
        </div>
      </motion.div>
    </motion.div>
  )
}
