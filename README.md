# Remigio Eventos

Plataforma de eventos de games, tecnologia e cultura pop em Maceió: agenda, inscrição, pagamento por Pix ou cartão no Mercado Pago, área do participante com certificados e painel da organização.

**No ar:** https://eventos.pedroremigio.com.br · **API:** [`/api/openapi.json`](https://eventos.pedroremigio.com.br/api/openapi.json)

A versão 1 foi o projeto final da Oxetech Academy (Express, Prisma e AWS EC2) e continua na branch [`v1-oxetech`](../../tree/v1-oxetech). Esta versão 2 foi reescrita do zero.

## Stack

| | |
| --- | --- |
| Interface | Astro 7, HTML renderizado no servidor, CSS próprio, um script de 1,6 kB |
| API | Hono 5 com contrato OpenAPI 3.1 (Zod) e erros em Problem Details (RFC 9457) |
| Núcleo | TypeScript, arquitetura hexagonal, sem dependência de framework |
| Dados | Postgres no Neon, via Hyperdrive, SQL parametrizado e migrações versionadas |
| Infra | Um Cloudflare Worker (site e API), configurado em `cloudflare.config.ts` |
| Pagamentos | Mercado Pago Checkout Pro, webhook com assinatura HMAC |
| Qualidade | Vitest, Playwright, Lighthouse CI, ESLint, CodeQL, gitleaks |

## Números

- Lighthouse: **100 / 100 / 100 / 100** (desempenho, acessibilidade, boas práticas, SEO) em todas as páginas públicas, no celular e no desktop, medido no build local.
- 102 testes: 75 unitários e de casos de uso, 12 de contrato HTTP, 7 de integração com Postgres e 8 E2E no navegador.

## Rodar localmente

Com Docker:

```bash
docker compose up
```

Sem Docker (Node 22 e um Postgres local):

```bash
npm install
export DATABASE_URL=postgres://postgres:postgres@localhost:5432/remigio_eventos
npm run db:migrate
ADMIN_EMAIL=admin@exemplo.com ADMIN_SENHA=uma-senha-longa-local npm run db:seed -- --demo
npm run dev
```

Site em http://localhost:4321 e painel em http://localhost:4321/admin/entrar. Para pagamentos locais, copie `.dev.vars.example` para `.dev.vars`.

## Testes

```bash
npm test                  # unitários, casos de uso e contrato HTTP
npm run test:integration  # Postgres real (DATABASE_URL_TESTE)
npm run build:e2e && npm run test:e2e   # navegador, com Mercado Pago falso
npm run lighthouse
```

## Documentação

- [Arquitetura](docs/arquitetura.md): camadas, fluxo do pagamento, observabilidade e pirâmide de testes
- [Decisões (ADRs)](docs/adr): por que Cloudflare e Neon, bcrypt no Postgres, SQL sem ORM e o que ficou de fora
- [Segurança e OWASP Top 10](docs/seguranca-owasp.md)
- [Glossário do domínio](CONTEXT.md)
- [Como colocar no ar](docs/deploy.md)
- [Como contribuir](CONTRIBUTING.md)

## Autor

[Pedro Remigio](https://pedroremigio.com.br), desenvolvedor full stack.
