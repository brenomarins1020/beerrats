import { AnimatePresence, animate, motion, useMotionValue, useTransform, type MotionValue } from 'framer-motion'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { PostComment } from '../lib/types'
import { buzz } from '../lib/haptics'
import { Avatar } from './Avatar'

// Roleta de comentários: roda com o centro fora da tela (à direita).
// Ao abrir a foto aparece só o mais novo (+ setinha se tiver mais).
// Arrastar pra baixo (ou tocar na setinha ▲) mostra os próximos 3, depois mais 3… até sumir tudo.
// Arrastar pra cima (ou tocar na ▼) volta.
const R = 240
const STEP = 11
const REST = 12
const PX_DEG = 180 / (Math.PI * R)
const rad = (d: number) => (d * Math.PI) / 180
const yAt = (deg: number) => R * (Math.sin(rad(deg)) - Math.sin(rad(REST)))

export type Fly = { id: string; fromY: number }

// Página 0 = só o mais novo; depois de 3 em 3; a última = nada
function pagesFor(n: number) {
  const starts = [0]
  for (let o = 1; o < n; o += 3) starts.push(o)
  starts.push(n)
  return starts // starts[k] = primeiro comentário (0 = mais novo) da página k
}

export function WheelComments({ comments, fly, onTap }: { comments: PostComment[]; fly: React.MutableRefObject<Fly | null>; onTap: () => void }) {
  const n = comments.length
  const starts = pagesFor(n)
  const last = starts.length - 1
  const [k, setK] = useState(0)
  const rot = useMotionValue(REST)
  const top = useMotionValue(REST - 6) // acima disso some (página 0 mostra 1, as outras 3)
  const shift = useMotionValue(0)
  const prevN = useRef(n)
  const drag = useRef<{ y: number; r: number; moved: boolean } | null>(null)

  const go = (to: number, v = 0) => {
    const kk = Math.max(0, Math.min(last, to))
    setK(kk)
    animate(rot, REST + starts[kk] * STEP, { type: 'spring', stiffness: 260, damping: 28, velocity: v })
    animate(top, kk === 0 ? REST - 6 : REST - 22, { duration: 0.25 })
  }

  // Comentário novo: volta pro começo, o que estava sobe (e some) e o novo entra no lugar
  useEffect(() => {
    if (n > prevN.current) {
      setK(0)
      animate(rot, REST, { duration: 0.3, ease: 'easeOut' })
      animate(top, REST - 6, { duration: 0.25 })
      shift.set(STEP * (n - prevN.current))
      animate(shift, 0, { duration: 0.38, ease: [0.3, 0, 0.2, 1] })
    }
    prevN.current = n
  }, [n, rot, shift, top])

  const down = (e: React.PointerEvent) => {
    e.stopPropagation()
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    rot.stop()
    drag.current = { y: e.clientY, r: rot.get(), moved: false }
  }
  const move = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d) return
    const dy = e.clientY - d.y
    if (Math.abs(dy) > 6) d.moved = true
    rot.set(d.r + dy * PX_DEG * 0.8)
  }
  const up = (e: React.PointerEvent) => {
    const d = drag.current
    drag.current = null
    if (!d) return
    if (!d.moved) { onTap(); return }
    const dy = e.clientY - d.y
    buzz(6)
    go(dy > 20 ? k + 1 : dy < -20 ? k - 1 : k)
  }

  const more = n - (starts[k + 1] ?? n)            // quantos ainda tem pra ver
  const shownTop = k === 0 ? 0 : 2                  // posição do mais de cima da página
  return (
    <div className="wheel">
      <div className="wheel__hit" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
      {comments.map((c, i) => (
        <Bubble key={c.id} c={c} order={n - 1 - i} rot={rot} shift={shift} top={top} fly={fly} />
      ))}
      <AnimatePresence>
        {more > 0 && (
          <motion.button key="up" className="wheel__arrow" style={{ top: yAt(REST - shownTop * STEP) - 50 }}
            initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}
            onPointerDown={(e) => e.stopPropagation()} onClick={() => { buzz(6); go(k + 1) }} aria-label="Ver mais comentários">
            ▲ +{more}
          </motion.button>
        )}
        {k > 0 && (
          <motion.button key="down" className="wheel__arrow wheel__arrow--down" style={{ top: k === last ? -30 : 22 }}
            initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}
            onPointerDown={(e) => e.stopPropagation()} onClick={() => { buzz(6); go(k - 1) }} aria-label="Voltar comentários">
            ▼
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  )
}

function Bubble({ c, order, rot, shift, top, fly }: { c: PostComment; order: number; rot: MotionValue<number>; shift: MotionValue<number>; top: MotionValue<number>; fly: React.MutableRefObject<Fly | null> }) {
  const el = useRef<HTMLDivElement>(null)
  const flying = useRef(fly.current?.id === c.id)
  const extraY = useMotionValue(0)
  const phi = useTransform([rot, shift], ([r, s]: number[]) => r - order * STEP + (flying.current ? 0 : s))
  const right = useTransform(phi, (p) => 14 - R + R * Math.cos(rad(p)))
  const y = useTransform([phi, extraY], ([p, e]: number[]) => yAt(p) + e)
  const rotate = useTransform(phi, (p) => -p * 0.3)
  const opacity = useTransform([phi, top], ([p, t]: number[]) =>
    flying.current ? 1 : Math.max(0, Math.min(1, (p - t + 4) / 4, (REST + 9 - p) / 9)))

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
