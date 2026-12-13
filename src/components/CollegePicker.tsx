import { AnimatePresence, motion } from 'framer-motion'
import { useRef, useState } from 'react'
import { COLLEGES, norm, searchColleges } from '../lib/colleges'

// Busca de faculdade: conforme digita, a lista filtra e você toca na sua.
export function CollegePicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [focus, setFocus] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)
  const up = focus || value.length > 0
  const results = searchColleges(value)
  const exact = COLLEGES.some(([s]) => norm(s) === norm(value))
  const showCustom = value.trim().length >= 2 && !exact

  const choose = (v: string) => {
    onChange(v)
    setFocus(false)
    ;(document.activeElement as HTMLElement | null)?.blur()
  }

  return (
    <div ref={wrap} className="college">
      <label className={`ffield ${focus ? 'is-focus' : ''}`}>
        <motion.span className="ffield__label" initial={false} animate={up ? { y: -12, scale: 0.74 } : { y: 0, scale: 1 }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}>
          Faculdade
        </motion.span>
        <div className="ffield__row">
          <input
            value={value}
            maxLength={60}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            onChange={(e) => onChange(e.target.value)}
            onFocus={() => {
              setFocus(true)
              setTimeout(() => wrap.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 250)
            }}
            onBlur={() => setTimeout(() => setFocus(false), 150)}
          />
        </div>
      </label>
      <AnimatePresence initial={false}>
        {focus && (results.length > 0 || showCustom) && (
          <motion.ul className="college__list" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.25 }}>
            {results.map(([s, name]) => (
              <li key={s}>
                <button type="button" onPointerDown={(e) => e.preventDefault()} onClick={() => choose(s)}>
                  <strong>{s}</strong>
                  <span>{name}</span>
                </button>
              </li>
            ))}
            {showCustom && (
              <li>
                <button type="button" onPointerDown={(e) => e.preventDefault()} onClick={() => choose(value.trim())}>
                  <strong>Usar “{value.trim()}”</strong>
                  <span>Não achou? Fica com o que você digitou</span>
                </button>
              </li>
            )}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  )
}
