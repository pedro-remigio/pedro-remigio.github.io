# Sessões opacas no banco, não JWT

O cookie `__Host-sessao` (HttpOnly, Secure, SameSite=Lax) carrega 256 bits aleatórios; no banco fica só o SHA-256. Preferimos isso a JWT porque sair, trocar a senha ou bloquear uma conta precisa invalidar a sessão na hora, e uma tabela resolve isso sem lista de revogação.

## Consequências

- Cada página autenticada faz uma consulta à tabela `sessoes`; é barato com o índice da chave primária.
- Trocar a senha encerra todas as sessões do participante.
