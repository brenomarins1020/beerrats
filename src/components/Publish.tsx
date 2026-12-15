import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { api, uploadImage } from '../lib/api'
import { compressImage, fixSelfie } from '../lib/image'
import { Camera, hasAppCamera } from './Camera'
import { useStore } from '../lib/store'
import { buzz } from '../lib/haptics'
import { BeerLoader } from './BeerLoader'
import { IconCamera, IconX } from './Icons'
import { showStreak } from './Streak'
import { PREVIEW_FOGO, PREVIEW_GRUPOS } from '../lib/preview'
import { PostWhere } from './Groups'
import { useMyGroup } from '../lib/groups'

const SUGGESTIONS = ['Saideira 🍻', 'Só mais uma', 'Hoje tem!', 'Open bar 🎉', 'Rato de bar 🐀', 'Bem gelada 🧊']

// Menu de postar: abre ao tocar no botão Arena (estando na Arena).
export function PublishFab() {
  const { tab, viewing, postMenu: open, setPostMenu: setOpen, postFile: file, setPostFile: setFile } = useStore()
  const onArena = tab === 'arena' && !viewing
  const camRef = useRef<HTMLInputElement>(null)
  const [cam, setCam] = useState(false)

  useEffect(() => { if (!onArena) setOpen(false) }, [onArena]) // eslint-disable-line react-hooks/exhaustive-deps
  // Só dá pra postar foto tirada na hora: com a câmera do app, abre direto
  useEffect(() => { if (open && hasAppCamera()) { setOpen(false); setCam(true) } }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  const pick = () => {
    buzz(10)
    if (hasAppCamera()) setCam(true)
    else camRef.current?.click()
    setOpen(false)
  }
  const onFile = (e: React.ChangeEvent<HTMLInputElement>, cam = false) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    if (cam) fixSelfie(f).then(setFile)
    else setFile(f)
  }

  return (
    <>
      <input ref={camRef} className="pick-cam" type="file" accept="image/*" capture="environment" hidden onChange={(e) => onFile(e, true)} />

      <Camera open={cam} facing="environment" onClose={() => setCam(false)} onCapture={setFile} onNative={() => camRef.current?.click()} />

      <AnimatePresence>
        {open && <div className="fab-backdrop" onClick={() => setOpen(false)} />}
      </AnimatePresence>

      <div className="fab-zone">
        <AnimatePresence>
          {open && (
            <motion.div key="menu" className="fab-menu" initial="hidden" animate="show" exit={{ opacity: 0, transition: { duration: 0 } }}
              variants={{ show: {}, hidden: {} }}>
              {[
                { k: 'cam' as const, label: 'Tirar foto', Icon: IconCamera },
              ].map(({ k, label, Icon }) => (
                <motion.button key={k} className="fab-option" onClick={pick}
                  variants={{ hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0 } }}
                  transition={{ duration: 0.16, ease: 'easeOut' }} whileTap={{ scale: 0.94 }}>
                  <span className="fab-option__icon"><Icon size={20} /></span>
                  {label}
                </motion.button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <AnimatePresence>{file && <Compose file={file} onClose={() => setFile(null)} />}</AnimatePresence>
    </>
  )
}

function Compose({ file, onClose }: { file: File; onClose: () => void }) {
  const { session, bump, toast, openProfile, updateUser } = useStore()
  const [caption, setCaption] = useState('')
  const [stage, setStage] = useState<'edit' | 'sending' | 'done'>('edit')
  const [progress, setProgress] = useState(0)
  const group = useMyGroup()
  const [where, setWhere] = useState<'geral' | 'grupo'>('geral')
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
    // Preview de grupos: só simula (a foto NÃO é publicada de verdade)
    if (PREVIEW_GRUPOS) {
      await new Promise((r) => setTimeout(r, 1300))
      setProgress(1); setStage('done'); buzz([20, 40, 20])
      setTimeout(() => {
        onClose()
        toast(where === 'grupo' && group ? `Preview: foto iria só pro ${group.emoji} ${group.name}` : 'Preview: foto iria pro Geral', 'quente')
      }, 1300)
      return
    }
    try {
      const blob = await compressImage(file)
      const url = await uploadImage(blob, 'posts')
      const before = session.user.streak ?? 0
      await api.createPost(session.token, url, caption.trim())
      // Foguinho: pega a sequência nova e, se subiu, mostra a animação contando (por enquanto só na preview)
      const me = PREVIEW_FOGO ? await api.me(session.token).catch(() => null) : null
      if (me) updateUser(me)
      setProgress(1)
      setStage('done')
      buzz([20, 40, 20])
      setTimeout(() => {
        bump()
        openProfile(null)
        toast('+1 ponto! Foto no ar 🍺', 'quente')
        onClose()
        if (me && (me.streak ?? 0) > before) setTimeout(() => showStreak(before, me.streak ?? 0), 450)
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
        {PREVIEW_GRUPOS && <PostWhere value={where === 'grupo' && !group ? 'geral' : where} onChange={setWhere} />}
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
                {stage === 'done' ? (PREVIEW_GRUPOS && where === 'grupo' && group ? `Postado no ${group.name}! 🍻` : 'Postado! +1 ponto 🍻') : 'Enchendo o copo…'}
              </motion.p>
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}
