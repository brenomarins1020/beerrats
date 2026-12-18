import { motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { Avatar } from './Avatar'
import { PostComments } from './PostComments'
import { api } from '../lib/api'
import { useStore } from '../lib/store'
import type { Post } from '../lib/types'
import { timeAgo } from '../lib/time'
import { IconDownload, IconThumbDown, IconThumbUp, IconTrash, IconX } from './Icons'

const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

export function PostViewer({ post, onClose, onDeleted, focusComments }: { post: Post; onClose: () => void; onDeleted?: () => void; focusComments?: boolean }) {
  const inner = useRef<HTMLDivElement>(null)
  // Vindo de uma notificação de comentário: desce sozinho até os comentários
  useEffect(() => {
    if (!focusComments) return
    const t = setTimeout(() => inner.current?.querySelector('.pcomments__title')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 650)
    return () => clearTimeout(t)
  }, [focusComments, post.id])
  const { session, toast, bump, ask, openProfile } = useStore()
  const mine = session?.user.id === post.author.id
  // Salvar na galeria: baixa a foto já ao abrir, pra o toque abrir o "Salvar Imagem" na hora
  const file = useRef<File | null>(null)
  useEffect(() => {
    if (!mine) return
    fetch(post.image_url).then((r) => r.blob()).then((b) => { file.current = new File([b], `beer-rats-${post.id.slice(0, 8)}.jpg`, { type: b.type || 'image/jpeg' }) }).catch(() => {})
  }, [mine, post.image_url, post.id])
  const save = async () => {
    const f = file.current
    if (f && isIOS && navigator.canShare?.({ files: [f] })) {
      try { await navigator.share({ files: [f] }) } catch { /* cancelou */ }
      return
    }
    const url = f ? URL.createObjectURL(f) : post.image_url
    const a = document.createElement('a'); a.href = url; a.download = f?.name ?? 'beer-rats.jpg'; document.body.appendChild(a); a.click(); a.remove()
    if (f) setTimeout(() => URL.revokeObjectURL(url), 4000)
    toast('Foto salva 📸', 'quente')
  }
  type Voter = { username: string; avatar_url: string | null; ponto: boolean }
  const [voters, setVoters] = useState<Voter[] | null>(null)
  // Na minha foto, mostra quem deu no ponto e quem deu xoxa
  useEffect(() => {
    if (!mine || !session) return
    api.postVotes(session.token, post.id).then((v) => setVoters(Array.isArray(v) ? v : [])).catch(() => setVoters([]))
  }, [mine, session, post.id])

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
      <motion.div ref={inner} className="viewer__inner viewer__inner--mine" initial={{ scale: 0.85, y: 30 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.9, y: 20 }} transition={{ type: 'spring', stiffness: 300, damping: 28 }} onClick={(e) => e.stopPropagation()}>
        <img src={post.image_url} alt="" />
        <div className="viewer__meta">
          <div className="post__stats">
            <span className="stat stat--quente"><IconThumbUp size={16} /> {post.quentes} no ponto</span>
            <span className="stat stat--gelada"><IconThumbDown size={16} /> {post.geladas} {post.geladas === 1 ? 'xoxa' : 'xoxas'}</span>
            <span className="viewer__time">{timeAgo(post.created_at)}</span>
          </div>
          {post.caption && <p>{post.caption}</p>}
          {mine && (
            <div className="voters">
              {voters === null ? <p className="voters__empty">Carregando votos…</p> : voters.length === 0 ? <p className="voters__empty">Ninguém votou ainda</p> : (
                (['ponto', 'xoxa'] as const).map((k) => {
                  const list = voters.filter((v) => v.ponto === (k === 'ponto'))
                  if (!list.length) return null
                  return (
                    <div key={k} className="voters__group">
                      <h4 className={k === 'ponto' ? 'txt-quente' : 'txt-gelada'}>
                        {k === 'ponto' ? <IconThumbUp size={15} /> : <IconThumbDown size={15} />} {k === 'ponto' ? 'No ponto' : 'Xoxa'} · {list.length}
                      </h4>
                      <div className="voters__list">
                        {list.map((v) => (
                          <button key={v.username} className="voters__who" onClick={() => { onClose(); openProfile(v.username) }}>
                            <Avatar url={v.avatar_url} name={v.username} size={26} />
                            <span>@{v.username}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          )}
          <h4 className="pcomments__title">Comentários</h4>
          <PostComments postId={post.id} ownerId={post.author.id} onLeave={onClose} />
        </div>
        <div className="viewer__actions">
          {mine && <button className="icon-btn" onClick={save} aria-label="Salvar foto"><IconDownload size={20} /></button>}
          {mine && <button className="icon-btn icon-btn--danger" onClick={del} aria-label="Apagar"><IconTrash size={20} /></button>}
          <button className="icon-btn" onClick={onClose} aria-label="Fechar"><IconX size={20} /></button>
        </div>
      </motion.div>
    </motion.div>
  )
}
