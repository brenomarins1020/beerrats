import { GroupPic } from '../components/Groups'
import { GroupsMenu } from '../components/GroupsMenu'
import { AnimatePresence, animate, motion, useAnimationControls, useMotionValue, useTransform, type PanInfo } from 'framer-motion'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { onCommentsLive } from '../lib/live'
import { api } from '../lib/api'
import { useStore } from '../lib/store'
import { PREVIEW_ARENA } from '../lib/preview'
import { openGroups, useMyGroups } from '../lib/groups'
import { Fire } from '../components/Streak'
import type { Post, PostComment } from '../lib/types'
import { buzz } from '../lib/haptics'
import { Avatar } from '../components/Avatar'
import { Spinner } from '../components/BeerLoader'
import { Empty } from '../components/Empty'
import { PostComments } from '../components/PostComments'
import { CommentsView, TopComment } from '../components/CommentsView'
import { QuickComment, type QuickCommentHandle } from '../components/QuickComment'
import { PostTimer, slotOf } from '../components/PostTimer'
import { IconChat, IconRefresh, IconShare, IconThumbDown, IconThumbUp } from '../components/Icons'

// 'ponto' = voto bom (+2 pontos pro dono) | 'xoxa' = voto ruim (0)
type Dir = 'ponto' | 'xoxa'

const preloaded = new Set<string>()
const preload = (url: string) => {
  if (preloaded.has(url)) return
  preloaded.add(url)
  const i = new Image()
  i.decoding = 'async'
  i.src = url
}

// Preview (?preview=arena): uma foto de exemplo com 3 comentários, só na tela de quem abriu o link
const DEMO = PREVIEW_ARENA
const ago = (min: number) => new Date(Date.now() - min * 60000).toISOString()
const DEMO_POST: Post = {
  id: 'demo-1', image_url: '/rat-hero.jpg', caption: 'Só uma pra relaxar 🍺', created_at: '2026-12-14T21:47:00Z',
  author: { id: 'demo-u', username: 'rato_de_bar', college: 'Unicamp', avatar_url: '/rat-square.jpg' },
  quentes: 0, geladas: 0, my_vote: null,
}
type Ex = [string, string, string, number, number, number] // usuário, comentário, faculdade, no ponto, curtidas, minutos atrás
const ex = (l: Ex[]): PostComment[] => l.map(([u, b, col, q, likes, min], i) => ({
  id: 'dc' + i, body: b, created_at: ago(min), likes, liked: false,
  author: { id: 'd' + i, username: u, avatar_url: null, college: col, quentes: q },
}))
const DEMO_COMMENTS: PostComment[] = ex([
  ['ratao', 'Isso aí é água com gás né 😂', 'Unicamp', 23, 41, 50],
  ['ceva_gelada', 'Quarta-feira e já tá assim? Me chama na próxima que eu levo o petisco', 'USP', 12, 17, 35],
  ['bebum', 'Copo americano raiz 👏', 'PUC-Campinas', 7, 9, 20],
  ['xoxinha', 'Primeira do dia ou décima?', 'Unicamp', 3, 4, 14],
  ['pinguço', 'Saideira é a décima, né?', 'Mackenzie', 15, 2, 9],
  ['rata_de_bar', 'Essa tá mais quente que o sol', 'Unesp', 1, 0, 6],
  ['leaozinho', 'Bora marcar sexta', 'Unicamp', 9, 1, 3],
  ['zé_ceva', 'Vou dar no ponto só pela coragem', 'Fatec', 4, 0, 1],
])
// Arena nova (comentários estilo Instagram, info no topo, voto só no clique): liberada pra todo mundo.
// DEMO (?preview=arena) só coloca as fotos/comentários de exemplo.
const NEW = true
const WHEEL = NEW
const DEMO_NEW: Post = {
  id: 'demo-2', image_url: '/rat-square.jpg', caption: 'Chegou a nova! 🍻', created_at: '2026-12-14T23:12:00Z',
  author: { id: 'demo-u2', username: 'ratazana', college: 'USP', avatar_url: '/rat-square.jpg' },
  quentes: 0, geladas: 0, my_vote: null,
}
const isDemo = (id: string) => id.startsWith('demo')

const SHARE_TEXT = 'Ei, bora tomar uma aí? 🍺 Vamos ver quem toma mais nas férias! Entra no Beer Rats: https://beerrats.vercel.app'
const SHARE_URL = `https://wa.me/?text=${encodeURIComponent(SHARE_TEXT)}`

// groupsMode: só fotos dos grupos (aba Grupos) | geralMode: só o Geral (aba Feed)
export function Arena({ groupsMode = false, geralMode = false }: { groupsMode?: boolean; geralMode?: boolean } = {}) {
  const myTab = groupsMode ? 'groups' : 'arena'
  const { session, toast, refreshKey, tab, setArenaCount, refreshArenaCount, refreshComments, bump } = useStore()
  const [reloading, setReloading] = useState(false)
  const [hasNew, setHasNew] = useState(false)
  const demoNew = useRef(false)
  const [queueAll, setQueue] = useState<Post[] | null>(null)
  // Geral (todo mundo) ou só as fotos do meu grupo
  // fotos de todos os meus grupos juntas (cada uma diz de qual grupo é)
  const groups = useMyGroups()
  const group = groups[0] ?? null
  const gKey = groups.map((g) => g.id).join(',')
  // Quem tem grupo já abre a Arena no grupo; quando acabam as fotos do grupo, passa pro Geral
  const [scope, setScope] = useState<'geral' | 'grupo'>(!geralMode && (groupsMode || group) ? 'grupo' : 'geral')
  // aba Grupos: escolhe um grupo só (ou todos) no seletor do meio
  const [gsel, setGsel] = useState<string | null>(null)
  const [menu, setMenu] = useState(false)
  const [gq, setGq] = useState<Post[] | null>(null)
  const gVoted = useRef(0)
  // escolheu a aba na mão: não troca sozinho pro Geral quando o grupo fica sem fotos
  const manual = useRef(groupsMode || geralMode)
  const fetchGroup = useCallback(async () => {
    if (!session || !group || geralMode) { setGq([]); return }
    try {
      const d = await api.arenaGroup(session.token)
      d.forEach((p) => preload(p.image_url))
      setGq(d.filter((p) => !voted.current.has(p.id)))
    } catch { setGq((q) => q ?? []) }
  }, [session, gKey]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setGq(null); gVoted.current = 0; setScope(!geralMode && (groupsMode || group) ? 'grupo' : 'geral'); if (gsel && !groups.some((g) => g.id === gsel)) setGsel(null); void fetchGroup() }, [gKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const inGroup = !geralMode && (groupsMode || (scope === 'grupo' && !!group))
  const selG = groups.find((g) => g.id === gsel) ?? null
  const gShown = selG && gq ? gq.filter((p) => p.group_id === selG.id || (p.groups ?? []).includes(selG.name)) : gq
  useEffect(() => {
    if (!inGroup || !gq || gq.length || manual.current) return
    const t = setTimeout(() => {
      setScope('geral')
      if (gVoted.current > 0) toast('Acabaram as fotos do grupo 🍻 Agora é o Geral 🌍', 'quente')
      gVoted.current = 0
    }, 450)
    return () => clearTimeout(t)
  }, [inGroup, gq]) // eslint-disable-line react-hooks/exhaustive-deps
  const queue = inGroup ? gShown : queueAll
  const [exitDir, setExitDir] = useState<Dir>('ponto')
  const [fx, setFx] = useState<{ id: number; dir: Dir } | null>(null)
  const [chat, setChat] = useState<Post | null>(null)
  // Comentários de cada foto (pra mostrar flutuando)
  const [cmap, setCmap] = useState<Record<string, PostComment[]>>({})
  const qc = useRef<QuickCommentHandle>(null)
  const arenaRef = useRef<HTMLDivElement>(null)
  const [flyer, setFlyer] = useState<{ id: number; text: string; fromTop: number } | null>(null)
  const landed = useRef<string | null>(null)
  const [view, setView] = useState<Post | null>(null)

  // Manda o comentário: ele sobe voando até os balõezinhos da foto
  const sendQuick = async (text: string, from: DOMRect) => {
    const post = view ?? queue?.[0]
    if (!session || !post) return
    const top = arenaRef.current?.getBoundingClientRect().top ?? 0
    const id = Date.now()
    buzz([10, 30, 10])
    if (WHEEL) {
      const u = session.user
      const temp: PostComment = { id: 'tmp' + id, body: text, created_at: new Date().toISOString(), likes: 0, liked: false,
        author: { id: u.id, username: u.username, avatar_url: u.avatar_url ?? null, college: u.college, quentes: u.quentes } }
      setCmap((m) => ({ ...m, [post.id]: [...(m[post.id] ?? []), temp] }))
      if (isDemo(post.id)) return
      try {
        const c = await api.addPostComment(session.token, post.id, text)
        setCmap((m) => ({ ...m, [post.id]: (m[post.id] ?? []).map((x) => (x.id === temp.id ? c : x)) }))
      } catch (e) {
        toast((e as Error).message, 'gelada')
        setCmap((m) => ({ ...m, [post.id]: (m[post.id] ?? []).filter((c) => c.id !== temp.id) }))
      }
      return
    }
    setFlyer({ id, text, fromTop: from.top - top })
    const wait = new Promise((r) => setTimeout(r, 600))
    try {
      const c = isDemo(post.id)
        ? { id: 'dc' + id, body: text, created_at: new Date().toISOString(), author: { id: session.user.id, username: session.user.username, avatar_url: session.user.avatar_url ?? null } }
        : await api.addPostComment(session.token, post.id, text)
      await wait
      landed.current = c.id
      setCmap((m) => ({ ...m, [post.id]: [...(m[post.id] ?? []), c] }))
    } catch (e) {
      toast((e as Error).message, 'gelada')
    } finally {
      setFlyer((f) => (f?.id === id ? null : f))
    }
  }
  // Curtir comentário (coração): muda na hora e salva
  const likeComment = (postId: string, cid: string, like: boolean) => {
    setCmap((m) => ({ ...m, [postId]: (m[postId] ?? []).map((c) => c.id === cid ? { ...c, liked: like, likes: Math.max(0, (c.likes ?? 0) + (like ? 1 : -1)) } : c) }))
    if (!session || isDemo(postId) || cid.startsWith('tmp')) return
    api.likePostComment(session.token, cid, like)
      .then((r) => setCmap((m) => ({ ...m, [postId]: (m[postId] ?? []).map((c) => c.id === cid ? { ...c, ...r } : c) })))
      .catch(() => {})
  }
  const voted = useRef(new Set<string>())
  const fetching = useRef(false)
  const refreshKey0 = useRef(refreshKey)

  const fetchMore = useCallback(async () => {
    if (!session || fetching.current || groupsMode) return
    fetching.current = true
    try {
      const data = await api.arena(session.token, 15)
      data.forEach((p) => preload(p.image_url))
      setQueue((q) => {
        const cur = q ?? []
        const add = data.filter((d) => !voted.current.has(d.id) && !cur.some((c) => c.id === d.id))
        return add.length ? [...cur, ...add] : q ?? []
      })
    } catch {
      setQueue((q) => q ?? [])
    } finally {
      fetching.current = false
    }
  }, [session])

  // Busca ao abrir, quando alguém posta (refreshKey) e sempre que volta pra Arena com a fila vazia
  useEffect(() => {
    if (DEMO && refreshKey === refreshKey0.current) {
      setCmap((m) => ({ ...m, [DEMO_POST.id]: DEMO_COMMENTS }))
      setQueue([DEMO_POST])
    }
    fetchMore()
    if (refreshKey !== refreshKey0.current) void fetchGroup()
  }, [refreshKey]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (tab !== myTab) return
    if (groupsMode) { if (!gq || gq.length < 3) void fetchGroup() } else if (queue && queue.length < 3) fetchMore()
  }, [tab]) // eslint-disable-line react-hooks/exhaustive-deps

  // Recarregar: gira o ícone, busca tudo de novo e troca as fotos sem piscar a tela
  const reload = async () => {
    if (!session || reloading) return
    buzz(8)
    setReloading(true)
    const wait = new Promise((r) => setTimeout(r, 700))
    try {
      if (groupsMode) { await Promise.all([fetchGroup(), wait]); setHasNew(false); refreshArenaCount(); refreshComments(); bump(); return }
      const data = await api.arena(session.token, 15)
      data.forEach((p) => preload(p.image_url))
      await wait
      setQueue(data.filter((d) => !voted.current.has(d.id)))
      if (DEMO && demoNew.current) { demoNew.current = false; setQueue((q) => [DEMO_NEW, ...(q ?? [])]) }
      setHasNew(false)
      void fetchGroup()
      refreshArenaCount(); refreshComments(); bump()
    } catch (e) {
      await wait
      toast((e as Error).message, 'gelada')
    } finally {
      setReloading(false)
    }
  }

  const vote = (dir: Dir) => {
    if (!session || !queue?.length) return
    const post = queue[0]
    voted.current.add(post.id)
    setExitDir(dir)
    setFx({ id: Date.now(), dir })
    buzz(dir === 'ponto' ? [10, 25, 10] : 18)
    setArenaCount((n) => n - 1)
    if (!isDemo(post.id)) api.vote(session.token, post.id, dir === 'ponto').then(() => refreshArenaCount()).catch((e) => toast((e as Error).message, 'gelada'))
    // a mesma foto pode estar no Geral e no grupo: avaliou num lugar, sai dos dois
    const drop = (q: Post[] | null) => (q && q.some((x) => x.id === post.id) ? q.filter((x) => x.id !== post.id) : q)
    if (inGroup) { gVoted.current++; setGq(drop); setQueue(drop); return }
    setQueue((q) => (q ?? []).slice(1))
    setGq(drop)
    if (queue.length <= 4) fetchMore()
  }

  const topId = queue?.[0]?.id
  // Tem foto nova que ainda não apareceu? Mostra a bolinha "!" no recarregar
  const queueIds = useRef(new Set<string>())
  useEffect(() => { queueIds.current = new Set((queue ?? []).map((p) => p.id)) }, [queue])
  useEffect(() => {
    if (!session) return
    const check = () => (groupsMode ? api.arenaGroup(session.token) : api.arena(session.token, 15)).then((d) => {
      if (Array.isArray(d) && d.some((p) => !voted.current.has(p.id) && !queueIds.current.has(p.id))) setHasNew(true)
    }).catch(() => {})
    const i = setInterval(check, 20000)
    // na preview, simula uma foto nova chegando depois de uns segundos
    const t = DEMO ? setTimeout(() => { demoNew.current = true; setHasNew(true) }, 6000) : undefined
    return () => { clearInterval(i); clearTimeout(t) }
  }, [session])
  useEffect(() => {
    if (!session || !topId || cmap[topId] || isDemo(topId)) return
    api.postComments(session.token, topId)
      .then((c) => setCmap((m) => ({ ...m, [topId]: Array.isArray(c) ? c : [] })))
      .catch(() => {})
  }, [topId, session]) // eslint-disable-line react-hooks/exhaustive-deps
  // Ao vivo (preview): comentários e curtidas das fotos já carregadas atualizam sozinhos
  const cmapRef = useRef(cmap)
  cmapRef.current = cmap
  useEffect(() => {
    if (!session) return
    return onCommentsLive((id) => {
      if (!cmapRef.current[id] || isDemo(id)) return
      api.postComments(session.token, id).then((c) => Array.isArray(c) && setCmap((m) => ({ ...m, [id]: c }))).catch(() => {})
    })
  }, [session])
  // Os botões dão uns pulinhos toda vez que aparece uma foto nova
  const bounceL = useAnimationControls()
  const bounceR = useAnimationControls()
  useEffect(() => {
    if (!topId || tab !== myTab) return
    const kf = { y: [0, -16, 0, -7, 0] }
    bounceL.start({ ...kf, transition: { duration: 0.7, ease: 'easeOut', delay: 0.1 } })
    bounceR.start({ ...kf, transition: { duration: 0.7, ease: 'easeOut', delay: 0.2 } })
  }, [topId, tab, bounceL, bounceR])

  return (
    <div className="screen arena arena--scoped" ref={arenaRef}>
      <header className="arena__head">
        {NEW ? (
          <>
            <p>E aí, essa daí tá <b className="txt-gelada">xoxa</b> ou <b className="txt-quente">no ponto</b>?</p>
            <a className="share-btn share-btn--side" href={SHARE_URL} target="_blank" rel="noopener noreferrer" aria-label="Compartilhar no WhatsApp" onClick={() => buzz(8)}>
              <IconShare size={18} />
            </a>
          </>
        ) : (
          <p>
            E aí, essa daí tá <b className="txt-gelada">xoxa</b> ou <span className="nowrap"><b className="txt-quente">no ponto</b>?<a className="share-btn" href={SHARE_URL} target="_blank" rel="noopener noreferrer" aria-label="Compartilhar no WhatsApp" onClick={() => buzz(8)}>
              <IconShare size={18} />
            </a></span>
          </p>
        )}
        <span className="reload-wrap">
          <motion.button className="reload-btn" onClick={reload} aria-label="Recarregar" disabled={reloading}
            animate={reloading ? { rotate: 360 } : { rotate: 0 }}
            transition={reloading ? { duration: 0.7, ease: 'linear', repeat: Infinity } : { duration: 0 }}>
            <IconRefresh size={19} />
          </motion.button>
          <AnimatePresence>
            {hasNew && !reloading && (
              <motion.span className="reload-new" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 22 }}>!</motion.span>
            )}
          </AnimatePresence>
        </span>
      </header>

      {groupsMode ? (
        <div className="arena__gsel-wrap">
          <motion.button className="arena__gsel" whileTap={{ scale: 0.95 }} onClick={() => { buzz(8); setMenu(true) }}>
            {selG ? <><GroupPic g={selG} className="scope__pic" /> {selG.name}</> : groups.length ? <>👥 {groups.length > 1 ? 'Todos os meus grupos' : groups[0].name}</> : <>👥 Entrar ou criar um grupo</>}
            <i>▾</i>
          </motion.button>
        </div>
      ) : geralMode ? null : (
        <div className="scope arena__scope">
          <button className={!inGroup ? 'is-on' : ''} onClick={() => { buzz(6); manual.current = true; setScope('geral') }}>🌍 Geral</button>
          <button className={inGroup ? 'is-on' : ''} onClick={() => { buzz(6); if (!group) return openGroups(); manual.current = true; if (gq && !gq.length) void fetchGroup(); setScope('grupo') }}>{groups.length > 1 ? '👥 Meus grupos' : group ? <><GroupPic g={group} className="scope__pic" /> {group.name}</> : '👥 Grupo'}</button>
        </div>
      )}

      <div className="arena__stack">
        {fx && <VoteFx key={fx.id} dir={fx.dir} onDone={() => setFx(null)} />}
        {queue === null ? (
          <Spinner />
        ) : queue.length === 0 ? (
          NEW ? (
            <div className="arena__done">
              <img src="/rat-square.jpg" alt="" />
              <h3>{groupsMode && !group ? 'Você ainda não tem grupo 👥' : inGroup ? 'Sem fotos no grupo 🍻' : 'Você zerou o bar 🍻'}</h3>
              <p>{groupsMode && !group ? 'Cria o grupo da sua galera ou entra num que já existe.' : inGroup ? 'Ninguém do grupo postou foto nova. Posta a sua!' : 'Já votou em todas as fotos.'}</p>
              {groupsMode && !group
                ? <motion.button className="btn btn--green" whileTap={{ scale: 0.97 }} onClick={() => { buzz(8); setMenu(true) }}>Criar ou entrar num grupo</motion.button>
                : <PostTimer compact />}
            </div>
          ) : inGroup ? <Empty title="Sem fotos no grupo 🍻" text="Ninguém do grupo postou foto nova. Posta a sua!" />
            : <Empty title="Você zerou o bar 🍻" text="Já votou em todas as fotos. Toca no botão Arena aí embaixo e posta a sua!" />
        ) : (
          <AnimatePresence custom={exitDir} initial={false}>
            {queue.slice(0, 3).reverse().map((p) => (
              <SwipeCard key={p.id} post={p} depth={queue.indexOf(p)} onVote={vote} comments={cmap[p.id]} landed={landed} onChat={() => { buzz(8); if (WHEEL) setView(p); else qc.current?.open() }} onOpen={() => { buzz(8); setView(p) }} onList={() => { if (isDemo(p.id)) return; buzz(8); setChat(p) }} />
            ))}
          </AnimatePresence>
        )}
      </div>

      <div className={`arena__actions arena__actions--corners ${queue && !queue.length ? "is-gone" : ""}`}>
        <motion.button className="vote vote--xoxa" onClick={() => vote('xoxa')} whileTap={{ scale: 0.86 }} disabled={!queue?.length} aria-label="Xoxa" animate={bounceL}>
          <IconThumbDown size={36} />
          <span>Xoxa</span>
        </motion.button>
        <motion.button className="vote vote--ponto" onClick={() => vote('ponto')} whileTap={{ scale: 0.86 }} disabled={!queue?.length} aria-label="No ponto" animate={bounceR}>
          <IconThumbUp size={36} />
          <span>No ponto</span>
        </motion.button>
      </div>

      <AnimatePresence>
        {view && (
          <CommentsView key={view.id} post={view} comments={cmap[view.id] ?? []} me={session?.user.id ?? ''}
            onClose={() => setView(null)} onLike={(cid, like) => likeComment(view.id, cid, like)} onCompose={() => qc.current?.open()} />
        )}
      </AnimatePresence>
      {groupsMode && <GroupsMenu open={menu} selected={gsel} onPick={setGsel} onClose={() => setMenu(false)} />}
      <QuickComment ref={qc} onSend={sendQuick} onClose={() => {}} />
      {flyer && <Flyer key={flyer.id} text={flyer.text} fromTop={flyer.fromTop} name={session?.user.username ?? ''} avatar={session?.user.avatar_url ?? null} />}

      <AnimatePresence>
        {chat && (
          <motion.div className="sheet-backdrop" onClick={() => setChat(null)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div className="sheet sheet--comments" onClick={(e) => e.stopPropagation()} initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 420, damping: 38 }}>
              <span className="sheet__grip" />
              <h3 className="sheet__title">Comentários · foto de @{chat.author.username}</h3>
              <PostComments postId={chat.id} ownerId={chat.author.id} onLeave={() => setChat(null)} onChange={(l) => setCmap((m) => ({ ...m, [chat.id]: l }))} />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function SwipeCard({ post, depth, onVote, onChat, onList, onOpen, comments, landed }: { post: Post; depth: number; onVote: (d: Dir) => void; onChat: () => void; onList: () => void; onOpen: () => void; comments?: PostComment[]; landed: React.MutableRefObject<string | null> }) {
  // foto deitada: mostra inteira, com preto em cima e embaixo
  const [wide, setWide] = useState(false)
  const slot = slotOf(post.created_at)
  const author = (
    <>
      <div className="card__author">
        <Avatar url={post.author.avatar_url} name={post.author.username} size={34} ring />
        <div>
          <strong>@{post.author.username} <Fire n={post.author.streak} /></strong>
          {post.group && post.public === false ? <span className="group-tag">só pro {post.group}</span> : post.group ? <span className="group-tag group-tag--both">{post.group} + Geral</span> : post.author.college && <span>{post.author.college}</span>}
        </div>
      </div>
      {post.caption && <p>{post.caption}</p>}
      {NEW && <span className="card__time">{slot.time.replace(':', 'h')}</span>}
    </>
  )
  const x = useMotionValue(0)
  const rotate = useTransform(x, [-220, 220], [-14, 14])
  const pontoOpacity = useTransform(x, [20, 110], [0, 1])
  const xoxaOpacity = useTransform(x, [-110, -20], [1, 0])
  const top = depth === 0

  const onDragEnd = (_: unknown, info: PanInfo) => {
    const power = info.offset.x + info.velocity.x * 0.25
    if (power > 120) onVote('ponto')
    else if (power < -120) onVote('xoxa')
    else animate(x, 0, { type: 'spring', stiffness: 500, damping: 32 })
  }

  return (
    <motion.div
      className="card"
      style={{ x, rotate, zIndex: 10 - depth }}
      drag={top && !NEW ? 'x' : false}
      dragElastic={0.9}
      dragMomentum={false}
      onDragEnd={onDragEnd}
      initial={false}
      animate={{ scale: 1 - depth * 0.045, y: depth * 12 }}
      exit="exit"
      variants={{
        exit: (dir: Dir) => ({
          x: dir === 'ponto' ? 480 : -480,
          rotate: dir === 'ponto' ? 22 : -22,
          transition: { duration: 0.32, ease: [0.4, 0, 0.2, 1] },
        }),
      }}
      transition={{ type: 'spring', stiffness: 300, damping: 30 }}
    >
      <img src={post.image_url} alt="" draggable={false} decoding="async" className={wide ? 'is-wide' : ''}
        onLoad={(e) => { const i = e.currentTarget; setWide(i.naturalWidth > i.naturalHeight * 1.05) }} />
      <div className="card__shade" />
      {top && (
        <>
          <motion.div className="stamp stamp--ponto" style={{ opacity: pontoOpacity }}>NO PONTO</motion.div>
          <motion.div className="stamp stamp--xoxa" style={{ opacity: xoxaOpacity }}>XOXA</motion.div>
          <button className="card__chat" aria-label="Comentar" onPointerDownCapture={(e) => e.stopPropagation()} onClick={onChat}>
            <IconChat size={22} />
            {!!comments?.length && <span className="card__chat-n">{comments.length}</span>}
          </button>
        </>
      )}
      {top && WHEEL && !!comments?.length && <TopComment comments={comments} onOpen={onOpen} />}
      <div className="card__info">
        {top && !WHEEL && !!comments?.length && (
            <div className="floaties" onPointerDownCapture={(e) => e.stopPropagation()} onClick={onList}>
              {comments.slice(-3).map((c, i) => (
                <motion.div key={c.id} className="floaty" layout="position"
                  initial={landed.current === c.id ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, delay: 0.15 + i * 0.12, ease: 'easeOut' }}>
                  <motion.div className="floaty__in" animate={{ y: [0, -4, 0] }} transition={{ duration: 3 + i * 0.4, repeat: Infinity, ease: 'easeInOut', delay: i * 0.5 }}>
                    <Avatar url={c.author.avatar_url} name={c.author.username} size={20} />
                    <p><b>@{c.author.username}</b> {c.body}</p>
                  </motion.div>
                </motion.div>
              ))}
            </div>
          )}
        {!NEW && <span className="card__slot">{slot.icon} {slot.label.toUpperCase()} · {slot.time}</span>}
        {!NEW && author}
      </div>
      {NEW && <div className="card__top">{author}</div>}
    </motion.div>
  )
}

// Animação rápida do voto: joinha verde estourando ou joinha pra baixo vermelho caindo.
function VoteFx({ dir, onDone }: { dir: Dir; onDone: () => void }) {
  const ponto = dir === 'ponto'
  useEffect(() => { const t = setTimeout(onDone, 900); return () => clearTimeout(t) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="votefx">
      <motion.span className={`votefx__ring votefx__ring--${dir}`}
        initial={{ scale: 0.3, opacity: 0.9 }} animate={{ scale: 2.4, opacity: 0 }} transition={{ duration: 0.6, ease: 'easeOut' }} />
      {ponto && Array.from({ length: 8 }).map((_, i) => {
        const a = (i / 8) * Math.PI * 2
        return (
          <motion.i key={i} className="votefx__spark"
            initial={{ x: 0, y: 0, scale: 1, opacity: 1 }}
            animate={{ x: Math.cos(a) * 120, y: Math.sin(a) * 120, scale: 0.3, opacity: 0 }}
            transition={{ duration: 0.55, ease: 'easeOut', delay: 0.05 }} />
        )
      })}
      <motion.span className={`votefx__icon votefx__icon--${dir}`}
        initial={{ scale: 0.2, opacity: 0, rotate: 0, y: 0 }}
        animate={ponto
          ? { scale: [0.2, 1.25, 1, 1], opacity: [0, 1, 1, 0], rotate: [-20, 8, 0, 0], y: [0, 0, 0, -30] }
          : { scale: [0.2, 1.15, 1, 0.9], opacity: [0, 1, 1, 0], rotate: [0, -14, 12, -8, 0], y: [0, 0, 0, 60] }}
        transition={{ duration: 0.8, times: ponto ? [0, 0.3, 0.5, 1] : undefined, ease: 'easeOut' }}>
        {ponto ? <IconThumbUp size={64} /> : <IconThumbDown size={64} />}
      </motion.span>
    </div>
  )
}

// O comentário enviado sobe da barrinha até o lugar dos balões (canto de baixo à direita da foto)
function Flyer({ text, fromTop, name, avatar }: { text: string; fromTop: number; name: string; avatar: string | null }) {
  const el = useRef<HTMLDivElement>(null)
  const [dy, setDy] = useState<number | null>(null)
  const [top, setTop] = useState<number | null>(null)
  useLayoutEffect(() => {
    const box = el.current!.offsetParent!.getBoundingClientRect()
    const h = el.current!.getBoundingClientRect().height
    // pousa logo abaixo dos balões da foto de cima (ou logo acima do horário, se ainda não tem balão)
    const last = <T extends Element>(q: string) => { const l = document.querySelectorAll<T>(q); return l[l.length - 1] }
    const fl = last('.arena .card__info .floaties')
    const slot = last('.arena .card__slot')
    const bottom = fl ? fl.getBoundingClientRect().bottom : slot ? slot.getBoundingClientRect().top - 12 : box.bottom - 192
    const t = bottom - box.top - h
    setTop(t)
    setDy(fromTop - t)
  }, [fromTop])
  return (
    <motion.div ref={el} className="floaty floaty--flyer"
      style={{ visibility: dy === null ? 'hidden' : 'visible', top: top ?? undefined }}
      initial={false}
      animate={dy === null ? { y: 0 } : { y: [dy, -10, 0], scale: [1.04, 1.02, 1] }}
      transition={{ duration: 0.6, times: [0, 0.75, 1], ease: 'easeOut' }}>
      <div className="floaty__in">
        <Avatar url={avatar} name={name} size={20} />
        <p><b>@{name}</b> {text}</p>
      </div>
    </motion.div>
  )
}
