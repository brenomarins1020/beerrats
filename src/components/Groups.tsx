import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { MAX_GROUPS, answerRequest, cancelRequest, createGroup, groupLink, leaveGroup, markNotifsRead, openGroups, openMyPost, refreshGroup, refreshNotifs,
  requestJoin, setGroupPhoto, useGroupsLoaded, useMyGroups, useNotifs, usePendingGroups, type Notif } from '../lib/groups'
import { useStore } from '../lib/store'
import { api } from '../lib/api'
import { onCommentsLive, onGroupsLive } from '../lib/live'
import { buzz } from '../lib/haptics'
import { fmtPts } from '../lib/points'
import type { Group, GroupMember, MyGroupItem } from '../lib/types'
import { Avatar } from './Avatar'
import { GroupsDemo } from './GroupsDemo'
import { AvatarCropper } from './AvatarCropper'
import { IconBell, IconX } from './Icons'

type Step = 'home' | 'create' | 'join' | 'done'

// Foto do grupo (ou uma 🍺, se não tiver foto)
export function GroupPic({ g, className = '' }: { g: { photo_url?: string | null }; className?: string }) {
  return g.photo_url ? <span className={`${className} gpic`}><img src={g.photo_url} alt="" draggable={false} /></span> : <span className={className}>🍺</span>
}

// Botão que abre a galeria; depois dá pra ajustar a foto (zoom + arrastar) antes de usar
export function PhotoInput({ onPick, children, className }: { onPick: (url: string) => void; children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLInputElement>(null)
  const [raw, setRaw] = useState<File | null>(null)
  const pick = (e: React.ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setRaw(f) }
  const app = typeof document !== 'undefined' ? document.querySelector('.app') : null
  return (
    <>
      <motion.button type="button" className={className} onClick={() => ref.current?.click()} whileTap={{ scale: 0.94 }}>{children}</motion.button>
      <input ref={ref} type="file" accept="image/*" hidden onChange={pick} />
      {app && createPortal(
        <AnimatePresence>{raw && <AvatarCropper key="gcrop" file={raw} square className="cropper--top" onCancel={() => setRaw(null)}
          onDone={(_b, preview) => { setRaw(null); buzz(8); onPick(preview) }} />}</AnimatePresence>, app)}
    </>
  )
}

const slide = { initial: { opacity: 0, x: 18 }, animate: { opacity: 1, x: 0 }, exit: { opacity: 0, x: -18 }, transition: { duration: 0.28, ease: [0.25, 1, 0.5, 1] } }

// Compartilhar o link do grupo (abre o compartilhar do celular; sem ele, WhatsApp)
export async function shareGroup(g: Group) {
  buzz(8)
  const msg = `Entra no grupo ${g.name} no Beer Rats! 🍺 ${groupLink(g)}`
  if (navigator.share) { try { await navigator.share({ text: msg }) } catch { /* cancelou */ } return }
  window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener')
}

// Criar ou pedir pra entrar num grupo. Usado no cadastro (inline) e no app (tela cheia).
export function GroupPicker({ onDone, onSkip, skipLabel = 'Agora não', start = 'home', focusId = null }: { onDone: () => void; onSkip?: () => void; skipLabel?: string; start?: Step; focusId?: string | null }) {
  const { session, toast } = useStore()
  const pendings = usePendingGroups()
  const [step, setStep] = useState<Step>(focusId ? 'join' : start)
  const [name, setName] = useState('')
  const [photo, setPhoto] = useState<string | undefined>()
  const [q, setQ] = useState('')
  const [list, setList] = useState<Group[] | null>(null)
  const [made, setMade] = useState<Group | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState<string | null>(null)

  // Lista de grupos (busca enquanto digita)
  useEffect(() => {
    if (step !== 'join' || !session) return
    let alive = true
    const t = setTimeout(() => {
      api.groupsSearch(session.token, q.trim(), q.trim() ? null : focusId).then((l) => alive && setList(Array.isArray(l) ? l : [])).catch(() => alive && setList([]))
    }, q ? 250 : 0)
    return () => { alive = false; clearTimeout(t) }
  }, [step, q, session, focusId, pendings.length])

  const create = async () => {
    if (name.trim().length < 3) return setErr('O nome precisa de pelo menos 3 letras')
    setBusy('create'); setErr('')
    try {
      const g = await createGroup(name.trim(), photo)
      buzz([10, 30, 10])
      setMade(g); setStep('done')
    } catch (e) { setErr((e as Error).message) } finally { setBusy(null) }
  }
  // Pedir pra entrar: o pedido vai pro sininho do dono e aparece um aviso pequeno no canto
  const ask = async (g: Group) => {
    setBusy(g.id)
    try { await requestJoin(g); buzz([10, 30, 10]); onDone() } catch (e) { toast((e as Error).message, 'gelada') } finally { setBusy(null) }
  }

  return (
    <div className="gp">
      <AnimatePresence mode="wait" initial={false}>
        {step === 'home' && (
          <motion.div key="home" className="gp__step" {...slide}>
            <button className="gp__opt" onClick={() => { buzz(8); setStep('join') }}>
              <span className="gp__opt-ic">🔑</span>
              <span><b>Entrar em um grupo</b></span>
            </button>
            <button className="gp__opt" onClick={() => { buzz(8); setStep('create') }}>
              <span className="gp__opt-ic">➕</span>
              <span><b>Criar um grupo</b></span>
            </button>
            {onSkip && <button className="gp__skip" onClick={onSkip}>{skipLabel}</button>}
          </motion.div>
        )}

        {step === 'create' && (
          <motion.div key="create" className="gp__step" {...slide}>
            <h2>Criar grupo</h2>
            <div className="gp__make">
              <PhotoInput className={`gp__make-pic ${photo ? 'has-photo' : ''}`} onPick={setPhoto}>
                {photo ? <img src={photo} alt="" draggable={false} /> : <><span>📷</span><small>Foto</small></>}
              </PhotoInput>
              <input className="gp__input" placeholder="Nome do grupo" value={name} maxLength={24} onChange={(e) => { setName(e.target.value); setErr('') }} />
            </div>
            <p className="auth__error">{err}</p>
            <button className="btn btn--green btn--block" onClick={create} disabled={busy === 'create'}>
              {busy === 'create' ? <span className="dots"><i /><i /><i /></span> : 'Criar grupo'}
            </button>
            <button className="gp__skip" onClick={() => setStep('home')}>Voltar</button>
          </motion.div>
        )}

        {step === 'join' && (
          <motion.div key="join" className="gp__step" {...slide}>
            <h2>Entrar em um grupo</h2>
            <input className="gp__input" placeholder="Procurar grupo pelo nome" value={q} onChange={(e) => setQ(e.target.value)} autoCapitalize="none" autoCorrect="off" />
            <p className="gp__hint">Você pede pra entrar e o criador do grupo precisa aceitar.</p>
            <div className="gp__list">
              {list === null ? <p className="gp__empty"><span className="dots"><i /><i /><i /></span></p> : list.map((g, i) => {
                const wait = g.pending || pendings.some((p) => p.id === g.id)
                return (
                  <motion.div key={g.id} className="gp__row" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 + i * 0.04, duration: 0.3, ease: [0.25, 1, 0.5, 1] }}>
                    <div className="gp__row-main">
                      <GroupPic g={g} className="gp__row-ic" />
                      <span className="gp__row-txt"><b>{g.name}</b><small>{g.members} {g.members === 1 ? 'membro' : 'membros'} · criado por @{g.owner}</small></span>
                      {g.member ? <span className="gp__wait">✅ Você tá aqui</span>
                        : wait ? <span className="gp__wait">⏳ Pedido enviado</span>
                        : <motion.button className="gp__join" onClick={() => ask(g)} whileTap={{ scale: 0.9 }} disabled={!!busy}>{busy === g.id ? '…' : 'Pedir pra entrar'}</motion.button>}
                    </div>
                  </motion.div>
                )
              })}
              {list?.length === 0 && <p className="gp__empty">{q ? <>Nenhum grupo com esse nome 🤔<br />Que tal criar um?</> : <>Ainda não tem nenhum grupo 🤔<br />Cria o primeiro!</>}</p>}
            </div>
            <button className="gp__skip" onClick={() => { setQ(''); setStep('home') }}>Voltar</button>
          </motion.div>
        )}

        {step === 'done' && made && (
          <motion.div key="done" className="gp__step" {...slide}>
            <motion.div className="gp__hero gp__hero--done" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 14 }}><GroupPic g={made} className="gp__hero-pic" /></motion.div>
            <h2>{made.name}</h2>
            <button className="btn btn--green btn--block" onClick={() => shareGroup(made)}>Convidar a galera</button>
            <button className="gp__skip gp__skip--strong" onClick={onDone}>Pronto 🍺</button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// Tela cheia com o seletor (aberta pelo perfil, pela Arena, pelo postar, pelo link de convite...)
export function GroupsSheet() {
  const [open, setOpen] = useState(false)
  const [focus, setFocus] = useState<string | null>(null)
  const [change, setChange] = useState(false)
  const groups = useMyGroups()
  const pendings = usePendingGroups()
  useEffect(() => {
    const on = (e: Event) => { setFocus((e as CustomEvent).detail ?? null); setChange(false); setOpen(true); void refreshGroup() }
    window.addEventListener('br:groups-open', on)
    return () => window.removeEventListener('br:groups-open', on)
  }, [])
  // grupo meu em destaque (tocado na bio, ou o primeiro); um link de convite de outro grupo abre o seletor
  const sel = groups.find((g) => g.id === focus) ?? (!focus ? groups[0] : undefined)
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="gsheet" initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 380, damping: 40 }}>
          <button className="icon-btn gsheet__x" onClick={() => setOpen(false)} aria-label="Fechar"><IconX /></button>
          {change ? (
            <GroupPicker key="add" onDone={() => setOpen(false)} onSkip={() => setChange(false)} skipLabel="Voltar" />
          ) : sel ? (
            <GroupInfo key={sel.id} group={sel} groups={groups} onPick={setFocus} onAdd={() => setChange(true)} onLeft={() => (groups.length > 1 ? setFocus(null) : setOpen(false))} />
          ) : !focus && pendings.length > 0 ? (
            <div className="gp__step">
              <div className="gp__hero">⏳</div>
              <h2>Esperando aceitar</h2>
              {pendings.map((p) => (
                <div key={p.id} className="gp__pend">
                  <p className="gp__sub">Você pediu pra entrar no <b>{p.name}</b>. O <b>@{p.owner}</b> precisa aceitar — a resposta chega no sininho 🔔.</p>
                  <button className="gp__skip" onClick={() => { buzz(8); void cancelRequest(p.id) }}>Cancelar pedido</button>
                </div>
              ))}
              <button className="gp__skip gp__skip--strong" onClick={() => setChange(true)}>Entrar ou criar outro grupo</button>
            </div>
          ) : (
            <GroupPicker key={'f' + (focus ?? '')} focusId={focus} onDone={() => setOpen(false)} />
          )}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

// Aviso pra quem já tem conta e ainda não tem grupo: "Chegaram os grupos" (aparece uma vez)
export function GroupsAnnounce() {
  const { session } = useStore()
  const groups = useMyGroups()
  const pendings = usePendingGroups()
  const loaded = useGroupsLoaded()
  const key = 'br_announce_grupos_' + (session?.user.username ?? '')
  const [open, setOpen] = useState(false)
  const [more, setMore] = useState(false)
  useEffect(() => {
    if (!loaded || localStorage.getItem(key)) return
    localStorage.setItem(key, '1')
    if (!groups.length && !pendings.length && !new URLSearchParams(location.search).get('g')) { const t = setTimeout(() => setOpen(true), 900); return () => clearTimeout(t) }
  }, [loaded]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="announce" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div className="announce__card gcard" initial={{ scale: 0.9, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, opacity: 0 }} transition={{ type: 'spring', stiffness: 320, damping: 26 }}>
            {!more ? (
              <div className="gcard__top">
                <div className="gcard__phone"><GroupsDemo /></div>
                <h2>Chegaram os grupos! 👥</h2>
                <p>Agora você pode postar só pra galera do seu grupo.</p>
                <motion.button className="btn btn--green btn--block gcard__more" whileTap={{ scale: 0.97 }} onClick={() => { buzz(8); setMore(true) }}>Entrar ou criar um grupo</motion.button>
                <button className="gp__skip" onClick={() => setOpen(false)}>Agora não</button>
              </div>
            ) : (
              <GroupPicker onDone={() => setOpen(false)} onSkip={() => setOpen(false)} />
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

// Lista de quem tá no grupo (do que tem mais ponto pro que tem menos): primeiro 7 (você sempre aparece); o "+N" abre o resto
function MemberList({ mem }: { mem: GroupMember[] }) {
  const { session, openProfile } = useStore()
  const [all, setAll] = useState(false)
  const meIdx = mem.findIndex((m) => m.me)
  const top = mem.slice(0, 6)
  const first: GroupMember[] = meIdx >= 6 ? [...top, mem[meIdx]] : mem.slice(0, 7)
  const rest = mem.filter((m) => !first.includes(m))
  const shown = all ? mem : first
  return (
    <ol className="gmem__list">
      {shown.map((m, i) => (
        <motion.li key={m.username} className={`gmem__row ${m.me ? 'is-me' : ''}`}
          initial={{ opacity: 0, x: -24, scale: 0.96 }} animate={{ opacity: 1, x: 0, scale: 1 }}
          transition={{ delay: all ? 0 : 0.12 + i * 0.07, type: 'spring', stiffness: 420, damping: 30 }}
          onClick={() => { if (!m.me) openProfile(m.username) }}>
          <Avatar url={m.me ? session?.user.avatar_url ?? m.avatar_url : m.avatar_url} name={m.username} size={38} ring={m.me} />
          <span className="gmem__who"><b>@{m.username}</b>{(m.owner || m.me) && <small>{m.owner ? '👑 criou o grupo' : ''}{m.owner && m.me ? ' · ' : ''}{m.me ? 'você' : ''}</small>}</span>
          <span className="gmem__pts">{fmtPts(m.points)} <small>pts</small></span>
        </motion.li>
      ))}
      {rest.length > 0 && !all && (
        <motion.li key="more" className="gmem__more" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.7 }}>
          <motion.button whileTap={{ scale: 0.94 }} onClick={() => { buzz(8); setAll(true) }}>+ {rest.length} no grupo · ver todos</motion.button>
        </motion.li>
      )}
    </ol>
  )
}

// Tela de um dos meus grupos (tocando no nome do grupo no perfil): membros + link pra compartilhar
export function GroupInfo({ group: g, groups, onPick, onAdd, onLeft, stats }: { group: MyGroupItem; groups: MyGroupItem[]; onPick: (id: string) => void; onAdd: () => void; onLeft: () => void; stats?: { points: number; rank: number; total: number } | null }) {
  const { toast, ask } = useStore()
  const link = groupLink(g)
  const copy = async () => {
    buzz(8)
    try { await navigator.clipboard.writeText(link); toast('Link copiado 🔗', 'quente') } catch { toast('Não deu pra copiar', 'gelada') }
  }
  const leave = async () => {
    if (!(await ask({ title: `Sair do ${g.name}?`, text: g.mine && g.members > 1 ? 'Quem entrou primeiro vira o dono do grupo.' : undefined, ok: 'Sair', danger: true }))) return
    try { await leaveGroup(g.id); buzz(10); toast(`Você saiu do ${g.name}`, 'info'); onLeft() } catch (e) { toast((e as Error).message, 'gelada') }
  }
  return (
    <div className="gjoin__in gmem ginfo">
      {groups.length > 1 && (
        <div className="scope ginfo__tabs">
          {groups.map((x) => (
            <button key={x.id} className={x.id === g.id ? 'is-on' : ''} onClick={() => { buzz(6); onPick(x.id) }}><GroupPic g={x} className="scope__pic" /> {x.name}</button>
          ))}
        </div>
      )}
      <div className="gmem__head">
        {g.mine ? (
          <PhotoInput className="ginfo__pic" onPick={async (url) => { try { await setGroupPhoto(g.id, url); toast('Foto do grupo atualizada 📸', 'quente') } catch (e) { toast((e as Error).message, 'gelada') } }}>
            <GroupPic g={g} className="gmem__emoji" /><i>📷</i>
          </PhotoInput>
        ) : <GroupPic g={g} className="gmem__emoji" />}
        <div><h2>{g.name}</h2><small>{g.members} {g.members === 1 ? 'membro' : 'membros'}</small></div>
      </div>
      {stats && (
        <motion.div className="gtab__stats" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: [0.25, 1, 0.5, 1] }}>
          <span><b>#{stats.rank}</b><small>de {stats.total} grupos</small></span>
          <span><b>{fmtPts(stats.points)}</b><small>pontos do grupo</small></span>
        </motion.div>
      )}
      <MemberList key={g.id} mem={g.list ?? []} />
      <motion.div className="ginfo__share" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.55, duration: 0.35, ease: [0.25, 1, 0.5, 1] }}>
        <p className="ginfo__label">Chama a galera pro grupo</p>
        <button className="ginfo__link" onClick={copy}><span>{link.replace('https://', '')}</span><small>Copiar</small></button>
        <motion.button className="btn btn--green btn--block" whileTap={{ scale: 0.97 }} onClick={() => shareGroup(g)}>Compartilhar link</motion.button>
        {groups.length < MAX_GROUPS
          ? <button className="gp__skip" onClick={() => { buzz(6); onAdd() }}>Entrar ou criar outro grupo ({groups.length}/{MAX_GROUPS})</button>
          : <p className="gp__hint ginfo__max">Você está em {MAX_GROUPS} grupos, o máximo 🍻</p>}
        <button className="gp__skip ginfo__leave" onClick={leave}>Sair do grupo</button>
      </motion.div>
    </div>
  )
}

// "Pedido aceito! Você tá no grupo" → Bora beber → lista com quem tá no grupo
export function JoinedFlow({ group: g, onClose }: { group: Group; onClose: () => void }) {
  const [list, setList] = useState(false)
  const cur = useMyGroups().find((x) => x.id === g.id)
  return (
    <AnimatePresence mode="wait" initial={false}>
      {!list ? (
        <motion.div key="ok" className="gjoin__in" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, x: -30 }} transition={{ duration: 0.2 }}>
          <div className="gjoin__burst">
            {Array.from({ length: 12 }, (_, i) => (
              <span key={i} className="gjoin__ray" style={{ transform: `rotate(${i * 30}deg)` }}>
                <motion.i initial={{ scaleY: 0, opacity: 1 }} animate={{ scaleY: [0, 1, 1], opacity: [1, 1, 0] }} transition={{ delay: 0.25, duration: 0.8 }} />
              </span>
            ))}
            <motion.span className="gjoin__emoji" initial={{ scale: 0, rotate: -30 }} animate={{ scale: [0, 1.3, 1], rotate: 0 }} transition={{ duration: 0.6, ease: 'easeOut' }}><GroupPic g={g} className="gjoin__pic" /></motion.span>
          </div>
          <motion.p className="gjoin__ok" initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.4 }}>✅ Pedido aceito!</motion.p>
          <motion.h2 initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.5 }}>Você tá no grupo</motion.h2>
          <motion.h3 initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.6 }}>{g.name}</motion.h3>
          <motion.button className="btn btn--green btn--block" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.85 }} whileTap={{ scale: 0.96 }}
            onClick={() => { buzz(10); setList(true) }}>Bora beber 🍺</motion.button>
        </motion.div>
      ) : (
        <motion.div key="list" className="gjoin__in gmem" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}>
          <div className="gmem__head">
            <GroupPic g={g} className="gmem__emoji" />
            <div><h2>{g.name}</h2><small>{(cur ?? g).members} membros</small></div>
          </div>
          <MemberList mem={cur?.list ?? []} />
          <motion.button className="btn btn--green btn--block" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.75 }} whileTap={{ scale: 0.96 }}
            onClick={() => { buzz(8); onClose() }}>Bora 🍻</motion.button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

// Quando aceitam meu pedido, a animação aparece por cima de tudo (ao vivo)
export function GroupJoinedFx() {
  const [g, setG] = useState<Group | null>(null)
  useEffect(() => {
    const on = (e: Event) => { setG((e as CustomEvent).detail); buzz([20, 40, 20, 40, 30]) }
    window.addEventListener('br:group-joined', on)
    return () => window.removeEventListener('br:group-joined', on)
  }, [])
  return (
    <AnimatePresence>
      {g && (
        <motion.div className="gjoin" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="gjoin__box"><JoinedFlow group={g} onClose={() => setG(null)} /></div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

// Avisinhos pequenos no canto de cima (não ocupam a tela). Vários ficam empilhados; arrasta pra cima pra sumir.
type Pop = { text: string; icon: string; id: number }
export function NotifPop() {
  const [pops, setPops] = useState<Pop[]>([])
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = []
    const on = (e: Event) => {
      const p = (e as CustomEvent).detail as Pop
      buzz([10, 30, 10])
      setPops((l) => [p, ...l].slice(0, 4))
      timers.push(setTimeout(() => setPops((l) => l.filter((x) => x.id !== p.id)), 6000))
    }
    const clear = () => setPops([])
    window.addEventListener('br:notif-pop', on)
    window.addEventListener('br:notif-pops-clear', clear)
    return () => { window.removeEventListener('br:notif-pop', on); window.removeEventListener('br:notif-pops-clear', clear); timers.forEach(clearTimeout) }
  }, [])
  const drop = (id: number) => setPops((l) => l.filter((x) => x.id !== id))
  return (
    <div className="npops">
      <AnimatePresence initial={false}>
        {pops.map((p) => (
          <motion.div key={p.id} layout className="npop" drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0.9, bottom: 0.1 }}
            onDragEnd={(_, info) => { if (info.offset.y < -30 || info.velocity.y < -300) { buzz(6); drop(p.id) } }}
            initial={{ opacity: 0, y: -16, scale: 0.92 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -60, transition: { duration: 0.18 } }}
            transition={{ type: 'spring', stiffness: 460, damping: 30 }}>
            <span className="npop__icon">{p.icon}</span>
            <p>{p.text}</p>
            <i className="npop__grip" />
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}

const ago = (t: number) => {
  const m = Math.round((Date.now() - t) / 60000)
  if (m < 1) return 'agora'
  if (m < 60) return `${m} min`
  const h = Math.round(m / 60)
  return h < 24 ? `${h} h` : `${Math.round(h / 24)} d`
}

function NotifItem({ n }: { n: Notif }) {
  const pendings = usePendingGroups()
  const { ask, setTab } = useStore()
  if (n.kind === 'comment' && n.comment) {
    const c = n.comment
    return (
      <button className="nitem nitem--tap" onClick={() => { buzz(8); window.dispatchEvent(new Event('br:notif-close')); setTab('profile'); openMyPost(c.post_id) }}>
        <Avatar url={c.avatar_url} name={n.user ?? ''} size={38} />
        <div className="nitem__body">
          <p><b>@{n.user}</b> comentou na sua foto: <span className="nitem__quote">“{c.body}”</span></p>
          <small>{ago(n.at)}</small>
        </div>
        <img className="nitem__thumb" src={c.image_url} alt="" />
      </button>
    )
  }
  const g = n.group
  if (!g) return null
  if (n.kind === 'request') return (
    <div className="nitem">
      <Avatar url={n.avatar_url ?? null} name={n.user ?? ''} size={38} />
      <div className="nitem__body">
        <p><b>@{n.user}</b> quer entrar no seu grupo <b>{g.name}</b></p>
        <small>{ago(n.at)}</small>
        {n.status === 'pending' ? (
          <div className="nitem__btns">
            <motion.button className="nitem__no" whileTap={{ scale: 0.92 }} onClick={() => { buzz(10); void answerRequest(n, false) }}>Recusar</motion.button>
            <motion.button className="nitem__yes" whileTap={{ scale: 0.92 }} onClick={() => { buzz([10, 30, 10]); void answerRequest(n, true) }}>Aceitar</motion.button>
          </div>
        ) : <span className={`nitem__done ${n.status === 'accepted' ? 'is-ok' : ''}`}>{n.status === 'accepted' ? '✅ Você aceitou' : n.status === 'withdrawn' ? 'Pedido retirado' : 'Você recusou'}</span>}
      </div>
    </div>
  )
  if (n.status === 'accepted') return (
    <div className="nitem">
      <span className="nitem__ic nitem__ic--ok">✅</span>
      <div className="nitem__body">
        <p><b>@{n.user}</b> aceitou seu pedido! Você entrou no <b>{g.name}</b>.</p>
        <small>{ago(n.at)}</small>
        <span className="nitem__done is-ok">Você tá no grupo 🍻</span>
      </div>
    </div>
  )
  if (n.status === 'declined') return (
    <div className="nitem">
      <span className="nitem__ic">🙅</span>
      <div className="nitem__body">
        <p><b>@{n.user}</b> recusou seu pedido pro <b>{g.name}</b>.</p>
        <small>{ago(n.at)}</small>
      </div>
    </div>
  )
  return (
    <div className="nitem">
      <span className="nitem__ic">📨</span>
      <div className="nitem__body">
        <p>Você pediu pra entrar no <b>{g.name}</b>. Fala com o <b>@{n.user}</b>, dono do grupo, pra aceitar 😉</p>
        <small>{ago(n.at)}</small>
        {n.status === 'withdrawn' ? <span className="nitem__done">Você retirou o pedido</span>
          : pendings.some((p) => p.id === g.id) && (
            <motion.button className="nitem__no nitem__enter" whileTap={{ scale: 0.95 }}
              onClick={async () => { if (await ask({ title: `Retirar o pedido pro ${g.name}?`, ok: 'Retirar', danger: true })) { buzz(10); void cancelRequest(g.id) } }}>
              Retirar pedido
            </motion.button>
          )}
      </div>
    </div>
  )
}

// Sininho (só no seu perfil): abre a lista de notificações num quadradinho no canto
export function NotifBell({ active }: { active: boolean }) {
  const list = useNotifs()
  const [open, setOpen] = useState(false)
  const unread = list.some((n) => !n.read)
  useEffect(() => { if (!active) setOpen(false) }, [active])
  useEffect(() => {
    const close = () => setOpen(false)
    window.addEventListener('br:notif-close', close)
    return () => window.removeEventListener('br:notif-close', close)
  }, [])
  // abrindo o sino, os avisinhos do canto somem (já estão aqui na lista)
  const toggle = () => { buzz(8); setOpen((o) => !o); markNotifsRead(); window.dispatchEvent(new Event('br:notif-pops-clear')); void refreshNotifs() }
  return (
    <>
      <button className="icon-btn icon-btn--glass nbell" onClick={toggle} aria-label="Notificações">
        <IconBell size={19} />
        <AnimatePresence>
          {unread && active && <motion.span key="d" className="ndot" initial={{ scale: 0.6 }} animate={{ scale: [0.6, 1.25, 1] }} exit={{ scale: 0 }} transition={{ duration: 0.35 }}>!</motion.span>}
        </AnimatePresence>
      </button>
      {createPortal(
        <AnimatePresence>
          {open && active && (
            <>
              <motion.div key="bg" className="npanel-bg" onClick={() => setOpen(false)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
              <motion.div key="panel" className="npanel" initial={{ opacity: 0, scale: 0.9, y: -10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: -8 }} transition={{ type: 'spring', stiffness: 460, damping: 32 }}>
                <p className="npanel__title">Notificações</p>
                {list.length === 0 ? <p className="npanel__empty">Nada por aqui ainda 🍺</p> : (
                  <div className="npanel__list">
                    {list.map((n, i) => (
                      <motion.div key={n.id} initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: Math.min(i, 8) * 0.04 }}>
                        <NotifItem n={n} />
                      </motion.div>
                    ))}
                  </div>
                )}
              </motion.div>
            </>
          )}
        </AnimatePresence>,
        document.querySelector('.app') ?? document.body,
      )}
    </>
  )
}

// Bolinha vermelha na aba Perfil (abrindo o perfil, ela fica só no sininho)
export function NavNotifDot({ active }: { active: boolean }) {
  const list = useNotifs()
  if (active || !list.some((n) => !n.read)) return null
  return <motion.span className="ndot ndot--nav" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 26 }}>!</motion.span>
}

// Escolha de onde postar (na tela de nova foto): meus grupos já vêm marcados; dá pra marcar o Geral junto
export type Where = { geral: boolean; groups: string[] }
export function PostWhere({ value, onChange }: { value: Where; onChange: (v: Where) => void }) {
  const groups = useMyGroups()
  const pendings = usePendingGroups()
  const { toast } = useStore()
  const count = (value.geral ? 1 : 0) + value.groups.length
  const toggle = (next: Where) => {
    if ((next.geral ? 1 : 0) + next.groups.length === 0) { buzz(15); toast('Escolhe pelo menos um lugar pra postar', 'info'); return }
    buzz(6); onChange(next)
  }
  return (
    <div className="pwhere">
      <p className="pwhere__label">Postar em {groups.length > 1 && <small>· toca pra tirar ou pôr</small>}</p>
      <div className="pwhere__chips">
        {groups.map((g) => {
          const on = value.groups.includes(g.id)
          return (
            <motion.button key={g.id} className={`pchip ${on ? 'is-on' : ''}`} whileTap={{ scale: 0.94 }}
              onClick={() => toggle({ ...value, groups: on ? value.groups.filter((x) => x !== g.id) : [...value.groups, g.id] })}>
              <i className="pchip__tick">{on ? '✓' : ''}</i><GroupPic g={g} className="pchip__pic" /><b>{g.name}</b>
            </motion.button>
          )
        })}
        <motion.button className={`pchip ${value.geral ? 'is-on' : ''}`} whileTap={{ scale: 0.94 }}
          onClick={() => (groups.length ? toggle({ ...value, geral: !value.geral }) : undefined)}>
          {groups.length > 0 && <i className="pchip__tick">{value.geral ? '✓' : ''}</i>}<span className="pchip__pic">🌍</span><b>Geral</b>
        </motion.button>
        {!groups.length && (pendings[0] ? (
          <span className="pchip pchip--add">⏳ <b>{pendings[0].name}</b></span>
        ) : (
          <motion.button className="pchip pchip--add" onClick={() => openGroups()} whileTap={{ scale: 0.94 }}>👥 <b>Entrar num grupo</b></motion.button>
        ))}
      </div>
      {count > 1 && <p className="pwhere__note">Uma foto só, em {count} lugares · conta ponto 1 vez</p>}
    </div>
  )
}

// Mantém grupo e sininho em dia: ao vivo (pedido novo, resposta, comentário) e de tempo em tempo
export function NotifSync() {
  const { session } = useStore()
  const uid = session?.user.id
  useEffect(() => {
    if (!uid) return
    const tick = () => { void refreshNotifs(); void refreshGroup() }
    const id = setInterval(tick, 30000)
    const onVis = () => document.visibilityState === 'visible' && tick()
    document.addEventListener('visibilitychange', onVis)
    const offG = onGroupsLive((owner, user) => { if (owner === uid || user === uid) tick() })
    const offC = onCommentsLive((_p, owner) => { if (owner === uid) void refreshNotifs() })
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', onVis); offG(); offC() }
  }, [uid])
  return null
}
