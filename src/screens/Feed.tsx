import { AnimatePresence, motion } from 'framer-motion'
import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../lib/api'
import { useStore } from '../lib/store'
import { buzz } from '../lib/haptics'
import { timeAgo } from '../lib/time'
import type { Post } from '../lib/types'
import { Avatar } from '../components/Avatar'
import { Spinner } from '../components/BeerLoader'
import { PostComments } from '../components/PostComments'
import { IconChat, IconShare, IconThumbDown, IconThumbUp } from '../components/Icons'

const SHARE_TEXT = 'Ei, bora tomar uma aí? 🍺 Vamos ver quem toma mais nas férias! Entra no Beer Rats: https://beerrats.vercel.app'
const SHARE_URL = `https://wa.me/?text=${encodeURIComponent(SHARE_TEXT)}`

// Arena em formato de feed (preview): fotos do Geral de todo mundo, mais novas primeiro
export function Feed() {
  const { session, toast, refreshKey, tab, setArenaCount, refreshArenaCount } = useStore()
  const [posts, setPosts] = useState<Post[] | null>(null)
  const [end, setEnd] = useState(false)
  const [chat, setChat] = useState<Post | null>(null)
  const loading = useRef(false)
  const box = useRef<HTMLDivElement>(null)
  const more = useRef<HTMLDivElement>(null)

  const load = useCallback(async (reset: boolean) => {
    if (!session || loading.current) return
    loading.current = true
    try {
      const before = reset ? null : posts?.[posts.length - 1]?.created_at ?? null
      const d = await api.feedGeral(session.token, before, 12)
      const list = Array.isArray(d) ? d : []
      setEnd(list.length < 12)
      setPosts((cur) => {
        if (reset || !cur) return list
        const have = new Set(cur.map((p) => p.id))
        return [...cur, ...list.filter((p) => !have.has(p.id))]
      })
    } catch (e) {
      setPosts((cur) => cur ?? [])
      toast((e as Error).message, 'gelada')
    } finally { loading.current = false }
  }, [session, posts, toast])

  // abre, quando alguém posta, e quando volta pra aba estando no topo
  useEffect(() => { void load(true) }, [session, refreshKey]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (tab === 'arena' && (box.current?.scrollTop ?? 0) < 40) void load(true) }, [tab]) // eslint-disable-line react-hooks/exhaustive-deps

  // rolou até o fim: busca mais
  useEffect(() => {
    const el = more.current
    if (!el || end) return
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) void load(false) }, { root: box.current, rootMargin: '600px' })
    io.observe(el)
    return () => io.disconnect()
  }, [load, end, posts?.length])

  // vota ou troca o voto (no ponto <-> xoxa)
  const vote = (p: Post, ponto: boolean) => {
    const want = ponto ? 'quente' : 'gelada'
    if (!session || p.my_vote === want || p.author.id === session.user.id) return
    buzz(ponto ? [10, 25, 10] : 18)
    const was = p.my_vote
    setPosts((l) => l?.map((x) => x.id === p.id ? {
      ...x, my_vote: want,
      quentes: x.quentes + (ponto ? 1 : 0) - (was === 'quente' ? 1 : 0),
      geladas: x.geladas + (ponto ? 0 : 1) - (was === 'gelada' ? 1 : 0),
    } : x) ?? l)
    if (!was) setArenaCount((n) => Math.max(0, n - 1))
    api.vote(session.token, p.id, ponto).then(() => refreshArenaCount()).catch((e) => {
      toast((e as Error).message, 'gelada')
      setPosts((l) => l?.map((x) => x.id === p.id ? p : x) ?? l)
    })
  }

  return (
    <div className="screen feed">
      <div ref={box} className="screen screen--scroll feed__scroll">
        <header className="feed__head">
          <h1>Beer Rats</h1>
          <a className="share-btn share-btn--side" href={SHARE_URL} target="_blank" rel="noopener noreferrer" aria-label="Chamar a galera no WhatsApp" onClick={() => buzz(8)}>
            <IconShare size={18} />
          </a>
        </header>
        {posts === null ? <div className="feed__load"><Spinner /></div>
          : posts.length === 0 ? <p className="feed__empty">Ninguém postou ainda. Posta a primeira! 🍺</p>
          : posts.map((p) => <FeedPost key={p.id} post={p} me={session?.user.id ?? ''} onVote={(ok) => vote(p, ok)} onChat={() => { buzz(8); setChat(p) }} />)}
        {posts && posts.length > 0 && (
          <div ref={more} className="feed__more">{end ? <span>Você viu tudo 🍻</span> : <Spinner />}</div>
        )}
      </div>

      <AnimatePresence>
        {chat && (
          <motion.div className="sheet-backdrop" onClick={() => setChat(null)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div className="sheet sheet--comments" onClick={(e) => e.stopPropagation()} initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 420, damping: 38 }}>
              <span className="sheet__grip" />
              <h3 className="sheet__title">Comentários · foto de @{chat.author.username}</h3>
              <PostComments postId={chat.id} ownerId={chat.author.id} onLeave={() => setChat(null)} />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function FeedPost({ post: p, me, onVote, onChat }: { post: Post; me: string; onVote: (ponto: boolean) => void; onChat: () => void }) {
  const { openProfile } = useStore()
  const mine = p.author.id === me
  const [pop, setPop] = useState(0)
  const [wide, setWide] = useState(false)
  const lastTap = useRef(0)
  // dois toques na foto = no ponto (igual curtir no Instagram)
  const tap = () => {
    const now = Date.now()
    if (now - lastTap.current < 300) { if (!mine) { onVote(true); setPop(now) } lastTap.current = 0 }
    else lastTap.current = now
  }
  const who = () => { buzz(6); openProfile(p.author.username) }
  return (
    <article className="fpost">
      <div className="fpost__top">
        <button className="fpost__who" onClick={who}>
          <Avatar url={p.author.avatar_url} name={p.author.username} size={34} />
          <span><b>{p.author.username}</b>{p.author.college ? <small>{p.author.college}</small> : null}</span>
        </button>
        <time>{timeAgo(p.created_at)}</time>
      </div>
      <div className={`fpost__img ${wide ? 'is-wide' : ''}`} onClick={tap}>
        <img src={p.image_url} alt="" loading="lazy" draggable={false} onLoad={(e) => setWide(e.currentTarget.naturalWidth > e.currentTarget.naturalHeight)} />
        <AnimatePresence>
          {pop > 0 && (
            <motion.span key={pop} className="fpost__pop" initial={{ scale: 0, opacity: 0 }} animate={{ scale: [0, 1.25, 1], opacity: [0, 1, 1] }} exit={{ scale: 1.4, opacity: 0 }}
              transition={{ duration: 0.45 }} onAnimationComplete={() => setTimeout(() => setPop(0), 350)}>
              <IconThumbUp size={86} />
            </motion.span>
          )}
        </AnimatePresence>
      </div>
      <div className="fpost__bar">
        <motion.button className={`fpost__thumb is-up ${p.my_vote === 'quente' ? 'is-on' : ''}`} disabled={mine} aria-label="No ponto"
          whileTap={{ scale: 0.8 }} animate={p.my_vote === 'quente' ? { scale: [1, 1.3, 1] } : { scale: 1 }} transition={{ duration: 0.3 }} onClick={() => onVote(true)}>
          <IconThumbUp size={26} /><b>{p.quentes}</b>
        </motion.button>
        <motion.button className={`fpost__thumb is-down ${p.my_vote === 'gelada' ? 'is-on' : ''}`} disabled={mine} aria-label="Xoxa"
          whileTap={{ scale: 0.8 }} animate={p.my_vote === 'gelada' ? { scale: [1, 1.3, 1] } : { scale: 1 }} transition={{ duration: 0.3 }} onClick={() => onVote(false)}>
          <IconThumbDown size={26} /><b>{p.geladas}</b>
        </motion.button>
        <motion.button className="fpost__chat" whileTap={{ scale: 0.85 }} onClick={onChat} aria-label="Comentários"><IconChat size={24} /></motion.button>
        {mine && <span className="fpost__mine">📸 Sua foto</span>}
      </div>
      {p.caption && <p className="fpost__cap"><b onClick={who}>{p.author.username}</b> {p.caption}</p>}
      <button className="fpost__more" onClick={onChat}>Ver comentários</button>
    </article>
  )
}
