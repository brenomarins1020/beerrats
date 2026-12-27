import { sql } from './_lib/db.js'

// GET /api/live — últimos avisos de "mudou algo" (só ids). Fica em cache na CDN por 3s,
// então muita gente olhando ao mesmo tempo gera no máximo uma consulta ao banco a cada 3s.
export async function GET() {
  try {
    const rows = await sql.query('select id::int as id, topic, payload from br_live_events order by id desc limit 60')
    return Response.json(rows, { headers: { 'Cache-Control': 'public, s-maxage=3, stale-while-revalidate=2' } })
  } catch {
    return Response.json([], { headers: { 'Cache-Control': 'no-store' } })
  }
}
