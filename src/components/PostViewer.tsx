import { motion } from 'framer-motion'
import { api } from '../lib/api'
import { useStore } from '../lib/store'
import type { Post } from '../lib/types'
import { timeAgo } from '../lib/time'
import { IconThumbDown, IconThumbUp, IconTrash, IconX } from './Icons'

export function PostViewer({ post, onClose, onDeleted }: { post: Post; onClose: () => void; onDeleted?: () => void }) {
  const { session, toast, bump, ask } = useStore()
  const mine = session?.user.id === post.author.id

  const del = async () => {
    if (!session) return
    if (!(await ask({ title: 'Excluir essa foto?', text: 'Você perde os pontos dela.', ok: 'Excluir', danger: true }))) return
    try {
      await api.deletePost(session.token, post.id)
      toast('Foto apagada', 'info')
      bump()
      onDeleted?.()
      onClose()
    } catch (e) {
      toast((e as Error).message, 'gelada')
    }
  }

  return (
    <motion.div className="viewer" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div className="viewer__inner" initial={{ scale: 0.85, y: 30 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.9, y: 20 }} transition={{ type: 'spring', stiffness: 300, damping: 28 }} onClick={(e) => e.stopPropagation()}>
        <img src={post.image_url} alt="" />
        <div className="viewer__meta">
          <div className="post__stats">
            <span className="stat stat--quente"><IconThumbUp size={16} /> {post.quentes} no ponto</span>
            <span className="stat stat--gelada"><IconThumbDown size={16} /> {post.geladas} {post.geladas === 1 ? 'xoxa' : 'xoxas'}</span>
            <span className="viewer__time">{timeAgo(post.created_at)}</span>
          </div>
          {post.caption && <p>{post.caption}</p>}
        </div>
        <div className="viewer__actions">
          {mine && <button className="icon-btn icon-btn--danger" onClick={del} aria-label="Apagar"><IconTrash size={20} /></button>}
          <button className="icon-btn" onClick={onClose} aria-label="Fechar"><IconX size={20} /></button>
        </div>
      </motion.div>
    </motion.div>
  )
}
