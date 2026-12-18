import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { useStore } from '../lib/store'
import { api } from '../lib/api'
import { buzz } from '../lib/haptics'
import { MAX_GROUPS, cancelRequest, createGroup, refreshGroup, useMyGroups, usePendingGroups } from '../lib/groups'
import type { GroupRank } from '../lib/types'
import { GroupInfo, GroupPic, GroupPicker, PhotoInput, shareGroup } from '../components/Groups'

// Aba "Grupos" (preview): seus grupos com pontos e posição + um lugar pra criar o seu
export function GroupsTab() {
  const { tab, session } = useStore()
  const groups = useMyGroups()
  const pendings = usePendingGroups()
  const [focus, setFocus] = useState<string | null>(null)
  const [ranks, setRanks] = useState<GroupRank[] | null>(null)
  const [join, setJoin] = useState(false)
  const newRef = useRef<HTMLDivElement>(null)
  const active = tab === 'groups'

  useEffect(() => {
    if (!active || !session) return
    void refreshGroup()
    api.rankingGroups().then((r) => setRanks(Array.isArray(r) ? r : [])).catch(() => {})
  }, [active, session])

  const sel = groups.find((g) => g.id === focus) ?? groups[0]
  const rk = sel && ranks?.find((r) => r.id === sel.id)
  const stats = rk ? { points: rk.points, rank: rk.rank, total: ranks!.length } : null
  const canMore = groups.length < MAX_GROUPS
  const toNew = () => newRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  return (
    <div className="screen screen--scroll gtab">
      <header className="ranking__head"><h1>Grupos</h1></header>
      <div className="gtab__body">
        {sel ? (
          <GroupInfo key={sel.id} group={sel} groups={groups} stats={stats} onPick={setFocus} onAdd={toNew} onLeft={() => setFocus(null)} />
        ) : (
          <motion.div className="gtab__empty" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
            <div className="gp__hero">👥</div>
            <h2>Você ainda não tem grupo</h2>
            <p>Cria o grupo da sua galera e vejam quem bebe mais 🍻</p>
          </motion.div>
        )}

        {pendings.map((p) => (
          <div key={p.id} className="gtab__pend">
            <GroupPic g={p} className="gtab__pend-pic" />
            <span><b>{p.name}</b><small>⏳ Esperando o @{p.owner} aceitar</small></span>
            <button onClick={() => { buzz(8); void cancelRequest(p.id) }}>Cancelar</button>
          </div>
        ))}

        {canMore && (
          <div ref={newRef} className="gtab__new">
            <AnimatePresence mode="wait" initial={false}>
              {join ? (
                <motion.div key="join" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  <GroupPicker start="join" onDone={() => setJoin(false)} onSkip={() => setJoin(false)} skipLabel="Voltar" />
                </motion.div>
              ) : (
                <motion.div key="new" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  <NewGroup onMade={(id) => setFocus(id)} />
                  <button className="gp__skip" onClick={() => { buzz(6); setJoin(true) }}>🔑 Ou entrar em um grupo que já existe</button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>
    </div>
  )
}

// Criar um grupo seu: foto + nome, direto na aba
function NewGroup({ onMade }: { onMade: (id: string) => void }) {
  const { toast } = useStore()
  const groups = useMyGroups()
  const [name, setName] = useState('')
  const [photo, setPhoto] = useState<string | undefined>()
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const create = async () => {
    if (name.trim().length < 3) return setErr('O nome precisa de pelo menos 3 letras')
    setBusy(true); setErr('')
    try {
      const g = await createGroup(name.trim(), photo)
      buzz([10, 30, 10])
      setName(''); setPhoto(undefined)
      onMade(g.id)
      document.querySelector('.gtab')?.scrollTo({ top: 0, behavior: 'smooth' })
      toast(`Grupo ${g.name} criado! Chama a galera 🍻`, 'quente')
      setTimeout(() => void shareGroup(g), 500)
    } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  return (
    <div className="gtab__card">
      <h3>{groups.length ? 'Criar outro grupo seu' : 'Criar um grupo seu'}</h3>
      <p>Você vira o dono: aceita quem entra e muda a foto.</p>
      <div className="gp__make">
        <PhotoInput className={`gp__make-pic ${photo ? 'has-photo' : ''}`} onPick={setPhoto}>
          {photo ? <img src={photo} alt="" draggable={false} /> : <><span>📷</span><small>Foto</small></>}
        </PhotoInput>
        <input className="gp__input" placeholder="Nome do grupo" value={name} maxLength={24} onChange={(e) => { setName(e.target.value); setErr('') }} />
      </div>
      {err && <p className="auth__error">{err}</p>}
      <motion.button className="btn btn--green btn--block" whileTap={{ scale: 0.97 }} onClick={create} disabled={busy}>
        {busy ? <span className="dots"><i /><i /><i /></span> : 'Criar grupo'}
      </motion.button>
    </div>
  )
}
