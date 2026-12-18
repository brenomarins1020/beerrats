// Link de preview da Arena nova (?preview=arena): só quem abre vê
export const PREVIEW_ARENA = new URLSearchParams(location.search).get('preview') === 'arena'

// Foguinhos (dias seguidos postando): ?preview=fogo, ?preview=fogo1 (1º dia) ou ?preview=fogo5 (5º dia)
const pv = new URLSearchParams(location.search).get('preview') ?? ''
export const PREVIEW_FOGO = /^fogo/.test(pv)
export const PREVIEW_FOGO_DAY = /^fogo[0-9]+$/.test(pv) ? Number(pv.slice(4)) : 0
// ?preview=fogosalvar: simula ter perdido o foguinho ontem (5 dias) pra ver o botão de salvar
export const PREVIEW_FOGO_SAVE = pv === 'fogosalvar'


// Barra com 5 botões (Ranking | Feed | Postar | Grupos | Perfil): liberada pra todo mundo
export const PREVIEW_GRUPOS = true
