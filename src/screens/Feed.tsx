import { motion } from 'framer-motion'
import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../lib/api'
import { useStore } from '../lib/store'
import type { Post } from '../lib/types'
import { PostCard } from '../components/PostCard'
import { Spinner } from '../components/BeerLoader'
import { IconRefresh } from '../components/Icons'

const PAGE = 10

export function Feed() {
  const { session, refreshKey } = useStore()
  const [posts, setPosts] = useState<Post[]>([])
  const [loading, setLoading] = useState(true)
  const [end, setEnd] = useState(false)
  const [spin, setSpin] = useState(0)
  const sentinel = useRef<HTMLDivElement>(null)
  const busy = useRef(false)

  const load = useCallback(async (reset: boolean) => {
    if (busy.current) return
    busy.current = true
    setLoading(true)
    try {
      const offset = reset ? 0 : posts.length
      const data = await api.feed(session?.token ?? null, 'recent', PAGE, offset)
      setPosts((p) => (reset ? data : [...p, ...data.filter((d) => !p.some((x) => x.id === d.id))]))
      setEnd(data.length < PAGE)
    } catch {
      /* mantém o que tem */
    } finally {
      busy.current = false
      setLoading(false)
    }
  }, [posts.length, session?.token])

  useEffect(() => { load(true) }, [refreshKey]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const el = sentinel.current
    if (!el) return
    const io = new IntersectionObserver((e) => e[0].isIntersecting && !end && !busy.current && posts.length > 0 && load(false), { rootMargin: '600px' })
    io.observe(el)
    return () => io.disconnect()
  }, [load, end, posts.length])

  return (
    <div className="screen screen--scroll">
      <header className="topbar">
        <div className="topbar__brand">
          <img src="/icons/icon-64.png" alt="" />
          <h1>Beer Rats</h1>
        </div>
        <motion.button className="icon-btn" onClick={() => { setSpin((s) => s + 1); load(true) }} animate={{ rotate: spin * 360 }} transition={{ duration: 0.6 }} aria-label="Atualizar">
          <IconRefresh size={20} />
        </motion.button>
      </header>

      <div className="feed">
        {posts.map((p, i) => <PostCard key={p.id} post={p} index={i} />)}
        {!loading && posts.length === 0 && (
          <Empty title="O bar tá vazio" text="Seja o primeiro rato a postar um chopp. Toca no + aí embaixo 🍺" />
        )}
        <div ref={sentinel} />
        {loading && <Spinner />}
        {end && posts.length > 0 && <p className="feed__end">Acabou a rodada 🍻</p>}
      </div>
    </div>
  )
}

export function Empty({ title, text }: { title: string; text: string }) {
  return (
    <motion.div className="empty" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}>
      <motion.img src="/rat-square.jpg" alt="" animate={{ rotate: [0, -6, 6, 0], y: [0, -4, 0] }} transition={{ duration: 2.4, repeat: Infinity }} />
      <h3>{title}</h3>
      <p>{text}</p>
    </motion.div>
  )
}
