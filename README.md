# 🐀🍺 Beer Rats

A rede social de quem bebe. Poste foto da sua bebida, vote **quente** ou **gelada** nas fotos da galera e veja quem bebe mais.

## Pontos
| Ação | Pontos |
|---|---|
| 📸 Postar uma foto | vale **1** |
| 👍 Cada **no ponto** que a foto recebe | multiplica a foto por **1,1** |
| 👎 **Xoxa** | não muda nada |

Ex.: foto com 2 no ponto = 1 × 1,1 × 1,1 = **1,21**. Dá pra postar **4 fotos por dia**, uma em cada horário (Brasília): manhã 3h–12h, tarde 12h–17h, happy hour 17h–21h, noite 21h–3h. Fotos têm comentários.

Apagar uma foto apaga também os pontos dela (a foto e os votos que ela recebeu).

## Telas
Menu de baixo com 3 botões (dá pra tocar ou arrastar o dedo):
- **Ranking** (esquerda) — pódio do 1º ao 3º e lista dos demais
- **Arena** (centro) — estilo Tinder: direita = no ponto 👍, esquerda = xoxa 👎. Badge vermelho com quantas fotos novas tem. Tocar de novo no botão Arena → *Tirar foto* ou *Biblioteca de fotos* → descrição → publicar
- **Perfil** (direita) — foto, fundo (cor ou foto), fotos postadas, no ponto e xoxas recebidos
- **Cadastro** — usuário (minúsculo) + senha + confirmar senha → foto de perfil com ajuste → fundo + faculdade (busca numa lista pronta)

## Stack
- React + Vite + TypeScript + Framer Motion
- Supabase (Postgres + Storage) — projeto `beerrats` (sa-east-1)
- Vercel (deploy automático a cada push na `main`)

Login é só **usuário + senha** (sem e-mail). As senhas ficam com hash bcrypt e o app conversa com o banco apenas por funções RPC (`br_*`) — as tabelas ficam trancadas por RLS. O schema completo está em `supabase/migrations/0001_beerrats.sql`.

## Rodar local
```bash
npm install
npm run dev
```
