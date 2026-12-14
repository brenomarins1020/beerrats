import { createPortal } from 'react-dom'
import { useEffect, useMemo, useRef, useState } from 'react'
import { api, sb } from '../lib/api'
import { useStore } from '../lib/store'
import { fmtPts } from '../lib/points'
import type { Comment, User } from '../lib/types'
import { Avatar } from '../components/Avatar'
import { Spinner } from '../components/BeerLoader'
import { IconChat, IconCrown, IconFilter, IconX } from '../components/Icons'
import { buzz } from '../lib/haptics'
import { timeAgo } from '../lib/time'
import { AnimatePresence, motion } from 'framer-motion'
import { Empty } from '../components/Empty'
import { ShareRanking, ShareRankingCard, drawRanking, useRankingImage } from '../components/ShareRanking'
import { PREVIEW_ARENA } from '../lib/preview'

export function Ranking() {
  const { session, refreshKey, openProfile, tab, comments, dismissComment, refreshComments, toast } = useStore()
  const [commentTo, setCommentTo] = useState<User | null>(null)
  useEffect(() => { if (tab === 'ranking') refreshComments() }, [tab]) // eslint-disable-line react-hooks/exhaustive-deps
  const [users, setUsers] = useState<User[] | null>(null)

  useEffect(() => {
    api.ranking().then(setUsers).catch(() => setUsers((u) => u ?? []))
  }, [refreshKey, tab])

  // Ao vivo: o banco avisa a cada voto/foto e o ranking é buscado de novo na hora.
  // Se o aviso falhar, ainda atualiza sozinho a cada 15s enquanto o Ranking está aberto.
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined
    const load = () => { clearTimeout(t); t = setTimeout(() => api.ranking().then(setUsers).catch(() => {}), 250) }
    const ch = sb.channel('beerrats-ranking').on('broadcast', { event: 'changed' }, load).subscribe()
    const poll = setInterval(() => { if (document.visibilityState === 'visible') load() }, 15000)
    return () => { clearTimeout(t); clearInterval(poll); sb.removeChannel(ch) }
  }, [])

  const [college, setCollege] = useState<string | null>(null)
  const [picker, setPicker] = useState(false)
  const [sharing, setSharing] = useState(false)
  // Só as faculdades que existem no app (de quem já tem conta), da com mais gente pra menos
  const colleges = useMemo(() => {
    const c = new Map<string, number>()
    users?.forEach((u) => u.college && c.set(u.college, (c.get(u.college) ?? 0) + 1))
    return [...c.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([n, q]) => ({ n, q }))
  }, [users])
  useEffect(() => { if (college && !colleges.some((c) => c.n === college)) setCollege(null) }, [colleges, college])
  const shown = college ? (users ?? []).filter((u) => u.college === college) : users ?? []

  const filterBtn = colleges.length > 0 && (
            <button className={`filter-btn ${college ? 'is-on' : ''}`} onClick={() => setPicker(true)} aria-label="Filtrar por faculdade">
              <IconFilter size={14} />
              <span>{college ?? 'Faculdade'}</span>
              {college && <i onClick={(e) => { e.stopPropagation(); setCollege(null) }} aria-label="Tirar filtro"><IconX size={12} /></i>}
            </button>
  )

  const rimg = useRankingImage(PREVIEW_ARENA && tab === 'ranking', users, shown, college, session?.user.id)

  const podium = shown.slice(0, 3)
  const rest = shown.slice(3)

  return (
    <div className="screen screen--scroll ranking">
      <header className="ranking__head">
        {PREVIEW_ARENA && shown.length > 0 && <ShareRankingCard url={rimg?.url} onClick={() => { buzz(8); setSharing(true) }} />}
        <div className="ranking__title">
          <h1>Ranking</h1>
          {!PREVIEW_ARENA && filterBtn}
        </div>
        <p>{college ? `Quem bebe mais na ${college} 🍺` : 'Quem bebe mais 🍺'}</p>
        {PREVIEW_ARENA && (
          <>
            {filterBtn && <div className="ranking__bar">{filterBtn}</div>}

          </>
        )}
      </header>

      {createPortal(
        <AnimatePresence>
          {sharing && rimg && <ShareRanking blob={rimg.blob} url={rimg.url} redraw={(t) => drawRanking(users ?? [], shown, college, session?.user.id, t)} username={session?.user.username} onClose={() => setSharing(false)} />}
        </AnimatePresence>,
        document.querySelector('.app') ?? document.body,
      )}

      <CommentsInbox comments={comments} onDismiss={dismissComment} onOpen={(u) => openProfile(u)} />

      <AnimatePresence>
        {commentTo && <CommentSheet to={commentTo} onClose={() => setCommentTo(null)} onSent={() => { setCommentTo(null); toast(`Comentário enviado pra @${commentTo.username} 💬`, 'quente') }} token={session?.token ?? ''} />}
      </AnimatePresence>

      <AnimatePresence>
        {picker && (
          <motion.div className="sheet-backdrop" onClick={() => setPicker(false)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div className="sheet" onClick={(e) => e.stopPropagation()} initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 420, damping: 38 }}>
              <span className="sheet__grip" />
              <h3 className="sheet__title">Filtrar por faculdade</h3>
              <div className="college-filter">
                {[{ n: null as string | null, q: users?.length ?? 0 }, ...colleges].map((c) => (
                  <button key={c.n ?? '__all'} className={`college-filter__opt ${college === c.n ? 'is-on' : ''}`} onClick={() => { setCollege(c.n); setPicker(false) }}>
                    <span>{c.n ?? 'Todas'}</span><small>{c.q}</small>
                  </button>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {users === null ? <Spinner /> : shown.length === 0 ? <Empty title="Ninguém no ranking" text="Posta a primeira foto e assume o topo!" /> : (
        <>
          <div className="podium">
            {[1, 0, 2].map((i) => {
              const u = podium[i]
              if (!u) return <div key={i} className="podium__col" />
              return (
                <motion.div key={u.id} layout transition={MOVE} role="button" className={`podium__col podium__col--${i + 1}`} onClick={() => openProfile(u.username)}>
                  {i === 0 && <span className="podium__crown"><IconCrown size={30} /></span>}
                  <motion.span className="podium__av" layoutId={`av-${u.id}`} transition={MOVE}>
                    <Avatar url={u.avatar_url} name={u.username} size={i === 0 ? 78 : 62} ring />
                    {session?.user.id !== u.id && <CommentBtn onClick={() => setCommentTo(u)} />}
                  </motion.span>
                  <strong>@{u.username}</strong>
                  <div className={`podium__base podium__base--${i + 1}`}>
                    <span className="podium__pos">{i + 1}º</span>
                    <Pts className="podium__pts" n={u.points} suffix=" pts" />
                  </div>
                </motion.div>
              )
            })}
          </div>

          {rest.length > 0 && (
            <ol className="rank-list">
              {rest.map((u, k) => (
                <motion.li key={u.id} layout transition={MOVE} className={`rank-row ${session?.user.id === u.id ? 'is-me' : ''}`} onClick={() => openProfile(u.username)}>
                  <span className="rank-row__pos">{k + 4}º</span>
                  <motion.span layoutId={`av-${u.id}`} transition={MOVE} style={{ display: 'inline-flex' }}><Avatar url={u.avatar_url} name={u.username} size={38} /></motion.span>
                  <div className="rank-row__who">
                    <strong>@{u.username}</strong>
                    {u.college && <span>{u.college}</span>}
                  </div>
                  <span className="rank-row__pts"><Pts n={u.points} /> <small>pts</small></span>
                  {session?.user.id !== u.id && <CommentBtn onClick={() => setCommentTo(u)} />}
                </motion.li>
              ))}
            </ol>
          )}
        </>
      )}
    </div>
  )
}

function CommentBtn({ onClick }: { onClick: () => void }) {
  return (
    <button className="cbtn" aria-label="Comentar" onClick={(e) => { e.stopPropagation(); buzz(6); onClick() }}>
      <IconChat size={15} />
    </button>
  )
}

// Comentários que eu recebi: aparecem direto no topo. Tocou, faz "puff" e some.
function CommentsInbox({ comments, onDismiss, onOpen }: { comments: Comment[]; onDismiss: (id: string) => void; onOpen: (u: string) => void }) {
  if (!comments.length) return null
  return (
    <section className="inbox">
      <p className="inbox__title">💬 Comentaram em você <small>toca pra limpar</small></p>
      <AnimatePresence initial={false}>
        {comments.map((c) => (
          <motion.div key={c.id} layout className="inbox__item" onClick={() => { buzz(10); onDismiss(c.id) }}
            initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
            exit={{ opacity: 0, scale: 1.18, filter: 'blur(10px)', transition: { duration: 0.32, ease: 'easeOut' } }}>
            <span onClick={(e) => { e.stopPropagation(); onOpen(c.author.username) }}>
              <Avatar url={c.author.avatar_url} name={c.author.username} size={34} />
            </span>
            <div className="inbox__body">
              <strong>@{c.author.username} <small>{timeAgo(c.created_at)}</small></strong>
              <p>{c.body}</p>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </section>
  )
}

const QUICK = ['Bebe muito 🍺', 'Tá fraco hein 😂', 'Bora tomar uma?', 'Rei do bar 👑', 'Tá xoxo demais']

function CommentSheet({ to, token, onClose, onSent }: { to: User; token: string; onClose: () => void; onSent: () => void }) {
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [err, setErr] = useState('')
  const send = async () => {
    if (!text.trim() || sending) return
    setSending(true); setErr('')
    try { await api.comment(token, to.username, text.trim()); buzz([10, 30, 10]); onSent() }
    catch (e) { setErr((e as Error).message); setSending(false) }
  }
  return (
    <motion.div className="sheet-backdrop" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div className="sheet" onClick={(e) => e.stopPropagation()} initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 420, damping: 38 }}>
        <span className="sheet__grip" />
        <h3 className="sheet__title">Comentar pra @{to.username}</h3>
        <div className="compose__field">
          <textarea autoFocus placeholder="Manda a real…" maxLength={140} rows={2} value={text} onChange={(e) => setText(e.target.value)} />
          <span className="compose__count">{text.length}/140</span>
        </div>
        <div className="chips">
          {QUICK.map((q) => <button key={q} className="chip" onClick={() => setText(q)}>{q}</button>)}
        </div>
        {err && <p className="auth__error">{err}</p>}
        <button className="btn btn--primary btn--block" style={{ marginTop: 12 }} disabled={!text.trim() || sending} onClick={send}>
          {sending ? <span className="dots"><i /><i /><i /></span> : 'Enviar 💬'}
        </button>
      </motion.div>
    </motion.div>
  )
}

const MOVE = { type: 'spring' as const, stiffness: 380, damping: 34 }

// Número de pontos que dá um pulinho amarelo quando muda
function Pts({ n, suffix = '', className }: { n: number; suffix?: string; className?: string }) {
  const prev = useRef(n)
  const changed = prev.current !== n
  useEffect(() => { prev.current = n }, [n])
  return (
    <motion.span key={n} className={className} style={{ display: 'inline-block' }}
      initial={changed ? { scale: 1.6 } : false} animate={{ scale: 1 }} transition={{ duration: 0.5, ease: 'easeOut' }}>
      {fmtPts(n)}{suffix}
    </motion.span>
  )
}
