import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { GROUP_EMOJIS, MOCK_GROUPS, answerRequest, cancelRequest, newCode, openGroups, requestJoin, setMyGroup, simulateRequest,
  useMyGroup, usePendingGroup, useRequests, type Group } from '../lib/groups'
import { PREVIEW_GRUPOS, PREVIEW_GRUPOS_NOVO } from '../lib/preview'
import { useStore } from '../lib/store'
import { buzz } from '../lib/haptics'
import { Avatar } from './Avatar'
import { IconX } from './Icons'

type Step = 'home' | 'create' | 'join' | 'sent' | 'done'
const slide = { initial: { opacity: 0, x: 30 }, animate: { opacity: 1, x: 0 }, exit: { opacity: 0, x: -30 }, transition: { duration: 0.22, ease: [0.22, 1, 0.36, 1] } }

// Criar ou pedir pra entrar num grupo. Usado no cadastro (inline) e no app (tela cheia).
export function GroupPicker({ onDone, onSkip, skipLabel = 'Agora não' }: { onDone: () => void; onSkip?: () => void; skipLabel?: string }) {
  const pending = usePendingGroup()
  const [step, setStep] = useState<Step>('home')
  const [name, setName] = useState('')
  const [emoji, setEmoji] = useState('🍺')
  const [q, setQ] = useState('')
  const [made, setMade] = useState<Group | null>(null)
  const [asked, setAsked] = useState<Group | null>(null)
  const [err, setErr] = useState('')

  const create = () => {
    if (name.trim().length < 3) return setErr('O nome precisa de pelo menos 3 letras')
    buzz([10, 30, 10])
    const g: Group = { id: 'new', name: name.trim(), emoji, code: newCode(name), members: 1, owner: 'você', mine: true }
    setMade(g); setMyGroup(g); setStep('done'); simulateRequest()
  }
  const ask = (g: Group) => { buzz([10, 30, 10]); requestJoin(g); setAsked(g); setStep('sent') }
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

        {step === 'sent' && asked && (
          <motion.div key="sent" className="gp__step" {...slide}>
            <motion.div className="gp__hero" initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 14 }}>📨</motion.div>
            <h2>Pedido enviado!</h2>
            <p className="gp__sub">Agora o <b>@{asked.owner}</b>, que criou o {asked.emoji} <b>{asked.name}</b>, precisa aceitar. A gente te avisa quando ele aceitar.</p>
            <div className="gp__waitbar"><motion.i animate={{ x: ['-100%', '250%'] }} transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }} /></div>
            <button className="btn btn--green btn--block" onClick={() => { buzz(8); onDone() }}>Ok</button>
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
              <div className="gp__hero">⏳</div>
              <h2>Esperando aceitar</h2>
              <p className="gp__sub">Você pediu pra entrar no {pending.emoji} <b>{pending.name}</b>. O <b>@{pending.owner}</b> precisa aceitar.</p>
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
                <div className="gp__hero gcard__hero">👥</div>
                <h2>Chegaram os grupos!</h2>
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

// Animação quando o criador aceita: "Você tá no grupo!"
export function GroupJoinedFx() {
  const [g, setG] = useState<Group | null>(null)
  useEffect(() => {
    const on = (e: Event) => { setG((e as CustomEvent).detail); buzz([20, 40, 20, 40, 30]) }
    window.addEventListener('br:group-joined', on)
    return () => window.removeEventListener('br:group-joined', on)
  }, [])
  const people = ['ratao', 'xoxinha', 'leaozinho', 'bebum', 'zé']
  return (
    <AnimatePresence>
      {g && (
        <motion.div className="gjoin" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setG(null)}>
          <div className="gjoin__burst">
            {Array.from({ length: 12 }, (_, i) => (
              <motion.i key={i} style={{ rotate: i * 30 }} initial={{ scaleY: 0, opacity: 1 }} animate={{ scaleY: [0, 1, 1], opacity: [1, 1, 0] }} transition={{ delay: 0.25, duration: 0.8 }} />
            ))}
            <motion.span className="gjoin__emoji" initial={{ scale: 0, rotate: -30 }} animate={{ scale: [0, 1.3, 1], rotate: 0 }} transition={{ duration: 0.6, ease: 'easeOut' }}>{g.emoji}</motion.span>
          </div>
          <motion.p className="gjoin__ok" initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.45 }}>✅ Pedido aceito!</motion.p>
          <motion.h2 initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.55 }}>Você tá no grupo</motion.h2>
          <motion.h3 initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.65 }}>{g.name}</motion.h3>
          <div className="gjoin__people">
            {people.map((p, i) => (
              <motion.span key={p} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.8 + i * 0.08, type: 'spring', stiffness: 500, damping: 16 }}>
                <Avatar url={null} name={p} size={40} ring />
              </motion.span>
            ))}
            <motion.small initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.3 }}>+{Math.max(0, g.members - people.length)}</motion.small>
          </div>
          <motion.button className="btn btn--green gjoin__go" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.2 }} whileTap={{ scale: 0.96 }}
            onClick={() => setG(null)}>Bora 🍻</motion.button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

// Pedido chegando pro criador do grupo: Aceitar ou Recusar
export function GroupRequests() {
  const reqs = useRequests()
  const g = useMyGroup()
  const { toast } = useStore()
  const r = reqs[0]
  return (
    <AnimatePresence>
      {r && g?.mine && (
        <motion.div key={r.id} className="greq" initial={{ y: -120, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -120, opacity: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 30 }}>
          <Avatar url={null} name={r.username} size={42} ring />
          <div className="greq__txt">
            <b>@{r.username}</b> quer entrar no {g.emoji} <b>{g.name}</b>
          </div>
          <div className="greq__btns">
            <motion.button className="greq__no" whileTap={{ scale: 0.9 }} onClick={() => { buzz(10); answerRequest(r.id, false) }}>Recusar</motion.button>
            <motion.button className="greq__yes" whileTap={{ scale: 0.9 }} onClick={() => { buzz([10, 30, 10]); answerRequest(r.id, true); toast(`@${r.username} entrou no ${g.name} 🍻`, 'quente') }}>Aceitar</motion.button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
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
