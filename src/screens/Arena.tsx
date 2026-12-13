import { AnimatePresence, animate, motion, useMotionValue, useTransform, type PanInfo } from 'framer-motion'
import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../lib/api'
import { useStore } from '../lib/store'
import type { Post } from '../lib/types'
import { buzz } from '../lib/haptics'
import { Avatar } from '../components/Avatar'
import { Spinner } from '../components/BeerLoader'
import { IconThumbFire, IconThumbIce } from '../components/Icons'
import { Empty } from './Feed'

type Dir = 'quente' | 'gelada'

export function Arena() {
  const { session, toast, refreshKey } = useStore()
  const [queue, setQueue] = useState<Post[] | null>(null)
  const [exitDir, setExitDir] = useState<Dir>('quente')
  const [burst, setBurst] = useState<{ id: number; dir: Dir } | null>(null)
  const voted = useRef(new Set<string>())
  const fetching = useRef(false)

  const fetchMore = useCallback(async () => {
    if (!session || fetching.current) return
    fetching.current = true
    try {
      const data = await api.arena(session.token, 15)
      setQueue((q) => {
        const cur = q ?? []
        return [...cur, ...data.filter((d) => !voted.current.has(d.id) && !cur.some((c) => c.id === d.id))]
      })
    } catch {
      setQueue((q) => q ?? [])
    } finally {
      fetching.current = false
    }
  }, [session])

  useEffect(() => { fetchMore() }, [refreshKey]) // eslint-disable-line react-hooks/exhaustive-deps

  const vote = (dir: Dir) => {
    if (!session || !queue?.length) return
    const post = queue[0]
    voted.current.add(post.id)
    setExitDir(dir)
    setBurst({ id: Date.now(), dir })
    buzz(dir === 'quente' ? [12, 30, 12] : 25)
    setQueue((q) => (q ?? []).slice(1))
    api.vote(session.token, post.id, dir === 'quente')
      .then(() => dir === 'quente' && toast(`+2 pontos pro @${post.author.username} 🔥`, 'quente'))
      .catch((e) => toast((e as Error).message, 'gelada'))
    if (queue.length <= 4) fetchMore()
  }

  return (
    <div className="screen arena">
      <header className="arena__head">
        <h1>Arena</h1>
        <p>Essa foto tá <b className="txt-quente">quente</b> ou <b className="txt-gelada">gelada</b>?</p>
      </header>

      <div className="arena__stack">
        {queue === null ? (
          <Spinner />
        ) : queue.length === 0 ? (
          <Empty title="Você zerou o bar 🍻" text="Já votou em todas as fotos. Toca no + e posta a sua!" />
        ) : (
          <AnimatePresence custom={exitDir}>
            {queue.slice(0, 3).reverse().map((p) => (
              <SwipeCard key={p.id} post={p} depth={queue.indexOf(p)} onVote={vote} />
            ))}
          </AnimatePresence>
        )}
        <AnimatePresence>
          {burst && (
            <motion.div key={burst.id} className="burst"
              initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: [0.4, 1.3, 1.1], opacity: [0, 1, 0] }} transition={{ duration: 0.7 }}
              onAnimationComplete={() => setBurst(null)}>
              {burst.dir === 'quente' ? <IconThumbFire size={110} /> : <IconThumbIce size={110} />}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="arena__actions">
        <motion.button className="vote vote--gelada" onClick={() => vote('gelada')} whileTap={{ scale: 0.86 }} disabled={!queue?.length} aria-label="Gelada">
          <IconThumbIce size={46} />
          <span>Gelada</span>
        </motion.button>
        <div className="arena__center" />
        <motion.button className="vote vote--quente" onClick={() => vote('quente')} whileTap={{ scale: 0.86 }} disabled={!queue?.length} aria-label="Quente">
          <IconThumbFire size={46} />
          <span>Quente</span>
        </motion.button>
      </div>
    </div>
  )
}

function SwipeCard({ post, depth, onVote }: { post: Post; depth: number; onVote: (d: Dir) => void }) {
  const x = useMotionValue(0)
  const rotate = useTransform(x, [-220, 220], [-16, 16])
  const quenteOpacity = useTransform(x, [20, 110], [0, 1])
  const geladaOpacity = useTransform(x, [-110, -20], [1, 0])
  const top = depth === 0

  const onDragEnd = (_: unknown, info: PanInfo) => {
    const power = info.offset.x + info.velocity.x * 0.25
    if (power > 120) onVote('quente')
    else if (power < -120) onVote('gelada')
    else animate(x, 0, { type: 'spring', stiffness: 500, damping: 30 })
  }

  return (
    <motion.div
      className="card"
      style={{ x, rotate, zIndex: 10 - depth }}
      drag={top ? 'x' : false}
      dragElastic={0.9}
      dragMomentum={false}
      onDragEnd={onDragEnd}
      initial={{ scale: 0.9, y: 30, opacity: 0 }}
      animate={{ scale: 1 - depth * 0.05, y: depth * 14, opacity: depth > 1 ? 0.6 : 1 }}
      exit="exit"
      variants={{
        exit: (dir: Dir) => ({
          x: dir === 'quente' ? 520 : -520,
          rotate: dir === 'quente' ? 28 : -28,
          opacity: 0,
          transition: { duration: 0.38, ease: [0.4, 0, 0.2, 1] },
        }),
      }}
      transition={{ type: 'spring', stiffness: 260, damping: 26 }}
    >
      <img src={post.image_url} alt="" draggable={false} />
      <div className="card__shade" />
      {top && (
        <>
          <motion.div className="stamp stamp--quente" style={{ opacity: quenteOpacity }}>QUENTE 🔥</motion.div>
          <motion.div className="stamp stamp--gelada" style={{ opacity: geladaOpacity }}>GELADA 🧊</motion.div>
        </>
      )}
      <div className="card__info">
        <div className="card__author">
          <Avatar url={post.author.avatar_url} name={post.author.username} size={34} ring />
          <div>
            <strong>@{post.author.username}</strong>
            <span>{post.author.college}</span>
          </div>
        </div>
        {post.caption && <p>{post.caption}</p>}
      </div>
    </motion.div>
  )
}
