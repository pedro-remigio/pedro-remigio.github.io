# Segurança: OWASP Top 10 (2025) no projeto

Cada categoria do OWASP Top 10:2025 e onde ela é tratada no código ou no pipeline. A segurança entra antes do código chegar à `main` (shift-left): lint, testes, CodeQL, gitleaks e auditoria de dependências rodam em todo pull request.

| Categoria | O que fazemos | Onde |
| --- | --- | --- |
| **A01 Quebra de controle de acesso** | Todo caso de uso exige a conta certa (`exigirParticipante`, `exigirAdministrador`). Inscrição de outra pessoa responde "não encontrada", sem revelar que existe. Painel e relatório só para administrador. | `src/core/aplicacao/acesso.ts`, testes "Controle de acesso" |
| **A02 Configuração insegura** | CSP sem `unsafe-inline`, HSTS, `nosniff`, `frame-ancestors 'none'`, `Permissions-Policy`. Mesmos cabeçalhos nas páginas estáticas e dinâmicas, com teste que impede divergência. Erros internos respondem mensagem genérica. | `src/seguranca.ts`, `public/_headers`, `api.onError` |
| **A03 Falhas na cadeia de suprimentos** | `npm ci` com lockfile, `npm audit` em produção, revisão de dependências no PR, Dependabot semanal, poucas dependências. | `.github/workflows/ci.yml`, `.github/dependabot.yml` |
| **A04 Falhas criptográficas** | Senhas com bcrypt custo 12. Tokens de sessão e de redefinição com 256 bits aleatórios, guardados só como SHA-256. Cookie `__Host-` HttpOnly, Secure, SameSite=Lax. | ADR 0003 e 0005, `src/adaptadores/cripto` |
| **A05 Injeção** | Todo SQL é parametrizado. Entrada validada pelo contrato (Zod/OpenAPI) e pelos objetos de valor. Astro escapa todo HTML (o certificado da v1 tinha XSS por interpolação). | `src/adaptadores/postgres`, `src/adaptadores/http/esquemas.ts` |
| **A06 Design inseguro** | Pagamento confirmado só pela API do Mercado Pago, com conferência de valor e moeda. Vagas reservadas sob trava de linha, sem corrida. Pagamentos com botão de desligar. | ADR 0006 e 0009, teste "Corrida por vagas" |
| **A07 Falhas de autenticação** | Limite de 5 tentativas de login por minuto por IP. Mesma mensagem e mesmo tempo para e-mail inexistente e senha errada. Trocar a senha encerra todas as sessões. Link de redefinição vale 1 hora e só uma vez. | `limitador.ts`, `identidade.ts` |
| **A08 Integridade de software e dados** | Webhook só com assinatura HMAC válida (comparação em tempo constante). Deploy só depois do CI verde, com migrações antes do código. | `mercadopago.ts`, `.github/workflows/deploy.yml` |
| **A09 Falhas de log e alerta** | Logs JSON de login recusado, assinatura inválida, pagamento divergente e erros inesperados, com o id da requisição. Nunca logamos senha, token ou documento. | `registroEmJson`, `docs/arquitetura.md` |
| **A10 Tratamento incorreto de exceções** | Erros de domínio viram Problem Details com o status certo; falha do Mercado Pago vira 503, não 500. Transações revertem por inteiro. | `problemas.ts`, `banco.ts` |

## Proteções contra CSRF e abuso

- A API só aceita JSON; o middleware `csrf` do Hono bloqueia formulários de outra origem, e o cookie é SameSite=Lax.
- Cadastro, contato e redefinição de senha têm limite de 10 envios por minuto por IP (binding de rate limiting da Cloudflare).

## O que corrigimos da versão 1

- Senha do administrador publicada no README e no script de reset.
- Webhook do Mercado Pago aceitando notificações sem assinatura quando o segredo não estava configurado, e comparando HMAC com `===`.
- Certificado montado com interpolação de texto sem escape (XSS armazenado).
- Painel administrativo sem proteção CSRF e cookie `SameSite=None`.
- Inscrição paga cancelada pelo site apagava o registro do pagamento.
- Reservas de pagamento abandonadas ocupavam vagas para sempre.

## Como reportar uma vulnerabilidade

Veja [`SECURITY.md`](../SECURITY.md).
