import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { buzz } from '../lib/haptics'
import { IconCamera, IconRefresh, IconX } from './Icons'

type Facing = 'user' | 'environment'

// Câmera do próprio app: a foto sai exatamente como aparece na tela
// (a selfie não inverte depois de tirar, como acontece na câmera do iPhone).
// Lente ultra-angular (0.5x) traseira, pelo nome que o celular dá pra câmera
const ULTRA = /ultra|0[.,]5|grande.?angular|wide.?angle/i
const FRONT = /front|frontal|user|facetime|selfie/i
// câmera "virtual" do iPhone (tripla / dupla grande-angular): troca 1x ↔ 0.5x só no zoom, sem reabrir
const MULTI = /triple|tripla|dual.?wide|dupla.?grande/i
const MULTI_KEY = 'br_cam_multi'
const readMulti = () => { try { const v = localStorage.getItem(MULTI_KEY); return v && v !== 'no' ? v : null } catch { return null } }
const saveMulti = (v: string) => { try { localStorage.setItem(MULTI_KEY, v) } catch { /* */ } }
const triedMulti = () => { try { return localStorage.getItem(MULTI_KEY) !== null } catch { return true } }
// a câmera nova já mostra imagem de verdade? (as do iPhone soltam uns quadros pretos ao ligar)
const lit = (() => {
  let c: HTMLCanvasElement | null = null
  return (v: HTMLVideoElement) => {
    if (!v.videoWidth) return false
    c ??= document.createElement('canvas')
    c.width = 8; c.height = 8
    const x = c.getContext('2d', { willReadFrequently: true })
    if (!x) return true
    x.drawImage(v, 0, 0, 8, 8)
    const d = x.getImageData(0, 0, 8, 8).data
    let sum = 0
    for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2]
    return sum / 64 / 3 > 6
  }
})()
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

// Sensor de movimento: no iPhone precisa pedir permissão num toque (chamar isso no clique de postar)
let motionAsked = false
export function askMotion() {
  if (motionAsked) return
  motionAsked = true
  const D = (window as unknown as { DeviceMotionEvent?: { requestPermission?: () => Promise<string> } }).DeviceMotionEvent
  D?.requestPermission?.().catch(() => {})
}

// Pra que lado o celular está (pelo sensor, funciona mesmo com a rotação da tela bloqueada):
// 0 = em pé, 90 = deitado com o topo pra esquerda, -90 = deitado com o topo pra direita
type Tilt = 0 | 90 | -90
function useTilt(on: boolean) {
  const [tilt, setTilt] = useState<Tilt>(0)
  useEffect(() => {
    if (!on) return
    const onMotion = (e: DeviceMotionEvent) => {
      const g = e.accelerationIncludingGravity
      if (!g || g.x == null || g.y == null) return
      // Android: em pé y = +9,8; iPhone é o contrário
      const x = isIOS ? -g.x : g.x, y = isIOS ? -g.y : g.y
      if (Math.abs(x) < 3 && Math.abs(y) < 3) return // deitado na mesa: mantém
      setTilt((t) => {
        if (Math.abs(x) > Math.abs(y) + 2) return x > 0 ? 90 : -90
        if (Math.abs(y) > Math.abs(x) + 2) return 0
        return t
      })
    }
    window.addEventListener('devicemotion', onMotion)
    return () => window.removeEventListener('devicemotion', onMotion)
  }, [on])
  return tilt
}
// A tela do navegador girou junto (rotação desbloqueada)?
function useLandscape() {
  const q = () => window.innerWidth > window.innerHeight
  const [land, setLand] = useState(q)
  useEffect(() => {
    const on = () => setLand(q())
    window.addEventListener('resize', on)
    window.addEventListener('orientationchange', on)
    return () => { window.removeEventListener('resize', on); window.removeEventListener('orientationchange', on) }
  }, [])
  return land
}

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
  // último quadro congelado enquanto troca de lente/câmera (pra tela não ficar preta)
  const still = useRef<HTMLCanvasElement>(null)
  const [frozen, setFrozen] = useState<false | 'mirror' | 'plain'>(false)
  // 0.5x: ou é outra câmera (ultra-angular) ou o próprio zoom da câmera vai abaixo de 1
  const [half, setHalf] = useState(false)
  const [ultraId, setUltraId] = useState<string | null>(null)
  const [zoomMin, setZoomMin] = useState(1)
  const back = facing === 'environment'
  const canHalf = back && (!!ultraId || zoomMin < 1)

  // Um formato só (3:4). Celular deitado = a mesma foto, deitada (4:3).
  const land = useLandscape() // a tela girou: a câmera fica deitada de verdade
  const tilt = useTilt(open && !land) // tela travada em pé: o sensor diz se o celular está deitado
  const rot = land ? 0 : tilt // quanto girar os ícones e a foto
  const fw = land ? 4 : 3, fh = land ? 3 : 4

  // tamanho da prévia: o maior retângulo 3:4 (ou 4:3) que cabe
  const frame = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState({ w: 0, h: 0 })
  useEffect(() => {
    const el = frame.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [open, land])
  const vw0 = Math.min(box.w, (box.h * fw) / fh)
  const vsize = box.w ? { width: vw0, height: (vw0 * fh) / fw } : { width: '100%', aspectRatio: `${fw} / ${fh}` }

  useEffect(() => { if (open) { setFacing(initial); setHalf(false) } else setFrozen(false) }, [open, initial])

  const [multiId, setMultiId] = useState<string | null>(readMulti)
  const useUltra = half && back && !!ultraId && zoomMin >= 1
  const useMulti = back && !useUltra && !!multiId
  useEffect(() => {
    if (!open) return
    let dead = false
    setState('loading')
    const start = async () => {
      try {
        const size = { width: { ideal: 1920 }, height: { ideal: 1920 } }
        const s = await navigator.mediaDevices.getUserMedia({
          video: useUltra ? { deviceId: { exact: ultraId! }, ...size }
            : useMulti ? { deviceId: { exact: multiId! }, ...size }
            : { facingMode: { ideal: facing }, ...size },
          audio: false,
        })
        if (dead) { s.getTracks().forEach((t) => t.stop()); return }
        stream.current = s
        const v = video.current!
        v.srcObject = s
        await v.play().catch(() => {})
        setState('ready')
        // só tira o quadro congelado quando a câmera nova já mostrou imagem
        const t0 = performance.now()
        const thaw = () => {
          if (dead) return
          if (lit(v) || performance.now() - t0 > 2500) setFrozen(false)
          else requestAnimationFrame(thaw)
        }
        requestAnimationFrame(thaw)
        // procura a lente 0.5x (os nomes só aparecem depois de liberar a câmera)
        if (facing === 'environment') {
          const track = s.getVideoTracks()[0]
          const caps = (track?.getCapabilities?.() ?? {}) as { zoom?: { min: number } }
          const zmin = caps.zoom && caps.zoom.min < 1 ? caps.zoom.min : 1
          if (!useUltra) setZoomMin(zmin)
          if (zmin < 1) {
            // a mesma câmera faz 0.5x e 1x: só ajusta o zoom
            await track.applyConstraints({ advanced: [{ zoom: half ? zmin : 1 } as MediaTrackConstraintSet] }).catch(() => {})
            if (useMulti) saveMulti(multiId!)
            return
          }
          if (useMulti) { saveMulti('no'); if (!dead) setMultiId(null); return } // essa não tem zoom 0.5: usa o jeito antigo
          const devs = await navigator.mediaDevices.enumerateDevices().catch(() => [] as MediaDeviceInfo[])
          if (dead) return
          const back = (d: MediaDeviceInfo) => d.kind === 'videoinput' && !FRONT.test(d.label)
          const m = devs.find((d) => back(d) && MULTI.test(d.label))
          if (m && !useUltra && !triedMulti()) { setMultiId(m.deviceId); return } // tenta uma vez a câmera que troca no zoom
          const u = devs.find((d) => back(d) && ULTRA.test(d.label) && !MULTI.test(d.label))
          setUltraId(u?.deviceId ?? null)
        }
      } catch {
        if (dead) return
        if (useUltra) { setHalf(false); setUltraId(null); return } // a lente não abriu: volta pra 1x
        if (useMulti) { saveMulti('no'); setMultiId(null); return }
        setFrozen(false)
        setState('error')
      }
    }
    start()
    return () => {
      dead = true
      // congela o quadro atual antes de desligar a câmera
      const v = video.current, c = still.current
      if (open && v && c && v.videoWidth && stream.current) {
        c.width = v.videoWidth; c.height = v.videoHeight
        c.getContext('2d')?.drawImage(v, 0, 0)
        setFrozen(v.classList.contains('is-mirror') ? 'mirror' : 'plain')
      }
      stream.current?.getTracks().forEach((t) => t.stop())
      stream.current = null
    }
  }, [open, facing, useUltra, useMulti && multiId]) // eslint-disable-line react-hooks/exhaustive-deps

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
    // Recorta igual à moldura da tela
    const vw = v.videoWidth, vh = v.videoHeight
    let sw = vw, sh = (vw * fh) / fw
    if (sh > vh) { sh = vh; sw = (vh * fw) / fh }
    const sx = (vw - sw) / 2, sy = (vh - sh) / 2
    const scale = Math.min(1, 2048 / Math.max(sw, sh))
    const w = Math.round(sw * scale), h = Math.round(sh * scale)
    // celular deitado com a tela travada: gira a foto pra ela ficar deitada e em pé no mundo
    const turn = rot !== 0
    const c = document.createElement('canvas')
    c.width = turn ? h : w; c.height = turn ? w : h
    const ctx = c.getContext('2d')!
    ctx.translate(c.width / 2, c.height / 2)
    if (turn) ctx.rotate(rot === 90 ? -Math.PI / 2 : Math.PI / 2)
    if (facing === 'user') ctx.scale(-1, 1) // igual à prévia
    ctx.drawImage(v, sx, sy, sw, sh, -w / 2, -h / 2, w, h)
    c.toBlob((b) => {
      if (!b) return
      onCapture(new File([b], 'foto.jpg', { type: 'image/jpeg' }))
      onClose()
    }, 'image/jpeg', 0.92)
  }

  const spin = { rotate: rot } // ícones giram junto com o celular
  const spinT = { type: 'spring' as const, stiffness: 260, damping: 24 }
  // tela inteira (fora da coluna do app), pra caber também com o celular deitado
  const root = document.body
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className={`cam ${land ? 'cam--land' : ''}`} initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 380, damping: 38 }}>
          <div className="cam__frame" ref={frame}>
            <video ref={video} playsInline muted autoPlay className={facing === 'user' ? 'is-mirror' : ''} style={vsize} />
            <canvas ref={still} className={`cam__still ${frozen ? 'is-on' : ''} ${frozen === 'mirror' ? 'is-mirror' : ''}`} style={vsize} />
            {canHalf && state !== 'error' && (
              <div className="cam__lens">
                <motion.button animate={spin} transition={spinT} className={half ? 'is-on' : ''} onClick={() => { buzz(6); setHalf(true) }}>{half ? '0.5×' : '.5'}</motion.button>
                <motion.button animate={spin} transition={spinT} className={!half ? 'is-on' : ''} onClick={() => { buzz(6); setHalf(false) }}>{!half ? '1×' : '1'}</motion.button>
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
          <div className="cam__bar">
            <motion.button animate={spin} transition={spinT} className="cam__side" onClick={onClose} aria-label="Fechar"><IconX size={24} /></motion.button>
            <motion.button className="cam__shutter" onClick={shoot} whileTap={{ scale: 0.88 }} disabled={state !== 'ready' || !!frozen} aria-label="Tirar foto" />
            <motion.button animate={spin} transition={spinT} className="cam__side" onClick={() => { buzz(8); setHalf(false); setFacing((f) => (f === 'user' ? 'environment' : 'user')) }} aria-label="Virar câmera">
              <IconRefresh size={24} />
            </motion.button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    root,
  )
}

export const hasAppCamera = () => !!navigator.mediaDevices?.getUserMedia
