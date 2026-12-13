import { motion } from 'framer-motion'
import type { Post } from '../lib/types'
import { timeAgo } from '../lib/time'
import { useStore } from '../lib/store'
import { Avatar } from './Avatar'
import { IconFlame, IconSnow } from './Icons'

export function PostCard({ post, index = 0 }: { post: Post; index?: number }) {
  const { openProfile } = useStore()
  return (
    <motion.article
      className="post"
      initial={{ opacity: 0, y: 40 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-40px' }}
      transition={{ type: 'spring', stiffness: 180, damping: 24, delay: Math.min(index, 3) * 0.05 }}
    >
      <header className="post__head" onClick={() => openProfile(post.author.username)}>
        <Avatar url={post.author.avatar_url} name={post.author.username} size={38} ring />
        <div className="post__who">
          <strong>@{post.author.username}</strong>
          <span>{post.author.college} · {timeAgo(post.created_at)}</span>
        </div>
      </header>
      <div className="post__img">
        <img src={post.image_url} alt={post.caption ?? ''} loading="lazy" />
        {post.my_vote && (
          <span className={`post__myvote post__myvote--${post.my_vote}`}>
            você deu {post.my_vote === 'gelada' ? 'gelada 🧊' : 'quente 🔥'}
          </span>
        )}
      </div>
      <footer className="post__foot">
        <div className="post__stats">
          <span className="stat stat--gelada"><IconSnow size={16} /> {post.geladas} {post.geladas === 1 ? 'gelada' : 'geladas'}</span>
          <span className="stat stat--quente"><IconFlame size={16} /> {post.quentes}</span>
        </div>
        {post.caption && (
          <p className="post__caption"><strong>@{post.author.username}</strong> {post.caption}</p>
        )}
      </footer>
    </motion.article>
  )
}
