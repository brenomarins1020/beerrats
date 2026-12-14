import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { buzz } from '../lib/haptics'
import { PREVIEW_FOGO, PREVIEW_FOGO_DAY, PREVIEW_FOGO_SAVE } from '../lib/preview'
import { api } from '../lib/api'
import { useStore } from '../lib/store'
import type { StreakStatus } from '../lib/types'

// Foguinho ao lado do nome: quantos dias seguidos a pessoa postou
export function Fire({ n }: { n?: number }) {
  if (!PREVIEW_FOGO || !n) return null
  return <span className="fire" title={`${n} ${n === 1 ? 'dia' : 'dias'} seguidos postando`}>🔥{n}</span>
}

// Chama a animação do foguinho contando (depois de publicar)
export const showStreak = (from: number, to: number, saved = false) =>
  window.dispatchEvent(new CustomEvent('br:streak', { detail: { from, to, saved } }))

const DAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']

export function StreakFx() {
  const [fx, setFx] = useState<{ from: number; to: number; saved: boolean; k: number } | null>(null)
  useEffect(() => {
    const on = (e: Event) => { const d = (e as CustomEvent).detail; setFx({ from: d.from, to: d.to, saved: !!d.saved, k: Date.now() }) }
    window.addEventListener('br:streak', on)
    // Links de preview: mostra direto como se tivesse acabado de postar
    const t = PREVIEW_FOGO_DAY ? setTimeout(() => showStreak(PREVIEW_FOGO_DAY - 1, PREVIEW_FOGO_DAY), 900) : undefined
    return () => { window.removeEventListener('br:streak', on); clearTimeout(t) }
  }, [])
  return <AnimatePresence>{fx && <Overlay key={fx.k} from={fx.from} to={fx.to} saved={fx.saved} onClose={() => setFx(null)} />}</AnimatePresence>
}

function Overlay({ from, to, saved, onClose }: { from: number; to: number; saved: boolean; onClose: () => void }) {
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
    // salvo: a sequência termina ONTEM (o dia salvo, com 🧯); hoje fica esperando a foto
    const end = saved ? 1 : 0
    const count = lit ? to : saved ? to - 1 : from
    const on = back >= end && back - end < count && !(saved && !lit && back === 1)
    return { label: DAYS[(today - back + 7) % 7], on, today: back === 0, fresh: back === end, ext: saved && back === 1 }
  })

  const first = to === 1
  return (
    <motion.div className="streak" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
      {PREVIEW_FOGO && <span className="announce__tag">PREVIEW · {saved ? 'foguinho salvo' : `${to}º dia postando`}</span>}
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
        {saved ? 'Foguinho salvo! 🧯' : first ? 'Primeiro dia de fogo!' : `${to} dias seguidos!`}
      </motion.h2>
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }}>
        {saved ? `Voltou pra ${to} ${to === 1 ? 'dia' : 'dias'} seguidos. Posta hoje pra continuar 🍺` : first ? 'Posta amanhã de novo pra manter o fogo aceso 🍺' : 'Tá pegando fogo! Não deixa apagar amanhã 🍻'}
      </motion.p>
      <motion.div className="streak__week" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }}>
        {week.map((d, i) => (
          <div key={i} className={`streak__day ${d.on ? 'is-on' : ''} ${d.today ? 'is-today' : ''}`}>
            <span className="streak__dot">
              {d.on && <motion.i initial={d.fresh ? { scale: 0 } : false} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 16 }}>{d.ext ? '🧯' : '🔥'}</motion.i>}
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

// Salvar o foguinho: aparece quando a pessoa perdeu ontem (1 vez a cada 15 dias)
const DEMO_STATUS: StreakStatus = { streak: 0, max_streak: 5, lost: 5, can_save: true, next_save_at: null }
let shared: StreakStatus | null = null
const publish = (s: StreakStatus) => { shared = s; window.dispatchEvent(new CustomEvent('br:streak-status', { detail: s })) }

export function useStreakStatus() {
  const { session, refreshKey } = useStore()
  const [st, setSt] = useState<StreakStatus | null>(PREVIEW_FOGO_SAVE ? shared ?? DEMO_STATUS : shared)
  useEffect(() => {
    const on = (e: Event) => setSt((e as CustomEvent).detail)
    window.addEventListener('br:streak-status', on)
    return () => window.removeEventListener('br:streak-status', on)
  }, [])
  useEffect(() => {
    if (!PREVIEW_FOGO || PREVIEW_FOGO_SAVE || !session) return
    api.streakStatus(session.token).then(publish).catch(() => {})
  }, [session?.token, refreshKey]) // eslint-disable-line react-hooks/exhaustive-deps
  return [st] as const
}

export function useSaveStreak() {
  const setSt = publish
  const { session, toast, updateUser } = useStore()
  return async (st: StreakStatus) => {
    buzz([10, 30, 10])
    if (PREVIEW_FOGO_SAVE) {
      const next = { ...st, streak: st.lost + 1, lost: 0, can_save: false, next_save_at: new Date(Date.now() + 15 * 864e5).toISOString() }
      setSt(next); showStreak(0, next.streak, true); return true
    }
    if (!session) return false
    try {
      const next = await api.saveStreak(session.token)
      setSt(next)
      showStreak(0, next.streak, true)
      api.me(session.token).then(updateUser).catch(() => {})
      return true
    } catch (e) { toast((e as Error).message, 'gelada'); return false }
  }
}

const daysLeft = (iso: string) => Math.max(1, Math.ceil((new Date(iso).getTime() - Date.now()) / 864e5))

// Pop-up quando abre o app e dá pra salvar
export function StreakSaveAsk() {
  const [st] = useStreakStatus()
  const save = useSaveStreak()
  const [open, setOpen] = useState(true)
  const [busy, setBusy] = useState(false)
  const show = open && !!st?.can_save
  return (
    <AnimatePresence>
      {show && st && (
        <motion.div className="announce" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
          <motion.div className="announce__card ssave" initial={{ y: 30, scale: 0.94 }} animate={{ y: 0, scale: 1 }} exit={{ y: 20, opacity: 0 }} transition={{ type: 'spring', stiffness: 320, damping: 26 }}>
            {PREVIEW_FOGO && <span className="announce__tag">PREVIEW · perdeu o foguinho ontem</span>}
            <div className="ssave__icon"><span className="ssave__out">🔥</span><motion.span className="ssave__ext" initial={{ x: 30, rotate: 20, opacity: 0 }} animate={{ x: 0, rotate: 0, opacity: 1 }} transition={{ delay: 0.3, type: 'spring', stiffness: 260, damping: 18 }}>🧯</motion.span></div>
            <h2>Seu foguinho apagou!</h2>
            <p>Você ficou um dia sem postar e perdeu <b>{st.lost} {st.lost === 1 ? 'dia' : 'dias'} seguidos</b>. Dá pra salvar agora.</p>
            <motion.button className="btn btn--block streak__ok" whileTap={{ scale: 0.97 }} disabled={busy}
              onClick={async () => { setBusy(true); if (await save(st)) setOpen(false); setBusy(false) }}>
              🧯 Salvar meu foguinho
            </motion.button>
            <small className="ssave__rule">Você só pode salvar 1 vez a cada 15 dias</small>
            <button className="announce__later" onClick={() => { buzz(6); setOpen(false) }}>Deixar apagar</button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

// Linha discreta no meu perfil
export function StreakSaveRow() {
  const [st] = useStreakStatus()
  const save = useSaveStreak()
  if (!PREVIEW_FOGO || !st) return null
  if (st.can_save) return (
    <button className="ssave-row is-on" onClick={() => save(st)}>🧯 Salvar meu foguinho ({st.lost} {st.lost === 1 ? 'dia' : 'dias'})</button>
  )
  return (
    <p className="ssave-row">🧯 {st.next_save_at ? `Salvar foguinho de novo em ${daysLeft(st.next_save_at)} ${daysLeft(st.next_save_at) === 1 ? 'dia' : 'dias'}` : 'Salvar foguinho disponível (se perder um dia)'}</p>
  )
}
