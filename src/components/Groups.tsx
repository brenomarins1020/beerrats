import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { GROUP_EMOJIS, MOCK_GROUPS, answerRequest, cancelRequest, enterGroup, markNotifsRead, newCode, openGroups, requestJoin, setMyGroup, simulateRequest,
  useMyGroup, useNotifs, usePendingGroup, type Group, type Notif } from '../lib/groups'
import { PREVIEW_GRUPOS, PREVIEW_GRUPOS_NOVO } from '../lib/preview'
import { useStore } from '../lib/store'
import { buzz } from '../lib/haptics'
import { Avatar } from './Avatar'
import { IconBell, IconCamera, IconTrophy, IconUser, IconX } from './Icons'

type Step = 'home' | 'create' | 'join' | 'done'
// Quantos grupos já existem, arredondado pra baixo num número "redondo": 4→3, 5→5, 6→5, 10→10, 13→10
const STEPS_N = [1, 2, 3, 5, 10, 20, 30, 50, 100, 200, 300, 500, 1000]
const roundCount = (n: number) => STEPS_N.filter((x) => x <= n).pop() ?? n
const slide = { initial: { opacity: 0, x: 30 }, animate: { opacity: 1, x: 0 }, exit: { opacity: 0, x: -30 }, transition: { duration: 0.22, ease: [0.22, 1, 0.36, 1] } }

// Criar ou pedir pra entrar num grupo. Usado no cadastro (inline) e no app (tela cheia).
export function GroupPicker({ onDone, onSkip, skipLabel = 'Agora não' }: { onDone: () => void; onSkip?: () => void; skipLabel?: string }) {
  const pending = usePendingGroup()
  const [step, setStep] = useState<Step>('home')
  const [name, setName] = useState('')
  const [emoji, setEmoji] = useState('🍺')
  const [q, setQ] = useState('')
  const [made, setMade] = useState<Group | null>(null)
  const [err, setErr] = useState('')

  const create = () => {
    if (name.trim().length < 3) return setErr('O nome precisa de pelo menos 3 letras')
    buzz([10, 30, 10])
    const g: Group = { id: 'new', name: name.trim(), emoji, code: newCode(name), members: 1, owner: 'você', mine: true }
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
            <div className="gp__hero">👥</div>
            <h2>Seu grupo</h2>
            <p className="gp__sub">Na hora de postar você escolhe: <b>Geral</b> (todo mundo vê) ou <b>só pro seu grupo</b>.</p>
            <button className="gp__opt" onClick={() => { buzz(8); setStep('join') }}>
              <span className="gp__opt-ic">🔑</span>
              <span><b>Entrar em um grupo</b><small>Pede pra entrar e o criador aceita</small></span>
            </button>
            <button className="gp__opt" onClick={() => { buzz(8); setStep('create') }}>
              <span className="gp__opt-ic">➕</span>
              <span><b>Criar um grupo</b><small>Você aceita quem pedir pra entrar</small></span>
              <span className="gp__count">+{roundCount(MOCK_GROUPS.length)}</span>
            </button>
            {onSkip && <button className="gp__skip" onClick={onSkip}>{skipLabel}</button>}
          </motion.div>
        )}

        {step === 'create' && (
          <motion.div key="create" className="gp__step" {...slide}>
            <h2>Criar grupo</h2>
            <div className="gp__preview"><span>{emoji}</span><b>{name.trim() || 'Nome do grupo'}</b></div>
            <input className="gp__input" placeholder="Nome do grupo" value={name} maxLength={24} onChange={(e) => { setName(e.target.value); setErr('') }} />
            <p className="gp__label">Escolhe um emoji</p>
            <div className="gp__emojis">
              {GROUP_EMOJIS.map((e) => (
                <motion.button key={e} className={`gp__emoji ${emoji === e ? 'is-on' : ''}`} onClick={() => { buzz(6); setEmoji(e) }} whileTap={{ scale: 0.85 }}>{e}</motion.button>
              ))}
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
              {list.map((g) => {
                const wait = pending?.id === g.id
                return (
                  <div key={g.id} className="gp__row">
                    <div className="gp__row-main">
                      <span className="gp__row-ic">{g.emoji}</span>
                      <span className="gp__row-txt"><b>{g.name}</b><small>{g.members} membros · criado por @{g.owner}</small></span>
                      {wait ? <span className="gp__wait">⏳ Pedido enviado</span>
                        : <motion.button className="gp__join" onClick={() => ask(g)} whileTap={{ scale: 0.9 }}>Pedir pra entrar</motion.button>}
                    </div>
                  </div>
                )
              })}
              {!list.length && <p className="gp__empty">Nenhum grupo com esse nome 🤔<br />Que tal criar um?</p>}
            </div>
            <button className="gp__skip" onClick={() => setStep('home')}>Voltar</button>
          </motion.div>
        )}


        {step === 'done' && made && (
          <motion.div key="done" className="gp__step" {...slide}>
            <motion.div className="gp__hero" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 14 }}>{made.emoji}</motion.div>
            <h2>{made.name}</h2>
            <p className="gp__sub">Grupo criado! Chama a galera: eles procuram o nome do grupo e pedem pra entrar. <b>Você aceita</b> quem pode entrar.</p>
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
  const g = useMyGroup()
  const pending = usePendingGroup()
  useEffect(() => {
    const on = () => setOpen(true)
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
          ) : (
            <GroupPicker key={g?.id ?? 'none'} onDone={() => setOpen(false)} />
          )}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

// Aviso pra quem já tem conta: "Chegaram os grupos" + Ver mais (só na preview ?preview=grupos)
export function GroupsAnnounce() {
  const g = useMyGroup()
  const [open, setOpen] = useState(PREVIEW_GRUPOS && !PREVIEW_GRUPOS_NOVO && !g)
  const [more, setMore] = useState(false)
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="announce" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div layout className="announce__card gcard" initial={{ scale: 0.9, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, opacity: 0 }} transition={{ type: 'spring', stiffness: 320, damping: 26 }}>
            <span className="announce__tag gcard__tag">PREVIEW · quem já tem conta</span>
            {!more ? (
              <div className="gcard__top">
                <div className="gcard__demo"><DemoGroups /></div>
                <h2>Chegaram os grupos! 👥</h2>
                <p>Agora você pode postar só pra galera do seu grupo.</p>
                <motion.button className="btn btn--green btn--block gcard__more" whileTap={{ scale: 0.97 }} onClick={() => { buzz(8); setMore(true) }}>Ver mais</motion.button>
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
  const others = NAMES.filter((u) => u !== g.owner && u !== me)
  const list = [{ u: g.owner, role: 'criou o grupo' }, ...others.slice(0, Math.max(0, g.members - 2)).map((u) => ({ u, role: '' })), { u: me, role: 'você' }]
  return list.map((x, i) => ({ ...x, pts: Math.max(1, Math.round(48 - i * 3.1 + (i % 3) * 2)) }))
}

// "Pedido aceito! Você tá no grupo" → Bora beber → lista com quem tá no grupo
export function JoinedFlow({ group: g, onClose }: { group: Group; onClose: () => void }) {
  const { session } = useStore()
  const [list, setList] = useState(false)
  const [all, setAll] = useState(false)
  const me = session?.user.username ?? 'voce'
  const mem = members(g, me)
  // primeiro mostra 7 (você sempre aparece); o "+N" abre o resto
  const first = [...mem.slice(0, 6), mem[mem.length - 1]]
  const rest = mem.slice(6, mem.length - 1)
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
            <motion.span className="gjoin__emoji" initial={{ scale: 0, rotate: -30 }} animate={{ scale: [0, 1.3, 1], rotate: 0 }} transition={{ duration: 0.6, ease: 'easeOut' }}>{g.emoji}</motion.span>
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
            <span className="gmem__emoji">{g.emoji}</span>
            <div><h2>{g.name}</h2><small>{g.members} membros</small></div>
          </div>
          <ol className="gmem__list">
            {(all ? [...first.slice(0, 6), ...rest, first[6]] : first).map((m, i) => (
              <motion.li key={m.u} className={`gmem__row ${m.role === 'você' ? 'is-me' : ''}`}
                initial={{ opacity: 0, x: -24, scale: 0.96 }} animate={{ opacity: 1, x: 0, scale: 1 }}
                transition={{ delay: all ? (i < 6 ? 0 : (i - 6) * 0.05) : 0.12 + i * 0.07, type: 'spring', stiffness: 420, damping: 30 }}>
                <Avatar url={m.role === 'você' ? session?.user.avatar_url ?? null : null} name={m.u} size={38} ring={m.role === 'você'} />
                <span className="gmem__who"><b>@{m.u}</b>{m.role && <small>{m.role === 'criou o grupo' ? '👑 ' : ''}{m.role}</small>}</span>
                <span className="gmem__pts">{m.pts} <small>pts</small></span>
              </motion.li>
            ))}
            {rest.length > 0 && !all && (
              <motion.li key="more" className="gmem__more" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.7 }}>
                <motion.button whileTap={{ scale: 0.94 }} onClick={() => { buzz(8); setAll(true) }}>+ {rest.length} no grupo · ver todos</motion.button>
              </motion.li>
            )}
          </ol>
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

// "Vídeo" do pop-up: dedinho troca pro grupo na Arena e posta só pro grupo
type GScene = 'arena' | 'compose' | 'sent'
const GSTEPS: { at: number; finger: [number, number]; tap?: boolean; scene?: GScene; grp?: boolean; where?: boolean }[] = [
  { at: 0, finger: [40, 62], scene: 'arena', grp: false, where: false },
  { at: 450, finger: [66, 16] },
  { at: 800, finger: [66, 16], tap: true, grp: true },
  { at: 1700, finger: [50, 93] },
  { at: 2050, finger: [50, 93], tap: true, scene: 'compose' },
  { at: 2550, finger: [73, 58] },
  { at: 2900, finger: [73, 58], tap: true, where: true },
  { at: 3400, finger: [50, 80] },
  { at: 3750, finger: [50, 80], tap: true, scene: 'sent' },
]
const GLOOP = 5600

function DemoGroups() {
  const [scene, setScene] = useState<GScene>('arena')
  const [grp, setGrp] = useState(false)
  const [where, setWhere] = useState(false)
  const [finger, setFinger] = useState<[number, number]>([40, 62])
  const [tap, setTap] = useState(0)
  useEffect(() => {
    let alive = true
    const timers: number[] = []
    const run = () => {
      GSTEPS.forEach((s) => timers.push(window.setTimeout(() => {
        if (!alive) return
        setFinger(s.finger)
        if (s.tap) setTap((n) => n + 1)
        if (s.scene) setScene(s.scene)
        if (s.grp !== undefined) setGrp(s.grp)
        if (s.where !== undefined) setWhere(s.where)
      }, s.at)))
      timers.push(window.setTimeout(() => alive && run(), GLOOP))
    }
    run()
    return () => { alive = false; timers.forEach(clearTimeout) }
  }, [])
  return (
    <div className="ann2__demo gdemo">
      <AnimatePresence initial={false}>
        {scene === 'arena' && (
          <motion.div key="arena" className="ann2__scene ann2__scene--arena" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
            <AnimatePresence initial={false}>
              <motion.img key={grp ? 'g' : 'a'} src={grp ? '/rat-square.jpg' : '/rat-hero.jpg'} alt="" className="gdemo__img"
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} />
            </AnimatePresence>
            <div className="gdemo__scope"><span className={!grp ? 'is-on' : ''}>🌍 Geral</span><span className={grp ? 'is-on' : ''}>🐀 Rep Kzona</span></div>
            <div className="gdemo__author">
              <b>@{grp ? 'xoxinha' : 'ratao'}</b>
              {grp && <motion.span className="group-tag" initial={{ scale: 0 }} animate={{ scale: 1 }}>só pro 🐀 Rep Kzona</motion.span>}
            </div>
            <div className="ann2__nav">
              <span><IconTrophy size={13} />Ranking</span>
              <span className="is-on"><IconCamera size={13} />Postar</span>
              <span><IconUser size={13} />Perfil</span>
            </div>
          </motion.div>
        )}
        {(scene === 'compose' || scene === 'sent') && (
          <motion.div key="compose" className="ann2__scene gdemo__compose" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
            <p className="gdemo__title">Nova foto</p>
            <img src="/rat-square.jpg" alt="" className="gdemo__thumb" />
            <p className="gdemo__label">POSTAR EM</p>
            <div className="gdemo__opts">
              <span className={!where ? 'is-on' : ''}>🌍<b>Geral</b><small>Todo mundo vê</small></span>
              <span className={where ? 'is-on' : ''}>🐀<b>Rep Kzona</b><small>Só o grupo vê</small></span>
            </div>
            <span className="gdemo__pub">Publicar 🍺</span>
            <AnimatePresence>
              {scene === 'sent' && (
                <motion.div className="ann2__sent" style={{ x: '-50%', y: '-50%' }} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
                  Só a galera do grupo vê 🐀
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
      <motion.span className="ann2__finger" animate={{ left: `${finger[0]}%`, top: `${finger[1]}%` }} transition={{ duration: 0.32, ease: [0.4, 0, 0.2, 1] }}>
        <motion.i key={tap} initial={tap ? { scale: 0.6 } : false} animate={{ scale: 1 }} transition={{ duration: 0.3 }} />
      </motion.span>
    </div>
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
    window.addEventListener('br:notif-pop', on)
    return () => { window.removeEventListener('br:notif-pop', on); timers.forEach(clearTimeout) }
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

function NotifItem({ n, onEnter }: { n: Notif; onEnter: () => void }) {
  const g = n.group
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
        <p><b>@{n.user}</b> aceitou você no {g.emoji} <b>{g.name}</b>!</p>
        <small>{ago(n.at)}</small>
        {n.entered ? <span className="nitem__done is-ok">Você tá no grupo 🍻</span>
          : <motion.button className="nitem__yes nitem__enter" whileTap={{ scale: 0.95 }} onClick={() => { buzz(10); onEnter(); enterGroup(n.id) }}>Entrar no grupo</motion.button>}
      </div>
    </div>
  )
  return (
    <div className="nitem">
      <span className="nitem__ic">📨</span>
      <div className="nitem__body">
        <p>Você pediu pra entrar no {g.emoji} <b>{g.name}</b>. Fala com o <b>@{n.user}</b>, dono do grupo, pra ele aceitar 😉</p>
        <small>{ago(n.at)}</small>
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
  if (!PREVIEW_GRUPOS) return null
  const toggle = () => { buzz(8); setOpen((o) => !o); markNotifsRead() }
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
                        <NotifItem n={n} onEnter={() => setOpen(false)} />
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
    // espera o perfil aparecer pra medir onde o sino está
    requestAnimationFrame(() => requestAnimationFrame(() => {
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
    }))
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
            <span>{g.emoji}</span><b>{g.name}</b><small>Só o grupo vê</small>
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
