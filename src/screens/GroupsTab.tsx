import { AnimatePresence, motion, type PanInfo } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { useStore } from '../lib/store'
import { api } from '../lib/api'
import { buzz } from '../lib/haptics'
import { fmtPts } from '../lib/points'
import { MAX_GROUPS, cancelRequest, createGroup, openGroups, refreshGroup, useMyGroups, usePendingGroups } from '../lib/groups'
import type { GroupRank, Post } from '../lib/types'
import { GroupPic, GroupPicker, PhotoInput, shareGroup } from '../components/Groups'
import { PostViewer } from '../components/PostViewer'
import { Avatar } from '../components/Avatar'
import { IconShare } from '../components/Icons'

const ease = [0.25, 1, 0.5, 1] as const

// Aba "Grupos" (preview): fotos dos seus grupos empilhadas + lista dos seus grupos + criar um novo
export function GroupsTab() {
  const { tab, session } = useStore()
  const groups = useMyGroups()
  const pendings = usePendingGroups()
  const [ranks, setRanks] = useState<GroupRank[] | null>(null)
  const [feed, setFeed] = useState<Post[] | null>(null)
  const [view, setView] = useState<'list' | 'create' | 'join'>('list')
  const [open, setOpen] = useState<Post | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  useEffect(() => { scroller.current?.scrollTo({ top: 0 }) }, [view])
  const active = tab === 'groups'
  const gkey = groups.map((g) => g.id).join(',')

  useEffect(() => {
    if (!active || !session) return
    void refreshGroup()
    api.rankingGroups().then((r) => setRanks(Array.isArray(r) ? r : [])).catch(() => {})
  }, [active, session])
  useEffect(() => {
    if (!active || !session) return
    if (!gkey) { setFeed([]); return }
    api.groupFeed(session.token, 30).then((f) => setFeed(Array.isArray(f) ? f : [])).catch(() => setFeed((x) => x ?? []))
  }, [active, session, gkey])
  useEffect(() => { if (!active) setView('list') }, [active])

  const canMore = groups.length < MAX_GROUPS

  return (
    <div className="screen">
    <div ref={scroller} className="screen screen--scroll gtab">
      {view === 'list' ? (
          <motion.div key="list" initial={false} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.25, ease }}>
            <header className="ranking__head"><h1>Grupos</h1></header>
            <div className="gtab__body">
              {groups.length > 0 && <PhotoStack posts={feed} onOpen={setOpen} />}

              <h3 className="gtab__h">{groups.length ? 'Seus grupos' : 'Você ainda não tem grupo'}</h3>
              <div className="gtab__list">
                {groups.map((g, i) => {
                  const rk = ranks?.find((r) => r.id === g.id)
                  return (
                    <motion.div key={g.id} className="gtab__group" role="button" onClick={() => { buzz(8); openGroups(g.id) }}
                      initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.04 * i, duration: 0.3, ease }}>
                      <GroupPic g={g} className="gtab__gpic" />
                      <span className="gtab__gtxt">
                        <b>{g.name}</b>
                        <small>{g.members} {g.members === 1 ? 'membro' : 'membros'}{rk ? <> · <em>#{rk.rank}</em> · {fmtPts(rk.points)} pts</> : null}</small>
                      </span>
                      <motion.button className="gtab__share" whileTap={{ scale: 0.88 }} aria-label={`Compartilhar ${g.name}`}
                        onClick={(e) => { e.stopPropagation(); void shareGroup(g) }}>
                        <IconShare size={18} />
                      </motion.button>
                    </motion.div>
                  )
                })}

                {pendings.map((p) => (
                  <div key={p.id} className="gtab__group is-pending">
                    <GroupPic g={p} className="gtab__gpic" />
                    <span className="gtab__gtxt"><b>{p.name}</b><small>⏳ Esperando o @{p.owner} aceitar</small></span>
                    <button className="gtab__cancel" onClick={() => { buzz(8); void cancelRequest(p.id) }}>Cancelar</button>
                  </div>
                ))}

                {canMore ? (
                  <motion.button className="gtab__group gtab__new" whileTap={{ scale: 0.98 }} onClick={() => { buzz(8); setView('create') }}>
                    <span className="gtab__gpic gtab__plus">+</span>
                    <span className="gtab__gtxt"><b>Criar grupo novo</b><small>Você vira o dono do grupo</small></span>
                  </motion.button>
                ) : <p className="gp__hint gtab__max">Você está em {MAX_GROUPS} grupos, o máximo 🍻</p>}
              </div>
              {canMore && <button className="gp__skip gtab__join" onClick={() => { buzz(6); setView('join') }}>🔑 Entrar em um grupo que já existe</button>}
            </div>
          </motion.div>
        ) : view === 'create' ? (
          <motion.div key="create" className="gtab__sub" initial={{ opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.25, ease }}>
            <button className="gtab__back" onClick={() => setView('list')}>‹ Grupos</button>
            <NewGroup onMade={() => setView('list')} />
          </motion.div>
        ) : (
          <motion.div key="join" className="gtab__sub" initial={{ opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.25, ease }}>
            <button className="gtab__back" onClick={() => setView('list')}>‹ Grupos</button>
            <GroupPicker start="join" onDone={() => setView('list')} onSkip={() => setView('list')} skipLabel="Voltar" />
          </motion.div>
        )}
    </div>
      <AnimatePresence>{open && <PostViewer key={open.id} post={open} onClose={() => setOpen(null)} onDeleted={() => setFeed((f) => f?.filter((x) => x.id !== open.id) ?? f)} />}</AnimatePresence>
    </div>
  )
}

// Pilha com as fotos postadas nos seus grupos: arrasta pro lado pra passar, toca pra abrir
function PhotoStack({ posts, onOpen }: { posts: Post[] | null; onOpen: (p: Post) => void }) {
  const [order, setOrder] = useState<Post[]>([])
  const dragged = useRef(0)
  useEffect(() => { setOrder(posts ?? []) }, [posts])
  const next = () => { buzz(6); setOrder((o) => (o.length > 1 ? [...o.slice(1), o[0]] : o)) }
  const end = (_: unknown, i: PanInfo) => {
    dragged.current = Date.now()
    if (Math.abs(i.offset.x) > 70 || Math.abs(i.velocity.x) > 500) next() }

  if (posts === null) return <div className="gstack gstack--load"><span className="dots"><i /><i /><i /></span></div>
  if (!posts.length) return (
    <div className="gstack gstack--empty">
      <span>📸</span>
      <p>Ninguém postou nos seus grupos ainda.<br />Posta a primeira!</p>
    </div>
  )
  const shown = order.slice(0, 4)
  return (
    <>
      <div className="gstack">
        {shown.map((p, i) => {
          const top = i === 0
          const rot = [0, -5, 4, -2][i]
          return (
            <motion.div key={p.id} className="gstack__card" style={{ zIndex: 10 - i }}
              initial={false}
              animate={{ rotate: rot, scale: 1 - i * 0.04, y: i * 8, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 320, damping: 28 }}
              drag={top && order.length > 1 ? 'x' : false} dragSnapToOrigin onDragStart={() => { dragged.current = Date.now() }} onDragEnd={end}
              onTap={() => { if (top && Date.now() - dragged.current > 250) { buzz(8); onOpen(p) } }}>
              <img src={p.image_url} alt="" draggable={false} />
              {top && (
                <div className="gstack__info">
                  <Avatar url={p.author.avatar_url} name={p.author.username} size={26} />
                  <span><b>@{p.author.username}</b>{p.groups?.length ? <small>{p.groups.join(' · ')}</small> : null}</span>
                </div>
              )}
            </motion.div>
          )
        })}
      </div>
      {order.length > 1 && <p className="gstack__hint">Arrasta pro lado pra ver a próxima · {posts.length} fotos</p>}
    </>
  )
}

// Criar um grupo seu: foto + nome
function NewGroup({ onMade }: { onMade: () => void }) {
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
      onMade()
      toast(`Grupo ${g.name} criado! Chama a galera 🍻`, 'quente')
      setTimeout(() => void shareGroup(g), 500)
    } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  return (
    <div className="gtab__card">
      <h3>{groups.length ? 'Criar outro grupo' : 'Criar seu grupo'}</h3>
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
