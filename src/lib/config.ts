// Chaves públicas (publishable/anon) — seguras para ficar no front-end.
// Podem ser sobrescritas por variáveis de ambiente no Vercel.
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://pljijpfkkfzbqpjdolej.supabase.co'
export const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_CMhaKwQGmAX0Ox7T2mau-Q_Qrqs41-3'
export const BUCKET = 'beerrats'
