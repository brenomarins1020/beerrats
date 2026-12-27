import { neon } from '@neondatabase/serverless'

// Banco (Neon). A URL vem das variáveis que a integração do Neon criou na Vercel.
export const sql = neon(process.env.DATABASE_URL!)

// Mesmo formato de erro que o app já entende (o texto da exceção do banco, ex.: "invalid_session")
export const fail = (message: string, status = 400) => Response.json({ message }, { status })
