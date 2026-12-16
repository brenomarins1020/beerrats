// Link de preview da Arena nova (?preview=arena): só quem abre vê
export const PREVIEW_ARENA = new URLSearchParams(location.search).get('preview') === 'arena'

// Foguinhos (dias seguidos postando): ?preview=fogo, ?preview=fogo1 (1º dia) ou ?preview=fogo5 (5º dia)
const pv = new URLSearchParams(location.search).get('preview') ?? ''
export const PREVIEW_FOGO = /^fogo/.test(pv)
export const PREVIEW_FOGO_DAY = /^fogo[0-9]+$/.test(pv) ? Number(pv.slice(4)) : 0
// ?preview=fogosalvar: simula ter perdido o foguinho ontem (5 dias) pra ver o botão de salvar
export const PREVIEW_FOGO_SAVE = pv === 'fogosalvar'

// Grupos (no lugar de faculdade): ?preview=grupos (quem já tem conta) e ?preview=gruposnovo (criando conta)
export const PREVIEW_GRUPOS = /^grupos/.test(pv)
export const PREVIEW_GRUPOS_NOVO = pv === 'gruposnovo'

// Pontos novos (?preview=pontos): 1 foto = 10 pts; joinhas dão um bônus de até 9,9 (nunca passa quem tem mais foto)
export const PREVIEW_PONTOS = pv === 'pontos'
