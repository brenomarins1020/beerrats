// Lista pronta de faculdades (sigla + nome) para a busca do cadastro
export const COLLEGES: [string, string][] = [
  ['USP', 'Universidade de São Paulo'],
  ['Unicamp', 'Universidade Estadual de Campinas'],
  ['Unesp', 'Universidade Estadual Paulista'],
  ['PUC-SP', 'Pontifícia Universidade Católica de São Paulo'],
  ['PUC-Rio', 'Pontifícia Universidade Católica do Rio de Janeiro'],
  ['PUC-Campinas', 'Pontifícia Universidade Católica de Campinas'],
  ['PUC Minas', 'Pontifícia Universidade Católica de Minas Gerais'],
  ['PUCRS', 'Pontifícia Universidade Católica do Rio Grande do Sul'],
  ['PUCPR', 'Pontifícia Universidade Católica do Paraná'],
  ['FGV', 'Fundação Getulio Vargas'],
  ['Mackenzie', 'Universidade Presbiteriana Mackenzie'],
  ['Insper', 'Insper Instituto de Ensino e Pesquisa'],
  ['ESPM', 'Escola Superior de Propaganda e Marketing'],
  ['FAAP', 'Fundação Armando Alvares Penteado'],
  ['Cásper Líbero', 'Faculdade Cásper Líbero'],
  ['FEI', 'Centro Universitário FEI'],
  ['Mauá', 'Instituto Mauá de Tecnologia'],
  ['ITA', 'Instituto Tecnológico de Aeronáutica'],
  ['IME', 'Instituto Militar de Engenharia'],
  ['Einstein', 'Faculdade Israelita Albert Einstein'],
  ['Santa Casa', 'Faculdade de Ciências Médicas da Santa Casa de SP'],
  ['Unifesp', 'Universidade Federal de São Paulo'],
  ['UFSCar', 'Universidade Federal de São Carlos'],
  ['UFABC', 'Universidade Federal do ABC'],
  ['Facamp', 'Faculdades de Campinas'],
  ['Belas Artes', 'Centro Universitário Belas Artes'],
  ['Anhembi Morumbi', 'Universidade Anhembi Morumbi'],
  ['São Judas', 'Universidade São Judas Tadeu'],
  ['Senac', 'Centro Universitário Senac'],
  ['Uninove', 'Universidade Nove de Julho'],
  ['Unip', 'Universidade Paulista'],
  ['Estácio', 'Universidade Estácio de Sá'],
  ['Ibmec', 'Ibmec'],
  ['UFRJ', 'Universidade Federal do Rio de Janeiro'],
  ['UFF', 'Universidade Federal Fluminense'],
  ['UERJ', 'Universidade do Estado do Rio de Janeiro'],
  ['UFMG', 'Universidade Federal de Minas Gerais'],
  ['UFJF', 'Universidade Federal de Juiz de Fora'],
  ['UFV', 'Universidade Federal de Viçosa'],
  ['UFLA', 'Universidade Federal de Lavras'],
  ['UFU', 'Universidade Federal de Uberlândia'],
  ['UFES', 'Universidade Federal do Espírito Santo'],
  ['UnB', 'Universidade de Brasília'],
  ['UniCEUB', 'Centro Universitário de Brasília'],
  ['UFG', 'Universidade Federal de Goiás'],
  ['UFMS', 'Universidade Federal de Mato Grosso do Sul'],
  ['UFMT', 'Universidade Federal de Mato Grosso'],
  ['UFPR', 'Universidade Federal do Paraná'],
  ['UTFPR', 'Universidade Tecnológica Federal do Paraná'],
  ['UEL', 'Universidade Estadual de Londrina'],
  ['UEM', 'Universidade Estadual de Maringá'],
  ['UFSC', 'Universidade Federal de Santa Catarina'],
  ['UDESC', 'Universidade do Estado de Santa Catarina'],
  ['UFRGS', 'Universidade Federal do Rio Grande do Sul'],
  ['Unisinos', 'Universidade do Vale do Rio dos Sinos'],
  ['UFBA', 'Universidade Federal da Bahia'],
  ['UFPE', 'Universidade Federal de Pernambuco'],
  ['UFC', 'Universidade Federal do Ceará'],
  ['Unifor', 'Universidade de Fortaleza'],
  ['UFRN', 'Universidade Federal do Rio Grande do Norte'],
  ['UFPB', 'Universidade Federal da Paraíba'],
  ['UFPA', 'Universidade Federal do Pará'],
  ['UFAM', 'Universidade Federal do Amazonas'],
]

export const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

// Chave de comparação: sem acento, sem maiúscula, sem espaço/traço.
const key = (s: string) => norm(s).replace(/[^a-z0-9]/g, '')

const SMALL = new Set(['de', 'da', 'do', 'das', 'dos', 'e'])

// Transforma o que a pessoa digitou no nome "oficial" da faculdade:
// "usp", "Usp", "USP" -> "USP"; "UNICAMP", "unicamp" -> "Unicamp".
export function canonicalCollege(input: string): string {
  const raw = input.trim().replace(/\s+/g, ' ').slice(0, 60)
  if (!raw) return ''
  const k = key(raw)
  const hit = COLLEGES.find(([sigla, nome]) => key(sigla) === k || key(nome) === k)
  if (hit) return hit[0]
  const words = raw.split(' ')
  if (words.length === 1 && raw.length <= 5) return raw.toUpperCase()
  return words
    .map((w, i) => (i > 0 && SMALL.has(w.toLowerCase()) ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()))
    .join(' ')
}
