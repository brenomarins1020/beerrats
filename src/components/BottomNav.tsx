import { AnimatePresence, animate, motion, useMotionValue } from 'framer-motion'
import { askMotion } from './Camera'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useStore, TABS, type Tab } from '../lib/store'
import { buzz } from '../lib/haptics'
import { IconCamera, IconMug, IconTrophy, IconUser } from './Icons'
import { GroupPic, NavNotifDot } from './Groups'
import { useMyGroups } from '../lib/groups'
import { PREVIEW_GRUPOS } from '../lib/preview'

const LABELS: Record<Tab, string> = { ranking: 'Ranking', arena: PREVIEW_GRUPOS ? 'Feed' : 'Arena', groups: 'Grupos', profile: 'Perfil' }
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

type Item = Tab | 'post'
// Preview dos grupos: 5 botões, o do meio é o Postar (maior)
const ITEMS: Item[] = PREVIEW_GRUPOS ? ['ranking', 'arena', 'post', 'groups', 'profile'] : TABS

// Barra de baixo: dá pra tocar ou arrastar o dedo — o quadrado amarelo acompanha.
export function BottomNav() {
  const { tab, setTab, openProfile, arenaCount, groupsCount, setPostMenu, postMenu, canPost } = useStore()
  const hasGroup = useMyGroups().length > 0
  const ref = useRef<HTMLElement>(null)
  const [w, setW] = useState(0)
  const [hover, setHover] = useState<number | null>(null)
  const pillX = useMotionValue(0)
  const drag = useRef<{ startX: number; moved: boolean; id: number } | null>(null)

  const slot = w / ITEMS.length
  const pillW = Math.max(0, slot - (ITEMS.length > 4 ? 12 : 20))
  const posOf = (i: number) => i * slot + (slot - pillW) / 2
  const at = (t: Item) => ITEMS.indexOf(t)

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
    animate(pillX, posOf(at(tab)), { duration: 0.14, ease: 'easeOut' })
  }, [tab, w]) // eslint-disable-line react-hooks/exhaustive-deps

  const idxAt = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect()
    return Math.min(ITEMS.length - 1, Math.max(0, Math.floor((clientX - r.left) / slot)))
  }
  const follow = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect()
    const x = clientX - r.left - pillW / 2
    pillX.set(Math.min(posOf(ITEMS.length - 1), Math.max(posOf(0), x)))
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
  const post = () => {
    if (postMenu) { setPostMenu(false); return }
    askMotion()
    canPost().then((ok) => { if (ok) { setTab('arena'); setPostMenu(true) } })
  }
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    setHover(null)
    const next = ITEMS[idxAt(e.clientX)]
    buzz(8)
    openProfile(null)
    if (next === 'post') {
      animate(pillX, posOf(at(tab)), { duration: 0.14, ease: 'easeOut' })
      post()
      return
    }
    // Avisa as telas (ex.: fecha a foto aberta no perfil)
    window.dispatchEvent(new CustomEvent('br:nav', { detail: next }))
    // Toque no botão Arena quando já está na Arena = postar foto (barra de 3 botões)
    if (!PREVIEW_GRUPOS && !d.moved && next === 'arena' && tab === 'arena') post()
    else { setPostMenu(false); setTab(next) }
    animate(pillX, posOf(at(next)), { duration: 0.14, ease: 'easeOut' })
  }
  const onCancel = () => {
    drag.current = null
    setHover(null)
    animate(pillX, posOf(at(tab)), { duration: 0.14, ease: 'easeOut' })
  }

  const lit = hover ?? at(tab)
  const five = ITEMS.length > 4

  return (
    <nav ref={ref} className={`nav ${five ? 'nav--5' : ''}`} style={{ gridTemplateColumns: `repeat(${ITEMS.length}, 1fr)` }} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onCancel}>
      {w > 0 && <motion.span className="nav__pill" style={{ x: pillX, width: pillW }} />}
      {ITEMS.map((id, i) => {
        if (id === 'post') return (
          <div key={id} className={`nav__item nav__post ${hover === i ? 'is-hover' : ''}`} role="button" aria-label="Postar">
            <span className="nav__post-btn"><IconCamera size={28} /></span>
          </div>
        )
        const Icon = !five && id === 'arena' && tab === 'arena' ? IconCamera : ICONS[id]
        return (
          <div key={id} className={`nav__item ${lit === i ? 'is-active' : ''}`} role="button" aria-label={LABELS[id]}>
            <span className="nav__icon">
              {id === 'groups' ? <GroupsIcon /> : <Icon size={id === 'arena' && !five ? 27 : 24} />}
              <AnimatePresence>
                {(() => {
                  const n = id === 'arena' ? arenaCount : id === 'groups' && five ? groupsCount : 0
                  return n > 0 && (
                    <motion.span key="badge" className={`nav__badge ${five ? 'nav__badge--num' : ''}`} initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 20 }}>
                      {five ? (n > 99 ? '99' : n) : `+${n > 99 ? 99 : n}`}
                    </motion.span>
                  )
                })()}
              </AnimatePresence>
              {id === 'profile' && <NavNotifDot active={tab === 'profile'} />}
            </span>
            <span className="nav__label">{!five && id === 'arena' && tab === 'arena' ? 'Postar' : id === 'groups' && !hasGroup ? 'Grupo' : LABELS[id]}</span>
          </div>
        )
      })}
    </nav>
  )
}
