import { bestPhoto, useBestPhoto } from '../lib/best'
import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import type { GroupRank, User } from '../lib/types'
import { fmtPts } from '../lib/points'
import { buzz } from '../lib/haptics'
import { Spinner } from './BeerLoader'
import { IconShare } from './Icons'
import { PREVIEW_FOGO } from '../lib/preview'

// Foto pronta (formato story 9:16) com o ranking e os números do app, pra mandar pros amigos
const W = 1080, H = 1920
const TEXT = '#f6ecdf', MUTED = '#b5a08a', GREEN = '#2fc47e'

// Cores que a pessoa escolhe antes de compartilhar
export type Theme = { id: string; name: string; accent: string; rgb: string; bg: [string, string, string] }
export const THEMES: Theme[] = [
  { id: 'marrom', name: 'Marrom', accent: '#f2b33d', rgb: '242,179,61', bg: ['#33210f', '#1a120c', '#0f0905'] },
  { id: 'verde', name: 'Verde', accent: '#3ad98e', rgb: '58,217,142', bg: ['#0f3a26', '#0b2118', '#06120c'] },
  { id: 'rosa', name: 'Rosa', accent: '#ff5fa2', rgb: '255,95,162', bg: ['#4a1430', '#2a0b1c', '#16060f'] },
  { id: 'azul', name: 'Azul', accent: '#4fb3ff', rgb: '79,179,255', bg: ['#0f2a4a', '#0a1a2e', '#060f1a'] },
  { id: 'preto', name: 'Preto', accent: '#ffffff', rgb: '255,255,255', bg: ['#2a2a2e', '#141416', '#0a0a0b'] },
]
// Cor de destaque do desenho atual (trocada logo antes de desenhar, que é tudo síncrono)
let AMBER = THEMES[0].accent, RGB = THEMES[0].rgb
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

// Fundo, ratinho, "BEER RATS" e a data (igual nas duas fotos)
function paintBase(theme: Theme, rat: HTMLImageElement | null) {
  const c = document.createElement('canvas'); c.width = W; c.height = H
  const ctx = c.getContext('2d')!
  AMBER = theme.accent; RGB = theme.rgb
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, theme.bg[0]); g.addColorStop(0.5, theme.bg[1]); g.addColorStop(1, theme.bg[2])
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
  const glow = ctx.createRadialGradient(W / 2, 240, 20, W / 2, 240, 620); glow.addColorStop(0, `rgba(${RGB},0.28)`); glow.addColorStop(1, `rgba(${RGB},0)`)
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, 900)

  // Cabeçalho
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'
  if (rat) { ctx.save(); rrect(ctx, W / 2 - 70, 70, 140, 140, 38); ctx.clip(); cover(ctx, rat, W / 2 - 70, 70, 140); ctx.restore(); rrect(ctx, W / 2 - 70, 70, 140, 140, 38); ctx.lineWidth = 7; ctx.strokeStyle = AMBER; ctx.stroke() }
  ctx.fillStyle = AMBER; ctx.font = `800 80px ${DISPLAY}`; ctx.fillText('BEER RATS', W / 2, 300)
  ctx.fillStyle = MUTED; ctx.font = '600 30px Inter'
  ctx.fillText(new Date().toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', timeZone: 'America/Sao_Paulo' }), W / 2, 350)

  return { c, ctx }
}

export async function drawRanking(all: User[], shown: User[], college: string | null, meId?: string, theme: Theme = THEMES[0]) {
  await Promise.all([`800 64px ${DISPLAY}`, `700 40px ${DISPLAY}`, '600 30px Inter', '700 30px Inter'].map((f) => document.fonts?.load(f).catch(() => {})))
  const top = shown.slice(0, 5)
  const me = meId ? all.find((u) => u.id === meId) : undefined
  const [rat, myAv, ...avs] = await Promise.all([loadImg(bestPhoto() ?? '/rat-square.jpg').then((i) => i ?? loadImg('/rat-square.jpg')), me?.avatar_url ? loadImg(me.avatar_url) : Promise.resolve(null),
    ...top.map((u) => (u.avatar_url ? loadImg(u.avatar_url) : Promise.resolve(null)))])

  const { c, ctx } = paintBase(theme, rat)

  const label = (t: string, y: number) => { ctx.textAlign = 'left'; ctx.fillStyle = MUTED; ctx.font = '800 28px Inter'; ctx.fillText(t.toUpperCase(), 76, y) }
  // Uma linha do ranking (posição, foto, nome, faculdade, pontos e joinhas)
  const row = (u: User, pos: number, y: number, h: number, hi: boolean, av: HTMLImageElement | null, big = false) => {
    const x = 70, w = W - 140, cy = y + h / 2
    rrect(ctx, x, y, w, h, 32)
    ctx.fillStyle = hi ? `rgba(${RGB},0.16)` : 'rgba(255,255,255,0.05)'; ctx.fill()
    ctx.lineWidth = 3; ctx.strokeStyle = hi ? `rgba(${RGB},0.75)` : 'rgba(255,255,255,0.08)'; ctx.stroke()
    ctx.textAlign = 'center'; ctx.fillStyle = pos <= 3 ? AMBER : MUTED; ctx.font = `800 ${big ? 54 : 42}px ${DISPLAY}`
    ctx.fillText(pos === 1 ? '👑' : `${pos}º`, x + 64, cy + 16)
    const s = big ? 110 : 84
    circle(ctx, av, u.username, x + 122, cy - s / 2, s, hi ? AMBER : 'rgba(255,255,255,0.25)')
    const tx = x + 122 + s + 26
    ctx.textAlign = 'right'; ctx.fillStyle = AMBER; ctx.font = `800 ${big ? 54 : 44}px ${DISPLAY}`
    const pts = fmtPts(u.points); ctx.fillText(pts, x + w - 76, cy + 2)
    const pw = ctx.measureText(pts).width
    ctx.fillStyle = MUTED; ctx.font = '600 26px Inter'; ctx.fillText('pts', x + w - 32, cy + 2)
    ctx.fillStyle = GREEN; ctx.font = '700 27px Inter'; ctx.fillText(String(u.quentes), x + w - 32, cy + 42)
    thumb(ctx, x + w - 32 - ctx.measureText(String(u.quentes)).width - 33, cy + 19, 25, GREEN)
    ctx.textAlign = 'left'; ctx.fillStyle = TEXT; ctx.font = `700 ${big ? 46 : 38}px ${DISPLAY}`
    const room = x + w - 76 - pw - 30 - tx
    ctx.fillText(fit(ctx, '@' + u.username, room), tx, cy - (u.college ? 4 : -14))
    if (u.college) { ctx.fillStyle = MUTED; ctx.font = '600 27px Inter'; ctx.fillText(fit(ctx, u.college, room), tx, cy + 34) }
  }

  // Meu ranking
  let y = 430
  const myPos = me ? all.findIndex((u) => u.id === me.id) + 1 : 0
  if (me) { label('Meu ranking', y); row(me, myPos, y + 22, 160, true, myAv, true); y += 22 + 160 + 62 }

  // Ranking geral (ou da faculdade filtrada)
  label(college ? `Ranking · ${college}` : 'Ranking geral', y); y += 22
  top.forEach((u, i) => { row(u, i + 1, y, 108, u.id === meId, avs[i]); y += 108 + 14 })

  // Meus números
  y += 48
  if (me) {
    const sameCol = all.filter((u) => u.college && u.college === me.college)
    const colPos = sameCol.findIndex((u) => u.id === me.id) + 1
    label('Meus números', y); y += 22
    const stats: [string, string][] = [
      [`📸 ${me.posts}`, me.posts === 1 ? 'foto postada' : 'fotos postadas'],
      [`👍 ${me.quentes}`, 'no ponto recebidos'],
      [`🏆 ${myPos}º`, `de ${all.length} ratos`],
      PREVIEW_FOGO
        ? [`🔥 ${me.max_streak ?? 0} ${(me.max_streak ?? 0) === 1 ? 'dia' : 'dias'}`, 'maior sequência']
        : [colPos ? `🎓 ${colPos}º` : `👎 ${me.geladas}`, colPos ? `na ${me.college}` : 'xoxas recebidas'],
    ]
    const cw = (W - 140 - 24) / 2, ch = 128
    stats.forEach(([bigTxt, small], i) => {
      const x = 70 + (i % 2) * (cw + 24), yy = y + Math.floor(i / 2) * (ch + 20)
      rrect(ctx, x, yy, cw, ch, 28); ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fill()
      ctx.textAlign = 'center'; ctx.fillStyle = TEXT; ctx.font = `800 48px ${DISPLAY}`; ctx.fillText(fit(ctx, bigTxt, cw - 40), x + cw / 2, yy + 64)
      ctx.fillStyle = MUTED; ctx.font = '600 26px Inter'; ctx.fillText(fit(ctx, small, cw - 30), x + cw / 2, yy + 104)
    })
  }

  return finish(c, ctx)
}

function finish(c: HTMLCanvasElement, ctx: CanvasRenderingContext2D) {
  ctx.textAlign = 'center'; ctx.fillStyle = AMBER; ctx.font = `700 36px ${DISPLAY}`
  ctx.fillText('Bora pro bar → beerrats.vercel.app', W / 2, H - 56)
  return new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('blob'))), 'image/jpeg', 0.92))
}


// Foto quadrada do grupo (ou 🍺 se não tiver foto)
function square(ctx: CanvasRenderingContext2D, img: HTMLImageElement | null, x: number, y: number, s: number, ring: string) {
  ctx.save(); rrect(ctx, x, y, s, s, s * 0.28); ctx.clip()
  if (img) cover(ctx, img, x, y, s)
  else {
    ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(x, y, s, s)
    ctx.font = `${s * 0.5}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('🍺', x + s / 2, y + s / 2 + 3)
    ctx.textBaseline = 'alphabetic'
  }
  ctx.restore()
  rrect(ctx, x, y, s, s, s * 0.28); ctx.lineWidth = 5; ctx.strokeStyle = ring; ctx.stroke()
}

// Foto do ranking dos grupos: meus grupos em destaque + top 5 grupos
export async function drawGroupsRanking(groups: GroupRank[], myIds: string[], theme: Theme = THEMES[0]) {
  await Promise.all([`800 64px ${DISPLAY}`, `700 40px ${DISPLAY}`, '600 30px Inter', '700 30px Inter'].map((f) => document.fonts?.load(f).catch(() => {})))
  const top = groups.slice(0, 5)
  const mine = groups.map((g, i) => ({ g, pos: i + 1 })).filter((x) => myIds.includes(x.g.id)).slice(0, 3)
  const need = [...new Set([...top, ...mine.map((m) => m.g)])]
  const [rat, ...imgs] = await Promise.all([loadImg('/rat-square.jpg'), ...need.map((g) => (g.photo_url ? loadImg(g.photo_url) : Promise.resolve(null)))])
  const imgOf = (g: GroupRank) => imgs[need.indexOf(g)] ?? null

  const { c, ctx } = paintBase(theme, rat)
  const label = (t: string, y: number) => { ctx.textAlign = 'left'; ctx.fillStyle = MUTED; ctx.font = '800 28px Inter'; ctx.fillText(t.toUpperCase(), 76, y) }
  const row = (g: GroupRank, pos: number, y: number, h: number, hi: boolean, big = false) => {
    const x = 70, w = W - 140, cy = y + h / 2
    rrect(ctx, x, y, w, h, 32)
    ctx.fillStyle = hi ? `rgba(${RGB},0.16)` : 'rgba(255,255,255,0.05)'; ctx.fill()
    ctx.lineWidth = 3; ctx.strokeStyle = hi ? `rgba(${RGB},0.75)` : 'rgba(255,255,255,0.08)'; ctx.stroke()
    ctx.textAlign = 'center'; ctx.fillStyle = pos <= 3 ? AMBER : MUTED; ctx.font = `800 ${big ? 54 : 42}px ${DISPLAY}`
    ctx.fillText(pos === 1 ? '👑' : `${pos}º`, x + 64, cy + 16)
    const s = big ? 110 : 84
    square(ctx, imgOf(g), x + 122, cy - s / 2, s, hi ? AMBER : 'rgba(255,255,255,0.25)')
    const tx = x + 122 + s + 26
    ctx.textAlign = 'right'; ctx.fillStyle = AMBER; ctx.font = `800 ${big ? 54 : 44}px ${DISPLAY}`
    const pts = fmtPts(g.points); ctx.fillText(pts, x + w - 76, cy + 2)
    const pw = ctx.measureText(pts).width
    ctx.fillStyle = MUTED; ctx.font = '600 26px Inter'; ctx.fillText('pts', x + w - 32, cy + 2)
    ctx.fillText(`📸 ${g.posts}`, x + w - 32, cy + 42)
    ctx.textAlign = 'left'; ctx.fillStyle = TEXT; ctx.font = `700 ${big ? 46 : 38}px ${DISPLAY}`
    const room = x + w - 76 - pw - 30 - tx
    ctx.fillText(fit(ctx, g.name, room), tx, cy - 4)
    ctx.fillStyle = MUTED; ctx.font = '600 27px Inter'; ctx.fillText(fit(ctx, `${g.members} ${g.members === 1 ? 'membro' : 'membros'}`, room), tx, cy + 34)
  }

  let y = 430
  if (mine.length) {
    label(mine.length > 1 ? 'Meus grupos' : 'Meu grupo', y); y += 22
    mine.forEach((m, i) => { const h = mine.length === 1 ? 160 : 120; row(m.g, m.pos, y, h, true, mine.length === 1); y += h + (i < mine.length - 1 ? 14 : 0) })
    y += 62
  }
  label('Ranking dos grupos', y); y += 22
  top.forEach((g, i) => { row(g, i + 1, y, 108, myIds.includes(g.id)); y += 108 + 14 })
  return finish(c, ctx)
}

const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

// Gera a foto sempre que o ranking muda (pra já mostrar a prévia no botão)
export function useShareImage(key: string, draw: () => Promise<Blob>) {
  const [img, setImg] = useState<{ blob: Blob; url: string } | null>(null)
  useEffect(() => {
    if (!key) return
    let dead = false
    const t = setTimeout(() => draw().then((blob) => {
      if (dead) return
      setImg((old) => { if (old) URL.revokeObjectURL(old.url); return { blob, url: URL.createObjectURL(blob) } })
    }).catch(() => {}), 300)
    return () => { dead = true; clearTimeout(t) }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  return img
}
export function useRankingImage(on: boolean, all: User[] | null, shown: User[], college: string | null, meId?: string, token?: string, username?: string) {
  const best = useBestPhoto(token, username)
  const key = on && all && (best.loaded || !token) ? JSON.stringify([college, meId, shown.slice(0, 5).map((u) => [u.id, u.points, u.quentes, u.avatar_url]), all.find((u) => u.id === meId), best.url]) : ''
  return useShareImage(key, () => drawRanking(all ?? [], shown, college, meId))
}
export function useGroupsRankingImage(on: boolean, groups: GroupRank[] | null, myIds: string[]) {
  const key = on && groups ? JSON.stringify([myIds, groups.map((g) => [g.id, g.points, g.members, g.posts, g.photo_url, g.name])]) : ''
  return useShareImage(key, () => drawGroupsRanking(groups ?? [], myIds))
}

// Botãozinho quadrado (canto de cima) com a prévia da foto e o ícone de compartilhar
// A miniatura do botão é sempre a mesma (a primeira imagem feita), em qualquer aba do ranking
let thumbUrl: string | null = null
export function ShareRankingCard({ url, onClick }: { url?: string; onClick: () => void }) {
  const [, kick] = useState(0)
  useEffect(() => {
    if (!url || thumbUrl) return
    // cópia própria: a imagem original é trocada/apagada quando o ranking muda
    fetch(url).then((r) => r.blob()).then((b) => { if (!thumbUrl) { thumbUrl = URL.createObjectURL(b); kick((n) => n + 1) } }).catch(() => {})
  }, [url])
  const pic = thumbUrl ?? url
  return (
    <motion.button className="rcard" onClick={onClick} disabled={!url} aria-label="Compartilhar ranking"
      initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} whileTap={{ scale: 0.9 }}
      transition={{ type: 'spring', stiffness: 420, damping: 26 }}>
      <span className="rcard__pic">{pic ? <img src={pic} alt="" /> : <Spinner />}</span>
      <span className="rcard__ic"><IconShare size={13} /></span>
    </motion.button>
  )
}

export function ShareRanking({ blob: blob0, url: url0, redraw, username, onClose }: { blob: Blob; url: string; redraw: (t: Theme) => Promise<Blob>; username?: string; onClose: () => void }) {
  const [theme, setTheme] = useState(THEMES[0].id)
  const [img, setImg] = useState({ blob: blob0, url: url0 })
  const name = username ? `Ranking do ${username}.jpg` : 'Ranking Beer Rats.jpg'
  useEffect(() => {
    // Fora do iPhone já baixa direto. No iPhone: Compartilhar → "Salvar Imagem".
    if (!isIOS) { const a = document.createElement('a'); a.href = url0; a.download = name; a.click() }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (t: Theme) => {
    if (t.id === theme) return
    buzz(6); setTheme(t.id)
    if (t.id === THEMES[0].id) { setImg({ blob: blob0, url: url0 }); return }
    redraw(t).then((b) => setImg((old) => {
      if (old.url !== url0) URL.revokeObjectURL(old.url)
      return { blob: b, url: URL.createObjectURL(b) }
    })).catch(() => {})
  }

  const share = async () => {
    buzz(8)
    const file = new File([img.blob], name, { type: 'image/jpeg' })
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }) } catch { /* cancelou */ }
    } else { const a = document.createElement('a'); a.href = img.url; a.download = name; a.click() }
  }

  return (
    <motion.div className="rshare" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
      <motion.img className="rshare__img" src={img.url} alt="Meu ranking no Beer Rats"
        initial={{ scale: 0.92, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.92, opacity: 0 }} transition={{ duration: 0.25, ease: [0.3, 0, 0.2, 1] }} />
      <div className="rshare__colors" role="radiogroup" aria-label="Cor da foto">
        {THEMES.map((t) => (
          <button key={t.id} role="radio" aria-checked={theme === t.id} aria-label={t.name} className={theme === t.id ? 'is-on' : ''}
            style={{ background: `linear-gradient(135deg, ${t.bg[0]}, ${t.bg[2]})`, borderColor: t.accent }} onClick={() => pick(t)}>
            <i style={{ background: t.accent }} />
          </button>
        ))}
      </div>
      <div className="rshare__btns">
        <button className="btn rshare__back" onClick={() => { buzz(6); onClose() }}>Voltar</button>
        <button className="btn btn--primary" onClick={share}>Compartilhar 📤</button>
      </div>
    </motion.div>
  )
}
