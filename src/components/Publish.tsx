import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { api, uploadImage } from '../lib/api'
import { compressImage } from '../lib/image'
import { useStore } from '../lib/store'
import { buzz } from '../lib/haptics'
import { BeerLoader } from './BeerLoader'
import { IconCamera, IconImage, IconPlus, IconX } from './Icons'

const SUGGESTIONS = ['Saideira 🍻', 'Só mais uma', 'Hoje tem!', 'Open bar 🎉', 'Rato de bar 🐀', 'Bem gelada 🧊']

export function PublishFab() {
  const { tab, viewing } = useStore()
  const show = tab === 'arena' && !viewing
  const [open, setOpen] = useState(false)
  const [hint, setHint] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const camRef = useRef<HTMLInputElement>(null)
  const galRef = useRef<HTMLInputElement>(null)

  // Dica "clique aqui" aparece toda vez que entra na Arena e some sozinha
  useEffect(() => {
    if (!show) { setOpen(false); setHint(false); return }
    setHint(true)
    const t = setTimeout(() => setHint(false), 4500)
    return () => clearTimeout(t)
  }, [show])

  const pick = (kind: 'cam' | 'gal') => {
    buzz(10)
    ;(kind === 'cam' ? camRef : galRef).current?.click()
    setOpen(false)
  }
  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (f) setFile(f)
  }

  return (
    <>
      <input ref={camRef} className="pick-cam" type="file" accept="image/*" capture="environment" hidden onChange={onFile} />
      <input ref={galRef} className="pick-gal" type="file" accept="image/*" hidden onChange={onFile} />

      <AnimatePresence>
        {open && (
          <motion.div className="fab-backdrop" onClick={() => setOpen(false)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {show && (
          <motion.div className="fab-zone" initial={{ opacity: 0, y: 20, scale: 0.6 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 20, scale: 0.6 }} transition={{ type: 'spring', stiffness: 420, damping: 26 }}>
            <AnimatePresence>
              {open && (
                <motion.div className="fab-menu" initial="hidden" animate="show" exit="hidden"
                  variants={{ show: { transition: { staggerChildren: 0.06, staggerDirection: -1 } }, hidden: { transition: { staggerChildren: 0.04 } } }}>
                  {[
                    { k: 'cam' as const, label: 'Tirar foto', Icon: IconCamera },
                    { k: 'gal' as const, label: 'Biblioteca de fotos', Icon: IconImage },
                  ].map(({ k, label, Icon }) => (
                    <motion.button key={k} className="fab-option" onClick={() => pick(k)}
                      variants={{ hidden: { opacity: 0, y: 20, scale: 0.7 }, show: { opacity: 1, y: 0, scale: 1 } }}
                      transition={{ type: 'spring', stiffness: 500, damping: 28 }} whileTap={{ scale: 0.94 }}>
                      <span className="fab-option__icon"><Icon size={20} /></span>
                      {label}
                    </motion.button>
                  ))}
                </motion.div>
              )}
              {hint && !open && (
                <motion.button className="fab-hint" onClick={() => { setHint(false); setOpen(true) }}
                  initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: [0, -4, 0] }} exit={{ opacity: 0, y: 8 }}
                  transition={{ y: { repeat: Infinity, duration: 1.4, ease: 'easeInOut' }, opacity: { duration: 0.25 } }}>
                  Clique aqui e tire foto da sua cerveja 🍺
                </motion.button>
              )}
            </AnimatePresence>
            <motion.button className="fab" onClick={() => { buzz(10); setHint(false); setOpen((o) => !o) }} whileTap={{ scale: 0.88 }}
              animate={{ rotate: open ? 135 : 0 }} transition={{ type: 'spring', stiffness: 400, damping: 20 }} aria-label="Publicar foto">
              <IconPlus size={30} />
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>{file && <Compose file={file} onClose={() => setFile(null)} />}</AnimatePresence>
    </>
  )
}

function Compose({ file, onClose }: { file: File; onClose: () => void }) {
  const { session, bump, toast, setTab, openProfile } = useStore()
  const [caption, setCaption] = useState('')
  const [stage, setStage] = useState<'edit' | 'sending' | 'done'>('edit')
  const [progress, setProgress] = useState(0)
  const preview = useRef(URL.createObjectURL(file)).current

  useEffect(() => () => URL.revokeObjectURL(preview), [preview])

  // Enche a caneca devagar enquanto sobe; completa quando o servidor responde
  useEffect(() => {
    if (stage !== 'sending') return
    const id = setInterval(() => setProgress((p) => Math.min(0.88, p + (0.9 - p) * 0.12)), 120)
    return () => clearInterval(id)
  }, [stage])

  const publish = async () => {
    if (!session || stage !== 'edit') return
    buzz(15)
    setStage('sending')
    setProgress(0.08)
    try {
      const blob = await compressImage(file)
      const url = await uploadImage(blob, 'posts')
      await api.createPost(session.token, url, caption.trim())
      setProgress(1)
      setStage('done')
      buzz([20, 40, 20])
      setTimeout(() => {
        bump()
        openProfile(null)
        setTab('feed')
        toast('+1 ponto! Foto no ar 🍺', 'quente')
        onClose()
      }, 1300)
    } catch (e) {
      setStage('edit')
      setProgress(0)
      toast((e as Error).message || 'Não rolou publicar, tenta de novo', 'gelada')
    }
  }

  return (
    <motion.div className="compose" initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 320, damping: 34 }}>
      <header className="compose__head">
        <button className="icon-btn" onClick={onClose} disabled={stage !== 'edit'} aria-label="Cancelar"><IconX /></button>
        <h2>Nova foto</h2>
        <span style={{ width: 40 }} />
      </header>

      <div className="compose__body">
        <motion.div className="compose__preview" initial={{ scale: 0.92, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.12, type: 'spring', stiffness: 200, damping: 22 }}>
          <img src={preview} alt="" />
        </motion.div>

        <div className="compose__field">
          <textarea placeholder="Uma descrição rápida…" maxLength={280} value={caption} onChange={(e) => setCaption(e.target.value)} rows={2} />
          <span className="compose__count">{caption.length}/280</span>
        </div>
        <div className="chips">
          {SUGGESTIONS.map((s, i) => (
            <motion.button key={s} className="chip" onClick={() => setCaption(s)} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 + i * 0.04 }} whileTap={{ scale: 0.92 }}>
              {s}
            </motion.button>
          ))}
        </div>
      </div>

      <div className="compose__foot">
        <motion.button className="btn btn--primary btn--block" onClick={publish} whileTap={{ scale: 0.97 }}>
          Publicar 🍺
        </motion.button>
      </div>

      <AnimatePresence>
        {stage !== 'edit' && (
          <motion.div className="publishing" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div animate={stage === 'done' ? { scale: [1, 1.15, 1], rotate: [0, -8, 0] } : { y: [0, -4, 0] }} transition={stage === 'done' ? { duration: 0.5 } : { duration: 1.2, repeat: Infinity }}>
              <BeerLoader progress={progress} size={150} done={stage === 'done'} />
            </motion.div>
            <AnimatePresence mode="wait">
              <motion.p key={stage} className="publishing__text" initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -10, opacity: 0 }}>
                {stage === 'done' ? 'Postado! +1 ponto 🍻' : 'Enchendo o copo…'}
              </motion.p>
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}
