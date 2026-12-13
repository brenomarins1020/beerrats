import { AnimatePresence, motion } from 'framer-motion'
import { useState } from 'react'
import { api, uploadImage } from '../lib/api'
import { useStore } from '../lib/store'
import { COVERS, coverBg } from '../lib/covers'
import { Avatar } from '../components/Avatar'
import { AvatarCropper } from '../components/AvatarCropper'
import { PhotoSourceSheet } from '../components/PhotoSourceSheet'
import { FloatField } from '../components/FloatField'
import { IconCamera } from '../components/Icons'

export function Onboarding() {
  const { session, updateUser, setOnboarding, toast } = useStore()
  const [step, setStep] = useState<0 | 1>(0)
  const [sheet, setSheet] = useState(false)
  const [raw, setRaw] = useState<File | null>(null)
  const [blob, setBlob] = useState<Blob | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [cover, setCover] = useState('amber')
  const [college, setCollege] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  if (!session) return null
  const u = session.user

  const finish = async () => {
    if (college.trim().length < 2) return setError('Coloca sua faculdade')
    setError('')
    setSaving(true)
    try {
      const avatar_url = blob ? await uploadImage(blob, 'avatars') : undefined
      const user = await api.updateProfile(session.token, { avatar_url, college: college.trim(), cover })
      updateUser(user)
      setOnboarding(false)
      toast(`Bem-vindo, @${user.username} 🍺`, 'quente')
    } catch (e) {
      setError((e as Error).message)
      setSaving(false)
    }
  }

  return (
    <div className="onb">
      <div className="onb__dots">
        {[0, 1].map((i) => <span key={i} className={step >= i ? 'on' : ''} />)}
      </div>

      <AnimatePresence mode="popLayout" initial={false}>
        {step === 0 ? (
          <motion.section key="s0" className="onb__step" initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}>
            <h2>Sua foto de perfil</h2>
            <p>Toque no círculo pra escolher da biblioteca ou tirar uma foto agora.</p>
            <motion.button className="onb__avatar" onClick={() => setSheet(true)} whileTap={{ scale: 0.95 }}>
              {preview ? <img src={preview} alt="" /> : <IconCamera size={40} />}
              {preview && <span className="onb__avatar-edit"><IconCamera size={16} /></span>}
            </motion.button>
            <div className="onb__actions">
              <button className="btn btn--primary btn--block" onClick={() => setStep(1)}>{preview ? 'Continuar' : 'Pular por enquanto'}</button>
            </div>
          </motion.section>
        ) : (
          <motion.section key="s1" className="onb__step" initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}>
            <h2>Escolhe seu fundo</h2>
            <p>É o que aparece atrás da sua foto no perfil.</p>
            <div className="onb__preview">
              <motion.div className="onb__cover" animate={{ background: coverBg(cover) }} transition={{ duration: 0.4 }} />
              <div className="onb__preview-id">
                {preview ? <div className="avatar avatar--ring" style={{ width: 76, height: 76 }}><img src={preview} alt="" /></div> : <Avatar url={null} name={u.username} size={76} ring />}
                <strong>@{u.username}</strong>
              </div>
            </div>
            <div className="swatches">
              {Object.keys(COVERS).map((id) => (
                <motion.button key={id} className={`swatch ${cover === id ? 'is-on' : ''}`} style={{ background: COVERS[id] }} onClick={() => setCover(id)} whileTap={{ scale: 0.88 }} aria-label={id} />
              ))}
            </div>
            <FloatField label="Faculdade" value={college} onChange={setCollege} maxLength={60} />
            <p className="auth__error">{error}</p>
            <div className="onb__actions">
              <button className="btn btn--primary btn--block" onClick={finish} disabled={saving}>
                {saving ? <span className="dots"><i /><i /><i /></span> : 'Bora beber 🍺'}
              </button>
              <button className="btn btn--ghost" onClick={() => setStep(0)} disabled={saving}>Voltar</button>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      <PhotoSourceSheet open={sheet} onClose={() => setSheet(false)} onFile={setRaw} selfie />
      <AnimatePresence>
        {raw && (
          <AvatarCropper file={raw} onCancel={() => setRaw(null)} onDone={(b, p) => { setBlob(b); setPreview(p); setRaw(null) }} />
        )}
      </AnimatePresence>
    </div>
  )
}
