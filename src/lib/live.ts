import { sb } from './api'
import { PREVIEW_GRUPOS } from './preview'

// Comentários e curtidas ao vivo (preview): o banco avisa qual foto mudou e quem abriu ela busca de novo.
type Fn = (postId: string, owner: string | null) => void
const fns = new Set<Fn>()
let ch: ReturnType<typeof sb.channel> | null = null

export function onCommentsLive(fn: Fn) {
  if (!PREVIEW_GRUPOS) return () => {}
  fns.add(fn)
  if (!ch) {
    ch = sb.channel('beerrats-comments').on('broadcast', { event: 'changed' }, (m) => {
      const p = (m.payload ?? {}) as { post_id?: string; owner?: string | null }
      if (p.post_id) fns.forEach((f) => f(p.post_id!, p.owner ?? null))
    }).subscribe()
  }
  return () => {
    fns.delete(fn)
    if (!fns.size && ch) { sb.removeChannel(ch); ch = null }
  }
}
