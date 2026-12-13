// Pontos têm casas decimais (1 × 1,1 por "no ponto"): mostra até 2 casas com vírgula
export const fmtPts = (n: number | string) =>
  Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })

// "21h", "6h"… na hora de Brasília
export const fmtHour = (iso: string) =>
  new Date(iso).toLocaleTimeString('pt-BR', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).replace(':00', 'h')
