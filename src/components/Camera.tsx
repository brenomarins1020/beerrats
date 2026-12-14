import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { buzz } from '../lib/haptics'
import { IconCamera, IconRefresh, IconX } from './Icons'

type Facing = 'user' | 'environment'

// Câmera do próprio app: a foto sai exatamente como aparece na tela
// (a selfie não inverte depois de tirar, como acontece na câmera do iPhone).
export function Camera({ open, facing: initial, onClose, onCapture, onNative }: {
  open: boolean
  facing: Facing
  onClose: () => void
  onCapture: (f: File) => void
  onNative: () => void // abre a câmera do celular se a do app não funcionar
}) {
  const video = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const [facing, setFacing] = useState<Facing>(initial)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [snap, setSnap] = useState(0)

  useEffect(() => { if (open) setFacing(initial) }, [open, initial])

  useEffect(() => {
    if (!open) return
    let dead = false
    setState('loading')
    const start = async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1920 } },
          audio: false,
        })
        if (dead) { s.getTracks().forEach((t) => t.stop()); return }
        stream.current = s
        const v = video.current!
        v.srcObject = s
        await v.play().catch(() => {})
        setState('ready')
      } catch {
        if (!dead) setState('error')
      }
    }
    start()
    return () => {
      dead = true
      stream.current?.getTracks().forEach((t) => t.stop())
      stream.current = null
    }
  }, [open, facing])

  const shoot = () => {
    const v = video.current
    if (!v || state !== 'ready' || !v.videoWidth) return
    buzz(12)
    setSnap((n) => n + 1)
    // Recorta igual à moldura 3:4 em pé da tela
    const vw = v.videoWidth, vh = v.videoHeight
    let sw = vw, sh = (vw * 4) / 3
    if (sh > vh) { sh = vh; sw = (vh * 3) / 4 }
    const sx = (vw - sw) / 2, sy = (vh - sh) / 2
    const scale = Math.min(1, 2048 / sh)
    const c = document.createElement('canvas')
    c.width = Math.round(sw * scale); c.height = Math.round(sh * scale)
    const ctx = c.getContext('2d')!
    if (facing === 'user') { ctx.translate(c.width, 0); ctx.scale(-1, 1) } // igual à prévia
    ctx.drawImage(v, sx, sy, sw, sh, 0, 0, c.width, c.height)
    c.toBlob((b) => {
      if (!b) return
      onCapture(new File([b], 'foto.jpg', { type: 'image/jpeg' }))
      onClose()
    }, 'image/jpeg', 0.92)
  }

  const root = document.querySelector('.app') ?? document.body
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="cam" initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 380, damping: 38 }}>
          <div className="cam__frame">
            <video ref={video} playsInline muted autoPlay className={facing === 'user' ? 'is-mirror' : ''} />
            {state === 'error' && (
              <div className="cam__error">
                <IconCamera size={34} />
                <p>Não deu pra abrir a câmera aqui. Libera o acesso à câmera pro site ou usa a câmera do celular.</p>
                <button className="btn btn--primary" onClick={() => { onClose(); onNative() }}>Usar câmera do celular</button>
              </div>
            )}
            <AnimatePresence>
              {snap > 0 && <motion.i key={snap} className="cam__snap" initial={{ opacity: 0.5 }} animate={{ opacity: 0 }} transition={{ duration: 0.35 }} />}
            </AnimatePresence>
          </div>
          <div className="cam__bar">
            <button className="cam__side" onClick={onClose} aria-label="Fechar"><IconX size={24} /></button>
            <motion.button className="cam__shutter" onClick={shoot} whileTap={{ scale: 0.88 }} disabled={state !== 'ready'} aria-label="Tirar foto" />
            <button className="cam__side" onClick={() => { buzz(8); setFacing((f) => (f === 'user' ? 'environment' : 'user')) }} aria-label="Virar câmera">
              <IconRefresh size={24} />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    root,
  )
}

export const hasAppCamera = () => !!navigator.mediaDevices?.getUserMedia
