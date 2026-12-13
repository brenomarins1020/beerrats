import { motion } from 'framer-motion'
import { useState, type InputHTMLAttributes } from 'react'

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> & {
  label: string
  value: string
  onChange: (v: string) => void
  prefix?: string
}

// Campo com o rótulo dentro do card; ao focar, o rótulo sobe devagar.
export function FloatField({ label, value, onChange, prefix, type, ...rest }: Props) {
  const [focus, setFocus] = useState(false)
  const [show, setShow] = useState(false)
  const isPass = type === 'password'
  const up = focus || value.length > 0
  return (
    <label className={`ffield ${focus ? 'is-focus' : ''}`}>
      <motion.span
        className="ffield__label"
        initial={false}
        animate={up ? { y: -15, scale: 0.72 } : { y: 0, scale: 1 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      >
        {label}
      </motion.span>
      <div className="ffield__row">
        {prefix && (
          <motion.i initial={false} animate={{ opacity: up ? 1 : 0 }} transition={{ duration: 0.3 }}>
            {prefix}
          </motion.i>
        )}
        <input
          {...rest}
          type={isPass && show ? 'text' : type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
        />
        {isPass && (
          <button type="button" className="ffield__eye" aria-label={show ? 'Esconder senha' : 'Mostrar senha'}
            onPointerDown={(e) => e.preventDefault()} onClick={() => setShow((v) => !v)}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />
              {!show && <path d="M4 4l16 16" />}
            </svg>
          </button>
        )}
      </div>
    </label>
  )
}
