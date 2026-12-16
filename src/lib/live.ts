import { sb } from './api'

// Ao vivo: o banco avisa o que mudou (só ids) e quem está vendo busca de novo.
type Payload = Record<string, string | null | undefined>
type Fn = (p: Payload) => void
const subs = new Map<string, { fns: Set<Fn>; ch: ReturnType<typeof sb.channel> }>()

function listen(topic: string, fn: Fn) {
  let s = subs.get(topic)
  if (!s) {
    const fns = new Set<Fn>()
    const ch = sb.channel(topic).on('broadcast', { event: 'changed' }, (m) => fns.forEach((f) => f((m.payload ?? {}) as Payload))).subscribe()
    s = { fns, ch }
    subs.set(topic, s)
  }
  s.fns.add(fn)
  return () => {
    const cur = subs.get(topic)
    if (!cur) return
    cur.fns.delete(fn)
    if (!cur.fns.size) { sb.removeChannel(cur.ch); subs.delete(topic) }
  }
}

// Comentário ou curtida nova numa foto: (id da foto, id do dono da foto)
export const onCommentsLive = (fn: (postId: string, owner: string | null) => void) =>
  listen('beerrats-comments', (p) => p.post_id && fn(p.post_id, p.owner ?? null))

// Pedido de grupo novo / respondido: (dono do grupo, quem pediu)
export const onGroupsLive = (fn: (owner: string | null, user: string | null) => void) =>
  listen('beerrats-groups', (p) => fn(p.owner ?? null, p.user ?? null))
