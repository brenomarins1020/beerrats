import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { useStore } from '../lib/store'
import type { College, User } from '../lib/types'
import { Avatar } from '../components/Avatar'
import { CountUp } from '../components/CountUp'
import { Spinner } from '../components/BeerLoader'
import { IconCrown } from '../components/Icons'
import { Empty } from './Feed'

export function Ranking() {
  const { session, refreshKey, openProfile } = useStore()
  const [view, setView] = useState<'geral' | 'faculdades'>('geral')
  const [users, setUsers] = useState<User[] | null>(null)
  const [colleges, setColleges] = useState<College[] | null>(null)

  useEffect(() => {
    api.ranking().then(setUsers).catch(() => setUsers([]))
    api.colleges().then(setColleges).catch(() => setColleges([]))
  }, [refreshKey])

  const podium = users?.slice(0, 3) ?? []
  const rest = users?.slice(3) ?? []
  const me = session?.user

  return (
    <div className="screen screen--scroll ranking">
      <header className="ranking__head">
        <h1>Ranking</h1>
        <div className="rules">
          <span>📸 1 foto = <b>1 chopp</b></span>
          <span>🧊 1 gelada = <b>2 chopps</b></span>
        </div>
        <div className="seg seg--dark">
          {(['geral', 'faculdades'] as const).map((v) => (
            <button key={v} className={`seg__btn ${view === v ? 'is-active' : ''}`} onClick={() => setView(v)}>
              {view === v && <motion.span layoutId="rank-seg" className="seg__pill" transition={{ type: 'spring', stiffness: 500, damping: 36 }} />}
              <span>{v === 'geral' ? 'Geral' : 'Faculdades'}</span>
            </button>
          ))}
        </div>
      </header>

      <AnimatePresence mode="wait">
        {view === 'geral' ? (
          <motion.div key="geral" initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }}>
            {users === null ? <Spinner /> : users.length === 0 ? <Empty title="Ninguém no ranking" text="Cria conta e posta a primeira foto!" /> : (
              <>
                <div className="podium">
                  {[1, 0, 2].map((i) => {
                    const u = podium[i]
                    if (!u) return <div key={i} className="podium__col" />
                    return (
                      <motion.button key={u.id} className={`podium__col podium__col--${i + 1}`} onClick={() => openProfile(u.username)}
                        initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + (i === 0 ? 0.3 : i * 0.1), type: 'spring', stiffness: 160, damping: 18 }}>
                        {i === 0 && (
                          <motion.span className="podium__crown" initial={{ y: -30, rotate: -30, opacity: 0 }} animate={{ y: 0, rotate: 0, opacity: 1 }} transition={{ delay: 0.75, type: 'spring', stiffness: 300, damping: 12 }}>
                            <IconCrown size={30} />
                          </motion.span>
                        )}
                        <Avatar url={u.avatar_url} name={u.username} size={i === 0 ? 76 : 60} ring />
                        <strong>@{u.username}</strong>
                        <span className="podium__college">{u.college}</span>
                        <motion.div className="podium__base" initial={{ height: 0 }} animate={{ height: [110, 80, 60][i] }} transition={{ delay: 0.2 + i * 0.1, type: 'spring', stiffness: 120, damping: 16 }}>
                          <span className="podium__pos">{i + 1}</span>
                          <span className="podium__pts"><CountUp value={u.chopps} /> 🍺</span>
                        </motion.div>
                      </motion.button>
                    )
                  })}
                </div>
                <ol className="rank-list">
                  {rest.map((u, i) => (
                    <motion.li key={u.id} className={`rank-row ${me?.id === u.id ? 'is-me' : ''}`} onClick={() => openProfile(u.username)}
                      initial={{ opacity: 0, x: 30 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: Math.min(i, 8) * 0.04 }}>
                      <span className="rank-row__pos">{u.rank}</span>
                      <Avatar url={u.avatar_url} name={u.username} size={40} />
                      <div className="rank-row__who">
                        <strong>@{u.username}</strong>
                        <span>{u.college} · {u.posts} fotos · {u.geladas} geladas</span>
                      </div>
                      <span className="rank-row__pts"><CountUp value={u.chopps} /> <small>chopps</small></span>
                    </motion.li>
                  ))}
                </ol>
              </>
            )}
          </motion.div>
        ) : (
          <motion.div key="fac" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 30 }}>
            {colleges === null ? <Spinner /> : colleges.length === 0 ? <Empty title="Sem faculdades ainda" text="Bora chamar a galera!" /> : (
              <ol className="rank-list">
                {colleges.map((c, i) => {
                  const max = colleges[0].chopps || 1
                  return (
                    <motion.li key={c.college} className={`rank-row rank-row--college ${me?.college === c.college ? 'is-me' : ''}`}
                      initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 10) * 0.05 }}>
                      <span className="rank-row__pos">{i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1}</span>
                      <div className="rank-row__who">
                        <strong>{c.college}</strong>
                        <span>{c.members} {c.members === 1 ? 'rato' : 'ratos'} · {c.posts} fotos</span>
                        <div className="bar"><motion.div className="bar__fill" initial={{ width: 0 }} animate={{ width: `${(c.chopps / max) * 100}%` }} transition={{ delay: 0.2 + i * 0.05, duration: 0.8, ease: [0.16, 1, 0.3, 1] }} /></div>
                      </div>
                      <span className="rank-row__pts"><CountUp value={c.chopps} /> <small>chopps</small></span>
                    </motion.li>
                  )
                })}
              </ol>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
