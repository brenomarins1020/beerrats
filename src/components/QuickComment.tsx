import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { IconSend } from './Icons'

export type QuickCommentHandle = { open: () => void }

// Barrinha de comentar que fica em cima do teclado sem a tela andar.
// Truque do iOS: o campo recebe o foco lá no topo (onde o teclado não cobre, então o Safari
// não rola a página) e só depois, com o teclado aberto, desce pra ficar colado nele.
export const QuickComment = forwardRef<QuickCommentHandle, { onSend: (text: string, from: DOMRect) => void; onClose: () => void }>(
  function QuickComment({ onSend, onClose }, ref) {
    const input = useRef<HTMLInputElement>(null)
    const bar = useRef<HTMLFormElement>(null)
    const [active, setActive] = useState(false)
    const [ready, setReady] = useState(false)
    const [kb, setKb] = useState(0)
    const [text, setText] = useState('')

    useImperativeHandle(ref, () => ({
      open: () => {
        setActive(true)
        // tem que focar dentro do toque, senão o iPhone não abre o teclado
        input.current?.focus({ preventScroll: true })
      },
    }))

    useEffect(() => {
      if (!active) { setReady(false); setKb(0); return }
      const vv = window.visualViewport
      const measure = () => {
        if (!vv) return
        const k = Math.max(0, window.innerHeight - vv.height - vv.offsetTop)
        setKb(k)
        if (k > 80) setReady(true)
        if (vv.offsetTop > 0 || window.scrollY) window.scrollTo(0, 0)
      }
      measure()
      // sem teclado virtual (computador): mostra depois de um instante
      const t = setTimeout(() => setReady(true), 450)
      vv?.addEventListener('resize', measure)
      vv?.addEventListener('scroll', measure)
      return () => { clearTimeout(t); vv?.removeEventListener('resize', measure); vv?.removeEventListener('scroll', measure) }
    }, [active])

    const close = () => { setActive(false); setText(''); input.current?.blur(); onClose() }
    const send = () => {
      const t = text.trim()
      if (!t) return
      const rect = bar.current!.getBoundingClientRect()
      setText('')
      setActive(false)
      input.current?.blur()
      onSend(t, rect)
    }

    const show = active && ready
    return (
      <>
        {active && <div className="qc-backdrop" onPointerDown={(e) => { e.preventDefault(); close() }} />}
        <form ref={bar} className={`qc ${show ? 'qc--show' : ''}`} style={show ? { bottom: kb } : undefined}
          onSubmit={(e) => { e.preventDefault(); send() }}>
          <input ref={input} placeholder="Comenta aí…" maxLength={200} value={text} enterKeyHint="send"
            onChange={(e) => setText(e.target.value)} onBlur={() => { if (active && !text.trim()) close() }} tabIndex={active ? 0 : -1} />
          <button type="submit" className="pcomments__send" disabled={!text.trim()} aria-label="Enviar"
            onPointerDown={(e) => e.preventDefault()}>
            <IconSend size={18} />
          </button>
        </form>
      </>
    )
  },
)
