import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { MOCK_GROUPS, answerRequest, cancelRequest, markNotifsRead, newCode, openMyPost, syncComments, openGroups, requestJoin, setMyGroup, simulateRequest,
  useMyGroup, useNotifs, usePendingGroup, type Group, type Notif } from '../lib/groups'
import { PREVIEW_GRUPOS, PREVIEW_GRUPOS_NOVO } from '../lib/preview'
import { useStore } from '../lib/store'
import { api } from '../lib/api'
import { onCommentsLive } from '../lib/live'
import { buzz } from '../lib/haptics'
import { Avatar } from './Avatar'
import { GroupsDemo } from './GroupsDemo'
import { AvatarCropper } from './AvatarCropper'
import { IconBell, IconX } from './Icons'

type Step = 'home' | 'create' | 'join' | 'done'
// Foto do grupo (ou o emoji, se não tiver foto)
export function GroupPic({ g, className = '' }: { g: { emoji: string; photo?: string }; className?: string }) {
  return g.photo ? <span className={`${className} gpic`}><img src={g.photo} alt="" draggable={false} /></span> : <span className={className}>{g.emoji}</span>
}
// Botão que abre a galeria; depois dá pra ajustar a foto (zoom + arrastar) antes de usar
function PhotoInput({ onPick, children, className }: { onPick: (url: string) => void; children: React.ReactNode; className?: string }) {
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

// Criar ou pedir pra entrar num grupo. Usado no cadastro (inline) e no app (tela cheia).
export function GroupPicker({ onDone, onSkip, skipLabel = 'Agora não', start = 'home' }: { onDone: () => void; onSkip?: () => void; skipLabel?: string; start?: Step }) {
  const pending = usePendingGroup()
  const [step, setStep] = useState<Step>(start)
  const [name, setName] = useState('')
  const emoji = '🍺' // sem foto, o grupo usa uma 🍺
  const [photo, setPhoto] = useState<string | undefined>()
  const [q, setQ] = useState('')
  const [made, setMade] = useState<Group | null>(null)
  const [err, setErr] = useState('')

  const create = () => {
    if (name.trim().length < 3) return setErr('O nome precisa de pelo menos 3 letras')
    buzz([10, 30, 10])
    const g: Group = { id: 'new', name: name.trim(), emoji, photo, code: newCode(name), members: 1, owner: 'você', mine: true }
    setMade(g); setMyGroup(g); setStep('done'); simulateRequest()
  }
  // Pedir pra entrar: o pedido vai pro sininho do perfil e aparece um aviso pequeno no canto
  const ask = (g: Group) => { buzz([10, 30, 10]); requestJoin(g); onDone() }
  const qq = q.trim().toLowerCase()
  const list = MOCK_GROUPS.filter((g) => !qq || g.name.toLowerCase().includes(qq))
  const invite = made ? `https://wa.me/?text=${encodeURIComponent(`Entra no meu grupo ${made.emoji} ${made.name} no Beer Rats! 🍺 Procura por "${made.name}" e pede pra entrar: https://beerrats.vercel.app`)}` : ''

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
            <button className="btn btn--green btn--block" onClick={create}>Criar grupo</button>
            <button className="gp__skip" onClick={() => setStep('home')}>Voltar</button>
          </motion.div>
        )}

        {step === 'join' && (
          <motion.div key="join" className="gp__step" {...slide}>
            <h2>Entrar em um grupo</h2>
            <input className="gp__input" placeholder="Procurar grupo pelo nome" value={q} onChange={(e) => setQ(e.target.value)} autoCapitalize="none" autoCorrect="off" />
            <p className="gp__hint">Você pede pra entrar e o criador do grupo precisa aceitar.</p>
            <div className="gp__list">
              {list.map((g, i) => {
                const wait = pending?.id === g.id
                return (
                  <motion.div key={g.id} className="gp__row" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 + i * 0.04, duration: 0.3, ease: [0.25, 1, 0.5, 1] }}>
                    <div className="gp__row-main">
                      <GroupPic g={g} className="gp__row-ic" />
                      <span className="gp__row-txt"><b>{g.name}</b><small>{g.members} membros · criado por @{g.owner}</small></span>
                      {wait ? <span className="gp__wait">⏳ Pedido enviado</span>
                        : <motion.button className="gp__join" onClick={() => ask(g)} whileTap={{ scale: 0.9 }}>Pedir pra entrar</motion.button>}
                    </div>
                  </motion.div>
                )
              })}
              {!list.length && <p className="gp__empty">Nenhum grupo com esse nome 🤔<br />Que tal criar um?</p>}
            </div>
            <button className="gp__skip" onClick={() => setStep('home')}>Voltar</button>
          </motion.div>
        )}


        {step === 'done' && made && (
          <motion.div key="done" className="gp__step" {...slide}>
            <motion.div className="gp__hero gp__hero--done" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 14 }}><GroupPic g={made} className="gp__hero-pic" /></motion.div>
            <h2>{made.name}</h2>
            <a className="btn btn--green btn--block" href={invite} target="_blank" rel="noopener noreferrer" onClick={() => buzz(8)}>Convidar no WhatsApp</a>
            <button className="gp__skip gp__skip--strong" onClick={onDone}>Pronto 🍺</button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// Tela cheia com o seletor (aberta pelo perfil, pela Arena, pelo postar...)
export function GroupsSheet() {
  const [open, setOpen] = useState(false)
  const [change, setChange] = useState(false)
  const g = useMyGroup()
  const pending = usePendingGroup()
  useEffect(() => {
    const on = () => { setChange(false); setOpen(true) }
    window.addEventListener('br:groups-open', on)
    return () => window.removeEventListener('br:groups-open', on)
  }, [])
  if (!PREVIEW_GRUPOS) return null
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="gsheet" initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 380, damping: 40 }}>
          <button className="icon-btn gsheet__x" onClick={() => setOpen(false)} aria-label="Fechar"><IconX /></button>
          {pending ? (
            <div className="gp__step">
              <div className="gp__hero">{pending.accepted ? '✅' : '⏳'}</div>
              <h2>{pending.accepted ? 'Pedido aceito!' : 'Esperando aceitar'}</h2>
              <p className="gp__sub">{pending.accepted
                ? <>O <b>@{pending.owner}</b> aceitou. Abre o sininho 🔔 no seu perfil pra entrar no {pending.emoji} <b>{pending.name}</b>.</>
                : <>Você pediu pra entrar no {pending.emoji} <b>{pending.name}</b>. O <b>@{pending.owner}</b> precisa aceitar — a resposta chega no sininho 🔔.</>}</p>
              <button className="gp__skip" onClick={() => { cancelRequest(); buzz(8) }}>Cancelar pedido</button>
            </div>
          ) : g && !change ? (
            <GroupInfo group={g} onChange={() => setChange(true)} />
          ) : (
            <GroupPicker key={g?.id ?? 'none'} onDone={() => setOpen(false)} />
          )}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

// Aviso pra quem já tem conta: "Chegaram os grupos" + Entrar em um grupo (só na preview ?preview=grupos)
export function GroupsAnnounce() {
  const g = useMyGroup()
  const [open, setOpen] = useState(PREVIEW_GRUPOS && !PREVIEW_GRUPOS_NOVO && !g)
  const [more, setMore] = useState(false)
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="announce" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div className="announce__card gcard" initial={{ scale: 0.9, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, opacity: 0 }} transition={{ type: 'spring', stiffness: 320, damping: 26 }}>
            <span className="announce__tag gcard__tag">PREVIEW · quem já tem conta</span>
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

// Membros de exemplo do grupo (preview)
const NAMES = ['xoxinha', 'leaozinho', 'bebum', 'pinguço', 'ceva_gelada', 'zé_ceva', 'rata_de_bar', 'ratao', 'chopinho', 'mestre_cervejeiro',
  'gelada_10', 'bar_do_ze', 'cachaceiro', 'lupulo', 'saideira', 'brahmeiro', 'happy_hour', 'pe_de_cana', 'bebe_agua', 'copo_cheio']
function members(g: Group, me: string) {
  if (g.mine) {
    const others = NAMES.filter((u) => u !== me).slice(0, Math.max(0, g.members - 1)).map((u) => ({ u, role: '' }))
    return [...others, { u: me, role: 'você · criou o grupo' }].map((x, i) => ({ ...x, pts: Math.max(1, Math.round(48 - i * 3.1 + (i % 3) * 2)) }))
  }
  const others = NAMES.filter((u) => u !== g.owner && u !== me)
  const list = [{ u: g.owner, role: 'criou o grupo' }, ...others.slice(0, Math.max(0, g.members - 2)).map((u) => ({ u, role: '' })), { u: me, role: 'você' }]
  return list.map((x, i) => ({ ...x, pts: Math.max(1, Math.round(48 - i * 3.1 + (i % 3) * 2)) }))
}

// Lista de quem tá no grupo: primeiro 7 (você sempre aparece); o "+N" abre o resto
function MemberList({ group: g }: { group: Group }) {
  const { session } = useStore()
  const [all, setAll] = useState(false)
  const me = session?.user.username ?? 'voce'
  const mem = members(g, me)
  const first = mem.length > 7 ? [...mem.slice(0, 6), mem[mem.length - 1]] : mem
  const rest = mem.length > 7 ? mem.slice(6, mem.length - 1) : []
  return (
    <ol className="gmem__list">
      {(all ? [...first.slice(0, 6), ...rest, first[6]] : first).map((m, i) => (
        <motion.li key={m.u} className={`gmem__row ${m.role.startsWith('você') ? 'is-me' : ''}`}
          initial={{ opacity: 0, x: -24, scale: 0.96 }} animate={{ opacity: 1, x: 0, scale: 1 }}
          transition={{ delay: all ? (i < 6 ? 0 : (i - 6) * 0.05) : 0.12 + i * 0.07, type: 'spring', stiffness: 420, damping: 30 }}>
          <Avatar url={m.role.startsWith('você') ? session?.user.avatar_url ?? null : null} name={m.u} size={38} ring={m.role.startsWith('você')} />
          <span className="gmem__who"><b>@{m.u}</b>{m.role && <small>{m.role.includes('criou') ? '👑 ' : ''}{m.role}</small>}</span>
          <span className="gmem__pts">{m.pts} <small>pts</small></span>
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

// Tela do meu grupo (tocando no nome do grupo no perfil): membros + link pra compartilhar
function GroupInfo({ group: g, onChange }: { group: Group; onChange: () => void }) {
  const { toast } = useStore()
  const link = `https://beerrats.vercel.app/?g=${g.code}`
  const msg = `Entra no grupo ${g.emoji} ${g.name} no Beer Rats! 🍺 ${link}`
  const share = async () => {
    buzz(8)
    if (navigator.share) { try { await navigator.share({ text: msg }); return } catch { return } }
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener')
  }
  const copy = async () => {
    buzz(8)
    try { await navigator.clipboard.writeText(link); toast('Link copiado 🔗', 'quente') } catch { toast('Não deu pra copiar', 'gelada') }
  }
  return (
    <div className="gjoin__in gmem ginfo">
      <div className="gmem__head">
        {g.mine ? (
          <PhotoInput className="ginfo__pic" onPick={(url) => { setMyGroup({ ...g, photo: url }); toast('Foto do grupo atualizada 📸', 'quente') }}>
            <GroupPic g={g} className="gmem__emoji" /><i>📷</i>
          </PhotoInput>
        ) : <GroupPic g={g} className="gmem__emoji" />}
        <div><h2>{g.name}</h2><small>{g.members} {g.members === 1 ? "membro" : "membros"}</small></div>
      </div>
      <MemberList group={g} />
      <motion.div className="ginfo__share" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.55, duration: 0.35, ease: [0.25, 1, 0.5, 1] }}>
        <p className="ginfo__label">Chama a galera pro grupo</p>
        <button className="ginfo__link" onClick={copy}><span>{link.replace('https://', '')}</span><small>Copiar</small></button>
        <motion.button className="btn btn--green btn--block" whileTap={{ scale: 0.97 }} onClick={share}>Compartilhar link</motion.button>
        <button className="gp__skip" onClick={() => { buzz(6); onChange() }}>Trocar de grupo</button>
      </motion.div>
    </div>
  )
}

// "Pedido aceito! Você tá no grupo" → Bora beber → lista com quem tá no grupo
export function JoinedFlow({ group: g, onClose }: { group: Group; onClose: () => void }) {
  const [list, setList] = useState(false)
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
            <div><h2>{g.name}</h2><small>{g.members} {g.members === 1 ? "membro" : "membros"}</small></div>
          </div>
          <MemberList group={g} />
          <motion.button className="btn btn--green btn--block" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.75 }} whileTap={{ scale: 0.96 }}
            onClick={() => { buzz(8); onClose() }}>Bora 🍻</motion.button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

// Se a tela do pedido foi fechada, a animação aparece por cima de tudo quando aceitarem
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

const ago = (t: number) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'agora' : `${m} min` }

function NotifItem({ n }: { n: Notif }) {
  const pending = usePendingGroup()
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
  const g = n.group!
  if (n.kind === 'request') return (
    <div className="nitem">
      <Avatar url={null} name={n.user ?? ''} size={38} />
      <div className="nitem__body">
        <p><b>@{n.user}</b> quer entrar no seu grupo {g.emoji} <b>{g.name}</b></p>
        <small>{ago(n.at)}</small>
        {n.answer ? <span className={`nitem__done ${n.answer === 'aceito' ? 'is-ok' : ''}`}>{n.answer === 'aceito' ? '✅ Você aceitou' : 'Você recusou'}</span> : (
          <div className="nitem__btns">
            <motion.button className="nitem__no" whileTap={{ scale: 0.92 }} onClick={() => { buzz(10); answerRequest(n.id, false) }}>Recusar</motion.button>
            <motion.button className="nitem__yes" whileTap={{ scale: 0.92 }} onClick={() => { buzz([10, 30, 10]); answerRequest(n.id, true) }}>Aceitar</motion.button>
          </div>
        )}
      </div>
    </div>
  )
  if (n.kind === 'accepted') return (
    <div className="nitem">
      <span className="nitem__ic nitem__ic--ok">✅</span>
      <div className="nitem__body">
        <p><b>@{n.user}</b> aceitou seu pedido! Você entrou no {g.emoji} <b>{g.name}</b>.</p>
        <small>{ago(n.at)}</small>
        <span className="nitem__done is-ok">Você já tá no grupo 🍻</span>
      </div>
    </div>
  )
  return (
    <div className="nitem">
      <span className="nitem__ic">📨</span>
      <div className="nitem__body">
        <p>Você pediu pra entrar no {g.emoji} <b>{g.name}</b>. Fala com o <b>@{n.user}</b>, dono do grupo, pra ele aceitar 😉</p>
        <small>{ago(n.at)}</small>
        {n.withdrawn ? <span className="nitem__done">Você retirou o pedido</span>
          : pending?.id === g.id && (
            <motion.button className="nitem__no nitem__enter" whileTap={{ scale: 0.95 }}
              onClick={async () => { if (await ask({ title: `Retirar o pedido pro ${g.name}?`, ok: 'Retirar', danger: true })) { buzz(10); cancelRequest() } }}>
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
  const flying = useFlying()
  useEffect(() => { if (!active) setOpen(false) }, [active])
  useEffect(() => {
    const close = () => setOpen(false)
    window.addEventListener('br:notif-close', close)
    return () => window.removeEventListener('br:notif-close', close)
  }, [])
  if (!PREVIEW_GRUPOS) return null
  // abrindo o sino, os avisinhos do canto somem (já estão aqui na lista)
  const toggle = () => { buzz(8); setOpen((o) => !o); markNotifsRead(); window.dispatchEvent(new Event('br:notif-pops-clear')) }
  return (
    <>
      <button className="icon-btn icon-btn--glass nbell" onClick={toggle} aria-label="Notificações">
        <IconBell size={19} />
        {/* a bolinha da aba Perfil "voa" até aqui (NotifFly); quando chega, aparece no sino */}
        <AnimatePresence>
          {unread && active && !flying && <motion.span key="d" className="ndot" initial={{ scale: 0.6 }} animate={{ scale: [0.6, 1.25, 1] }} exit={{ scale: 0 }} transition={{ duration: 0.35 }}>!</motion.span>}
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
                      <motion.div key={n.id} initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }}>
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

// Bolinha vermelha na aba Perfil (some de lá e voa até o sininho quando você abre o perfil)
export function NavNotifDot({ active }: { active: boolean }) {
  const list = useNotifs()
  if (!PREVIEW_GRUPOS || active || !list.some((n) => !n.read)) return null
  return <motion.span className="ndot ndot--nav" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 26 }}>!</motion.span>
}

let flyingNow = false
const setFlyingNow = (v: boolean) => { flyingNow = v; window.dispatchEvent(new Event('br:notif-fly')) }
function useFlying() {
  const [f, setF] = useState(flyingNow)
  useEffect(() => {
    const on = () => setF(flyingNow)
    window.addEventListener('br:notif-fly', on)
    return () => window.removeEventListener('br:notif-fly', on)
  }, [])
  return f
}

// Voo da bolinha: sai da aba Perfil e sobe numa curva suave até o sininho (devagar, sem pular)
const easeInOut = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2 // suave no começo e no fim, sem acelerar demais no meio
export function NotifFly() {
  const { tab } = useStore()
  const list = useNotifs()
  const prev = useRef(tab)
  const [path, setPath] = useState<{ xs: number[]; ys: number[]; id: number } | null>(null)
  const unread = list.some((n) => !n.read)
  useEffect(() => {
    const was = prev.current
    prev.current = tab
    if (!PREVIEW_GRUPOS || tab !== 'profile' || was === 'profile' || !unread) return
    setFlyingNow(true)
    // espera o perfil terminar de aparecer (senão o voo engasga) e mede onde o sino está
    const t = window.setTimeout(() => requestAnimationFrame(() => {
      const app = document.querySelector('.app')?.getBoundingClientRect()
      const from = document.querySelector('.nav__item[aria-label="Perfil"] .nav__icon')?.getBoundingClientRect()
      const to = document.querySelector('.pane.is-active .nbell')?.getBoundingClientRect()
      if (!app || !from || !to) { setFlyingNow(false); return }
      const x0 = from.right + 2 - app.left, y0 = from.top - 4 - app.top
      const x1 = to.right - 4 - app.left, y1 = to.top + 4 - app.top
      const cx = Math.min(x0, x1) - 90, cy = (y0 + y1) / 2 // ponto de controle: faz a curva pro lado
      const xs: number[] = [], ys: number[] = []
      for (let k = 0; k <= 48; k++) {
        const t = easeInOut(k / 48), u = 1 - t
        xs.push(u * u * x0 + 2 * u * t * cx + t * t * x1)
        ys.push(u * u * y0 + 2 * u * t * cy + t * t * y1)
      }
      setPath({ xs, ys, id: Date.now() })
    }), 140)
    return () => window.clearTimeout(t)
  }, [tab]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!path) return null
  return (
    <motion.span key={path.id} className="ndot ndot--fly" initial={{ x: path.xs[0], y: path.ys[0], scale: 1 }}
      animate={{ x: path.xs, y: path.ys, scale: [1, 1.3, 1.3, 1] }}
      transition={{ duration: 1.6, ease: 'linear', scale: { duration: 1.6, times: [0, 0.3, 0.7, 1], ease: 'easeInOut' } }}
      onAnimationComplete={() => { setPath(null); setFlyingNow(false) }}>!</motion.span>
  )
}

// Escolha de onde postar (na tela de nova foto)
export function PostWhere({ value, onChange }: { value: 'geral' | 'grupo'; onChange: (v: 'geral' | 'grupo') => void }) {
  const g = useMyGroup()
  const pending = usePendingGroup()
  return (
    <div className="pwhere">
      <p className="pwhere__label">Postar em</p>
      <div className="pwhere__opts">
        <motion.button className={`pwhere__opt ${value === 'geral' ? 'is-on' : ''}`} onClick={() => { buzz(6); onChange('geral') }} whileTap={{ scale: 0.95 }}>
          <span>🌍</span><b>Geral</b><small>Todo mundo vê</small>
        </motion.button>
        {g ? (
          <motion.button className={`pwhere__opt ${value === 'grupo' ? 'is-on' : ''}`} onClick={() => { buzz(6); onChange('grupo') }} whileTap={{ scale: 0.95 }}>
            <GroupPic g={g} className="pwhere__pic" /><b>{g.name}</b><small>Só o grupo vê</small>
          </motion.button>
        ) : pending ? (
          <div className="pwhere__opt pwhere__opt--add">
            <span>⏳</span><b>{pending.name}</b><small>Esperando aceitar</small>
          </div>
        ) : (
          <motion.button className="pwhere__opt pwhere__opt--add" onClick={openGroups} whileTap={{ scale: 0.95 }}>
            <span>👥</span><b>Grupo</b><small>Entrar ou criar</small>
          </motion.button>
        )}
      </div>
    </div>
  )
}

// Busca os comentários nas minhas fotos (a cada 20s e quando o app volta pra frente) e joga no sininho
export function CommentNotifs() {
  const { session } = useStore()
  const token = session?.token
  const me = session?.user.username
  const uid = session?.user.id
  useEffect(() => {
    if (!PREVIEW_GRUPOS || !token || !me) return
    const tick = () => api.commentsOnMe(token).then((l) => syncComments(me, Array.isArray(l) ? l : [])).catch(() => {})
    tick()
    const id = setInterval(tick, 20000)
    const onVis = () => document.visibilityState === 'visible' && tick()
    document.addEventListener('visibilitychange', onVis)
    // comentaram numa foto minha: chega na hora no sininho
    const off = onCommentsLive((_p, owner) => owner === uid && tick())
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', onVis); off() }
  }, [token, me, uid])
  return null
}
