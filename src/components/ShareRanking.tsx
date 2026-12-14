import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import type { User } from '../lib/types'
import { fmtPts } from '../lib/points'
import { buzz } from '../lib/haptics'
import { Spinner } from './BeerLoader'

// Foto pronta (formato story 9:16) com o ranking e os números do app, pra mandar pros amigos
const W = 1080, H = 1920
const AMBER = '#f2b33d', TEXT = '#f6ecdf', MUTED = '#b5a08a', GREEN = '#2fc47e'
const DISPLAY = '"Bricolage Grotesque", Inter, sans-serif'

const loadImg = (src: string) => new Promise<HTMLImageElement | null>((res) => {
  const i = new Image(); i.crossOrigin = 'anonymous'
  i.onload = () => res(i); i.onerror = () => res(null); i.src = src
})

function cover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, s: number) {
  const r = Math.min(img.width, img.height)
  ctx.drawImage(img, (img.width - r) / 2, (img.height - r) / 2, r, r, x, y, s, s)
}

function circle(ctx: CanvasRenderingContext2D, img: HTMLImageElement | null, name: string, x: number, y: number, s: number, ring: string) {
  ctx.save(); ctx.beginPath(); ctx.arc(x + s / 2, y + s / 2, s / 2, 0, Math.PI * 2); ctx.closePath(); ctx.clip()
  if (img) cover(ctx, img, x, y, s)
  else {
    ctx.fillStyle = AMBER; ctx.fillRect(x, y, s, s)
    ctx.fillStyle = '#2a1606'; ctx.font = `800 ${s * 0.45}px ${DISPLAY}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillText(name[0]?.toUpperCase() ?? '?', x + s / 2, y + s / 2 + 2)
  }
  ctx.restore()
  ctx.beginPath(); ctx.arc(x + s / 2, y + s / 2, s / 2, 0, Math.PI * 2); ctx.lineWidth = 5; ctx.strokeStyle = ring; ctx.stroke()
}

// Mesmo joinha do botão "No ponto"
function thumb(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string) {
  ctx.save(); ctx.translate(x, y); ctx.scale(size / 24, size / 24)
  ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = color
  ctx.stroke(new Path2D('M7 10v12'))
  ctx.stroke(new Path2D('M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z'))
  ctx.restore()
}

function rrect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r)
}

function fit(ctx: CanvasRenderingContext2D, t: string, max: number) {
  if (ctx.measureText(t).width <= max) return t
  while (t.length > 1 && ctx.measureText(t + '…').width > max) t = t.slice(0, -1)
  return t + '…'
}

export async function drawRanking(all: User[], shown: User[], college: string | null, meId?: string) {
  await Promise.all([`800 64px ${DISPLAY}`, `700 40px ${DISPLAY}`, '600 30px Inter', '700 30px Inter'].map((f) => document.fonts?.load(f).catch(() => {})))
  const top = shown.slice(0, 5)
  const [rat, ...avs] = await Promise.all([loadImg('/rat-square.jpg'), ...top.map((u) => (u.avatar_url ? loadImg(u.avatar_url) : Promise.resolve(null)))])

  const c = document.createElement('canvas'); c.width = W; c.height = H
  const ctx = c.getContext('2d')!
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#33210f'); g.addColorStop(0.5, '#1a120c'); g.addColorStop(1, '#0f0905')
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
  const glow = ctx.createRadialGradient(W / 2, 240, 20, W / 2, 240, 620); glow.addColorStop(0, 'rgba(242,179,61,0.28)'); glow.addColorStop(1, 'rgba(242,179,61,0)')
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, 900)

  // Cabeçalho
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'
  if (rat) { ctx.save(); rrect(ctx, W / 2 - 90, 110, 180, 180, 48); ctx.clip(); cover(ctx, rat, W / 2 - 90, 110, 180); ctx.restore(); rrect(ctx, W / 2 - 90, 110, 180, 180, 48); ctx.lineWidth = 8; ctx.strokeStyle = AMBER; ctx.stroke() }
  ctx.fillStyle = AMBER; ctx.font = `800 92px ${DISPLAY}`; ctx.fillText('BEER RATS', W / 2, 400)
  ctx.fillStyle = TEXT; ctx.font = `700 50px ${DISPLAY}`
  ctx.fillText(fit(ctx, college ? `Quem bebe mais na ${college} 🍺` : 'Quem tá bebendo mais 🍺', W - 120), W / 2, 478)
  ctx.fillStyle = MUTED; ctx.font = '600 32px Inter'
  ctx.fillText(new Date().toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', timeZone: 'America/Sao_Paulo' }), W / 2, 530)

  // Top 5
  let y = 600
  top.forEach((u, i) => {
    const h = i === 0 ? 170 : 136, x = 70, w = W - 140
    rrect(ctx, x, y, w, h, 34)
    ctx.fillStyle = i === 0 ? 'rgba(242,179,61,0.16)' : 'rgba(255,255,255,0.05)'; ctx.fill()
    ctx.lineWidth = 3; ctx.strokeStyle = i === 0 ? 'rgba(242,179,61,0.7)' : 'rgba(255,255,255,0.08)'; ctx.stroke()
    const cy = y + h / 2
    ctx.textAlign = 'center'; ctx.fillStyle = i < 3 ? AMBER : MUTED; ctx.font = `800 ${i === 0 ? 58 : 46}px ${DISPLAY}`
    ctx.fillText(i === 0 ? '👑' : `${i + 1}º`, x + 62, cy + 17)
    const s = i === 0 ? 116 : 92
    circle(ctx, avs[i], u.username, x + 118, cy - s / 2, s, i === 0 ? AMBER : 'rgba(255,255,255,0.25)')
    const tx = x + 118 + s + 28
    ctx.textAlign = 'right'; ctx.fillStyle = AMBER; ctx.font = `800 ${i === 0 ? 54 : 46}px ${DISPLAY}`
    const pts = fmtPts(u.points); ctx.fillText(pts, x + w - 76, cy + (i === 0 ? 4 : 2))
    const pw = ctx.measureText(pts).width
    ctx.fillStyle = MUTED; ctx.font = '600 26px Inter'; ctx.fillText('pts', x + w - 34, cy + 2)
    ctx.fillStyle = GREEN; ctx.font = '700 28px Inter'; ctx.fillText(String(u.quentes), x + w - 34, cy + 44)
    thumb(ctx, x + w - 34 - ctx.measureText(String(u.quentes)).width - 34, cy + 20, 26, GREEN)
    ctx.textAlign = 'left'; ctx.fillStyle = TEXT; ctx.font = `700 ${i === 0 ? 48 : 40}px ${DISPLAY}`
    const room = x + w - 76 - pw - 30 - tx
    ctx.fillText(fit(ctx, '@' + u.username, room), tx, cy - (u.college ? 4 : -14))
    if (u.college) { ctx.fillStyle = MUTED; ctx.font = '600 28px Inter'; ctx.fillText(fit(ctx, u.college, room), tx, cy + 36) }
    y += h + 22
  })

  // Eu, se não estou no top 5
  const myPos = meId ? shown.findIndex((u) => u.id === meId) : -1
  if (myPos >= 5) {
    const me = shown[myPos]
    ctx.textAlign = 'center'; ctx.fillStyle = TEXT; ctx.font = `700 36px ${DISPLAY}`
    ctx.fillText(`Eu: ${myPos + 1}º lugar · ${fmtPts(me.points)} pts`, W / 2, y + 40); y += 70
  }

  // Números do app
  const photos = all.reduce((a, u) => a + (u.posts || 0), 0)
  const quentes = all.reduce((a, u) => a + (u.quentes || 0), 0)
  const byCol = new Map<string, number>()
  all.forEach((u) => u.college && byCol.set(u.college, (byCol.get(u.college) ?? 0) + Number(u.points || 0)))
  const lead = [...byCol.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
  const stats: [string, string][] = [
    [`📸 ${photos}`, 'fotos postadas'],
    [`🍻 ${quentes}`, 'no ponto dados'],
    [`🐀 ${all.length}`, 'ratos no bar'],
    [lead ? `🏆 ${lead}` : `🏫 ${byCol.size}`, lead ? 'faculdade que mais bebe' : 'faculdades'],
  ]
  const sy = Math.max(y + 30, 1420), cw = (W - 140 - 24) / 2, ch = 150
  stats.forEach(([big, small], i) => {
    const x = 70 + (i % 2) * (cw + 24), yy = sy + Math.floor(i / 2) * (ch + 24)
    rrect(ctx, x, yy, cw, ch, 30); ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fill()
    ctx.textAlign = 'center'; ctx.fillStyle = TEXT; ctx.font = `800 50px ${DISPLAY}`; ctx.fillText(fit(ctx, big, cw - 40), x + cw / 2, yy + 72)
    ctx.fillStyle = MUTED; ctx.font = '600 27px Inter'; ctx.fillText(small, x + cw / 2, yy + 116)
  })

  ctx.textAlign = 'center'; ctx.fillStyle = AMBER; ctx.font = `700 36px ${DISPLAY}`
  ctx.fillText('Bora pro bar → beerrats.vercel.app', W / 2, H - 70)

  return new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('blob'))), 'image/png'))
}

const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

export function ShareRanking({ all, shown, college, meId, onClose }: { all: User[]; shown: User[]; college: string | null; meId?: string; onClose: () => void }) {
  const [blob, setBlob] = useState<Blob | null>(null)
  const [url, setUrl] = useState('')
  const name = `beerrats-ranking-${new Date().toISOString().slice(0, 10)}.png`

  useEffect(() => {
    let u = ''
    drawRanking(all, shown, college, meId).then((b) => {
      u = URL.createObjectURL(b); setBlob(b); setUrl(u)
      // Fora do iPhone já baixa direto. No iPhone: segura na foto → "Adicionar às Fotos", ou Compartilhar → "Salvar Imagem".
      if (!isIOS) { const a = document.createElement('a'); a.href = u; a.download = name; a.click() }
    })
    return () => { if (u) URL.revokeObjectURL(u) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const share = async () => {
    if (!blob) return
    buzz(8)
    const file = new File([blob], name, { type: 'image/png' })
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], text: 'Olha quem tá bebendo mais no Beer Rats 🍺 beerrats.vercel.app' }) } catch { /* cancelou */ }
    } else { const a = document.createElement('a'); a.href = url; a.download = name; a.click() }
  }

  return (
    <motion.div className="sheet-backdrop" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div className="sheet rshare" onClick={(e) => e.stopPropagation()} initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 420, damping: 38 }}>
        <span className="sheet__grip" />
        <div className="rshare__img">{url ? <img src={url} alt="Ranking do Beer Rats" /> : <Spinner />}</div>
        <p className="rshare__hint">{isIOS ? 'Segura na foto pra salvar na galeria 📲' : 'Foto salva ✅'}</p>
        <button className="btn btn--primary btn--block" disabled={!blob} onClick={share}>Compartilhar 📤</button>
      </motion.div>
    </motion.div>
  )
}
