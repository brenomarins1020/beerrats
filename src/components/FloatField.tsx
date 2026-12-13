import { motion } from 'framer-motion'
import { useState, type InputHTMLAttributes } from 'react'

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> & {
  label: string
  value: string
  onChange: (v: string) => void
  prefix?: string
}

// Campo com o rótulo dentro do card; ao focar, o rótulo sobe devagar.
export function FloatField({ label, value, onChange, prefix, ...rest }: Props) {
  const [focus, setFocus] = useState(false)
  const up = focus || value.length > 0
  return (
    <label className={`ffield ${focus ? 'is-focus' : ''}`}>
      <motion.span
        className="ffield__label"
        initial={false}
        animate={up ? { y: -12, scale: 0.74 } : { y: 0, scale: 1 }}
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
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
        />
      </div>
    </label>
  )
}
