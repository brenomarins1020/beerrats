import { motion } from 'framer-motion'

export function Empty({ title, text }: { title: string; text: string }) {
  return (
    <motion.div className="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }}>
      <img src="/rat-square.jpg" alt="" />
      <h3>{title}</h3>
      <p>{text}</p>
    </motion.div>
  )
}
