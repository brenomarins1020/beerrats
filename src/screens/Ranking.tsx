import { motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { useStore } from '../lib/store'
import type { User } from '../lib/types'
import { Avatar } from '../components/Avatar'
import { Spinner } from '../components/BeerLoader'
import { IconCrown } from '../components/Icons'
import { Empty } from '../components/Empty'

export function Ranking() {
  const { session, refreshKey, openProfile, tab } = useStore()
  const [users, setUsers] = useState<User[] | null>(null)

  useEffect(() => {
    if (tab !== 'ranking') return
    api.ranking().then(setUsers).catch(() => setUsers((u) => u ?? []))
  }, [refreshKey, tab])

  const podium = users?.slice(0, 3) ?? []
  const rest = users?.slice(3) ?? []

  return (
    <div className="screen screen--scroll ranking">
      <header className="ranking__head">
        <h1>Ranking</h1>
        <p>Quem bebe mais 🍺</p>
      </header>

      {users === null ? <Spinner /> : users.length === 0 ? <Empty title="Ninguém no ranking" text="Posta a primeira foto e assume o topo!" /> : (
        <>
          <div className="podium">
            {[1, 0, 2].map((i) => {
              const u = podium[i]
              if (!u) return <div key={i} className="podium__col" />
              return (
                <motion.button key={u.id} className={`podium__col podium__col--${i + 1}`} onClick={() => openProfile(u.username)}
                  initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 + i * 0.08, duration: 0.45, ease: [0.22, 1, 0.36, 1] }}>
                  {i === 0 && <span className="podium__crown"><IconCrown size={30} /></span>}
                  <Avatar url={u.avatar_url} name={u.username} size={i === 0 ? 78 : 62} ring />
                  <strong>@{u.username}</strong>
                  <div className={`podium__base podium__base--${i + 1}`}>
                    <span className="podium__pos">{i + 1}º</span>
                    <span className="podium__pts">{u.points} pts</span>
                  </div>
                </motion.button>
              )
            })}
          </div>

          {rest.length > 0 && (
            <ol className="rank-list">
              {rest.map((u) => (
                <li key={u.id} className={`rank-row ${session?.user.id === u.id ? 'is-me' : ''}`} onClick={() => openProfile(u.username)}>
                  <span className="rank-row__pos">{u.rank}º</span>
                  <Avatar url={u.avatar_url} name={u.username} size={38} />
                  <div className="rank-row__who">
                    <strong>@{u.username}</strong>
                    {u.college && <span>{u.college}</span>}
                  </div>
                  <span className="rank-row__pts">{u.points} <small>pts</small></span>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </div>
  )
}
