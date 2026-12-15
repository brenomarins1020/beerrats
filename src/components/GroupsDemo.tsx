import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Avatar } from './Avatar'
import { IconCamera, IconThumbDown, IconThumbUp, IconTrophy, IconUser } from './Icons'

// "Gravação de tela" do celular inteiro mostrando como entrar num grupo (pop-up dos grupos).
// Tela desenhada em 260×563 e escalada pro tamanho do pop-up.
type Scene = 'arena' | 'home' | 'list' | 'joined' | 'members' | 'done'
type Step = { at: number; f: [number, number]; tap?: boolean; scene?: Scene; pop?: boolean; dot?: boolean }
const STEPS: Step[] = [
  { at: 0, f: [50, 62], scene: 'arena', pop: false, dot: false },
  { at: 700, f: [70, 12.5] },
  { at: 1100, f: [70, 12.5], tap: true, scene: 'home' },
  { at: 1900, f: [50, 49] },
  { at: 2300, f: [50, 49], tap: true, scene: 'list' },
  { at: 3100, f: [79, 37] },
  { at: 3500, f: [79, 37], tap: true, scene: 'arena', pop: true, dot: true },
  { at: 5400, f: [50, 62], scene: 'joined', pop: false },
  { at: 6500, f: [50, 73] },
  { at: 6900, f: [50, 73], tap: true, scene: 'members' },
  { at: 8800, f: [50, 90] },
  { at: 9200, f: [50, 90], tap: true, scene: 'done', dot: false },
]
const LOOP = 11400
const MEMBERS = [['ratao', '👑 criou o grupo', 48], ['xoxinha', '', 44], ['leaozinho', '', 33], ['bebum', '', 29], ['pinguço', '', 19], ['você', 'você', 4]] as const
const ease = [0.25, 1, 0.5, 1] as const

export function GroupsDemo() {
  const outer = useRef<HTMLDivElement>(null)
  const [k, setK] = useState(1)
  useLayoutEffect(() => {
    const el = outer.current
    if (!el) return
    const ro = new ResizeObserver(() => setK(el.clientWidth / 260))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const [scene, setScene] = useState<Scene>('arena')
  const [pop, setPop] = useState(false)
  const [dot, setDot] = useState(false)
  const [f, setF] = useState<[number, number]>([50, 62])
  const [tap, setTap] = useState(0)
  useEffect(() => {
    let alive = true
    const timers: number[] = []
    const run = () => {
      STEPS.forEach((s) => timers.push(window.setTimeout(() => {
        if (!alive) return
        setF(s.f)
        if (s.tap) setTap((n) => n + 1)
        if (s.scene) setScene(s.scene)
        if (s.pop !== undefined) setPop(s.pop)
        if (s.dot !== undefined) setDot(s.dot)
      }, s.at)))
      timers.push(window.setTimeout(() => alive && run(), LOOP))
    }
    run()
    return () => { alive = false; timers.forEach(clearTimeout) }
  }, [])

  const inGroup = scene === 'done'
  const sheet = scene === 'home' || scene === 'list'
  const fade = { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0.3, ease } }

  return (
    <div className="gph" ref={outer}>
      <div className="gph__screen" style={{ transform: `scale(${k})` }}>
        {/* Arena */}
        <AnimatePresence initial={false}>
          <motion.img key={inGroup ? 'g' : 'a'} className="gph__photo" src={inGroup ? '/rat-square.jpg' : '/rat-hero.jpg'} alt="" {...fade} />
        </AnimatePresence>
        <div className="gph__shade" />
        <div className="gph__status"><b>9:41</b><span>●●● 5G ▮</span></div>
        <p className="gph__q">E aí, essa daí tá <b className="txt-gelada">xoxa</b> ou <b className="txt-quente">no ponto</b>?</p>
        <div className="gph__scope">
          <span className={!inGroup ? 'is-on' : ''}>🌍 Geral</span>
          <span className={inGroup ? 'is-on' : ''}>{inGroup ? '🐀 Rep Kzona' : '👥 Grupo'}</span>
        </div>
        <div className="gph__author">
          <Avatar url={null} name={inGroup ? 'xoxinha' : 'ratao'} size={22} ring />
          <div><b>@{inGroup ? 'xoxinha' : 'ratao'}</b>{inGroup && <motion.span className="group-tag" initial={{ scale: 0 }} animate={{ scale: 1 }}>só pro 🐀 Rep Kzona</motion.span>}</div>
        </div>
        <div className="gph__votes">
          <span className="gph__vote gph__vote--x"><IconThumbDown size={20} />Xoxa</span>
          <span className="gph__vote gph__vote--p"><IconThumbUp size={20} />No ponto</span>
        </div>
        <div className="gph__nav">
          <span><IconTrophy size={14} />Ranking</span>
          <span className="is-on"><IconCamera size={14} />Postar</span>
          <span className="gph__navme"><IconUser size={14} />Perfil
            <AnimatePresence>{dot && <motion.i className="gph__dot" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 400, damping: 22 }}>!</motion.i>}</AnimatePresence>
          </span>
        </div>

        {/* Folha de grupos */}
        <AnimatePresence>
          {sheet && <motion.div key="bg" className="gph__dim" {...fade} />}
          {sheet && (
            <motion.div key="sheet" className="gph__sheet" initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ duration: 0.42, ease }}>
              <AnimatePresence mode="wait" initial={false}>
                {scene === 'home' ? (
                  <motion.div key="home" className="gph__pane" initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -14 }} transition={{ duration: 0.26, ease }}>
                    <p className="gph__h">👥 Seu grupo</p>
                    <p className="gph__sub">Poste pra todo mundo ou só pro seu grupo.</p>
                    <div className="gph__opt"><i>🔑</i><span><b>Entrar em um grupo</b><small>O criador aceita</small></span></div>
                    <div className="gph__opt"><i>➕</i><span><b>Criar um grupo</b><small>Você aceita quem pedir</small></span><em>+5</em></div>
                  </motion.div>
                ) : (
                  <motion.div key="list" className="gph__pane" initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -14 }} transition={{ duration: 0.26, ease }}>
                    <p className="gph__h">Entrar em um grupo</p>
                    <div className="gph__search">Procurar grupo pelo nome</div>
                    {[['🐀', 'Rep Kzona', 12], ['🍻', 'Atlética Unicamp', 48], ['🔥', 'Turma da Sexta', 9]].map(([e, n, m], i) => (
                      <motion.div key={n} className="gph__row" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 + i * 0.05, duration: 0.3, ease }}>
                        <i>{e}</i><span><b>{n}</b><small>{m} membros</small></span><em>Pedir</em>
                      </motion.div>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Avisinho no canto */}
        <AnimatePresence>
          {pop && (
            <motion.div key="pop" className="gph__pop" initial={{ opacity: 0, y: -10, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -14 }} transition={{ duration: 0.32, ease }}>
              📨 Pedido enviado! Fala com o <b>@ratao</b>, dono do grupo
            </motion.div>
          )}
        </AnimatePresence>

        {/* Aceito → Bora beber → membros */}
        <AnimatePresence>
          {(scene === 'joined' || scene === 'members') && (
            <motion.div key="join" className="gph__join" {...fade}>
              <AnimatePresence mode="wait" initial={false}>
                {scene === 'joined' ? (
                  <motion.div key="ok" className="gph__ok" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, x: -14 }} transition={{ duration: 0.26, ease }}>
                    <motion.span className="gph__emoji" initial={{ scale: 0 }} animate={{ scale: [0, 1.2, 1] }} transition={{ duration: 0.55, ease: 'easeOut' }}>🐀</motion.span>
                    <small>✅ Pedido aceito!</small>
                    <b>Você tá no grupo</b>
                    <strong>Rep Kzona</strong>
                    <em>Bora beber 🍺</em>
                  </motion.div>
                ) : (
                  <motion.div key="mem" className="gph__mem" initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.28, ease }}>
                    <p className="gph__h">🐀 Rep Kzona <small>13 membros</small></p>
                    {MEMBERS.map(([u, role, pts], i) => (
                      <motion.div key={u} className={`gph__m ${u === 'você' ? 'is-me' : ''}`} initial={{ opacity: 0, x: -14 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 + i * 0.08, duration: 0.36, ease }}>
                        <Avatar url={null} name={u} size={20} />
                        <span><b>@{u}</b>{role && <small>{role}</small>}</span><em>{pts}</em>
                      </motion.div>
                    ))}
                    <em className="gph__go">Bora 🍻</em>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Dedinho */}
        <motion.span className="gph__finger" animate={{ left: `${f[0]}%`, top: `${f[1]}%` }} transition={{ duration: 0.38, ease: [0.4, 0, 0.2, 1] }}>
          <motion.i key={tap} initial={tap ? { scale: 0.6 } : false} animate={{ scale: 1 }} transition={{ duration: 0.3 }} />
        </motion.span>
      </div>
    </div>
  )
}
