// Fundos que o usuário escolhe para o topo do perfil
export const COVERS: Record<string, string> = {
  rat: 'center 40% / cover no-repeat url("/rat-hero.jpg")',
  amber: 'linear-gradient(135deg, #f7c24f 0%, #d9801a 55%, #7a3e0c 100%)',
  fire: 'linear-gradient(135deg, #ffb347 0%, #ff5e3a 50%, #b3121f 100%)',
  neon: 'linear-gradient(135deg, #ff5fd2 0%, #8a2be2 55%, #2b1066 100%)',
  ocean: 'linear-gradient(135deg, #5ee7ff 0%, #1f7cff 55%, #0b2a6b 100%)',
  lime: 'linear-gradient(135deg, #d4ff6a 0%, #2fc47e 55%, #0d5b3a 100%)',
  ice: 'linear-gradient(135deg, #f2fbff 0%, #9fdcff 50%, #4a8fd6 100%)',
  sunset: 'linear-gradient(135deg, #ffd36e 0%, #ff6a88 50%, #6a3093 100%)',
  night: 'linear-gradient(135deg, #4b4b5c 0%, #1e1e28 60%, #0b0b10 100%)',
}
export const isPhotoCover = (id?: string | null) => !!id && /^(https?:|blob:|data:)/.test(id)
export const coverBg = (id?: string | null) =>
  isPhotoCover(id) ? `center / cover no-repeat url("${id}")` : COVERS[id ?? 'amber'] ?? COVERS.amber
