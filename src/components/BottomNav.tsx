import { AnimatePresence, animate, motion, useMotionValue } from 'framer-motion'
import { askMotion } from './Camera'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useStore, TABS, type Tab } from '../lib/store'
import { buzz } from '../lib/haptics'
import { IconCamera, IconMug, IconTrophy, IconUser } from './Icons'
import { GroupPic, NavNotifDot } from './Groups'
import { useMyGroups } from '../lib/groups'

const LABELS: Record<Tab, string> = { ranking: 'Ranking', arena: 'Arena', groups: 'Grupos', profile: 'Perfil' }
const ICONS = { ranking: IconTrophy, arena: IconMug, profile: IconUser, groups: IconUser }

// Ícone da aba Grupos: as fotos dos seus grupos empilhadas; sem grupo, um "+" brilhando
function GroupsIcon() {
  const groups = useMyGroups()
  if (!groups.length) return <span className="nav__gplus">+</span>
  return (
    <span className={`nav__gpics n${Math.min(groups.length, 3)}`}>
      {groups.slice(0, 3).map((g) => <GroupPic key={g.id} g={g} className="nav__gpic" />)}
    </span>
  )
}

// Barra de baixo: dá pra tocar ou arrastar o dedo — o quadrado amarelo acompanha.
export function BottomNav() {
  const { tab, setTab, openProfile, arenaCount, setPostMenu, postMenu, canPost } = useStore()
  const hasGroup = useMyGroups().length > 0
  const ref = useRef<HTMLElement>(null)
  const [w, setW] = useState(0)
  const [hover, setHover] = useState<number | null>(null)
  const pillX = useMotionValue(0)
  const drag = useRef<{ startX: number; moved: boolean; id: number } | null>(null)

  const slot = w / TABS.length
  const pillW = Math.max(0, slot - 20)
  const posOf = (i: number) => i * slot + (slot - pillW) / 2

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setW(el.clientWidth))
    ro.observe(el)
    setW(el.clientWidth)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    if (!w || drag.current) return
    animate(pillX, posOf(TABS.indexOf(tab)), { duration: 0.14, ease: 'easeOut' })
  }, [tab, w]) // eslint-disable-line react-hooks/exhaustive-deps

  const idxAt = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect()
    return Math.min(TABS.length - 1, Math.max(0, Math.floor((clientX - r.left) / slot)))
  }
  const follow = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect()
    const x = clientX - r.left - pillW / 2
    pillX.set(Math.min(posOf(TABS.length - 1), Math.max(posOf(0), x)))
  }

  const onDown = (e: React.PointerEvent) => {
    ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
    drag.current = { startX: e.clientX, moved: false, id: e.pointerId }
    setHover(idxAt(e.clientX))
  }
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    if (!d.moved && Math.abs(e.clientX - d.startX) > 6) d.moved = true
    if (d.moved) {
      follow(e.clientX)
      const i = idxAt(e.clientX)
      if (i !== hover) { setHover(i); buzz(5) }
    }
  }
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    setHover(null)
    const next = TABS[idxAt(e.clientX)]
    buzz(8)
    openProfile(null)
    // Avisa as telas (ex.: fecha a foto aberta no perfil)
    window.dispatchEvent(new CustomEvent('br:nav', { detail: next }))
    // Toque no botão Arena quando já está na Arena = postar foto
    if (!d.moved && next === 'arena' && tab === 'arena') { if (postMenu) setPostMenu(false); else { askMotion(); canPost().then((ok) => ok && setPostMenu(true)) } }
    else { setPostMenu(false); setTab(next) }
    animate(pillX, posOf(TABS.indexOf(next)), { duration: 0.14, ease: 'easeOut' })
  }
  const onCancel = () => {
    drag.current = null
    setHover(null)
    animate(pillX, posOf(TABS.indexOf(tab)), { duration: 0.14, ease: 'easeOut' })
  }

  const lit = hover ?? TABS.indexOf(tab)

  return (
    <nav ref={ref} className="nav" style={{ gridTemplateColumns: `repeat(${TABS.length}, 1fr)` }} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onCancel}>
      {w > 0 && <motion.span className="nav__pill" style={{ x: pillX, width: pillW }} />}
      {TABS.map((id, i) => {
        const Icon = id === 'arena' && tab === 'arena' ? IconCamera : ICONS[id]
        return (
          <div key={id} className={`nav__item ${lit === i ? 'is-active' : ''}`} role="button" aria-label={LABELS[id]}>
            <span className="nav__icon">
              {id === 'groups' ? <GroupsIcon /> : <Icon size={id === 'arena' ? 27 : 24} />}
              <AnimatePresence>
                {id === 'arena' && arenaCount > 0 && (
                  <motion.span key="badge" className="nav__badge" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 20 }}>
                    +{arenaCount > 99 ? 99 : arenaCount}
                  </motion.span>
                )}
              </AnimatePresence>
              {id === 'profile' && <NavNotifDot active={tab === 'profile'} />}
            </span>
            <span className="nav__label">{id === 'arena' && tab === 'arena' ? 'Postar' : id === 'groups' && !hasGroup ? 'Grupo' : LABELS[id]}</span>
          </div>
        )
      })}
    </nav>
  )
}
