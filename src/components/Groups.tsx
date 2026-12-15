import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { DEMO_PASSWORD, GROUP_EMOJIS, MOCK_GROUPS, newCode, openGroups, setMyGroup, useMyGroup, type Group } from '../lib/groups'
import { PREVIEW_GRUPOS, PREVIEW_GRUPOS_NOVO } from '../lib/preview'
import { useStore } from '../lib/store'
import { buzz } from '../lib/haptics'
import { IconX } from './Icons'

type Step = 'home' | 'create' | 'join' | 'done'
const slide = { initial: { opacity: 0, x: 30 }, animate: { opacity: 1, x: 0 }, exit: { opacity: 0, x: -30 }, transition: { duration: 0.22, ease: [0.22, 1, 0.36, 1] } }

// Criar ou entrar num grupo. Usado no cadastro (inline) e no app (tela cheia).
export function GroupPicker({ onDone, onSkip, skipLabel = 'Agora não' }: { onDone: (g: Group) => void; onSkip?: () => void; skipLabel?: string }) {
  const [step, setStep] = useState<Step>('home')
  const [name, setName] = useState('')
  const [emoji, setEmoji] = useState('🍺')
  const [q, setQ] = useState('')
  const [made, setMade] = useState<Group | null>(null)
  const [err, setErr] = useState('')
  const [pass, setPass] = useState('') // senha ao criar
  const [opening, setOpening] = useState<string | null>(null) // grupo que está pedindo a senha
  const [tryPass, setTryPass] = useState('')
  const [passErr, setPassErr] = useState('')

  const create = () => {
    if (name.trim().length < 3) return setErr('O nome precisa de pelo menos 3 letras')
    if (pass.trim().length < 4) return setErr('A senha precisa de pelo menos 4 caracteres')
    buzz([10, 30, 10])
    const g = { id: 'new', name: name.trim(), emoji, code: newCode(name), members: 1, password: pass.trim() }
    setMade(g); setMyGroup(g); setStep('done')
  }
  const join = (g: Group) => {
    if (tryPass.trim() !== (g.password ?? DEMO_PASSWORD)) { buzz(30); setPassErr('Senha errada'); return }
    buzz([10, 30, 10]); const j = { ...g, members: g.members + 1 }; setMyGroup(j); onDone(j)
  }
  const ask = (g: Group) => { buzz(8); setOpening(g.id); setTryPass(''); setPassErr('') }
  const qq = q.trim().toLowerCase()
  const list = MOCK_GROUPS.filter((g) => !qq || g.name.toLowerCase().includes(qq))
  const invite = made ? `https://wa.me/?text=${encodeURIComponent(`Entra no meu grupo ${made.emoji} ${made.name} no Beer Rats! 🍺\nProcura por "${made.name}" e usa a senha: ${made.password}\nhttps://beerrats.vercel.app`)}` : ''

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
              <span><b>Entrar em um grupo</b><small>Procura pelo nome e coloca a senha</small></span>
            </button>
            <button className="gp__opt" onClick={() => { buzz(8); setStep('create') }}>
              <span className="gp__opt-ic">➕</span>
              <span><b>Criar um grupo</b><small>Você cria e define a senha</small></span>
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
            <p className="gp__label">Senha do grupo</p>
            <input className="gp__input" placeholder="Só quem tiver a senha entra" value={pass} maxLength={20} onChange={(e) => { setPass(e.target.value); setErr('') }} autoCapitalize="none" autoCorrect="off" />
            <p className="auth__error">{err}</p>
            <button className="btn btn--green btn--block" onClick={create}>Criar grupo</button>
            <button className="gp__skip" onClick={() => setStep('home')}>Voltar</button>
          </motion.div>
        )}

        {step === 'join' && (
          <motion.div key="join" className="gp__step" {...slide}>
            <h2>Entrar em um grupo</h2>
            <input className="gp__input" placeholder="Procurar grupo pelo nome" value={q} onChange={(e) => setQ(e.target.value)} autoCapitalize="none" autoCorrect="off" />
            <p className="gp__hint">Todo grupo tem senha 🔒 Pede pra quem criou. <i>(Preview: a senha dos grupos de exemplo é {DEMO_PASSWORD})</i></p>
            <div className="gp__list">
              {list.map((g) => (
                <div key={g.id} className={`gp__row ${opening === g.id ? 'is-open' : ''}`}>
                  <div className="gp__row-main">
                    <span className="gp__row-ic">{g.emoji}</span>
                    <span className="gp__row-txt"><b>{g.name}</b><small>🔒 {g.members} membros</small></span>
                    {opening !== g.id && <motion.button className="gp__join" onClick={() => ask(g)} whileTap={{ scale: 0.9 }}>Entrar</motion.button>}
                  </div>
                  {opening === g.id && (
                    <motion.form className="gp__pass" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} onSubmit={(e) => { e.preventDefault(); join(g) }}>
                      <input className="gp__input" placeholder="Senha do grupo" value={tryPass} autoFocus autoCapitalize="none" autoCorrect="off"
                        onChange={(e) => { setTryPass(e.target.value); setPassErr('') }} />
                      <motion.button type="submit" className="gp__join" whileTap={{ scale: 0.9 }}>Entrar</motion.button>
                      {passErr && <p className="gp__err">{passErr}</p>}
                    </motion.form>
                  )}
                </div>
              ))}
              {!list.length && <p className="gp__empty">Nenhum grupo com esse nome 🤔<br />Que tal criar um?</p>}
            </div>
            <button className="gp__skip" onClick={() => setStep('home')}>Voltar</button>
          </motion.div>
        )}

        {step === 'done' && made && (
          <motion.div key="done" className="gp__step" {...slide}>
            <motion.div className="gp__hero" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 14 }}>{made.emoji}</motion.div>
            <h2>{made.name}</h2>
            <p className="gp__sub">Grupo criado! Manda o nome e a senha pra galera entrar:</p>
            <div className="gp__code"><small>senha</small>{made.password}</div>
            <a className="btn btn--green btn--block" href={invite} target="_blank" rel="noopener noreferrer" onClick={() => buzz(8)}>Convidar no WhatsApp</a>
            <button className="gp__skip gp__skip--strong" onClick={() => onDone(made)}>Pronto 🍺</button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// Tela cheia com o seletor (aberta pelo perfil, pela Arena, pelo postar...)
export function GroupsSheet() {
  const { toast } = useStore()
  const [open, setOpen] = useState(false)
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
          <GroupPicker onDone={(g) => { setOpen(false); toast(`Você tá no ${g.emoji} ${g.name}!`, 'quente') }} />
        </motion.div>
      )}
    </AnimatePresence>
  )
}

// Aviso pra quem já tem conta: "Chegaram os grupos" + Ver mais (só na preview ?preview=grupos)
export function GroupsAnnounce() {
  const g = useMyGroup()
  const { toast } = useStore()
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
              <GroupPicker onDone={(x) => { setOpen(false); toast(`Você tá no ${x.emoji} ${x.name}!`, 'quente') }} onSkip={() => setOpen(false)} />
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

// Escolha de onde postar (na tela de nova foto)
export function PostWhere({ value, onChange }: { value: 'geral' | 'grupo'; onChange: (v: 'geral' | 'grupo') => void }) {
  const g = useMyGroup()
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
        ) : (
          <motion.button className="pwhere__opt pwhere__opt--add" onClick={openGroups} whileTap={{ scale: 0.95 }}>
            <span>👥</span><b>Grupo</b><small>Entrar ou criar</small>
          </motion.button>
        )}
      </div>
    </div>
  )
}
