// Link de preview da Arena nova (?preview=arena): só quem abre vê
export const PREVIEW_ARENA = new URLSearchParams(location.search).get('preview') === 'arena'

// Foguinhos (dias seguidos postando): ?preview=fogo, ?preview=fogo1 (1º dia) ou ?preview=fogo5 (5º dia)
const pv = new URLSearchParams(location.search).get('preview') ?? ''
export const PREVIEW_FOGO = /^fogo[0-9]*$/.test(pv)
export const PREVIEW_FOGO_DAY = PREVIEW_FOGO ? Number(pv.slice(4)) || 0 : 0
