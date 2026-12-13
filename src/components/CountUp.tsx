import { animate, useInView } from 'framer-motion'
import { useEffect, useRef } from 'react'

export function CountUp({ value, duration = 0.9 }: { value: number; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  const inView = useInView(ref, { once: true })
  const from = useRef(0)
  useEffect(() => {
    if (!inView || !ref.current) return
    const node = ref.current
    const c = animate(from.current, value, {
      duration,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => (node.textContent = Math.round(v).toLocaleString('pt-BR')),
    })
    from.current = value
    return () => c.stop()
  }, [value, inView, duration])
  return <span ref={ref}>0</span>
}
