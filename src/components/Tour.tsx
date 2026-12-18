import { motion } from 'framer-motion'
import { useState } from 'react'
import { useStore, type Tab } from '../lib/store'
import { buzz } from '../lib/haptics'

const STEPS: { tab: Tab; col: number; title: string; text: string }[] = [
  { tab: 'arena', col: 1, title: 'Esse é o Feed 🍺', text: 'Aqui você vê a foto da cerveja da galera e vota: tá no ponto ou tá xoxa?' },
  { tab: 'arena', col: 2, title: 'Postar 📸', text: 'Toca aqui pra tirar a foto da sua cerveja.' },
  { tab: 'groups', col: 3, title: 'Grupos 👥', text: 'As fotos só da galera dos seus grupos. Cria o seu ou entra num.' },
  { tab: 'ranking', col: 0, title: 'Ranking 🏆', text: 'Mostra quem tem mais fotos tiradas e mais cervejas no ponto.' },
  { tab: 'profile', col: 4, title: 'Seu perfil 🐀', text: 'Sua foto, suas cervejas e seus pontos ficam aqui.' },
]

const key = (u: string) => `br_tour_${u}`

// 3 balõezinhos que aparecem na primeira vez que a pessoa entra.
export function Tour() {
  const { session } = useStore()
  const user = session?.user.username ?? ''
  const [step, setStep] = useState(() => (user && !localStorage.getItem(key(user)) ? 0 : -1))
  if (step < 0 || !user) return null
  const s = STEPS[step]
  const last = step === STEPS.length - 1

  const next = () => {
    buzz(6)
    if (last) { localStorage.setItem(key(user), '1'); setStep(-1) }
    else setStep(step + 1)
  }

  const cols = 5
  const center = `${(s.col * 2 + 1) * (100 / (cols * 2))}%`
  const pos = s.col === 0 ? { left: 12 } : s.col === cols - 1 ? { right: 12 } : { left: '50%', x: '-50%' }

  return (
    <div className="tour" onClick={next}>
      <motion.span className="tour__arrow" initial={false} animate={{ left: center }} transition={{ type: 'spring', stiffness: 400, damping: 36 }} />
      <motion.div key={step} className="tour__bubble" style={pos} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}>
        <h3>{s.title}</h3>
        <p>{s.text}</p>
        <div className="tour__foot">
          <span className="tour__dots">{STEPS.map((_, i) => <i key={i} className={i === step ? 'on' : ''} />)}</span>
          <button className="tour__next" onClick={(e) => { e.stopPropagation(); next() }}>{last ? 'Bora! 🍻' : 'Próximo'}</button>
        </div>
      </motion.div>
    </div>
  )
}
