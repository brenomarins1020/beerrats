import { put } from '@vercel/blob'
import { sql } from './_lib/db.js'

// TEMPORÁRIO (migração): copia as fotos que ainda estão no Supabase para o Vercel Blob e troca os links no banco.
// GET /api/admin-migrate-images?key=...  (processa até 15 fotos por chamada; chame de novo até "left": 0)
const COLS: [string, string][] = [['br_posts', 'image_url'], ['br_users', 'avatar_url'], ['br_users', 'cover'], ['br_groups', 'photo_url']]
const OLD = '%.supabase.co/storage/v1/object/public/%'

export async function GET(request: Request) {
  const key = new URL(request.url).searchParams.get('key')
  if (!process.env.MIGRATE_KEY || key !== process.env.MIGRATE_KEY) return new Response('no', { status: 404 })
  const urls = new Set<string>()
  for (const [t, c] of COLS) {
    const rows = (await sql.query(`select distinct ${c} u from ${t} where ${c} like $1`, [OLD])) as { u: string }[]
    rows.forEach((r) => urls.add(r.u))
  }
  const todo = [...urls].slice(0, 15)
  const done: string[] = []
  const errors: string[] = []
  await Promise.all(todo.map(async (u) => {
    try {
      const res = await fetch(u)
      if (!res.ok) throw new Error(`fetch ${res.status}`)
      const path = u.split('/object/public/beerrats/')[1] ?? `misc/${crypto.randomUUID()}.jpg`
      const blob = await put(path, await res.arrayBuffer(), { access: 'public', contentType: res.headers.get('content-type') ?? 'image/jpeg', cacheControlMaxAge: 31536000, addRandomSuffix: false, allowOverwrite: true })
      for (const [t, c] of COLS) await sql.query(`update ${t} set ${c} = $2 where ${c} = $1`, [u, blob.url])
      done.push(path)
    } catch (e) {
      errors.push(`${u.slice(-50)}: ${(e as Error).message}`)
    }
  }))
  return Response.json({ done: done.length, errors, left: urls.size - done.length })
}
