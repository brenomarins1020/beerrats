// Ao vivo: o banco registra o que mudou (só ids) e o app pergunta a cada poucos segundos.
// Só pergunta com o app aberto na tela; a resposta vem de cache na CDN (barato para todo mundo).
type Payload = Record<string, string | null | undefined>
type Fn = (p: Payload) => void
type Ev = { id: number; topic: string; payload: Payload | null }

const subs = new Map<string, Set<Fn>>()
let last: number | null = null
let timer: ReturnType<typeof setTimeout> | undefined
const EVERY = 4000

async function poll() {
  timer = undefined
  if (!subs.size) return
  if (document.visibilityState === 'visible') {
    try {
      const evs = (await fetch('/api/live').then((r) => r.json())) as Ev[]
      if (Array.isArray(evs) && evs.length) {
        const top = Math.max(...evs.map((e) => e.id))
        if (last !== null) {
          evs.filter((e) => e.id > last!).sort((a, b) => a.id - b.id)
            .forEach((e) => subs.get(e.topic)?.forEach((f) => f(e.payload ?? {})))
        }
        last = Math.max(last ?? 0, top)
      } else if (last === null) last = 0
    } catch { /* sem rede: tenta de novo depois */ }
  }
  if (subs.size && !timer) timer = setTimeout(poll, EVERY)
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && subs.size) { clearTimeout(timer); timer = undefined; void poll() }
})

export function listen(topic: string, fn: Fn) {
  let s = subs.get(topic)
  if (!s) { s = new Set(); subs.set(topic, s) }
  s.add(fn)
  if (!timer) void poll()
  return () => {
    const cur = subs.get(topic)
    if (!cur) return
    cur.delete(fn)
    if (!cur.size) subs.delete(topic)
  }
}

// Comentário ou curtida nova numa foto: (id da foto, id do dono da foto)
export const onCommentsLive = (fn: (postId: string, owner: string | null) => void) =>
  listen('beerrats-comments', (p) => p.post_id && fn(p.post_id, p.owner ?? null))

// Pedido de grupo novo / respondido: (dono do grupo, quem pediu)
export const onGroupsLive = (fn: (owner: string | null, user: string | null) => void) =>
  listen('beerrats-groups', (p) => fn(p.owner ?? null, p.user ?? null))

// Ranking mudou (voto, foto nova ou apagada)
export const onRankingLive = (fn: () => void) => listen('beerrats-ranking', () => fn())
