import { animate, motion, useMotionValue, useTransform, type MotionValue } from 'framer-motion'
import { useEffect, useLayoutEffect, useRef } from 'react'
import type { PostComment } from '../lib/types'
import { Avatar } from './Avatar'

// Roleta de comentários: uma roda com o centro fora da tela (à direita).
// O mais novo fica embaixo; os antigos sobem pela curva.
// Arrastar pra baixo gira a roda: os novos descem e somem, os antigos aparecem (até sumir tudo).
// Arrastar pra cima traz de volta.
const R = 240          // raio da roda (px)
const STEP = 11        // graus entre um comentário e outro
const REST = 12        // ângulo do mais novo quando a roda está parada
const PX_DEG = 180 / (Math.PI * R)
const rad = (d: number) => (d * Math.PI) / 180

export type Fly = { id: string; fromY: number } // comentário que acabou de ser enviado (sobe da barrinha)

export function WheelComments({ comments, fly, onTap }: { comments: PostComment[]; fly: React.MutableRefObject<Fly | null>; onTap: () => void }) {
  const n = comments.length
  const rot = useMotionValue(REST)
  const shift = useMotionValue(0)
  const PAGE = 3 * STEP
  const pages = Math.ceil(n / 3)                 // última "página" = nada aparece
  const max = REST + pages * PAGE
  const prevN = useRef(n)
  const drag = useRef<{ y: number; r: number; t: number; v: number; moved: boolean } | null>(null)

  // Chegou comentário novo: os que já estão sobem um degrau e o novo entra no lugar
  useEffect(() => {
    if (n > prevN.current) {
      animate(rot, REST, { duration: 0.3, ease: 'easeOut' })
      shift.set(STEP * (n - prevN.current))
      animate(shift, 0, { duration: 0.38, ease: [0.3, 0, 0.2, 1] })
    }
    prevN.current = n
  }, [n, rot, shift])

  const down = (e: React.PointerEvent) => {
    e.stopPropagation()
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    rot.stop()
    drag.current = { y: e.clientY, r: rot.get(), t: performance.now(), v: 0, moved: false }
  }
  const move = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d) return
    const dy = e.clientY - d.y
    if (Math.abs(dy) > 6) d.moved = true
    let r = d.r + dy * PX_DEG
    if (r < REST) r = REST - (REST - r) * 0.3 // elástico no começo
    if (r > max) r = max + (r - max) * 0.3
    const now = performance.now()
    d.v = (r - rot.get()) / Math.max(1, now - d.t) * 1000
    d.t = now
    rot.set(r)
  }
  const up = () => {
    const d = drag.current
    drag.current = null
    if (!d) return
    if (!d.moved) { onTap(); return }
    // gira de 3 em 3: pra baixo vai pros próximos 3 (até sumir tudo), pra cima volta 3
    const cur = (d.r - REST) / PAGE
    const moved = (rot.get() - d.r) / PAGE
    let k = Math.round(cur)
    if (moved > 0.12 || d.v > 60) k = Math.floor(cur + 1e-6) + 1
    else if (moved < -0.12 || d.v < -60) k = Math.ceil(cur - 1e-6) - 1
    k = Math.max(0, Math.min(pages, k))
    animate(rot, REST + k * PAGE, { type: 'spring', stiffness: 260, damping: 28, velocity: d.v })
  }

  return (
    <div className="wheel">
      <div className="wheel__hit" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
      {comments.map((c, i) => (
        <Bubble key={c.id} c={c} order={n - 1 - i} rot={rot} shift={shift} fly={fly} />
      ))}
    </div>
  )
}

function Bubble({ c, order, rot, shift, fly }: { c: PostComment; order: number; rot: MotionValue<number>; shift: MotionValue<number>; fly: React.MutableRefObject<Fly | null> }) {
  const el = useRef<HTMLDivElement>(null)
  const flying = useRef(fly.current?.id === c.id)
  const extraY = useMotionValue(0)
  // o que acabou de ser enviado não participa do "degrau": ele vem voando direto pro lugar dele
  const phi = useTransform([rot, shift], ([r, s]: number[]) => r - order * STEP + (flying.current ? 0 : s))
  const right = useTransform(phi, (p) => 14 - R + R * Math.cos(rad(p)))
  const y = useTransform([phi, extraY], ([p, e]: number[]) => R * (Math.sin(rad(p)) - Math.sin(rad(REST))) + e)
  const rotate = useTransform(phi, (p) => -p * 0.3)
  const opacity = useTransform(phi, (p) => (flying.current ? 1 : Math.max(0, Math.min(1, (p + 20) / 10, (REST + 9 - p) / 9))))

  useLayoutEffect(() => {
    if (!flying.current || !fly.current) return
    const r = el.current!.getBoundingClientRect()
    extraY.set(fly.current.fromY - (r.top + r.height / 2))
    fly.current = null
    animate(extraY, [extraY.get(), -8, 0], { duration: 0.6, times: [0, 0.8, 1], ease: 'easeOut', delay: 0.12 })
      .then(() => { flying.current = false })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <motion.div ref={el} className="wheel__item" style={{ right, y, rotate, opacity }}>
      <div className="floaty__in">
        <Avatar url={c.author.avatar_url} name={c.author.username} size={20} />
        <p><b>@{c.author.username}</b> {c.body}</p>
      </div>
    </motion.div>
  )
}
