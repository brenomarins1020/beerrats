import { AnimatePresence, motion } from 'framer-motion'
import { useRef, useState } from 'react'
import { api, uploadImage } from '../lib/api'
import { useStore } from '../lib/store'
import { COVERS, coverBg } from '../lib/covers'
import { compressImage } from '../lib/image'
import { Avatar } from '../components/Avatar'
import { AvatarCropper } from '../components/AvatarCropper'
import { PhotoSourceSheet } from '../components/PhotoSourceSheet'
import { FloatField } from '../components/FloatField'
import { canonicalCollege } from '../lib/colleges'
import { IconCamera, IconImage } from '../components/Icons'
import { GroupPicker } from '../components/Groups'
import type { Group } from '../lib/groups'

export function Onboarding({ pv }: { pv?: { username: string; onDone: () => void } } = {}) {
  const { session, updateUser, setOnboarding, toast } = useStore()
  const [step, setStep] = useState<0 | 1 | 2>(0)
  const [sheet, setSheet] = useState(false)
  const [raw, setRaw] = useState<File | null>(null)
  const [blob, setBlob] = useState<Blob | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [cover, setCover] = useState('amber')
  const [coverFile, setCoverFile] = useState<{ blob: Blob; url: string } | null>(null)
  const coverRef = useRef<HTMLInputElement>(null)
  const [college, setCollege] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  if (!session && !pv) return null
  const u = pv ? { username: pv.username } : session!.user

  // Preview de grupos: no lugar da faculdade vem o passo do grupo (nada é salvo de verdade)
  const finishPv = (g: Group | null) => {
    pv?.onDone()
    toast(g ? `Bem-vindo, @${u.username}! Você tá no ${g.emoji} ${g.name} 🍺` : `Bem-vindo, @${u.username} 🍺`, 'quente')
  }

  const finish = async () => {
    if (!session) return
    if (college.trim().length < 2) return setError('Coloca sua faculdade')
    setError('')
    setSaving(true)
    try {
      const avatar_url = blob ? await uploadImage(blob, 'avatars') : undefined
      const coverValue = cover === 'photo' && coverFile ? await uploadImage(coverFile.blob, 'covers') : cover
      const user = await api.updateProfile(session.token, { avatar_url, college: canonicalCollege(college), cover: coverValue })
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
        {(pv ? [0, 1, 2] : [0, 1]).map((i) => <span key={i} className={step >= i ? 'on' : ''} />)}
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
        ) : step === 2 ? (
          <motion.section key="s2" className="onb__step" initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}>
            <GroupPicker onDone={finishPv} onSkip={() => finishPv(null)} skipLabel="Pular por enquanto" />
          </motion.section>
        ) : (
          <motion.section key="s1" className="onb__step" initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}>
            <h2>Escolhe seu fundo</h2>
            <p>É o que aparece atrás da sua foto no perfil. Pode ser uma cor ou uma foto da sua galeria.</p>
            <div className="onb__preview">
              <div className="onb__cover" style={{ background: cover === 'photo' && coverFile ? coverBg(coverFile.url) : coverBg(cover) }} />
              <div className="onb__preview-id">
                {preview ? <div className="avatar avatar--ring" style={{ width: 76, height: 76 }}><img src={preview} alt="" /></div> : <Avatar url={null} name={u.username} size={76} ring />}
                <strong>@{u.username}</strong>
              </div>
            </div>
            <input ref={coverRef} type="file" accept="image/*" hidden onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              const b = await compressImage(f, 1280, 0.82)
              setCoverFile({ blob: b, url: URL.createObjectURL(b) })
              setCover('photo')
            }} />
            <div className="swatches">
              <motion.button className={`swatch swatch--photo ${cover === 'photo' ? 'is-on' : ''}`} onClick={() => coverRef.current?.click()} whileTap={{ scale: 0.88 }}
                style={coverFile ? { background: coverBg(coverFile.url) } : undefined} aria-label="Foto da galeria">
                {!coverFile && <><IconImage size={18} /><small>Galeria</small></>}
              </motion.button>
              {Object.keys(COVERS).map((id) => (
                <motion.button key={id} className={`swatch ${cover === id ? 'is-on' : ''}`} style={{ background: COVERS[id] }} onClick={() => setCover(id)} whileTap={{ scale: 0.88 }} aria-label={id} />
              ))}
            </div>
            {!pv && <FloatField label="Sua faculdade" value={college} onChange={setCollege} maxLength={60} autoCapitalize="words" autoComplete="off" />}
            <p className="auth__error">{error}</p>
            <div className="onb__actions">
              <button className="btn btn--primary btn--block" onClick={pv ? () => setStep(2) : finish} disabled={saving}>
                {saving ? <span className="dots"><i /><i /><i /></span> : pv ? 'Continuar' : 'Bora beber 🍺'}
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
