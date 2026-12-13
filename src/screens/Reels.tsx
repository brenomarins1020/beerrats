import { motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { api } from '../lib/api'
import { useStore } from '../lib/store'
import type { Post } from '../lib/types'
import { timeAgo } from '../lib/time'
import { Avatar } from '../components/Avatar'
import { Spinner } from '../components/BeerLoader'
import { IconFlame, IconSnow } from '../components/Icons'
import { Empty } from './Feed'

export function Reels() {
  const { session, refreshKey } = useStore()
  const [posts, setPosts] = useState<Post[] | null>(null)
  const [active, setActive] = useState(0)
  const wrap = useRef<HTMLDivElement>(null)

  const { tab } = useStore()
  useEffect(() => {
    if (tab !== 'reels') return
    api.feed(session?.token ?? null, 'hot', 40, 0).then(setPosts).catch(() => setPosts((p) => p ?? []))
  }, [refreshKey, session?.token, tab])

  const onScroll = () => {
    const el = wrap.current
    if (el) setActive(Math.round(el.scrollTop / el.clientHeight))
  }

  if (!posts) return <div className="screen reels reels--loading"><Spinner /></div>
  if (posts.length === 0) return <div className="screen reels"><Empty title="Sem reels ainda" text="Vai na Arena, toca no + e posta a primeira 🍻" /></div>

  return (
    <div className="screen reels" ref={wrap} onScroll={onScroll}>
      <div className="reels__title">Reels 🔥</div>
      {posts.map((p, i) => <Reel key={p.id} post={p} active={tab === 'reels' && i === active} near={Math.abs(i - active) <= 2} />)}
    </div>
  )
}

function Reel({ post, active, near }: { post: Post; active: boolean; near: boolean }) {
  const { openProfile } = useStore()
  return (
    <section className="reel">
      {near && (
        <>
          <div className="reel__bg" style={{ backgroundImage: `url(${post.image_url})` }} />
          <motion.img
            className="reel__img"
            src={post.image_url}
            alt=""
            animate={active ? { scale: [1, 1.12], x: [0, -10] } : { scale: 1, x: 0 }}
            transition={active ? { duration: 9, ease: 'linear', repeat: Infinity, repeatType: 'reverse' } : { duration: 0.3 }}
          />
        </>
      )}
      <div className="reel__shade" />
      <motion.div className="reel__side" initial={false} animate={active ? { opacity: 1, x: 0 } : { opacity: 0, x: 20 }} transition={{ delay: 0.15 }}>
        <div className="reel__count reel__count--quente"><IconFlame size={26} /><span>{post.quentes}</span></div>
        <div className="reel__count reel__count--gelada"><IconSnow size={26} /><span>{post.geladas}</span></div>
      </motion.div>
      <motion.div className="reel__info" initial={false} animate={active ? { opacity: 1, y: 0 } : { opacity: 0, y: 24 }} transition={{ type: 'spring', stiffness: 200, damping: 24 }}>
        <button className="reel__author" onClick={() => openProfile(post.author.username)}>
          <Avatar url={post.author.avatar_url} name={post.author.username} size={36} ring />
          <div>
            <strong>@{post.author.username}</strong>
            <span>{post.author.college} · {timeAgo(post.created_at)}</span>
          </div>
        </button>
        {post.caption && <p>{post.caption}</p>}
      </motion.div>
    </section>
  )
}
