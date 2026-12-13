# 🐀🍺 Beer Rats

A rede social dos ratos de bar. Poste foto da sua bebida, vote **gelada** ou **quente** nas fotos da galera e suba no ranking.

## Pontuação — *chopps*
| Ação | Pontos |
|---|---|
| 📸 Postar uma foto | **+1 chopp** |
| 🧊 Receber uma **gelada** na Arena | **+2 chopps** |
| 🔥 Receber uma **quente** na Arena | 0 |

## Telas
- **Ranking** (esquerda) — pódio geral + ranking por faculdade
- **Feed** — todas as postagens, rolagem infinita
- **Arena** (centro) — estilo Tinder: arraste pra direita = gelada, pra esquerda = quente
- **Reels** — fotos em tela cheia, as mais geladas primeiro
- **Perfil** — foto, infos públicas, chopps e grade das suas fotos
- **Botão +** sempre visível → *Tirar agora* (câmera) ou *Galeria* → descrição → publicar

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
