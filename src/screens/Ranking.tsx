import { GroupPic } from '../components/Groups'
import { createPortal } from 'react-dom'
import { useEffect, useMemo, useRef, useState } from 'react'
import { api, sb } from '../lib/api'
import { useStore } from '../lib/store'
import { fmtPts } from '../lib/points'
import { PREVIEW_PONTOS } from '../lib/preview'
import type { User } from '../lib/types'
import { Avatar } from '../components/Avatar'
import { Spinner } from '../components/BeerLoader'
import { IconCrown, IconFilter, IconX } from '../components/Icons'
import { buzz } from '../lib/haptics'
import { AnimatePresence, motion } from 'framer-motion'
import { Empty } from '../components/Empty'
import { Fire } from '../components/Streak'
import { PREVIEW_GRUPOS } from '../lib/preview'
import { openGroups, useMyGroup } from '../lib/groups'
import { ShareRanking, ShareRankingCard, drawRanking, useRankingImage } from '../components/ShareRanking'

export function Ranking() {
  const { session, refreshKey, openProfile, tab } = useStore()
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
  // Preview de grupos: Geral ou ranking só do meu grupo (membros de exemplo)
  const group = useMyGroup()
  const [scope, setScope] = useState<'geral' | 'grupo'>('geral')
  // Atalho do perfil: "Xº no ranking" abre direto o ranking do meu grupo
  useEffect(() => {
    const on = (e: Event) => setScope((e as CustomEvent).detail)
    window.addEventListener('br:ranking-scope', on)
    return () => window.removeEventListener('br:ranking-scope', on)
  }, [])
  const inGroup = PREVIEW_GRUPOS && scope === 'grupo' && !!group
  const groupUsers = useMemo(() => (users ?? []).filter((u, i) => u.id === session?.user.id || i % 3 === 1).slice(0, 8), [users, session])
  const shown = PREVIEW_GRUPOS ? (inGroup ? groupUsers : users ?? []) : college ? (users ?? []).filter((u) => u.college === college) : users ?? []
  const place = PREVIEW_GRUPOS ? (inGroup ? group!.name : null) : college

  const filterBtn = PREVIEW_GRUPOS ? (
            <div className="scope">
              <button className={!inGroup ? 'is-on' : ''} onClick={() => { buzz(6); setScope('geral') }}>🌍 Geral</button>
              <button className={inGroup ? 'is-on' : ''} onClick={() => { buzz(6); if (group) setScope('grupo'); else openGroups() }}>{group ? <><GroupPic g={group} className="scope__pic" /> {group.name}</> : '👥 Entrar num grupo'}</button>
            </div>
  ) : colleges.length > 0 && (
            <button className={`filter-btn ${college ? 'is-on' : ''}`} onClick={() => setPicker(true)} aria-label="Filtrar por faculdade">
              <IconFilter size={14} />
              <span>{college ?? 'Faculdade'}</span>
              {college && <i onClick={(e) => { e.stopPropagation(); setCollege(null) }} aria-label="Tirar filtro"><IconX size={12} /></i>}
            </button>
  )

  const rimg = useRankingImage(tab === 'ranking', users, shown, place, session?.user.id)

  const scopeKey = PREVIEW_GRUPOS ? (inGroup ? 'g' : 'a') : 'all'
  const podium = shown.slice(0, 3)
  const rest = shown.slice(3)

  return (
    <div className="screen screen--scroll ranking">
      <header className="ranking__head">
        {shown.length > 0 && <ShareRankingCard url={rimg?.url} onClick={() => { buzz(8); setSharing(true) }} />}
        <div className="ranking__title">
          <h1>Ranking</h1>
        </div>
        {PREVIEW_PONTOS && <p className="ranking__pv">PREVIEW · 1 foto = 10 pts</p>}
        <p>{inGroup ? `Quem bebe mais no ${group!.name} 🍺` : !PREVIEW_GRUPOS && college ? `Quem bebe mais na ${college} 🍺` : 'Quem bebe mais 🍺'}</p>
        {(
          <>
            {filterBtn && <div className="ranking__bar">{filterBtn}</div>}

          </>
        )}
      </header>

      {createPortal(
        <AnimatePresence>
          {sharing && rimg && <ShareRanking blob={rimg.blob} url={rimg.url} redraw={(t) => drawRanking(users ?? [], shown, place, session?.user.id, t)} username={session?.user.username} onClose={() => setSharing(false)} />}
        </AnimatePresence>,
        document.querySelector('.app') ?? document.body,
      )}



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
                <motion.div key={`${scopeKey}-${u.id}`} layout="position" transition={enter(i)} initial={PREVIEW_GRUPOS ? { opacity: 0, y: -14 } : false} animate={{ opacity: 1, y: 0 }} role="button" className={`podium__col podium__col--${i + 1}`} onClick={() => openProfile(u.username)}>
                  {i === 0 && <span className="podium__crown"><IconCrown size={30} /></span>}
                  <motion.span className="podium__av" layoutId={`av-${scopeKey}-${u.id}`} transition={MOVE}>
                    <Avatar url={u.avatar_url} name={u.username} size={i === 0 ? 78 : 62} ring />
                  </motion.span>
                  <strong>@{u.username} <Fire n={u.streak} /></strong>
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
                <motion.li key={`${scopeKey}-${u.id}`} layout="position" transition={enter(k + 3)} initial={PREVIEW_GRUPOS ? { opacity: 0, y: -14 } : false} animate={{ opacity: 1, y: 0 }}
                  className={`rank-row ${session?.user.id === u.id ? 'is-me' : ''}`} onClick={() => openProfile(u.username)}>
                  <span className="rank-row__pos">{k + 4}º</span>
                  <motion.span layoutId={`av-${scopeKey}-${u.id}`} transition={MOVE} style={{ display: 'inline-flex' }}><Avatar url={u.avatar_url} name={u.username} size={38} /></motion.span>
                  <div className="rank-row__who">
                    <strong>@{u.username} <Fire n={u.streak} /></strong>
                    {u.college && !PREVIEW_GRUPOS && <span>{u.college}</span>}
                  </div>
                  <span className="rank-row__pts"><Pts n={u.points} /> <small>pts</small></span>
                </motion.li>
              ))}
            </ol>
          )}
        </>
      )}
    </div>
  )
}

const MOVE = { type: 'spring' as const, stiffness: 380, damping: 34 }
// Nomes chegando de cima, um depois do outro (só mexe em transform/opacity = liso)
const SMOOTH = [0.25, 1, 0.5, 1] as const
const enter = (k: number) => ({ ...MOVE, opacity: { duration: 0.32, delay: 0.03 + k * 0.04 }, y: { duration: 0.42, ease: SMOOTH, delay: 0.03 + k * 0.04 } })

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
