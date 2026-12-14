import { useCallback, useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { api } from '../lib/api'
import { useStore } from '../lib/store'
import { buzz } from '../lib/haptics'
import { PREVIEW_ARENA } from '../lib/preview'

// Horários de postar (Brasília) e contagem regressiva pro próximo
export const SLOTS = [
  { label: 'manhã', icon: '☀️', at: '3h', range: '03:00 – 12:00' },
  { label: 'tarde', icon: '🌤️', at: '12h', range: '12:00 – 17:00' },
  { label: 'happy hour', icon: '🍻', at: '17h', range: '17:00 – 21:00' },
  { label: 'noite', icon: '🌙', at: '21h', range: '21:00 – 03:00' },
]

// Em qual dos 4 horários um instante cai (hora de Brasília)
export function slotOf(iso: string) {
  const d = new Date(iso)
  const h = Number(new Intl.DateTimeFormat('pt-BR', { hour: 'numeric', hourCycle: 'h23', timeZone: 'America/Sao_Paulo' }).format(d))
  const slot = h >= 3 && h < 12 ? SLOTS[0] : h >= 12 && h < 17 ? SLOTS[1] : h >= 17 && h < 21 ? SLOTS[2] : SLOTS[3]
  const time = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })
  return { ...slot, time }
}

type Status = { can_post: boolean; window: string; next_at: string }

const clock = (ms: number) => {
  const t = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60
  const p = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${p(m)}:${p(s)}` : `${p(m)}:${p(s)}`
}

// photo: foto que está na tela (o horário dela entra no quadradinho certo, em vermelho)
export function PostTimer({ photo, compact }: { photo?: { id: string; at: string }; compact?: boolean } = {}) {
  const { session, refreshKey, tab, setPostMenu, canPost } = useStore()
  const [st, setSt] = useState<Status | null>(null)
  const [now, setNow] = useState(() => Date.now())

  const load = useCallback(() => {
    if (!session) return
    api.postStatus(session.token).then((s) => s && setSt(s)).catch(() => {})
  }, [session])

  useEffect(() => { load() }, [load, refreshKey])
  useEffect(() => { if (tab === 'arena') load() }, [tab]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const onVis = () => { if (document.visibilityState === 'visible') { setNow(Date.now()); load() } }
    document.addEventListener('visibilitychange', onVis)
    const i = setInterval(() => setNow(Date.now()), 1000)
    return () => { clearInterval(i); document.removeEventListener('visibilitychange', onVis) }
  }, [load])

  const left = st ? new Date(st.next_at).getTime() - now : 0
  // Virou o horário: busca o status novo
  useEffect(() => { if (st && left <= 0) { const t = setTimeout(load, 1200); return () => clearTimeout(t) } }, [st && left <= 0]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!st) return <div className="ptimer ptimer--ghost" />
  const open = st.can_post
  const tap = () => { if (!open) return; buzz(8); canPost().then((ok) => ok && setPostMenu(true)) }

  // Versão resumida (aparece no meio da tela quando acabam as fotos)
  if (compact) return (
    <button className={`ptimer ptimer--compact ${open ? 'ptimer--open' : ''}`} onClick={tap}>
      <p className="ptimer__big">{open ? '📸 Você pode postar agora!' : '⏳ Próxima foto liberada em'}</p>
      <p className="ptimer__sub">{open ? <>Acaba em <b>{clock(left)}</b></> : <b>{clock(left)}</b>}</p>
      <div className="ptimer__mini">
        {SLOTS.map((s) => <span key={s.label} className={s.label === st.window ? 'is-cur' : ''}>{s.at}</span>)}
      </div>
    </button>
  )

  return (
    <button className={`ptimer ${open ? 'ptimer--open' : ''}`} onClick={tap}>
      <div className="ptimer__slots">
        {SLOTS.map((s) => {
          const cur = s.label === st.window
          const ph = photo && slotOf(photo.at).label === s.label ? slotOf(photo.at) : null
          return (
            <span key={s.label} className={`ptimer__slot ${cur ? (open ? 'is-open' : 'is-used') : ''}`}>
              {s.icon} {s.at}{cur && !open ? ' ✓' : ''}
              <AnimatePresence>
                {ph && (
                  <motion.span key={photo!.id} className="ptimer__photo"
                    initial={{ y: 70, scale: 1.3, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.12 } }}
                    transition={{ type: 'spring', stiffness: 380, damping: 24, delay: 0.1 }}>
                    {ph.time.replace(':', 'h')}
                  </motion.span>
                )}
              </AnimatePresence>
            </span>
          )
        })}
      </div>
      <p className="ptimer__text">
        {open
          ? <>{PREVIEW_ARENA ? 'Você pode postar agora!' : 'Pode postar agora!'} 📸 Acaba em <b>{clock(left)}</b></>
          : <>Próxima foto liberada em <b>{clock(left)}</b></>}
      </p>
    </button>
  )
}
