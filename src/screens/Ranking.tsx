import { GroupPic } from '../components/Groups'
import { createPortal } from 'react-dom'
import { useCallback, useEffect, useRef, useState } from 'react'
import { api, sb } from '../lib/api'
import { useStore } from '../lib/store'
import { fmtPts } from '../lib/points'
import type { GroupRank, User } from '../lib/types'
import { Avatar } from '../components/Avatar'
import { Spinner } from '../components/BeerLoader'
import { IconCrown } from '../components/Icons'
import { buzz } from '../lib/haptics'
import { AnimatePresence, motion } from 'framer-motion'
import { Empty } from '../components/Empty'
import { Fire } from '../components/Streak'
import { openGroups, useMyGroup } from '../lib/groups'
import { ShareRanking, ShareRankingCard, drawRanking, useRankingImage } from '../components/ShareRanking'

type Scope = 'geral' | 'grupos' | 'grupo'
// Uma linha do ranking: pessoa ou grupo
type Row = { id: string; name: string; points: number; me: boolean; sub?: string; pic: (size: number, ring?: boolean) => React.ReactNode; streak?: number; open: () => void }

export function Ranking() {
  const { session, refreshKey, openProfile, tab } = useStore()
  const group = useMyGroup()
  const [scope, setScope] = useState<Scope>('geral')
  const [users, setUsers] = useState<User[] | null>(null)
  const [groups, setGroups] = useState<GroupRank[] | null>(null)
  const [mine, setMine] = useState<User[] | null>(null)
  const [sharing, setSharing] = useState(false)
  const token = session?.token

  // Busca os três rankings (geral, entre grupos e dentro do meu grupo)
  const loadAll = useCallback(() => {
    api.ranking().then(setUsers).catch(() => setUsers((u) => u ?? []))
    api.rankingGroups().then((g) => setGroups(Array.isArray(g) ? g : [])).catch(() => setGroups((g) => g ?? []))
    if (token) api.rankingGroup(token).then((m) => setMine(Array.isArray(m) ? m : [])).catch(() => setMine((m) => m ?? []))
  }, [token])
  useEffect(() => { loadAll() }, [refreshKey, tab, group?.id, loadAll])

  // Ao vivo: o banco avisa a cada voto/foto e o ranking é buscado de novo na hora.
  // Se o aviso falhar, ainda atualiza sozinho a cada 15s enquanto o Ranking está aberto.
  const loadRef = useRef(loadAll)
  loadRef.current = loadAll
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined
    const load = () => { clearTimeout(t); t = setTimeout(() => loadRef.current(), 250) }
    const ch = sb.channel('beerrats-ranking').on('broadcast', { event: 'changed' }, load).subscribe()
    const poll = setInterval(() => { if (document.visibilityState === 'visible') load() }, 15000)
    return () => { clearTimeout(t); clearInterval(poll); sb.removeChannel(ch) }
  }, [])

  // Atalho: abrir o ranking direto num escopo
  useEffect(() => {
    const on = (e: Event) => setScope((e as CustomEvent).detail)
    window.addEventListener('br:ranking-scope', on)
    return () => window.removeEventListener('br:ranking-scope', on)
  }, [])
  useEffect(() => { if (scope === 'grupo' && !group) setScope('geral') }, [group, scope])

  const me = session?.user.id
  const userRow = (u: User): Row => ({
    id: u.id, name: '@' + u.username, points: u.points, me: u.id === me, streak: u.streak,
    pic: (size, ring) => <Avatar url={u.avatar_url} name={u.username} size={size} ring={ring} />, open: () => openProfile(u.username),
  })
  const groupRow = (g: GroupRank): Row => ({
    id: g.id, name: g.name, points: g.points, me: g.id === group?.id, sub: `${g.members} ${g.members === 1 ? 'membro' : 'membros'}`,
    pic: (size) => <span className="rgpic" style={{ width: size, height: size, fontSize: size * 0.5 }}><GroupPic g={g} /></span>,
    open: () => { if (g.id === group?.id) { buzz(6); setScope('grupo') } else openGroups(g.id) },
  })
  const list = scope === 'grupos' ? groups : scope === 'grupo' ? mine : users
  const rows: Row[] | null = list === null ? null : scope === 'grupos' ? (list as GroupRank[]).map(groupRow) : (list as User[]).map(userRow)
  const people = scope === 'grupo' ? mine ?? [] : users ?? []
  const place = scope === 'grupo' && group ? group.name : null

  const rimg = useRankingImage(tab === 'ranking' && scope !== 'grupos', users, people, place, me)

  const podium = (rows ?? []).slice(0, 3)
  const rest = (rows ?? []).slice(3)

  return (
    <div className="screen screen--scroll ranking">
      <header className="ranking__head">
        {scope !== 'grupos' && people.length > 0 && <ShareRankingCard url={rimg?.url} onClick={() => { buzz(8); setSharing(true) }} />}
        <div className="ranking__title">
          <h1>Ranking</h1>
        </div>
        <p>{scope === 'grupo' && group ? `Quem bebe mais no ${group.name} 🍺` : scope === 'grupos' ? 'Qual grupo bebe mais 🍻' : 'Quem bebe mais 🍺'}</p>
        <div className="ranking__bar">
          <div className="scope scope--3">
            <button className={scope === 'geral' ? 'is-on' : ''} onClick={() => { buzz(6); setScope('geral') }}>🌍 Geral</button>
            <button className={scope === 'grupos' ? 'is-on' : ''} onClick={() => { buzz(6); setScope('grupos') }}>👥 Grupos</button>
            <button className={scope === 'grupo' ? 'is-on' : ''} onClick={() => { buzz(6); if (group) setScope('grupo'); else openGroups() }}>
              {group ? <><GroupPic g={group} className="scope__pic" /> Meu grupo</> : '👤 Meu grupo'}
            </button>
          </div>
        </div>
      </header>

      {createPortal(
        <AnimatePresence>
          {sharing && rimg && <ShareRanking blob={rimg.blob} url={rimg.url} redraw={(t) => drawRanking(users ?? [], people, place, me, t)} username={session?.user.username} onClose={() => setSharing(false)} />}
        </AnimatePresence>,
        document.querySelector('.app') ?? document.body,
      )}

      {rows === null ? <Spinner /> : rows.length === 0 ? (
        scope === 'grupos' ? <Empty title="Nenhum grupo ainda" text="Cria o primeiro e chama a galera!" /> : <Empty title="Ninguém no ranking" text="Posta a primeira foto e assume o topo!" />
      ) : (
        <>
          <div className="podium">
            {[1, 0, 2].map((i) => {
              const r = podium[i]
              if (!r) return <div key={i} className="podium__col" />
              return (
                <motion.div key={`${scope}-${r.id}`} layout="position" transition={enter(i)} initial={{ opacity: 0, y: -14 }} animate={{ opacity: 1, y: 0 }} role="button" className={`podium__col podium__col--${i + 1}`} onClick={r.open}>
                  {i === 0 && <span className="podium__crown"><IconCrown size={30} /></span>}
                  <motion.span className="podium__av" layoutId={`av-${scope}-${r.id}`} transition={MOVE}>
                    {r.pic(i === 0 ? 78 : 62, true)}
                  </motion.span>
                  <strong>{r.name} {r.streak !== undefined && <Fire n={r.streak} />}</strong>
                  <div className={`podium__base podium__base--${i + 1}`}>
                    <span className="podium__pos">{i + 1}º</span>
                    <Pts className="podium__pts" n={r.points} suffix=" pts" />
                  </div>
                </motion.div>
              )
            })}
          </div>

          {rest.length > 0 && (
            <ol className="rank-list">
              {rest.map((r, k) => (
                <motion.li key={`${scope}-${r.id}`} layout="position" transition={enter(k + 3)} initial={{ opacity: 0, y: -14 }} animate={{ opacity: 1, y: 0 }}
                  className={`rank-row ${r.me ? 'is-me' : ''}`} onClick={r.open}>
                  <span className="rank-row__pos">{k + 4}º</span>
                  <motion.span layoutId={`av-${scope}-${r.id}`} transition={MOVE} style={{ display: 'inline-flex' }}>{r.pic(38)}</motion.span>
                  <div className="rank-row__who">
                    <strong>{r.name} {r.streak !== undefined && <Fire n={r.streak} />}</strong>
                    {r.sub && <span>{r.sub}</span>}
                  </div>
                  <span className="rank-row__pts"><Pts n={r.points} /> <small>pts</small></span>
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
