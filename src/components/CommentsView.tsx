import { AnimatePresence, animate, motion, useMotionValue } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import type { Post, PostComment } from '../lib/types'
import { buzz } from '../lib/haptics'
import { timeAgo } from '../lib/time'
import { Avatar } from './Avatar'
import { IconHeart, IconThumbUp, IconX } from './Icons'

// Ordem: mais curtidos no topo (desempate: mais novo). Igual Instagram, não reordena enquanto a lista está aberta.
export const byLikes = (a: PostComment, b: PostComment) =>
  (b.likes ?? 0) - (a.likes ?? 0) || +new Date(b.created_at) - +new Date(a.created_at)

// Comentário que aparece na foto: o mais curtido
export function TopComment({ comments, onOpen }: { comments: PostComment[]; onOpen: () => void }) {
  const c = [...comments].sort(byLikes)[0]
  return (
    <button className="topc" onPointerDownCapture={(e) => e.stopPropagation()} onClick={onOpen}>
      <span className="topc__row">
        <Avatar url={c.author.avatar_url} name={c.author.username} size={22} />
        <span className="topc__txt"><b>@{c.author.username}</b> {c.body}</span>
        {!!c.likes && <span className="topc__likes"><IconHeart size={13} filled /> {c.likes}</span>}
      </span>
      {comments.length > 1 && <span className="topc__more">Ver os {comments.length} comentários</span>}
    </button>
  )
}

// Tela de comentários: a foto encolhe lá pra cima e a lista aparece embaixo
export function CommentsView({ post, comments, me, onClose, onLike, onCompose }: {
  post: Post
  comments: PostComment[]
  me: string
  onClose: () => void
  onLike: (id: string, like: boolean) => void
  onCompose: () => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<{ w: number; h: number } | null>(null)
  useEffect(() => { const r = box.current!.getBoundingClientRect(); setSize({ w: r.width, h: r.height }) }, [])

  // ordem fixa enquanto aberta; comentário novo entra no topo
  const [order, setOrder] = useState(() => [...comments].sort(byLikes).map((c) => c.id))
  useEffect(() => {
    setOrder((o) => {
      const ids = new Set(comments.map((c) => c.id))
      const fresh = comments.filter((c) => !o.includes(c.id)).map((c) => c.id)
      if (fresh.length) requestAnimationFrame(() => listRef.current?.scrollTo({ top: 0, behavior: 'smooth' }))
      return [...fresh.reverse(), ...o.filter((id) => ids.has(id))]
    })
  }, [comments])
  const byId = new Map(comments.map((c) => [c.id, c]))
  const list = order.map((id) => byId.get(id)!).filter(Boolean)

  // Só sai se o gesto COMEÇAR com a lista já no topo: rolar até o topo trava;
  // daí um novo puxão pra baixo (curtinho) fecha e volta pra foto.
  const pull = useMotionValue(0)
  const sheetRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = sheetRef.current, list = listRef.current
    if (!el || !list) return
    let y0 = 0, t0 = 0, armed = false, pulling = false
    const start = (e: TouchEvent) => {
      y0 = e.touches[0].clientY; t0 = e.timeStamp; pulling = false
      armed = !list.contains(e.target as Node) || list.scrollTop <= 0
    }
    const move = (e: TouchEvent) => {
      if (!armed) return
      const dy = e.touches[0].clientY - y0
      if (!pulling) {
        if (dy > 4) pulling = true
        else { if (dy < -4) armed = false; return }
      }
      e.preventDefault()
      pull.set(Math.max(0, e.touches[0].clientY - y0))
    }
    const end = (e: TouchEvent) => {
      if (!pulling) return
      pulling = false
      const d = pull.get(), v = d / Math.max(1, e.timeStamp - t0)
      if (d > 40 || (d > 12 && v > 0.35)) { buzz(8); onClose() }
      else animate(pull, 0, { type: 'spring', stiffness: 500, damping: 34 })
    }
    el.addEventListener('touchstart', start, { passive: true })
    el.addEventListener('touchmove', move, { passive: false })
    el.addEventListener('touchend', end)
    el.addEventListener('touchcancel', end)
    return () => { el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move); el.removeEventListener('touchend', end); el.removeEventListener('touchcancel', end) }
  }, [size, onClose, pull])

  const photoH = size ? Math.round(size.h * 0.34) : 0
  return (
    <div className="cview" ref={box}>
      {size && (
        <>
          <motion.div className="cview__top" onClick={onClose}
            initial={{ height: size.h }} animate={{ height: photoH }} exit={{ height: size.h, transition: { duration: 0.28, ease: [0.4, 0, 0.2, 1] } }}
            transition={{ duration: 0.34, ease: [0.3, 0, 0.2, 1] }}>
            <motion.img src={post.image_url} alt=""
              initial={{ width: size.w, height: size.h, borderRadius: 0 }}
              animate={{ width: Math.round(photoH * 0.75), height: photoH - 16, borderRadius: 14 }}
              exit={{ width: size.w, height: size.h, borderRadius: 0, transition: { duration: 0.28, ease: [0.4, 0, 0.2, 1] } }}
              transition={{ duration: 0.34, ease: [0.3, 0, 0.2, 1] }} />
          </motion.div>
          {/* fundo marrom: some de baixo pra cima junto com a foto voltando (nunca mostra a foto de trás) */}
          <motion.div className="cview__backdrop"
            initial={{ top: size.h }} animate={{ top: photoH }}
            exit={{ top: size.h, transition: { duration: 0.28, ease: [0.4, 0, 0.2, 1] } }}
            transition={{ duration: 0.34, ease: [0.3, 0, 0.2, 1] }} />
          <motion.div className="cview__pullwrap" style={{ y: pull }}>
          <motion.div className="cview__sheet" ref={sheetRef} style={{ top: photoH }}
            initial={{ y: size.h }} animate={{ y: 0 }} exit={{ y: size.h, transition: { duration: 0.26 } }}
            transition={{ duration: 0.34, ease: [0.3, 0, 0.2, 1] }}>
            <div className="cview__inner">
            <div className="cview__head">
              <span className="sheet__grip" />
              <h3>Comentários</h3>
              <button className="cview__x" onClick={onClose} aria-label="Fechar"><IconX size={20} /></button>
            </div>
            <div className="cview__list" ref={listRef}>
              {list.length === 0 && <p className="cview__empty">Ninguém comentou ainda. Fala aí 🍺</p>}
              <AnimatePresence initial={false}>
                {list.map((c) => <Row key={c.id} c={c} mine={c.author.id === me} onLike={onLike} />)}
              </AnimatePresence>
            </div>
            <button className="cview__compose" onClick={onCompose}>
              <span>Comenta aí…</span>
            </button>
            </div>
          </motion.div>
          </motion.div>
        </>
      )}
    </div>
  )
}

function Row({ c, onLike }: { c: PostComment; mine: boolean; onLike: (id: string, like: boolean) => void }) {
  const lastTap = useRef(0)
  const [pop, setPop] = useState(0)
  const like = (v: boolean) => { buzz(v ? [8, 20, 8] : 6); onLike(c.id, v); if (v) setPop((n) => n + 1) }
  const tap = () => {
    const now = Date.now()
    if (now - lastTap.current < 300) { if (!c.liked) like(true); else setPop((n) => n + 1); lastTap.current = 0 }
    else lastTap.current = now
  }
  const college = c.author.college?.trim()
  return (
    <motion.div className="crow" layout="position" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.22 }} onClick={tap}>
      <Avatar url={c.author.avatar_url} name={c.author.username} size={34} />
      <div className="crow__main">
        <span className="crow__meta">
          <b>@{c.author.username}</b>
          {college && <> · {college}</>}
          {' · '}<span className="txt-quente crow__ponto">{c.author.quentes ?? 0} <IconThumbUp size={13} color="currentColor" fill="none" /></span>
          <i> · {timeAgo(c.created_at)}</i>
        </span>
        <p>{c.body}</p>
      </div>
      <button className={`crow__heart ${c.liked ? 'is-on' : ''}`} onClick={(e) => { e.stopPropagation(); like(!c.liked) }} aria-label="Curtir">
        <motion.span key={pop} initial={pop ? { scale: 1.5 } : false} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 14 }}>
          <IconHeart size={18} filled={!!c.liked} />
        </motion.span>
        <small>{c.likes ?? 0}</small>
      </button>
    </motion.div>
  )
}
