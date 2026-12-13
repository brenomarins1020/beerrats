import { motion } from 'framer-motion'

// Caneca que enche conforme o progresso (0..1). Usada no publicar e nos carregamentos.
export function BeerLoader({ progress, size = 120, done = false }: { progress: number; size?: number; done?: boolean }) {
  const h = 70 * Math.min(1, Math.max(0, progress))
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className="beer-loader">
      <defs>
        <clipPath id="mug-inside">
          <path d="M22 22h44v58a6 6 0 0 1-6 6H28a6 6 0 0 1-6-6V22Z" />
        </clipPath>
        <linearGradient id="beer" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#F6C243" />
          <stop offset="1" stopColor="#D98E1C" />
        </linearGradient>
      </defs>
      <g clipPath="url(#mug-inside)">
        <rect x="18" y="16" width="52" height="74" fill="rgba(255,255,255,0.06)" />
        <motion.rect
          x="18" width="52" fill="url(#beer)"
          initial={false}
          animate={{ y: 86 - h, height: h + 4 }}
          transition={{ type: 'spring', stiffness: 60, damping: 16 }}
        />
        {[0, 1, 2, 3, 4].map((i) => (
          <motion.circle
            key={i} cx={30 + i * 7} r={1.4 + (i % 2)} fill="rgba(255,255,255,0.65)"
            initial={{ cy: 86, opacity: 0 }}
            animate={{ cy: [86, 86 - h], opacity: h > 4 ? [0, 1, 0] : 0 }}
            transition={{ duration: 1.3 + i * 0.2, repeat: Infinity, delay: i * 0.25, ease: 'easeOut' }}
          />
        ))}
        <motion.g initial={false} animate={{ y: 86 - h - 6, opacity: h > 6 ? 1 : 0 }} transition={{ type: 'spring', stiffness: 60, damping: 16 }}>
          <ellipse cx="32" cy="4" rx="10" ry="5" fill="#FFF8EA" />
          <ellipse cx="46" cy="3" rx="11" ry="6" fill="#FFF8EA" />
          <ellipse cx="59" cy="4" rx="9" ry="5" fill="#FFF8EA" />
        </motion.g>
      </g>
      <path d="M22 22h44v58a6 6 0 0 1-6 6H28a6 6 0 0 1-6-6V22Z" fill="none" stroke="#FFF8EA" strokeWidth="4" strokeLinejoin="round" />
      <path d="M66 34h8a8 8 0 0 1 8 8v14a8 8 0 0 1-8 8h-8" fill="none" stroke="#FFF8EA" strokeWidth="4" />
      {done && (
        <motion.g initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 14 }} style={{ originX: '44px', originY: '20px' }}>
          <ellipse cx="30" cy="20" rx="10" ry="7" fill="#FFF8EA" />
          <ellipse cx="44" cy="16" rx="12" ry="9" fill="#FFF8EA" />
          <ellipse cx="58" cy="20" rx="10" ry="7" fill="#FFF8EA" />
          <ellipse cx="68" cy="26" rx="5" ry="6" fill="#FFF8EA" />
        </motion.g>
      )}
    </svg>
  )
}

export function Spinner() {
  return (
    <div className="spinner-wrap">
      <motion.div className="spinner-mug" animate={{ rotate: [0, -12, 12, 0] }} transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }}>
        🍺
      </motion.div>
    </div>
  )
}
