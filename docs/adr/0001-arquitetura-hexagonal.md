# Arquitetura hexagonal com núcleo sem framework

O domínio (`src/core/dominio`) e os casos de uso (`src/core/aplicacao`) não importam Hono, Astro, `pg` nem nada da Cloudflare: falam com o mundo por portas (`portas.ts`), e cada porta tem adaptadores em `src/adaptadores` (Postgres, Mercado Pago, Resend, Cloudflare e memória). A regra é verificada no lint (`no-restricted-imports` em `eslint.config.js`), não só combinada.

## Consequências

- Os testes de regra de negócio rodam em milissegundos com os adaptadores em memória; os mesmos casos de uso rodam contra o Postgres real nos testes de integração.
- Trocar Neon por outro Postgres, Mercado Pago por outro gateway ou Workers por Node mexe só em adaptador e na raiz de composição (`src/composicao`).
