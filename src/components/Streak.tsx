import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { buzz } from '../lib/haptics'
import { PREVIEW_FOGO, PREVIEW_FOGO_DAY } from '../lib/preview'

// Foguinho ao lado do nome: quantos dias seguidos a pessoa postou
export function Fire({ n }: { n?: number }) {
  if (!PREVIEW_FOGO || !n) return null
  return <span className="fire" title={`${n} ${n === 1 ? 'dia' : 'dias'} seguidos postando`}>🔥{n}</span>
}

// Chama a animação do foguinho contando (depois de publicar)
export const showStreak = (from: number, to: number) =>
  window.dispatchEvent(new CustomEvent('br:streak', { detail: { from, to } }))

const DAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']

export function StreakFx() {
  const [fx, setFx] = useState<{ from: number; to: number; k: number } | null>(null)
  useEffect(() => {
    const on = (e: Event) => { const d = (e as CustomEvent).detail; setFx({ from: d.from, to: d.to, k: Date.now() }) }
    window.addEventListener('br:streak', on)
    // Links de preview: mostra direto como se tivesse acabado de postar
    const t = PREVIEW_FOGO_DAY ? setTimeout(() => showStreak(PREVIEW_FOGO_DAY - 1, PREVIEW_FOGO_DAY), 900) : undefined
    return () => { window.removeEventListener('br:streak', on); clearTimeout(t) }
  }, [])
  return <AnimatePresence>{fx && <Overlay key={fx.k} from={fx.from} to={fx.to} onClose={() => setFx(null)} />}</AnimatePresence>
}

function Overlay({ from, to, onClose }: { from: number; to: number; onClose: () => void }) {
  const [n, setN] = useState(from)
  const [lit, setLit] = useState(false)
  useEffect(() => {
    // conta: from → to (de um em um, rapidinho se pular vários)
    const timers: number[] = []
    const steps = Math.max(1, to - from)
    for (let i = 1; i <= steps; i++) {
      timers.push(window.setTimeout(() => {
        setN(from + i)
        if (i === steps) { setLit(true); buzz([12, 40, 18]) }
      }, 900 + (i - 1) * Math.max(90, 420 / steps)))
    }
    return () => timers.forEach(clearTimeout)
  }, [from, to])

  // Últimos 7 dias, terminando hoje; acende os que estão na sequência
  const today = new Date().getDay()
  const week = Array.from({ length: 7 }, (_, i) => {
    const back = 6 - i
    return { label: DAYS[(today - back + 7) % 7], on: back < (lit ? to : from), today: back === 0 }
  })

  const first = to === 1
  return (
    <motion.div className="streak" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
      {PREVIEW_FOGO && <span className="announce__tag">PREVIEW · {to}º dia postando</span>}
      <motion.div className="streak__flame" initial={{ scale: 0, rotate: -12 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 14, delay: 0.1 }}>
        <motion.span animate={lit ? { scale: [1, 1.25, 1] } : {}} transition={{ duration: 0.5, ease: 'easeOut' }} style={{ display: 'inline-block' }}>🔥</motion.span>
      </motion.div>
      <div className="streak__count">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span key={n} initial={{ y: 60, opacity: 0, scale: 0.7 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: -60, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 26 }}>{n}</motion.span>
        </AnimatePresence>
      </div>
      <motion.h2 initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }}>
        {first ? 'Primeiro dia de fogo!' : `${to} dias seguidos!`}
      </motion.h2>
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }}>
        {first ? 'Posta amanhã de novo pra manter o fogo aceso 🍺' : 'Tá pegando fogo! Não deixa apagar amanhã 🍻'}
      </motion.p>
      <motion.div className="streak__week" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }}>
        {week.map((d, i) => (
          <div key={i} className={`streak__day ${d.on ? 'is-on' : ''} ${d.today ? 'is-today' : ''}`}>
            <span className="streak__dot">
              {d.on && <motion.i initial={d.today ? { scale: 0 } : false} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 16 }}>🔥</motion.i>}
            </span>
            <small>{d.label}</small>
          </div>
        ))}
      </motion.div>
      <motion.button className="btn btn--block streak__ok" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.2 }}
        whileTap={{ scale: 0.97 }} onClick={() => { buzz(8); onClose() }}>
        Bora 🍻
      </motion.button>
    </motion.div>
  )
}
