import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { buzz } from '../lib/haptics'
import { IconCamera, IconRefresh, IconX } from './Icons'

type Facing = 'user' | 'environment'

// Câmera do próprio app: a foto sai exatamente como aparece na tela
// (a selfie não inverte depois de tirar, como acontece na câmera do iPhone).
// Formatos da foto: normal (3:4 em pé), stories (9:16 em pé) e de lado (4:3 deitada)
const FORMATS = [
  { id: 'normal', label: '3:4', w: 3, h: 4 },
  { id: 'stories', label: 'Stories', w: 9, h: 16 },
  { id: 'lado', label: 'De lado', w: 4, h: 3 },
] as const
type FormatId = (typeof FORMATS)[number]['id']
// Lente ultra-angular (0.5x) traseira, pelo nome que o celular dá pra câmera
const ULTRA = /ultra|0[.,]5|grande.?angular|wide.?angle/i
const FRONT = /front|frontal|user|facetime|selfie/i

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
  const [format, setFormat] = useState<FormatId>(() => (localStorage.getItem('br_cam_format') as FormatId) || 'normal')
  // 0.5x: ou é outra câmera (ultra-angular) ou o próprio zoom da câmera vai abaixo de 1
  const [half, setHalf] = useState(false)
  const [ultraId, setUltraId] = useState<string | null>(null)
  const [zoomMin, setZoomMin] = useState(1)
  const fmt = FORMATS.find((f) => f.id === format) ?? FORMATS[0]
  // tamanho da prévia: o maior retângulo do formato que cabe na tela
  const frame = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState({ w: 0, h: 0 })
  useEffect(() => {
    const el = frame.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [open])
  const vw0 = Math.min(box.w, (box.h * fmt.w) / fmt.h)
  const vsize = box.w ? { width: vw0, height: (vw0 * fmt.h) / fmt.w } : { width: '100%', aspectRatio: `${fmt.w} / ${fmt.h}` }
  const back = facing === 'environment'
  const canHalf = back && (!!ultraId || zoomMin < 1)

  useEffect(() => { if (open) { setFacing(initial); setHalf(false) } }, [open, initial])
  useEffect(() => { localStorage.setItem('br_cam_format', format) }, [format])

  const useUltra = half && back && !!ultraId
  useEffect(() => {
    if (!open) return
    let dead = false
    setState('loading')
    const start = async () => {
      try {
        const size = { width: { ideal: 1920 }, height: { ideal: 1920 } }
        const s = await navigator.mediaDevices.getUserMedia({
          video: useUltra ? { deviceId: { exact: ultraId! }, ...size } : { facingMode: { ideal: facing }, ...size },
          audio: false,
        })
        if (dead) { s.getTracks().forEach((t) => t.stop()); return }
        stream.current = s
        const v = video.current!
        v.srcObject = s
        await v.play().catch(() => {})
        setState('ready')
        // procura a lente 0.5x (os nomes só aparecem depois de liberar a câmera)
        if (facing === 'environment') {
          const track = s.getVideoTracks()[0]
          const caps = (track?.getCapabilities?.() ?? {}) as { zoom?: { min: number } }
          if (!useUltra) setZoomMin(caps.zoom && caps.zoom.min < 1 ? caps.zoom.min : 1)
          const devs = await navigator.mediaDevices.enumerateDevices().catch(() => [])
          const u = devs.find((d) => d.kind === 'videoinput' && ULTRA.test(d.label) && !FRONT.test(d.label))
          if (!dead) setUltraId(u?.deviceId ?? null)
          // sem lente separada: usa o zoom abaixo de 1
          if (half && !u && caps.zoom && caps.zoom.min < 1) await track.applyConstraints({ advanced: [{ zoom: caps.zoom.min } as MediaTrackConstraintSet] }).catch(() => {})
        }
      } catch {
        if (dead) return
        if (useUltra) { setHalf(false); setUltraId(null); return } // a lente não abriu: volta pra 1x
        setState('error')
      }
    }
    start()
    return () => {
      dead = true
      stream.current?.getTracks().forEach((t) => t.stop())
      stream.current = null
    }
  }, [open, facing, useUltra]) // eslint-disable-line react-hooks/exhaustive-deps

  // 0.5x pelo zoom (sem trocar de câmera)
  useEffect(() => {
    if (useUltra || zoomMin >= 1) return
    const track = stream.current?.getVideoTracks()[0]
    track?.applyConstraints({ advanced: [{ zoom: half ? zoomMin : 1 } as MediaTrackConstraintSet] }).catch(() => {})
  }, [half]) // eslint-disable-line react-hooks/exhaustive-deps

  const shoot = () => {
    const v = video.current
    if (!v || state !== 'ready' || !v.videoWidth) return
    buzz(12)
    setSnap((n) => n + 1)
    // Recorta igual à moldura da tela (3:4, stories 9:16 ou de lado 4:3)
    const vw = v.videoWidth, vh = v.videoHeight
    let sw = vw, sh = (vw * fmt.h) / fmt.w
    if (sh > vh) { sh = vh; sw = (vh * fmt.w) / fmt.h }
    const sx = (vw - sw) / 2, sy = (vh - sh) / 2
    const scale = Math.min(1, 2048 / Math.max(sw, sh))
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
          <div className="cam__frame" ref={frame}>
            <video ref={video} playsInline muted autoPlay className={facing === 'user' ? 'is-mirror' : ''}
              style={vsize} />
            {canHalf && state === 'ready' && (
              <div className="cam__lens">
                <button className={half ? 'is-on' : ''} onClick={() => { buzz(6); setHalf(true) }}>{half ? '0.5×' : '.5'}</button>
                <button className={!half ? 'is-on' : ''} onClick={() => { buzz(6); setHalf(false) }}>{!half ? '1×' : '1'}</button>
              </div>
            )}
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
          <div className="cam__formats">
            {FORMATS.map((f) => (
              <button key={f.id} className={format === f.id ? 'is-on' : ''} onClick={() => { buzz(6); setFormat(f.id) }}>
                <i style={{ aspectRatio: `${f.w} / ${f.h}`, [f.w > f.h ? 'width' : 'height']: 14 }} />{f.label}
              </button>
            ))}
          </div>
          <div className="cam__bar">
            <button className="cam__side" onClick={onClose} aria-label="Fechar"><IconX size={24} /></button>
            <motion.button className="cam__shutter" onClick={shoot} whileTap={{ scale: 0.88 }} disabled={state !== 'ready'} aria-label="Tirar foto" />
            <button className="cam__side" onClick={() => { buzz(8); setHalf(false); setFacing((f) => (f === 'user' ? 'environment' : 'user')) }} aria-label="Virar câmera">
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
