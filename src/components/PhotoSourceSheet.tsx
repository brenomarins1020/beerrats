import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { Camera, hasAppCamera } from './Camera'
import { IconCamera, IconImage } from './Icons'
import { fixSelfie } from '../lib/image'

// Folha com só duas opções: Biblioteca de fotos e Tirar foto.
export function PhotoSourceSheet({ open, onClose, onFile, selfie, cameraOnly }: { open: boolean; onClose: () => void; onFile: (f: File) => void; selfie?: boolean; cameraOnly?: boolean }) {
  const libRef = useRef<HTMLInputElement>(null)
  const camRef = useRef<HTMLInputElement>(null)
  const [cam, setCam] = useState(false)
  // cameraOnly (postar): sem biblioteca; com a câmera do app, abre direto
  useEffect(() => { if (open && cameraOnly && hasAppCamera()) { onClose(); setCam(true) } }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const handle = (e: React.ChangeEvent<HTMLInputElement>, cam = false) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    onClose()
    if (!f) return
    if (cam) fixSelfie(f).then(onFile)
    else onFile(f)
  }
  return (
    <>
      <input ref={libRef} type="file" accept="image/*" hidden onChange={handle} />
      <input ref={camRef} type="file" accept="image/*" capture={selfie ? 'user' : 'environment'} hidden onChange={(e) => handle(e, true)} />
      <Camera open={cam} facing={selfie ? 'user' : 'environment'} onClose={() => setCam(false)} onCapture={onFile} onNative={() => camRef.current?.click()} />
      <AnimatePresence>
        {open && (
          <motion.div className="sheet-backdrop" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div className="sheet" onClick={(e) => e.stopPropagation()} initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 420, damping: 38 }}>
              <span className="sheet__grip" />
              {!cameraOnly && <button className="sheet__opt" onClick={() => libRef.current?.click()}>
                <span className="sheet__icon"><IconImage size={22} /></span>
                Biblioteca de fotos
              </button>}
              <button className="sheet__opt" onClick={() => { if (hasAppCamera()) { onClose(); setCam(true) } else camRef.current?.click() }}>
                <span className="sheet__icon"><IconCamera size={22} /></span>
                Tirar foto
              </button>
              <button className="sheet__cancel" onClick={onClose}>Cancelar</button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
