import { useEffect, useState } from 'react'
import { api } from './api'
import type { Post } from './types'

// A foto do usuário com mais "no ponto" (usada no "posta a sua" e na imagem do ranking)
let cached: string | null = null
let loaded = false
const subs = new Set<(u: string | null) => void>()
export const bestPhoto = () => cached

export function loadBestPhoto(token: string, username: string) {
  return api.profile(token, username).then((d) => {
    const top = (d.posts ?? []).reduce<Post | null>((a, p) => (!a || p.quentes > a.quentes ? p : a), null)
    cached = top?.image_url ?? null
    loaded = true
    subs.forEach((f) => f(cached))
    return cached
  }).catch(() => { loaded = true; subs.forEach((f) => f(cached)); return cached })
}

export function useBestPhoto(token?: string, username?: string, key?: unknown) {
  const [, setUrl] = useState(cached)
  const [, tick] = useState(0)
  useEffect(() => { const f = (u: string | null) => { setUrl(u); tick((n) => n + 1) }; subs.add(f); return () => { subs.delete(f) } }, [])
  useEffect(() => { if (token && username) void loadBestPhoto(token, username) }, [token, username, key])
  return { url: cached, loaded }
}
