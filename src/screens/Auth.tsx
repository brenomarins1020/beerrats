import { AnimatePresence, motion } from 'framer-motion'
import { useState } from 'react'
import { api } from '../lib/api'
import { useStore } from '../lib/store'
import { FloatField } from '../components/FloatField'

const LINES = ['Faça login.', 'Poste que você tá bebendo.', 'Veja quem bebe mais.']

// Só minúsculas, números, _ e . — maiúscula vira minúscula na hora
const cleanUser = (v: string) => v.toLowerCase().replace(/[^a-z0-9_.]/g, '').slice(0, 20)

export function Auth() {
  const { setSession, setOnboarding } = useStore()
  const [mode, setMode] = useState<'login' | 'signup'>('signup')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const switchMode = (m: 'login' | 'signup') => {
    setMode(m)
    setError('')
    setConfirm('')
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (loading) return
    setError('')
    if (username.length < 3) return setError('Usuário precisa ter pelo menos 3 caracteres')
    if (mode === 'signup' && password !== confirm) return setError('As senhas não batem')
    setLoading(true)
    try {
      if (mode === 'signup') {
        const s = await api.signUp(username, password)
        setOnboarding(true)
        setSession(s)
      } else {
        setSession(await api.signIn(username, password))
      }
    } catch (err) {
      setError((err as Error).message)
      setLoading(false)
    }
  }

  return (
    <div className="auth">
      <div className="auth__glow" />
      {Array.from({ length: 8 }).map((_, i) => (
        <span key={i} className="auth__bubble" style={{ left: `${(i * 29 + 7) % 100}%`, width: 4 + (i % 4) * 3, height: 4 + (i % 4) * 3, animationDelay: `-${(i * 4.3) % 26}s`, animationDuration: `${22 + (i % 4) * 4}s` }} />
      ))}

      <div className="auth__inner">
        <motion.div className="auth__brand" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}>
          <h1>Beer Rats</h1>
          <p className="auth__tag">a rede social de quem bebe</p>
          <ul className="auth__lines">
            {LINES.map((l, i) => (
              <motion.li key={l} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 + i * 0.12, duration: 0.45 }}>
                <span>{['🍺', '📸', '🏆'][i]}</span> {l}
              </motion.li>
            ))}
          </ul>
        </motion.div>

        <motion.div className="auth__panel" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}>
          <div className="seg">
            {(['signup', 'login'] as const).map((m) => (
              <button key={m} type="button" className={`seg__btn ${mode === m ? 'is-active' : ''}`} onClick={() => switchMode(m)}>
                {mode === m && <motion.span layoutId="auth-seg" className="seg__pill" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
                <span>{m === 'login' ? 'Entrar' : 'Criar conta'}</span>
              </button>
            ))}
          </div>

          <form onSubmit={submit} className="auth__form">
            <FloatField label="Usuário" prefix="@" value={username} onChange={(v) => setUsername(cleanUser(v))} autoCapitalize="none" autoCorrect="off" autoComplete="username" spellCheck={false} />
            <FloatField label="Senha" type="password" value={password} onChange={setPassword} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
            <AnimatePresence initial={false}>
              {mode === 'signup' && (
                <motion.div key="confirm" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.3 }} style={{ overflow: 'hidden' }}>
                  <FloatField label="Confirmar senha" type="password" value={confirm} onChange={setConfirm} autoComplete="new-password" />
                </motion.div>
              )}
            </AnimatePresence>

            <p className="auth__error" aria-live="polite">{error}</p>

            <motion.button className="btn btn--primary btn--block" disabled={loading} whileTap={{ scale: 0.97 }}>
              {loading ? <span className="dots"><i /><i /><i /></span> : 'Bora beber 🍺'}
            </motion.button>
          </form>
        </motion.div>
      </div>
    </div>
  )
}
