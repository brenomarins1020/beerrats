import { motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'

type Pt = { x: number; y: number }

// Ajustar a foto de perfil: arrastar pra posicionar (pra cima, pra baixo, pros lados), pinça/slider pra zoom (aproximar e afastar).
const ZMIN = 0.5, ZMAX = 4
export function AvatarCropper({ file, onCancel, onDone, square, className = '' }: { file: File; onCancel: () => void; onDone: (b: Blob, preview: string) => void; square?: boolean; className?: string }) {
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [zoom, setZoom] = useState(1)
  const [off, setOff] = useState<Pt>({ x: 0, y: 0 })
  const S = Math.min(300, window.innerWidth - 60)
  const pointers = useRef(new Map<number, Pt>())
  const start = useRef<{ pts: Pt[]; zoom: number; off: Pt }>({ pts: [], zoom: 1, off: { x: 0, y: 0 } })

  useEffect(() => {
    const url = URL.createObjectURL(file)
    const i = new Image()
    i.onload = () => setImg(i)
    i.src = url
    return () => URL.revokeObjectURL(url)
  }, [file])

  const base = img ? S / Math.min(img.naturalWidth, img.naturalHeight) : 1
  const k = base * zoom
  const dw = img ? img.naturalWidth * k : S
  const dh = img ? img.naturalHeight * k : S

  const clamp = (o: Pt, z = zoom): Pt => {
    if (!img) return o
    const kk = base * z
    // foto maior que o círculo: vai até a borda; menor (zoom afastado): anda dentro do círculo
    const mx = Math.abs(img.naturalWidth * kk - S) / 2
    const my = Math.abs(img.naturalHeight * kk - S) / 2
    return { x: Math.min(mx, Math.max(-mx, o.x)), y: Math.min(my, Math.max(-my, o.y)) }
  }

  const snapshot = () => {
    start.current = { pts: [...pointers.current.values()], zoom, off }
  }
  const down = (e: React.PointerEvent) => {
    ;(e.target as Element).setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    snapshot()
  }
  const up = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId)
    snapshot()
  }
  const move = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const now = [...pointers.current.values()]
    const st = start.current
    if (now.length === 1 && st.pts.length === 1) {
      setOff(clamp({ x: st.off.x + now[0].x - st.pts[0].x, y: st.off.y + now[0].y - st.pts[0].y }))
    } else if (now.length >= 2 && st.pts.length >= 2) {
      const d = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)
      const z = Math.min(ZMAX, Math.max(ZMIN, (st.zoom * d(now[0], now[1])) / d(st.pts[0], st.pts[1])))
      // zoom e arrastar ao mesmo tempo: o meio dos dois dedos também move a foto
      const mid = (p: Pt[]) => ({ x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 })
      const m0 = mid(st.pts), m1 = mid(now), r = z / st.zoom
      setZoom(z)
      setOff(clamp({ x: st.off.x * r + m1.x - m0.x, y: st.off.y * r + m1.y - m0.y }, z))
    }
  }
  const onZoom = (z: number) => {
    setZoom(z)
    setOff((o) => clamp(o, z))
  }

  const confirm = () => {
    if (!img) return
    const out = 512
    const c = document.createElement('canvas')
    c.width = out
    c.height = out
    // desenha do jeito que aparece no círculo (sobra vira fundo escuro quando a foto está afastada)
    const ctx = c.getContext('2d')!
    const f = out / S
    ctx.fillStyle = '#1a120c'; ctx.fillRect(0, 0, out, out)
    ctx.drawImage(img, out / 2 + (off.x - dw / 2) * f, out / 2 + (off.y - dh / 2) * f, dw * f, dh * f)
    c.toBlob((b) => b && onDone(b, c.toDataURL('image/jpeg', 0.8)), 'image/jpeg', 0.88)
  }

  return (
    <motion.div className={`cropper ${className}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <header className="cropper__head">
        <button onClick={onCancel}>Cancelar</button>
        <h3>Ajustar foto</h3>
        <button className="cropper__ok" onClick={confirm} disabled={!img}>Usar</button>
      </header>
      <div className="cropper__stage" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onWheel={(e) => onZoom(Math.min(ZMAX, Math.max(ZMIN, zoom - e.deltaY * 0.002)))}>
        {img && (
          <img src={img.src} alt="" draggable={false} style={{ width: dw, height: dh, transform: `translate(calc(-50% + ${off.x}px), calc(-50% + ${off.y}px))` }} />
        )}
        <div className={`cropper__mask ${square ? 'cropper__mask--sq' : ''}`} style={{ width: S, height: S }} />
      </div>
      <div className="cropper__foot">
        <span>−</span>
        <input type="range" min={ZMIN} max={ZMAX} step={0.01} value={zoom} onChange={(e) => onZoom(+e.target.value)} />
        <span>+</span>
      </div>
      <p className="cropper__hint">Arraste pra mexer a foto · dois dedos aproximam, afastam e movem juntos</p>
    </motion.div>
  )
}
