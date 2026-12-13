import { AnimatePresence, motion } from 'framer-motion'
import { useStore } from '../lib/store'

// Janelinha de confirmação do próprio app
export function ConfirmDialog() {
  const { asking } = useStore()
  return (
    <AnimatePresence>
      {asking && (
        <motion.div className="ask" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} onClick={() => asking.resolve(false)}>
          <motion.div className="ask__box" onClick={(e) => e.stopPropagation()}
            initial={{ scale: 0.9, y: 10 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95 }} transition={{ type: 'spring', stiffness: 520, damping: 34 }}>
            <h3>{asking.title}</h3>
            {asking.text && <p>{asking.text}</p>}
            <div className="ask__actions">
              <button className="btn btn--ghost" onClick={() => asking.resolve(false)}>{asking.cancel ?? 'Cancelar'}</button>
              <button className={`btn ${asking.danger ? 'btn--danger' : 'btn--primary'}`} onClick={() => asking.resolve(true)}>{asking.ok}</button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
