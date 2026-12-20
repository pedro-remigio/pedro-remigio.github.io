# Feature flags por variável de ambiente

`RECURSO_PAGAMENTOS` e `RECURSO_EMAIL_DE_REDEFINICAO` ligam e desligam funcionalidades pelo painel da Cloudflare, sem deploy de código. Uma funcionalidade sem a credencial de que precisa fica desligada sozinha. Com pagamentos reais, o desligamento de pagamentos é o botão de emergência se o Mercado Pago tiver problema.

## Opções consideradas

- **Cloudflare Flagship:** em beta; vira outro adaptador da porta `Recursos` quando sair do beta.
