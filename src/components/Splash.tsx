import { motion } from 'framer-motion'

export function Splash() {
  return (
    <motion.div className="splash" exit={{ opacity: 0, scale: 1.04 }} transition={{ duration: 0.45 }}>
      {Array.from({ length: 14 }).map((_, i) => (
        <motion.span
          key={i}
          className="bubble"
          style={{ left: `${(i * 37) % 100}%`, width: 6 + (i % 4) * 4, height: 6 + (i % 4) * 4 }}
          initial={{ y: '110vh', opacity: 0 }}
          animate={{ y: '-10vh', opacity: [0, 0.8, 0] }}
          transition={{ duration: 2.4 + (i % 5) * 0.4, delay: (i % 7) * 0.12, ease: 'easeOut' }}
        />
      ))}
      <motion.img
        src="/rat-square.jpg"
        className="splash__logo"
        initial={{ scale: 0.3, rotate: -20, opacity: 0 }}
        animate={{ scale: 1, rotate: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 220, damping: 14 }}
      />
      <h1 className="splash__title">
        {'Beer Rats'.split('').map((c, i) => (
          <motion.span
            key={i}
            initial={{ y: 30, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.25 + i * 0.045, type: 'spring', stiffness: 300, damping: 18 }}
          >
            {c === ' ' ? ' ' : c}
          </motion.span>
        ))}
      </h1>
      <motion.p className="splash__sub" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8 }}>
        a rede social dos ratos de bar
      </motion.p>
    </motion.div>
  )
}
