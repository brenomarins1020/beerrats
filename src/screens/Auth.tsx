import { AnimatePresence, motion } from 'framer-motion'
import { useState } from 'react'
import { api } from '../lib/api'
import { useStore } from '../lib/store'
import { FloatField } from '../components/FloatField'

const LINES = ['Poste o que você está bebendo.', 'Veja quem bebe mais.', 'É só isso.']

// Só minúsculas, números, _ e . — maiúscula vira minúscula na hora
const cleanUser = (v: string) => v.toLowerCase().replace(/[^a-z0-9_.]/g, '').slice(0, 20)

// Emojis parados no fundo, só balançando bem devagar
const FLOATERS = [
  { e: '🍺', x: '8%', y: '9%', s: 30 }, { e: '🏆', x: '80%', y: '7%', s: 26 },
  { e: '📸', x: '86%', y: '38%', s: 24 }, { e: '🍻', x: '4%', y: '44%', s: 26 },
  { e: '🏆', x: '12%', y: '80%', s: 22 }, { e: '🍺', x: '82%', y: '84%', s: 28 },
  { e: '📸', x: '46%', y: '4%', s: 20 },
]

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
      {FLOATERS.map((f, i) => (
        <span key={i} className="auth__float" style={{ left: f.x, top: f.y, fontSize: f.s, animationDelay: `-${i * 1.7}s`, animationDuration: `${9 + (i % 3) * 2}s` }}>{f.e}</span>
      ))}

      <div className="auth__inner">
        <motion.div className="auth__brand" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}>
          <h1>Beer Rats</h1>
          <p className="auth__tag">a rede social de quem bebe</p>
          <ul className="auth__lines">
            {LINES.map((l, i) => (
              <motion.li key={l} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 + i * 0.12, duration: 0.45 }}>
                <span>{['📸', '🏆', '🍺'][i]}</span> {l}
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
