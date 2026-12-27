import { sql, fail } from './_lib/db.js'
import { ALLOWED } from './_lib/allowed.js'

// POST /api/rpc  { fn: "br_algo", args: { p_token: "...", ... } }
// Chama a função do banco com os mesmos nomes de parâmetro que o app usava no Supabase.
export async function POST(request: Request) {
  let body: { fn?: string; args?: Record<string, unknown> }
  try { body = await request.json() } catch { return fail('bad_request') }
  const fn = body.fn ?? ''
  if (!ALLOWED.has(fn)) return fail('unknown_function', 404)
  const args = body.args ?? {}
  const names = Object.keys(args)
  if (names.some((n) => !/^p_[a-z0-9_]+$/.test(n))) return fail('bad_request')
  const call = `select public.${fn}(${names.map((n, i) => `${n} => $${i + 1}`).join(', ')}) as r`
  try {
    const rows = (await sql.query(call, names.map((n) => args[n]))) as { r: unknown }[]
    return Response.json(rows[0]?.r ?? null, { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    return fail((e as Error).message || 'unknown')
  }
}
