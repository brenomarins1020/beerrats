-- Comentar em pessoas pelo Ranking foi removido: ninguém mais consegue chamar br_comment (nem versões antigas do app)
revoke execute on function public.br_comment(text, text, text) from public, anon, authenticated;
