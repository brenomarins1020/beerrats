# 🐀🍺 Beer Rats

A rede social de quem bebe. Poste foto da sua bebida, vote **quente** ou **gelada** nas fotos da galera e veja quem bebe mais.

## Pontos
| Ação | Pontos |
|---|---|
| 📸 Postar uma foto | **+1** |
| 👍🔥 Receber **quente** na Arena | **+2** |
| 👎🧊 Receber **gelada** na Arena | 0 |

## Telas
- **Ranking** (esquerda) — pódio do 1º ao 3º e lista dos demais
- **Feed** — todas as postagens
- **Arena** (centro) — estilo Tinder: direita = quente 👍🔥, esquerda = gelada 👎🧊. O botão **+** aparece aqui → *Tirar foto* ou *Biblioteca de fotos* → descrição → publicar
- **Reels** — fotos em tela cheia, as mais quentes primeiro
- **Perfil** — foto, fundo, fotos postadas, quentes e geladas recebidas
- **Cadastro** — usuário (minúsculo) + senha + confirmar senha → foto de perfil com ajuste → fundo + faculdade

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
