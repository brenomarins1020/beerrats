import { animate, motion, useMotionValue } from 'framer-motion'
import { useRef } from 'react'
import { createPortal } from 'react-dom'
import { IconX } from './Icons'

type Pt = { x: number; y: number }

// Foto de perfil em tela cheia: dois dedos dão zoom (e movem junto), um dedo arrasta, dois toques dão zoom rápido.
export function ImageZoom({ src, onClose }: { src: string; onClose: () => void }) {
  const s = useMotionValue(1), x = useMotionValue(0), y = useMotionValue(0)
  const pts = useRef(new Map<number, Pt>())
  const start = useRef<{ pts: Pt[]; s: number; x: number; y: number }>({ pts: [], s: 1, x: 0, y: 0 })
  const moved = useRef(false)
  const lastTap = useRef(0)
  const spring = { type: 'spring' as const, stiffness: 380, damping: 34 }

  const snap = () => { start.current = { pts: [...pts.current.values()], s: s.get(), x: x.get(), y: y.get() } }
  const settle = () => {
    if (s.get() <= 1.02) { animate(s, 1, spring); animate(x, 0, spring); animate(y, 0, spring) }
    else if (s.get() > 5) animate(s, 5, spring)
  }
  const down = (e: React.PointerEvent) => {
    ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pts.current.size === 1) moved.current = false
    snap()
  }
  const move = (e: React.PointerEvent) => {
    if (!pts.current.has(e.pointerId)) return
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const now = [...pts.current.values()], st = start.current
    if (now.length >= 2 && st.pts.length >= 2) {
      const d = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)
      const mid = (p: Pt[]) => ({ x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 })
      const z = Math.min(6, Math.max(0.6, (st.s * d(now[0], now[1])) / d(st.pts[0], st.pts[1])))
      const m0 = mid(st.pts), m1 = mid(now)
      s.set(z); x.set(st.x * (z / st.s) + m1.x - m0.x); y.set(st.y * (z / st.s) + m1.y - m0.y)
      moved.current = true
    } else if (now.length === 1 && st.pts.length === 1) {
      const dx = now[0].x - st.pts[0].x, dy = now[0].y - st.pts[0].y
      if (Math.hypot(dx, dy) > 6) moved.current = true
      if (s.get() > 1.02) { x.set(st.x + dx); y.set(st.y + dy) }
      else { y.set(dy * 0.6) } // sem zoom: arrastar pra baixo fecha
    }
  }
  const up = (e: React.PointerEvent) => {
    pts.current.delete(e.pointerId)
    if (pts.current.size === 0) {
      if (s.get() <= 1.02 && Math.abs(y.get()) > 90) { onClose(); return }
      if (!moved.current) {
        const t = Date.now()
        if (t - lastTap.current < 280) { // dois toques: zoom rápido
          const z = s.get() > 1.1 ? 1 : 2.5
          animate(s, z, spring); animate(x, 0, spring); animate(y, 0, spring)
          lastTap.current = 0
          return
        }
        lastTap.current = t
      }
      settle()
    }
    snap()
  }

  return createPortal(
    <motion.div className="izoom" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <button className="icon-btn izoom__x" onClick={onClose} aria-label="Fechar"><IconX /></button>
      <motion.div className="izoom__stage" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        initial={{ scale: 0.6 }} animate={{ scale: 1 }} exit={{ scale: 0.7 }} transition={{ type: 'spring', stiffness: 340, damping: 30 }}>
        <motion.img src={src} alt="" draggable={false} style={{ scale: s, x, y }} />
      </motion.div>
      <p className="izoom__hint">Dois dedos pra dar zoom</p>
    </motion.div>,
    document.querySelector('.app') ?? document.body,
  )
}
