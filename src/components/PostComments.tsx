import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { api } from '../lib/api'
import { onCommentsLive } from '../lib/live'
import { PREVIEW_GRUPOS } from '../lib/preview'
import { useStore } from '../lib/store'
import type { PostComment } from '../lib/types'
import { timeAgo } from '../lib/time'
import { buzz } from '../lib/haptics'
import { Avatar } from './Avatar'
import { IconSend, IconX } from './Icons'

// Lista de comentários de uma foto + campo pra comentar
export function PostComments({ postId, ownerId, autoFocus, onLeave, onChange }: { postId: string; ownerId: string; autoFocus?: boolean; onLeave?: () => void; onChange?: (l: PostComment[]) => void }) {
  const { session, toast, openProfile } = useStore()
  const [list, setList] = useState<PostComment[] | null>(null)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!session) return
    let alive = true
    api.postComments(session.token, postId)
      .then((c) => alive && setList(Array.isArray(c) ? c : []))
      .catch(() => alive && setList([]))
    return () => { alive = false }
  }, [session, postId])

  // Ao vivo (preview): comentário ou curtida nova nessa foto aparece sem recarregar.
  // Se o aviso falhar, ainda confere sozinho a cada 10s.
  useEffect(() => {
    if (!session || !PREVIEW_GRUPOS) return
    let t: ReturnType<typeof setTimeout> | undefined
    const load = () => { clearTimeout(t); t = setTimeout(() => api.postComments(session.token, postId).then((c) => Array.isArray(c) && setList(c)).catch(() => {}), 200) }
    const off = onCommentsLive((id) => id === postId && load())
    const poll = setInterval(() => document.visibilityState === 'visible' && load(), 10000)
    return () => { off(); clearInterval(poll); clearTimeout(t) }
  }, [session, postId])

  const send = async () => {
    const body = text.trim()
    if (!session || !body || sending) return
    setSending(true)
    try {
      const c = await api.addPostComment(session.token, postId, body)
      buzz([10, 30, 10])
      setList((l) => [...(l ?? []), c])
      setText('')
      requestAnimationFrame(() => endRef.current?.scrollIntoView({ block: 'nearest' }))
    } catch (e) {
      toast((e as Error).message, 'gelada')
    } finally {
      setSending(false)
    }
  }

  const remove = (id: string) => {
    if (!session) return
    buzz(8)
    setList((l) => (l ?? []).filter((c) => c.id !== id))
    api.deletePostComment(session.token, id).catch(() => {})
  }

  useEffect(() => { if (list) onChange?.(list) }, [list]) // eslint-disable-line react-hooks/exhaustive-deps
  const me = session?.user.id
  const go = (u: string) => { onLeave?.(); openProfile(u) }
  return (
    <div className="pcomments">
      <div className="pcomments__list">
        {list === null ? <p className="pcomments__empty">Carregando…</p> : list.length === 0 ? (
          <p className="pcomments__empty">Ninguém comentou ainda. Fala aí 🍺</p>
        ) : (
          <AnimatePresence initial={false}>
            {list.map((c) => (
              <motion.div key={c.id} className="pcomment" layout="position"
                initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ duration: 0.18 }}>
                <button className="pcomment__av" onClick={() => go(c.author.username)}>
                  <Avatar url={c.author.avatar_url} name={c.author.username} size={28} />
                </button>
                <div className="pcomment__body">
                  <span><b onClick={() => go(c.author.username)}>@{c.author.username}</b> <i>{timeAgo(c.created_at)}</i></span>
                  <p>{c.body}</p>
                </div>
                {(c.author.id === me || ownerId === me) && (
                  <button className="pcomment__del" onClick={() => remove(c.id)} aria-label="Apagar comentário"><IconX size={14} /></button>
                )}
              </motion.div>
            ))}
          </AnimatePresence>
        )}
        <div ref={endRef} />
      </div>
      <form className="pcomments__form" onSubmit={(e) => { e.preventDefault(); send() }}>
        <input autoFocus={autoFocus} placeholder="Comenta aí…" maxLength={200} value={text} onChange={(e) => setText(e.target.value)} enterKeyHint="send" />
        <button type="submit" className="pcomments__send" disabled={!text.trim() || sending} aria-label="Enviar">
          <IconSend size={18} />
        </button>
      </form>
    </div>
  )
}
