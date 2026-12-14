import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { useStore } from '../lib/store'
import { buzz } from '../lib/haptics'
import type { User } from '../lib/types'
import { Avatar } from './Avatar'
import { IconCamera, IconHeart, IconThumbUp, IconTrophy, IconUser } from './Icons'
import { THEMES, drawRanking } from './ShareRanking'

// Pop-up de novidade pro app inteiro (aparece 1 vez por pessoa), em 2 partes:
// 1) chegaram os comentários  2) compartilhar o ranking.
// No ar pra todo mundo (1 vez por pessoa). O link ?preview=comentarios mostra de novo, abrindo no perfil.
const LIVE = true
const ID = 'comentarios'
const seenKey = (u: string) => `br_announce_${ID}_${u}`

const EXAMPLES = [
  { user: 'ratao', college: 'Unicamp', q: 23, text: 'Isso aí é água com gás né 😂', likes: 41 },
  { user: 'ceva_gelada', college: 'USP', q: 12, text: 'Quarta-feira e já tá assim?', likes: 17 },
  { user: 'bebum', college: 'PUC-Campinas', q: 7, text: 'Copo americano raiz 👏', likes: 9 },
  { user: 'xoxinha', college: 'Unicamp', q: 3, text: 'Primeira do dia ou décima?', likes: 4 },
  { user: 'pinguço', college: 'Mackenzie', q: 15, text: 'Saideira é a décima, né?', likes: 2 },
]

// Parte 1: mini tela de comentários (foto pequena em cima, lista igual a da Arena), com comentário novo entrando
function DemoComments() {
  const [list, setList] = useState(() => EXAMPLES.slice(0, 3).map((c, k) => ({ ...c, k, liked: false })))
  useEffect(() => {
    let i = 3, alive = true
    const tick = () => {
      if (!alive) return
      setList((l) => {
        const ex = EXAMPLES[i % EXAMPLES.length], k = i++
        return [{ ...ex, k, likes: 0, liked: false }, ...l].slice(0, 3)
      })
      window.setTimeout(() => alive && setList((l) => l.map((c, n) => (n === 1 ? { ...c, likes: c.likes + 1, liked: true } : c))), 1100)
    }
    const t = window.setInterval(tick, 2600)
    return () => { alive = false; clearInterval(t) }
  }, [])
  return (
    <div className="ann2__demo ann2__demo--comments">
      <div className="ann2__photo"><img src="/rat-hero.jpg" alt="" /></div>
      <div className="ann2__sheet">
        <p className="ann2__sheet-title">Comentários</p>
        <AnimatePresence initial={false}>
          {list.map((c) => (
            <motion.div key={c.k} layout="position" className="ann2__row"
              initial={{ opacity: 0, y: -14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.35, ease: 'easeOut' }}>
              <Avatar url={null} name={c.user} size={24} />
              <div className="ann2__row-body">
                <p className="ann2__meta"><b>@{c.user}</b> · {c.college} · <span className="txt-quente">{c.q} <IconThumbUp size={9} color="currentColor" fill="none" /></span></p>
                <p className="ann2__text">{c.text}</p>
              </div>
              <span className={`ann2__heart ${c.liked ? 'is-on' : ''}`}>
                <motion.span key={c.likes} initial={c.liked ? { scale: 1.6 } : false} animate={{ scale: 1 }} transition={{ duration: 0.35 }} style={{ display: 'inline-flex' }}>
                  <IconHeart size={13} filled={c.liked} />
                </motion.span>
                <small>{c.likes}</small>
              </span>
            </motion.div>
          ))}
        </AnimatePresence>
        <div className="ann2__compose">Comenta aí…</div>
      </div>
    </div>
  )
}

const DEMO_USERS: User[] = [
  ['ratao', 'USP', 120.5, 23], ['ceva_gelada', 'PUC-Campinas', 88, 12], ['bebum', 'Unicamp', 40, 7],
  ['xoxinha', 'Mackenzie', 22.1, 3], ['pinguço', 'USP', 10, 1], ['voce', 'Unicamp', 5, 4],
].map(([username, college, points, quentes], i) => ({
  id: `d${i}`, username: username as string, college: college as string, avatar_url: null, cover: 'rat', created_at: '',
  posts: 3, quentes: quentes as number, geladas: 0, points: points as number, rank: i + 1,
}))

// Parte 2 (rápida): dedinho entra no app → Ranking → botão verde → escolhe a cor → Compartilhar
type Scene = 'arena' | 'ranking' | 'share' | 'sent'
const STEPS: { at: number; finger: [number, number]; tap?: boolean; scene?: Scene; pink?: boolean }[] = [
  { at: 0, finger: [50, 60], scene: 'arena', pink: false },
  { at: 350, finger: [17, 93] },
  { at: 700, finger: [17, 93], tap: true, scene: 'ranking' },
  { at: 1150, finger: [87, 17] },
  { at: 1500, finger: [87, 17], tap: true, scene: 'share' },
  { at: 1950, finger: [50, 83] },
  { at: 2300, finger: [50, 83], tap: true, pink: true },
  { at: 2850, finger: [74, 93] },
  { at: 3200, finger: [74, 93], tap: true, scene: 'sent' },
]
const LOOP = 4600

function DemoShare() {
  const [img, setImg] = useState('')
  const [imgPink, setImgPink] = useState('')
  const [pink, setPink] = useState(false)
  const [scene, setScene] = useState<Scene>('arena')
  const [finger, setFinger] = useState<[number, number]>([50, 60])
  const [tap, setTap] = useState(0)
  useEffect(() => {
    const urls: string[] = []
    drawRanking(DEMO_USERS, DEMO_USERS, null, 'd5')
      .then((b) => { urls.push(URL.createObjectURL(b)); setImg(urls[0]); return drawRanking(DEMO_USERS, DEMO_USERS, null, 'd5', THEMES[2]) })
      .then((b) => { urls.push(URL.createObjectURL(b)); setImgPink(urls[1]) }).catch(() => {})
    return () => urls.forEach((u) => URL.revokeObjectURL(u))
  }, [])
  useEffect(() => {
    let alive = true
    const timers: number[] = []
    const run = () => {
      STEPS.forEach((s) => timers.push(window.setTimeout(() => {
        if (!alive) return
        setFinger(s.finger)
        if (s.tap) setTap((n) => n + 1)
        if (s.scene) setScene(s.scene)
        if (s.pink !== undefined) setPink(s.pink)
      }, s.at)))
      timers.push(window.setTimeout(() => alive && run(), LOOP))
    }
    run()
    return () => { alive = false; timers.forEach(clearTimeout) }
  }, [])

  const nav = (on: 'ranking' | 'arena') => (
    <div className="ann2__nav">
      <span className={on === 'ranking' ? 'is-on' : ''}><IconTrophy size={13} />Ranking</span>
      <span className={on === 'arena' ? 'is-on' : ''}><IconCamera size={13} />Postar</span>
      <span><IconUser size={13} />Perfil</span>
    </div>
  )

  return (
    <div className="ann2__demo ann2__demo--share">
      <AnimatePresence initial={false}>
        {scene === 'arena' && (
          <motion.div key="arena" className="ann2__scene ann2__scene--arena" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
            <img src="/rat-hero.jpg" alt="" />
            <p className="ann2__arena-q">E aí, tá <b className="txt-gelada">xoxa</b> ou <b className="txt-quente">no ponto</b>?</p>
            {nav('arena')}
          </motion.div>
        )}
        {scene === 'ranking' && (
          <motion.div key="ranking" className="ann2__scene ann2__scene--ranking" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
            <p className="ann2__rk-title">Ranking</p>
            <span className="ann2__rk-btn">{img && <img src={img} alt="" />}<small>Compartilhar</small></span>
            <div className="ann2__podium">
              {[1, 0, 2].map((i) => <span key={i} className={`p${i}`}><Avatar url={null} name={DEMO_USERS[i].username} size={i === 0 ? 30 : 24} /><i /></span>)}
            </div>
            {DEMO_USERS.slice(3, 6).map((u, k) => (
              <div key={u.id} className={`ann2__rk-row ${u.id === 'd5' ? 'is-me' : ''}`}><b>{k + 4}º</b><Avatar url={null} name={u.username} size={16} /><span>@{u.username}</span><em>{u.points}</em></div>
            ))}
            {nav('ranking')}
          </motion.div>
        )}
        {(scene === 'share' || scene === 'sent') && (
          <motion.div key="share" className="ann2__scene ann2__scene--share" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
            {img && <img src={pink && imgPink ? imgPink : img} alt="" />}
            <div className="ann2__colors">
              {THEMES.map((t, i) => <i key={t.id} className={(pink ? i === 2 : i === 0) ? 'is-on' : ''} style={{ background: `linear-gradient(135deg, ${t.bg[0]}, ${t.bg[2]})`, borderColor: t.accent }} />)}
            </div>
            <div className="ann2__share-btns"><span>Voltar</span><span className="is-go">Compartilhar</span></div>
            <AnimatePresence>
              {scene === 'sent' && (
                <motion.div className="ann2__sent" style={{ x: "-50%", y: "-50%" }} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
                  Mandou pros amigos 🍻
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
      <motion.span className="ann2__finger" animate={{ left: `${finger[0]}%`, top: `${finger[1]}%` }} transition={{ duration: 0.32, ease: [0.4, 0, 0.2, 1] }}>
        <motion.i key={tap} initial={tap ? { scale: 0.6 } : false} animate={{ scale: 1 }} transition={{ duration: 0.3 }} />
      </motion.span>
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
  const [page, setPage] = useState(0)

  useEffect(() => { if (preview) setTab('profile') }, []) // eslint-disable-line react-hooks/exhaustive-deps
  if (!open) return null

  const close = (go?: 'ranking') => {
    buzz(8)
    if (!preview) localStorage.setItem(seenKey(user), '1')
    else history.replaceState(null, '', location.pathname)
    setOpen(false)
    if (go) setTab(go)
  }

  return (
    <motion.div className="announce" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }}>
      <motion.div className="announce__card ann2" onClick={(e) => e.stopPropagation()}
        initial={{ y: 30, scale: 0.94 }} animate={{ y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 320, damping: 26 }}>
        {preview && <span className="announce__tag">PREVIEW · só você está vendo</span>}
        <AnimatePresence mode="wait" initial={false}>
          {page === 0 ? (
            <motion.div key="p0" initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} transition={{ duration: 0.22 }}>
              <DemoComments />
              <div className="ann2__body">
                <h2>Chegaram os comentários 💬</h2>
                <p>Toca no 💬 de qualquer foto da Arena.</p>
                <motion.button className="btn btn--block ann2__next" whileTap={{ scale: 0.97 }} onClick={() => { buzz(8); setPage(1) }}>Próximo</motion.button>
              </div>
            </motion.div>
          ) : (
            <motion.div key="p1" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 30 }} transition={{ duration: 0.22 }}>
              <DemoShare />
              <div className="ann2__body">
                <h2>Compartilha seu ranking 📸</h2>
                <p>No Ranking, toca no botão verde do canto.</p>
                <motion.button className="btn btn--block ann2__next" whileTap={{ scale: 0.97 }} onClick={() => close('ranking')}>Bora 🍺</motion.button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <div className="ann2__dots"><i className={page === 0 ? 'is-on' : ''} /><i className={page === 1 ? 'is-on' : ''} /></div>
      </motion.div>
    </motion.div>
  )
}
