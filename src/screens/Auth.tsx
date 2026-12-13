import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { api, uploadImage } from '../lib/api'
import { squareCrop } from '../lib/image'
import { useStore } from '../lib/store'
import { IconCamera } from '../components/Icons'

export function Auth() {
  const { setSession, toast } = useStore()
  const [mode, setMode] = useState<'login' | 'signup'>('signup')
  const [username, setUsername] = useState('')
  const [college, setCollege] = useState('')
  const [password, setPassword] = useState('')
  const [avatar, setAvatar] = useState<File | null>(null)
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [colleges, setColleges] = useState<string[]>([])
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    api.colleges().then((c) => setColleges(c.map((x) => x.college))).catch(() => {})
  }, [])

  const onAvatar = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (!f) return
    setAvatar(f)
    setAvatarPreview(URL.createObjectURL(f))
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      if (mode === 'signup') {
        let url: string | null = null
        if (avatar) url = await uploadImage(await squareCrop(avatar), 'avatars')
        const s = await api.signUp(username.trim(), college.trim(), password, url)
        setSession(s)
        toast(`Bem-vindo ao bar, @${s.user.username} 🐀`, 'gelada')
      } else {
        const s = await api.signIn(username.trim(), password)
        setSession(s)
        toast(`De volta, @${s.user.username} 🍺`, 'gelada')
      }
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth">
      <motion.div className="auth__hero" initial={{ scale: 1.15 }} animate={{ scale: 1 }} transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }}>
        <img src="/rat-hero.jpg" alt="" />
      </motion.div>

      <motion.div className="auth__card" initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 160, damping: 22, delay: 0.1 }}>
        <div className="auth__brand">
          <h1>Beer Rats</h1>
          <p>Poste seu chopp. Vote gelada ou quente. Vire o rato rei do bar.</p>
        </div>

        <div className="seg">
          {(['signup', 'login'] as const).map((m) => (
            <button key={m} className={`seg__btn ${mode === m ? 'is-active' : ''}`} onClick={() => { setMode(m); setError('') }} type="button">
              {mode === m && <motion.span layoutId="auth-seg" className="seg__pill" transition={{ type: 'spring', stiffness: 500, damping: 36 }} />}
              <span>{m === 'signup' ? 'Criar conta' : 'Entrar'}</span>
            </button>
          ))}
        </div>

        <form onSubmit={submit} className="auth__form">
          <AnimatePresence initial={false}>
            {mode === 'signup' && (
              <motion.div key="avatar" className="auth__avatar-row" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
                <motion.button type="button" className="auth__avatar" onClick={() => fileRef.current?.click()} whileTap={{ scale: 0.92 }}>
                  {avatarPreview ? <img src={avatarPreview} alt="" /> : <IconCamera size={26} />}
                </motion.button>
                <div>
                  <strong>Foto de perfil</strong>
                  <span>{avatarPreview ? 'Toque pra trocar' : 'Toque pra escolher'}</span>
                </div>
                <input ref={fileRef} type="file" accept="image/*" hidden onChange={onAvatar} />
              </motion.div>
            )}
          </AnimatePresence>

          <label className="field">
            <span>Usuário</span>
            <div className="field__input field__input--at">
              <i>@</i>
              <input value={username} onChange={(e) => setUsername(e.target.value.replace(/\s/g, ''))} placeholder="ratodebar" autoCapitalize="none" autoCorrect="off" maxLength={20} required />
            </div>
          </label>

          <AnimatePresence initial={false}>
            {mode === 'signup' && (
              <motion.label key="college" className="field" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
                <span>Faculdade</span>
                <div className="field__input">
                  <input value={college} onChange={(e) => setCollege(e.target.value)} placeholder="Ex: USP, PUC, Mackenzie…" list="br-colleges" maxLength={60} required />
                  <datalist id="br-colleges">{colleges.map((c) => <option key={c} value={c} />)}</datalist>
                </div>
              </motion.label>
            )}
          </AnimatePresence>

          <label className="field">
            <span>Senha</span>
            <div className="field__input">
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••" minLength={4} required autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
            </div>
          </label>

          <AnimatePresence>
            {error && (
              <motion.p className="auth__error" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: [0, -8, 8, -4, 0] }} exit={{ opacity: 0 }} transition={{ duration: 0.4 }}>
                {error}
              </motion.p>
            )}
          </AnimatePresence>

          <motion.button className="btn btn--primary btn--block" disabled={loading} whileTap={{ scale: 0.97 }}>
            {loading ? <motion.span animate={{ rotate: [0, -15, 15, 0] }} transition={{ repeat: Infinity, duration: 0.8 }}>🍺</motion.span> : mode === 'signup' ? 'Bora beber 🍺' : 'Entrar no bar'}
          </motion.button>
        </form>
      </motion.div>
    </div>
  )
}
