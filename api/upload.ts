import { put } from '@vercel/blob'
import { sql, fail } from './_lib/db.js'

// POST /api/upload?folder=posts  (corpo = a foto em jpeg, header x-token = sessão do usuário)
export async function POST(request: Request) {
  const url = new URL(request.url)
  const folder = url.searchParams.get('folder') ?? ''
  if (!['posts', 'avatars', 'covers'].includes(folder)) return fail('bad_request')
  const token = request.headers.get('x-token') ?? ''
  try { await sql.query('select br_uid($1)', [token]) } catch { return fail('invalid_session', 401) }
  const body = await request.arrayBuffer()
  if (!body.byteLength || body.byteLength > 4_000_000) return fail('upload_failed')
  try {
    const blob = await put(`${folder}/${crypto.randomUUID()}.jpg`, body, {
      access: 'public', contentType: 'image/jpeg', cacheControlMaxAge: 31536000, addRandomSuffix: false,
    })
    return Response.json({ url: blob.url })
  } catch {
    return fail('upload_failed', 500)
  }
}
